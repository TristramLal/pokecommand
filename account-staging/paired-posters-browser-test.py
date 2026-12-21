"""Exact paired Worker and previous release, sharing only generated fixture storage.

Provide the generated incumbent account-canary-entry.mjs in PC_PAIRED_ROLLBACK_ENTRY.
For two shared-install releases set PC_ROLLBACK_SAME_INSTALL=1 and provide both
PC_EXPECT_CANDIDATE_BUILD and PC_EXPECT_ROLLBACK_BUILD. PC_BROWSER_FIXTURE_PORT
(8817 by default) allows isolated parallel test invocations.
"""
from datetime import datetime
from hashlib import sha256
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = str(int(os.environ.get('PC_BROWSER_FIXTURE_PORT', '8817')))
assert 1024 <= int(port) <= 65535
origin = 'http://127.0.0.1:'+port
expected_candidate = os.environ.get('PC_EXPECT_CANDIDATE_BUILD')
expected_rollback = os.environ.get('PC_EXPECT_ROLLBACK_BUILD')
assert bool(expected_candidate)==bool(expected_rollback), 'Provide both expected build IDs or neither.'
if expected_candidate:
    assert expected_candidate!=expected_rollback, 'Expected upgrade and rollback IDs must differ.'
poster_hash = sha256(Path('infographics.js').read_bytes()).hexdigest()
rollback_entry = str(Path(os.environ['PC_PAIRED_ROLLBACK_ENTRY']).resolve(strict=True))

