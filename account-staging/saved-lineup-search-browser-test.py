"""Check saved lineup search reset on the two synthetic signed-in accounts."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_LINEUP_SEARCH_PORT', '8964')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_PAIRED_RELEASE_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port,
})

try:
    for _ in range(150):
        try:
            urlopen(origin + '/', timeout=.3)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server did not start')

    with sync_playwright() as pw:
        webkit = os.getenv('PC_CARD_WEBKIT') == '1'
        engine = pw.webkit if webkit else pw.chromium
        browser = engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
        for identity in ('A', 'B'):
            with browser.new_context(viewport={'width': 320, 'height': 800},
                                     is_mobile=True, has_touch=True) as ctx:
                ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
                writes = []
                def route(r):
                    if r.request.method not in ('GET', 'HEAD'):
                        writes.append(r.request.method)
                        return r.abort()
                    return r.continue_() if r.request.url.startswith(origin + '/') else r.abort()
                ctx.route('**/*', route)
                page = ctx.new_page()
                assert page.goto(origin + '/?collection=1').status == 200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button', name='Raids', exact=True).tap(timeout=30000)
                page.get_by_role('button', name='Saved Teams', exact=True).tap(timeout=30000)
                panel = page.locator('#savedRaidParties')
                clear = panel.get_by_role('button', name='Clear saved lineup search')
                expect(clear).to_have_count(0)
                page.evaluate("""()=>{
                    const fixture=[{id:'member',name:'Farfetch’d'}];
                    for(const name of ['Heatran','Dialga','Palkia','Zekrom','Kyogre','Groudon'])
                      RaidParties.save(localStorage,PARTIES_KEY,RaidParties.target(name,'Standard'),
                        ['member'],fixture,name==='Kyogre'?'Café':undefined);
                    renderRaidParties();
                }""")
                before = page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision])')
                search = panel.get_by_role('searchbox', name='Find a saved lineup')
                status = panel.locator(':scope > [role=status]')
                expect(clear).to_be_hidden()
                expect(status).to_have_text('Showing 4 of 6 lineups.')
                panel.get_by_role('button', name='Show more lineups').tap(timeout=30000)
                expect(status).to_have_text('Showing 6 of 6 lineups.')
                search.fill("cafe farfetch'd")
                expect(panel.locator('.raid-saved-card')).to_have_count(1)
                expect(panel.locator('.raid-saved-card')).to_contain_text('Kyogre')
                search.fill('Missing lineup')
                expect(status).to_have_text('No matching lineups.')
                expect(clear).to_be_visible()
                clear.tap(timeout=30000)
                expect(search).to_have_value('')
                expect(search).to_be_focused()
                expect(clear).to_be_hidden()
                expect(status).to_have_text('Showing 4 of 6 lineups.')
                expect(panel.get_by_role('button', name='Show more lineups')).to_be_visible()
                assert page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision])') == before
                assert not writes, writes
                print(f'PASS: {engine.name} account {identity} reset lineup search without changing saves.')
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
