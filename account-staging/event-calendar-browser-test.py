"""Test calendar exports from the signed-in News cards, with no external writes."""
from datetime import datetime
from pathlib import Path
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.environ.get('PC_BROWSER_FIXTURE_PORT', '9001')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_PAIRED_RELEASE_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port,
})
try:
    for _ in range(180):
        try:
            urlopen(origin + '/', timeout=.4)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server did not start')
    with sync_playwright() as playwright:
        webkit = os.environ.get('PC_CARD_WEBKIT') == '1'
        engine = playwright.webkit if webkit else playwright.chromium
        browser = engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
        for identity in ('A', 'B'):
            with browser.new_context(viewport={'width': 320, 'height': 800}, timezone_id='Australia/Perth',
                                     is_mobile=True, has_touch=True, accept_downloads=True) as context:
                context.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
                writes = []
                google = []
                def route(r):
                    url = r.request.url
                    if r.request.method not in ('GET', 'HEAD'):
                        writes.append(r.request.method)
                        return r.abort()
                    if url.startswith('https://calendar.google.com/'):
                        google.append(url)
                    return r.continue_() if url.startswith((origin + '/', 'blob:' + origin + '/')) else r.abort()
                context.route('**/*', route)
                page = context.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat('2026-12-22T14:00:00+10:00'))
                assert page.goto(origin + '/?collection=1').status == 200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button', name='News', exact=True).tap(timeout=30000)
                before = page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
                button = page.get_by_role('button', name='Add to calendar: Winter Holiday', exact=True)
                expect(button).to_be_visible(timeout=10000)
                button.tap(timeout=15000)
                dialog = page.locator('#modal')
                expect(dialog.get_by_role('heading', name='Add to calendar', exact=True)).to_be_visible()
                expect(dialog).to_contain_text('AEST')
                link = dialog.get_by_role('link', name='Open Google Calendar', exact=True)
                parsed = urlsplit(link.get_attribute('href'))
                params = parse_qs(parsed.query)
                assert parsed.netloc == 'calendar.google.com'
                assert params['dates'] == ['20261222T000000Z/20261228T100000Z'], params
                assert params['stz'] == ['Australia/Brisbane']
                assert params['text'] == ['Winter Holiday']
                expect(link).to_have_attribute('target', '_blank')
                download_link = dialog.get_by_role('link', name='Download .ics calendar file', exact=True)
                with page.expect_download(timeout=15000) as pending:
                    download_link.tap(timeout=15000)
                download = pending.value
                assert download.suggested_filename == 'pokecommand-winter-holiday-2026-12-22.ics', download.suggested_filename
                contents = Path(download.path()).read_bytes().decode().replace('\r\n ', '')
                assert 'SUMMARY:Winter Holiday\r\n' in contents
                assert 'DTSTART:20261222T000000Z\r\nDTEND:20261228T100000Z' in contents
                dialog.get_by_role('button', name='Close', exact=True).tap(timeout=15000)
                expect(dialog).to_be_hidden()
                charcadet = page.get_by_role('button', name='Add to calendar: Charcadet Community Day', exact=True)
                charcadet.tap(timeout=15000)
                with page.expect_download(timeout=15000) as charcadet_download:
                    dialog.get_by_role('link', name='Download .ics calendar file', exact=True).tap(timeout=15000)
                charcadet_file = charcadet_download.value
                assert charcadet_file.suggested_filename == 'pokecommand-charcadet-community-day-2027-01-16.ics'
                cc_text = Path(charcadet_file.path()).read_bytes().decode().replace('\r\n ', '')
                assert 'DTSTART:20270116T040000Z\r\nDTEND:20270116T070000Z' in cc_text
                assert 'regular Lures' in cc_text and '9:00 pm AEST' in cc_text
                dialog.get_by_role('button', name='Close', exact=True).tap(timeout=15000)
                expect(dialog).to_be_hidden()
                assert page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])') == before
                assert not writes and not google, (writes, google)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                print(f'PASS: {engine.name} {identity}, link and downloaded file keep the Brisbane window and do not write.')
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