with TemporaryDirectory() as temporary:
    flag = Path(temporary) / 'rollback'
    env = {**os.environ, 'PC_PAIRED_RELEASE_FIXTURE': '1', 'PC_ACCOUNT_BETA_FIXTURE': '1',
           'PC_BROWSER_FIXTURE_PORT': port, 'PC_PAIRED_ROLLBACK_FLAG': str(flag),
           'PC_PAIRED_ROLLBACK_ENTRY': rollback_entry}
    server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env=env)
    try:
        for _ in range(250):
            try:
                urlopen(origin + '/', timeout=.4)
            except HTTPError as error:
                assert error.code == 403
                break
            except OSError:
                time.sleep(.1)
        else:
            raise AssertionError('Paired Worker fixture did not start')
        with sync_playwright() as pw:
            browser = (pw.webkit.launch(executable_path=os.environ.get('PC_WEBKIT'))
                       if os.environ.get('PC_CARD_WEBKIT')=='1' else
                       pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM')))
            def device(identity):
                ctx = browser.new_context(viewport={'width': 320, 'height': 800},
                                          timezone_id='Australia/Brisbane', is_mobile=True, has_touch=True)
                ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
                if identity:
                    ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
                page = ctx.new_page()
                page.bring_to_front()
                page.clock.set_fixed_time(datetime.fromisoformat('2026-12-29T11:00:00+10:00'))
                return ctx, page

            def open_app(page):
                page.goto(origin + '/?collection=1')
                page.locator('html[data-stage-open]').wait_for(state='attached')

            def saved_state(ctx):
                account = ctx.request.get(origin + '/session').json()['account']
                headers = {'x-stage-account': account}
                return account, headers, ctx.request.get(origin + '/saved-revision', headers=headers).json()['revision']

            def save_fixture(page, name):
                page.evaluate("""name=>{
                  localStorage.setItem(stageCollectionKey,JSON.stringify({
                    version:1,trainer:name,pokemon:[],hunts:[],community:[]
                  }));
                  document.getElementById('stage-save').click();
                }""", name)
                page.wait_for_function('()=>stageRevision===1 && stageSaved===stageDraft', timeout=22000)

            def trainer(page):
                return page.evaluate("JSON.parse(localStorage.getItem(stageCollectionKey)||'{}').trainer")

            owner, first = device('A')
            invitee, second = device('B')
            anon, _ = device(None)
            denied, _ = device('D')
            flag.touch()  # Seed before the upgrade using the previously deployed build.
            for ctx, page, name in [(owner, first, 'Fixture Aster'), (invitee, second, 'Fixture Birch')]:
                open_app(page)
                save_fixture(page, name)
                assert saved_state(ctx)[2] == 1
            old_owner_build = owner.request.get(origin + '/account-app-build').json()['build']
            if expected_rollback:
                assert old_owner_build==expected_rollback, (old_owner_build,expected_rollback)
            prior_invitee=invitee.request.get(origin + '/account.webmanifest')
            assert prior_invitee.status == (200 if os.environ.get('PC_ROLLBACK_SAME_INSTALL')=='1' else 404)
            if prior_invitee.ok:
                assert invitee.request.get(origin + '/account-app-build').json()['build']==old_owner_build

            flag.unlink()
            assets, builds = [], []
            icon = Path('icon-192.png').read_bytes()
            artwork = 'https://raw.githubusercontent.com/TristramLal/pokecommand/b143429a2b4419ce26977ec422f525e1b31a0619/'
            for ctx, page, name in [(owner, first, 'Fixture Aster'), (invitee, second, 'Fixture Birch')]:
                open_app(page)
                assert trainer(page) == name and saved_state(ctx)[2] == 1
                asset = ctx.request.get(origin + '/infographics.js')
                assert asset.ok and sha256(asset.body()).hexdigest() == poster_hash
                assets.append(asset.body())
                manifest = ctx.request.get(origin + '/account.webmanifest')
                assert manifest.ok and manifest.headers['cache-control']=='private, no-store'
                manifest_data = manifest.json()
                assert manifest_data['display']=='standalone'
                assert manifest_data['id']=='/signed-in-pokecommand' and manifest_data['start_url']=='/?collection=1'
                assert [i['src'] for i in manifest_data['icons']]==[artwork+'icon-192.png',artwork+'icon-512.png']
                assert ctx.request.get(origin + '/account-icon.png').body()==icon
                expect(page.locator('link[rel=apple-touch-icon]')).to_have_attribute('href',artwork+'icon-180.png')
                expect(page.locator('link[rel=manifest]')).to_have_attribute('href','/account.webmanifest')
                page.get_by_role('button', name='News', exact=True).click()
                expect(page.get_by_role('heading', name='Winter Holiday', exact=True)).to_be_visible()
                expect(page.get_by_role('button', name='Download infographic: Winter Holiday', exact=True)).to_be_visible()
                hint = ctx.request.get(origin + '/account-app-build')
                build = hint.json()['build']
                assert build != old_owner_build
                if expected_candidate:
                    assert build==expected_candidate, (build,expected_candidate)
                expect(page.locator('meta[name="pc-account-build-id"]')).to_have_attribute('content',build)
                if os.environ.get('PC_EXPECT_HEADER_BUILD')=='1':
                    expect(page.locator('#appVersionBadge')).to_have_text(f'Build {build[:8]}')
                builds.append(build)
            assert assets[0] == assets[1] and builds[0] == builds[1]
            print('Verified shared app build:', builds[0])
            a, a_headers, _ = saved_state(owner)
            b, b_headers, _ = saved_state(invitee)
            assert a != b
            for ctx, opposite_headers in [(owner, b_headers), (invitee, a_headers)]:
                assert ctx.request.get(origin + '/saved-revision', headers=opposite_headers).status in (403, 409)
            for ctx in (anon, denied):
                for path in ('/?collection=1', '/infographics.js', '/account-app-build', '/account.webmanifest', '/account-icon.png'):
                    assert ctx.request.get(origin + path).status == 403

            flag.touch() # Revert both UI variants without recreating shared fixture storage.
            for ctx, page, name in [(owner, first, 'Fixture Aster'), (invitee, second, 'Fixture Birch')]:
                open_app(page)
                assert trainer(page) == name and saved_state(ctx)[2] == 1
            assert owner.request.get(origin + '/account-app-build').json()['build'] == old_owner_build
            prior_invitee=invitee.request.get(origin + '/account.webmanifest')
            assert prior_invitee.status == (200 if os.environ.get('PC_ROLLBACK_SAME_INSTALL')=='1' else 404)
            if prior_invitee.ok:
                assert invitee.request.get(origin + '/account-app-build').json()['build']==old_owner_build
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
print('PASS: paired upgrade and rollback retain independent signed-in saves; private infographic is identical on both variants.')
