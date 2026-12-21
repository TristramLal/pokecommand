"""Signed-in app keeps distinct hunt suggestions and merges ordinary aliases."""
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_HUNT_IDENTITY_PORT', '8968')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_PAIRED_RELEASE_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port,
})
try:
    for _ in range(250):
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
        for identity in ('A','B'):
            with browser.new_context(viewport={'width': 320, 'height': 800}, is_mobile=True,
                                     has_touch=True) as ctx:
                ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
                writes = []

                def route(request_route):
                    req = request_route.request
                    if req.method not in ('GET','HEAD'):
                        writes.append(req.method)
                        return request_route.abort()
                    if req.url.startswith(origin + '/'):
                        return request_route.continue_()
                    return request_route.abort()

                ctx.route('**/*', route)
                page = ctx.new_page()
                page.bring_to_front()
                page.clock.set_fixed_time(1797823800000)
                assert page.goto(origin + '/?collection=1').status == 200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button', name='Hunts', exact=True).tap(timeout=45000)
                page.evaluate("""identity=>{
                  const mock = {visible:()=>[],eventLineups:()=>[],rotations:()=>[]};
                  const names=['Nidoran♀','Nidoran F','Nidoran♂','Farfetch’d',
                               'Farfetchd','Galarian Farfetch’d'];
                  currentHuntSuggestions=(now=Date.now())=>huntSuggestionData(mock,{
                    checked:now,events:[{category:'Spotlight Hour',start:now-60000,
                    end:now+1800000,shinyBoostHint:false,wild:names.map(name=>({name,shiny:true}))}]
                  },now,suggestionGoal,huntSuggestionsNowOnly,huntSuggestionOrder);
                  if(identity==='A')data.hunts=[{id:'first',name:'Nidoran - female',
                    goal:'shiny',normal:5,shiny:0,hundo:0,shundo:0,history:[]}];
                  render();
                }""",identity)
                recommendations = page.locator('#huntSuggestions')
                female = recommendations.get_by_role('button',name=re.compile(r'^Start Nidoran(?:♀| F) Shiny hunt$'))
                male = recommendations.get_by_role('button',name='Start Nidoran♂ Shiny hunt',exact=True)
                farfetchd = recommendations.get_by_role('button',name=re.compile(r'^Start Farfetch(?:’)?d Shiny hunt$'))
                regional = recommendations.get_by_role('button',name='Start Galarian Farfetch’d Shiny hunt',exact=True)
                expect(male).to_be_visible()
                expect(farfetchd).to_be_visible()
                expect(regional).to_be_visible()
                expect(farfetchd).to_have_count(1)
                expect(female).to_have_count(0 if identity=='A' else 1)
                male.tap(timeout=45000)
                expect(page.locator('#activeHuntRows').get_by_role('heading',name='Nidoran♂',exact=True)).to_be_visible()
                expect(male).to_have_count(0)
                if identity=='B':
                    expect(female).to_be_visible()
                else:
                    expect(page.locator('#activeHuntRows').get_by_role('heading',name='Nidoran - female',exact=True)).to_be_visible()
                    assert page.evaluate("()=>data.hunts.find(x=>x.id==='first').normal===5")
                recommendations.get_by_role('button',name='Hundo',exact=True).tap(timeout=45000)
                expect(recommendations.get_by_role('button',name='Start Nidoran♂ Hundo hunt',exact=True)).to_be_visible()
                assert page.evaluate('()=>stageRevision===0 && data.pokemon.length===0')
                assert not writes,writes
                print(f'PASS: {engine.name} {identity} separates forms, goals and ordinary aliases',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
