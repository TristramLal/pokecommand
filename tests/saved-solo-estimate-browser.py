"""Verify the raid planner's solo card with invented teams, without saves."""
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright
import os
import subprocess
import time
import re

port = os.getenv('PC_BROWSER_FIXTURE_PORT', '8891')
origin = 'http://127.0.0.1:' + port
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_OWNER_PANEL_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port
})
try:
    for _ in range(100):
        try:
            urlopen(origin + '/', timeout=.4)
        except HTTPError as exc:
            assert exc.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server failed')
    with sync_playwright() as pw:
        engine = pw.webkit if os.getenv('PC_SOLO_WEBKIT') else pw.chromium
        browser = engine.launch(executable_path=os.getenv('PC_SOLO_BINARY'))
        for identity in ('A','B'):
            ctx = browser.new_context(viewport={'width': 320, 'height': 790}, is_mobile=True, has_touch=True)
            ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin + '/') else r.abort())
            ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
            page = ctx.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat('2026-12-23T08:00:00+10:00'))
            page.goto(origin + '/?collection=1')
            page.locator('html[data-stage-open]').wait_for(state='attached')
            session = ctx.request.get(origin + '/session').json()['account']
            headers = {'x-stage-account': session}
            saved = ctx.request.get(origin + '/saved-revision', headers=headers).json()
            page.evaluate("""() => {
                const rows=[
                    ['Xurkitree','',4216,'Thunder Shock','Discharge'],
                    ['Kyurem','White',3958,'Dragon Breath','Ice Burn']
                ];
                data.pokemon=rows.map(([name,form,cp,fast,charged],i)=>({
                    id:'synthetic-'+i,name,form,cp,fast,charged,atk:15,def:13,hp:14,
                    fastType:name==='Xurkitree'?'Electric':'Ghost',
                    chargedType:name==='Xurkitree'?'Electric':name==='Necrozma'?'Ghost':'Ice'
                }));
            }""")
            page.evaluate("""()=>{
                RaidParties.save(localStorage,PARTIES_KEY,RaidParties.target('Darkrai','Standard'),
                    ['synthetic-0'],data.pokemon,'Local synthetic team');
            }""")
            page.evaluate("""()=>{
                RaidParties.save(localStorage,PARTIES_KEY,RaidParties.target('Unknown Fixture Boss','Standard'),
                    ['synthetic-0'],data.pokemon,'Unconfirmed tier');
                RaidParties.save(localStorage,PARTIES_KEY,RaidParties.target('Shadow Lugia','Shadow'),
                    ['synthetic-0'],data.pokemon,'Shadow');
            }""")
            page.get_by_role('button', name='Raids', exact=True).click()
            page.get_by_role('button', name='Saved Teams', exact=True).click()
            page.get_by_role('button', name='Open Darkrai · Standard · Local synthetic team').click()
            dialog=page.get_by_role('dialog')
            estimate=dialog.get_by_role('button', name='Estimate solo damage')
            # An explicit button press should work even with the result below the fold.
            page.evaluate("""() => {
                const observe=IntersectionObserver.prototype.observe;
                IntersectionObserver.prototype.observe=function(node) {
                    if (!node.closest('#raidPartySoloResult')) return observe.call(this,node);
                };
            }""")
            estimate.click()
            result=dialog.locator('[data-solo-result]')
            expect(result).to_contain_text('Darkrai’s HP')
            initial=result.inner_text()
            dialog.locator('input[value="synthetic-1"]').check()
            expect(result).to_have_count(0)
            estimate.click()
            expect(result).to_contain_text('Darkrai’s HP')
            assert result.inner_text()!=initial
            order=dialog.locator('.party-order-editor')
            order.locator('summary').click()
            order.get_by_role('button',name=re.compile('^Move Kyurem up')).click()
            expect(order.locator('#raidPartyOrder li').first).to_contain_text('Kyurem')
            expect(result).to_have_count(0)
            estimate.click()
            expect(result).to_contain_text('Darkrai’s HP')
            page.evaluate("data.pokemon.find(p=>p.id==='synthetic-1').charged=''")
            estimate.click()
            expect(result).to_contain_text('Check the form, CP and both attacks for Kyurem')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert ctx.request.get(origin + '/saved-revision',headers=headers).json()==saved
            dialog.get_by_role('button',name='Close',exact=True).click()
            page.get_by_role('button',name='Open Darkrai · Standard · Local synthetic team').click()
            assert page.locator('#raidPartyForm [name=member]:checked').count()==1
            dialog.get_by_role('button',name='Close',exact=True).click()
            page.get_by_role('button',name='Open Unknown Fixture Boss · Standard · Unconfirmed tier').click()
            dialog.get_by_role('button',name='Estimate solo damage').click()
            expect(result).to_contain_text('unconfirmed tier')
            dialog.get_by_role('button',name='Close',exact=True).click()
            page.get_by_role('button',name='Open Shadow Lugia · Shadow · Shadow').click()
            expect(dialog.get_by_role('button',name='Estimate solo damage')).to_have_count(0)
            assert ctx.request.get(origin + '/saved-revision',headers=headers).json()==saved
            ctx.close()
        browser.close()
    print('Saved Team estimate follows the selected Pokémon at 320 px without saving the edit.')
finally:
    server.terminate()
    server.wait(timeout=12)
