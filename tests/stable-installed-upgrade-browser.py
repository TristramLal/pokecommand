"""Verify the real installed PWA with only synthetic data at a Pages-like subpath.

Pass an incumbent checkout and optionally the next stable checkout. With one
checkout this verifies the cold-offline baseline. Two checkouts test update
and rollback, including an offline launch after each.
FIXTURE_CHROME may select a locally installed Chromium.
"""
import argparse
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import threading

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('incumbent', type=Path)
parser.add_argument('candidate', type=Path, nargs='?')
args = parser.parse_args()
active_dir = args.incumbent.resolve()

KEY = 'pokecommand:data:v1'
SAVED = json.dumps({
    'version': 1, 'trainer': 'Offline test trainer', 'hunts': [], 'community': [],
    'pokemon': [{'id': 'fixture-eevee', 'name': 'Eevee', 'cp': 600,
                 'atk': 15, 'def': 8, 'hp': 4, 'form': 'Normal'}],
}, separators=(',', ':'))


def build(path):
    return re.search(r'<meta name="pokecommand-build" content="([^"]+)"',
                     (path / 'index.html').read_text()).group(1)


class Fixture(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(active_dir), **kwargs)

    def do_GET(self):
        if not self.path.startswith('/pokecommand/'):
            return self.send_error(404)
        self.path = self.path.removeprefix('/pokecommand')
        return super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


def check_collection(page, version):
    expect(page.locator('meta[name="pokecommand-build"]')).to_have_attribute('content', version)
    page.get_by_role('button', name='Pokémon', exact=True).click()
    page.locator('#pokemonOpenCollection').click()
    expect(page.get_by_role('heading', name='My Pokémon', exact=True)).to_be_visible()
    expect(page.get_by_role('button', name='View Eevee details', exact=True)).to_be_visible()
    assert page.evaluate('(key) => localStorage.getItem(key)', KEY) == SAVED


with ThreadingHTTPServer(('127.0.0.1', 0), Fixture) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    url = origin + '/pokecommand/'
    now = datetime.fromisoformat('2026-12-29T10:00:00+10:00')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME'))
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True,
                                  has_touch=True, timezone_id='Australia/Brisbane')
        ctx.route('**/*', lambda route: route.continue_() if
                  route.request.url.startswith(origin + '/') else route.abort())
        page = ctx.new_page()
        page.clock.set_fixed_time(now)
        page.goto(url)
        page.wait_for_function('!!navigator.serviceWorker.controller')
        page.evaluate('([key,value]) => localStorage.setItem(key,value)', [KEY, SAVED])
        page.reload()
        version = build(active_dir)
        check_collection(page, version)

        def cold_reopen(version):
            offline_page = ctx.new_page()
            offline_page.clock.set_fixed_time(now)
            ctx.set_offline(True)
            try:
                offline_page.goto(url + '?cold-offline=1')
                check_collection(offline_page, version)
                assert offline_page.evaluate("!navigator.onLine && !!navigator.serviceWorker.controller")
                expect(offline_page.locator('#collectionSaveWarning')).to_be_hidden()
            finally:
                ctx.set_offline(False)
            return offline_page

        if args.candidate:
            incumbent_dir, incumbent_version = active_dir, version
            candidate_dir = args.candidate.resolve()
            candidate_version = build(candidate_dir)
            assert incumbent_version != candidate_version, 'Use two distinct stable builds'
            for next_dir, next_version in ((candidate_dir, candidate_version),
                                           (incumbent_dir, incumbent_version)):
                active_dir = next_dir
                page.evaluate('() => { window.safeAppUpdate(null); }')
                page.wait_for_url(re.compile(r'/pokecommand/\?[^#]*\bpc-refresh='))
                check_collection(page, next_version)
                expect(page.locator('#collectionSaveWarning')).to_be_hidden()
                page.close()
                page = cold_reopen(next_version)
        else:
            page.close()
            cold_reopen(version)
        ctx.close()
        browser.close()

print('PASS: synthetic collection preserved in an installed stable PWA on cold offline launch'
      + (' after both update and rollback.' if args.candidate else '.'))
