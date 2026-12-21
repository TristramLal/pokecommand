"""Read-only hundo CP and weather labels in both signed-in app variants."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port=os.environ.get('PC_BROWSER_FIXTURE_PORT','8971')
base='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1',
    'PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
    for _ in range(180):
        try:
            urlopen(base+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture did not start')
    with sync_playwright() as pw:
        webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
        engine=pw.webkit if webkit else pw.chromium
        browser=engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
        for identity in ('A','B'):
            ctx=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':base}])
            requests=[]
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
            page=ctx.new_page()
            page.bring_to_front()
            page.on('request',lambda r:requests.append(r.method))
            assert page.goto(base+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            before=page.evaluate('()=>[data.hunts.length,data.pokemon.length,stageRevision]')
            page.evaluate('''()=>{currentHuntSuggestions=(now=Date.now())=>[
              ['Armored Mewtwo','Armored Mewtwo','Standard','1 in 216'],
              ['Mega Gengar','Gengar','Mega','1 in 216'],
              ['Shadow Dialga','Shadow Dialga','Shadow','1 in 1,000'],
              ['Unknown format','Unknown format','Standard','1 in 216']
            ].map(([boss,name,kind,odds])=>({
              key:name,goal:suggestionGoal,name,kind,odds,start:now-60000,end:now+60000,
              cp:RaidSchedule.catchCP(boss,kind)
            }));}''')
            page.get_by_role('button',name='Hunts',exact=True).tap(timeout=45000)
            box=page.locator('#huntSuggestions')
            expect(box.locator('[data-hunt-catch-cp]')).to_have_count(0)
            box.get_by_role('button',name='Hundo',exact=True).tap(timeout=45000)
            for name,weather,odds in [
                ('Armored Mewtwo','Windy','1 in 216'),
                ('Gengar','Fog or Cloudy','1 in 216'),
                ('Shadow Dialga','Snow or Windy','1 in 1,000')
            ]:
                card=box.locator('article').filter(has=page.get_by_role('heading',name=name,exact=True))
                expect(card.locator('[data-hunt-catch-cp]')).to_contain_text('weather boosted ('+weather+')')
                expect(card).to_contain_text(odds)
            unknown=box.locator('article').filter(has=page.get_by_role('heading',name='Unknown format',exact=True))
            expect(unknown).to_be_visible()
            expect(unknown.locator('[data-hunt-catch-cp]')).to_have_count(0)
            assert page.evaluate('()=>[data.hunts.length,data.pokemon.length,stageRevision]')==before
            assert all(method in ('GET','HEAD') for method in requests),requests
            print(f'PASS {engine.name} {identity}: exact hundo weather and unchanged odds, no account writes.',flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
