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
            page.evaluate("""(id) => {
                const rows=[
                    ['Xurkitree','',4372,'Thunder Shock','Discharge'],
                    ['Kyurem','White',4073,'Dragon Breath','Ice Burn'],
                    ['Kyurem','White',4029,'Dragon Breath','Ice Burn'],
                    ['Kyurem','Black',4498,'Shadow Claw','Freeze Shock'],
                    ['Necrozma','Dawn_wings',4326,'Shadow Claw','Moongeist Beam'],
                    ['Kyurem','Black',4161,'Shadow Claw','Freeze Shock']
                ];
                data.pokemon=rows.slice(0,id==='A'?6:2).map(([name,form,cp,fast,charged],i)=>({
                    id:'synthetic-'+i,name,form,cp,fast,charged,atk:15,def:13,hp:14,
                    fastType:name==='Xurkitree'?'Electric':'Ghost',
                    chargedType:name==='Xurkitree'?'Electric':name==='Necrozma'?'Ghost':'Ice'
                }));
            }""", identity)
            page.get_by_role('button', name='Raids', exact=True).click()
            page.locator('#raidLookahead article').filter(has=page.get_by_role('heading',name='Lugia',exact=True)).get_by_role('button',name='Plan battle').click()
            result=page.locator('#team [data-solo-result]')
            result.scroll_into_view_if_needed()
            expect(result).to_have_text(re.compile(r'^\d+%?–\d+% of Lugia’s HP$'))
            text=result.inner_text()
            expect(page.locator('[data-solo-hint]')).to_contain_text('Neutral weather')
            expect(page.get_by_role('heading', name=f'Suggested raid team ({6 if identity=="A" else 2}/6)')).to_be_visible()
            if identity=='A':
                first=text
            else:
                assert first!=text
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.locator('#boss').select_option('Cresselia')
            expect(result).to_contain_text('Cresselia’s HP')
            page.locator('#boss').select_option('Shadow Tornadus')
            expect(result).to_contain_text('No solo estimate')
            assert ctx.request.get(origin + '/saved-revision',headers=headers).json()==saved
            ctx.close()
        browser.close()
    print('Solo estimate changes with the selected team and boss at 320 px. Both account saves unchanged.')
finally:
    server.terminate()
    server.wait(timeout=12)
