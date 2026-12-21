"""An in-tab Hunts redraw keeps opened completed records; a new visit starts closed."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_HUNT_DISCLOSURE_PORT', '8979')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_PAIRED_RELEASE_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port,
})
try:
    for _ in range(250):
        try:
            urlopen(origin+'/',timeout=.3)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server did not start')
    with sync_playwright() as pw:
        use_webkit = os.getenv('PC_CARD_WEBKIT') == '1'
        engine = pw.webkit if use_webkit else pw.chromium
        browser = engine.launch(executable_path=os.environ['PC_WEBKIT' if use_webkit else 'PC_CHROMIUM'])
        for identity in ('A','B'):
            with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as ctx:
                ctx.add_cookies([{'name':'fixture','value':identity,'url':origin}])
                writes = []
                def route(r):
                    if r.request.method not in ('GET','HEAD'):
                        writes.append(r.request.method)
                        return r.abort()
                    return r.continue_() if r.request.url.startswith(origin+'/') else r.abort()
                ctx.route('**/*',route)
                page = ctx.new_page()
                page.bring_to_front()
                assert page.goto(origin+'/?collection=1').status==200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button',name='Hunts',exact=True).tap(timeout=45000)
                page.evaluate("""identity=>{
                  const time='2026-12-21T06:00:00.000Z';
                  data.hunts=[
                    {id:'previous',name:identity==='A'?'Treecko':'Eevee',goal:'shiny',
                       normal:0,shiny:1,hundo:0,shundo:0,completedAt:time,history:[{outcome:'shiny',time}]},
                    {id:'ongoing',name:'Pikachu',goal:'hundo',normal:0,shiny:0,hundo:0,shundo:0,history:[]}
                  ];
                  writeCollection();
                  render();
                }""",identity)
                history = page.locator('details.hunt-completed')
                log = history.locator('.hunt-history details')
                expect(history).to_have_js_property('open',False)
                history.locator('summary').first.tap(timeout=45000)
                log.locator('summary').tap(timeout=45000)
                expect(log).to_have_js_property('open',True)
                # Logging an active encounter redraws Hunts but does not hide this review.
                page.locator('#activeHuntRows').get_by_role('button',name='+1 Normal',exact=True).tap(timeout=45000)
                expect(history).to_have_js_property('open',True)
                expect(log).to_have_js_property('open',True)
                expect(log.get_by_text('#1 · Shiny',exact=False)).to_be_visible()
                assert page.evaluate("()=>data.hunts.find(h=>h.id==='ongoing').normal===1")
                # Closing manually stays closed. Leaving and returning also stays collapsed.
                history.locator('summary').first.tap(timeout=45000)
                page.evaluate('()=>render()')
                expect(history).to_have_js_property('open',False)
                history.locator('summary').first.tap(timeout=45000)
                page.get_by_role('button',name='Pokémon',exact=True).tap(timeout=45000)
                page.get_by_role('button',name='Hunts',exact=True).tap(timeout=45000)
                expect(history).to_have_js_property('open',False)
                assert page.evaluate("()=>stageRevision===0 && !data.pokemon.length")
                assert not writes,writes
                print(f'PASS: {engine.name} {identity} keeps open history in Hunts and collapses after navigation',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
