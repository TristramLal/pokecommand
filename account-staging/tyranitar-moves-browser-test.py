"""Verify a stale Tyranitar reference cannot hide its real fast attack."""
import os, re, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect
port=os.getenv('PC_BROWSER_FIXTURE_PORT','8922')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1'})
try:
    for _ in range(100):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as e:
            assert e.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('Fixture did not start')
    with sync_playwright() as pw:
        engine=pw.webkit if os.getenv('PC_CARD_WEBKIT') else pw.chromium
        browser=engine.launch(executable_path=os.getenv('PC_BROWSER_BINARY'))
        for identity in ('A','B'):
            ctx=browser.new_context(viewport={'width':320,'height':790},is_mobile=True,has_touch=True)
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
            ctx.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            page=ctx.new_page()
            page.goto(origin+'/?collection=1')
            page.locator('html[data-stage-open]').wait_for(state='attached')
            account=ctx.request.get(origin+'/session').json()['account']
            headers={'x-stage-account':account}
            saved=ctx.request.get(origin+'/saved-revision',headers=headers).json()
            await_ref="""async identity=>{
                const dex=await GoPokedex.load();
                const ref=dex.species.find(p=>p.n===248),form=identity==='A'?'Normal':'Mega';
                const stale={name:'Tyranitar',form,fast:['Bite','Iron Tail'],charged:['Fire Blast','Crunch','Stone Edge','Brutal Swing'],eliteFast:['Smack Down'],eliteCharged:[]};
                speciesDB={records:[stale]};typeDB={records:[{name:'Tyranitar',form,types:['Rock','Dark']}]};
                moveStatsDB={fast:{},charged:{}};
                for(const [k,v] of Object.entries(dex.moves)){
                    const [slot,...parts]=k.split(':');if(!v.r)continue;
                    moveStatsDB[slot]??={};moveStatsDB[slot][parts.join(':').toLowerCase()]={type:v.t,power:v.r[0],energy:v.r[1],duration:v.r[2]};
                }
                data.pokemon=[{id:'synthetic-tyranitar',name:'Tyranitar',form,cp:3000,fast:'Dragon Breath',charged:'Brutal Swing',flags:identity==='A'?'Shadow':''}];
                editPokemon('synthetic-tyranitar');
            }"""
            page.evaluate(await_ref,identity)
            panel=page.get_by_role('region',name='Raid moveset rating')
            status=panel.get_by_role('status')
            expect(status).to_have_text(re.compile(r'^\d+(\.\d+)?% · Dragon Breath \+ Brutal Swing$'))
            fast=panel.locator('#raidRating-fast')
            expect(fast).to_have_value('Dragon Breath')
            expect(fast.locator('option[value="Dragon Breath"]')).to_have_text('Dragon Breath')
            expect(fast.locator('option[value="Smack Down"]')).to_contain_text('Elite')
            fast.select_option('Bite')
            expect(status).to_contain_text('Bite + Brutal Swing')
            fast.select_option('Dragon Breath')
            expect(status).to_contain_text('Dragon Breath + Brutal Swing')
            page.locator('#modal').get_by_role('button',name='Cancel',exact=True).click()
            assert page.evaluate("data.pokemon[0].fast")=='Dragon Breath'
            assert ctx.request.get(origin+'/saved-revision',headers=headers).json()==saved
            ctx.close()
        browser.close()
    print('Tyranitar stale-reference fix works for both standard/Shadow and Mega in mobile UI; no account changes.')
finally:
    server.terminate()
    server.wait(timeout=12)
