"""Exercise the raid planner through two isolated, generated signed-in accounts."""
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright
import os
import subprocess
import time

port = os.environ.get('PC_BROWSER_FIXTURE_PORT', '8854')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_OWNER_PANEL_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port
})
try:
    for _ in range(100):
        try:
            urlopen(origin + '/', timeout=.4)
        except HTTPError as e:
            assert e.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server did not start')
    with sync_playwright() as pw:
        browser = (pw.webkit.launch(executable_path=os.environ.get('PC_WEBKIT'))
                   if os.environ.get('PC_CARD_WEBKIT') == '1' else
                   pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM')))
        for identity in ('A', 'B'):
            ctx = browser.new_context(viewport={'width': 320, 'height': 790}, is_mobile=True,
                                      has_touch=True, timezone_id='Australia/Perth')
            ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
            ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
            page = ctx.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat('2026-12-23T08:00:00+10:00'))
            page.goto(origin + '/?collection=1')
            page.locator('html[data-stage-open]').wait_for(state='attached')
            session = ctx.request.get(origin + '/session').json()['account']
            rev_headers = {'x-stage-account': session}
            saved = ctx.request.get(origin + '/saved-revision', headers=rev_headers).json()
            page.get_by_role('button', name='Raids', exact=True).click()
            look = page.locator('#raidLookahead')
            expect(look.get_by_role('heading', name='Lugia', exact=True)).to_be_visible()
            lugia = look.locator('article').filter(has=page.get_by_role('heading', name='Lugia', exact=True))
            expect(lugia.get_by_text('Lugia Raid Hour', exact=False)).to_be_visible()
            expect(lugia.get_by_role('button', name='Add to calendar: Lugia Raid Hour')).to_be_visible()
            look.get_by_role('button', name='Hundo', exact=True).click()
            expect(lugia.get_by_text('2115 normal · 2645 weather-boosted')).to_be_visible()
            look.get_by_role('button', name='Max Particles', exact=True).click()
            expect(look.get_by_role('heading', name='Lugia', exact=True)).to_have_count(0)
            chansey = look.locator('article').filter(has=page.get_by_role('heading', name='Dynamax Chansey', exact=True))
            expect(chansey.get_by_text('Check Power Spots.', exact=False)).to_be_visible()
            chansey.get_by_role('button', name='Plan battle', exact=True).click()
            expect(page.get_by_role('heading', name='Max Battle planner')).to_be_visible()
            expect(page.locator('#maxWeaknesses')).to_have_value('Fighting')
            page.locator('#maxBossSetup summary').click()
            page.locator('#maxWeaknessPicker').select_option('Fire')
            expect(page.locator('#maxWeaknesses')).to_have_value('Fighting, Fire')
            page.get_by_role('button', name='Remove Fire', exact=True).click()
            expect(page.locator('#maxWeaknesses')).to_have_value('Fighting')
            page.get_by_role('button', name='Back to raid schedule', exact=False).click()
            expect(chansey.get_by_role('button', name='Plan battle', exact=True)).to_be_focused()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert ctx.request.get(origin + '/saved-revision', headers=rev_headers).json() == saved
            ctx.close()
        browser.close()
    print('Verified 320 px lookahead, AEST, calendar, Max navigation and no account saves on A/B.')
finally:
    server.terminate()
    server.wait(timeout=12)
