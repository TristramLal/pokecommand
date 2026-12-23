"""Verify recent availability in raid ratings from stale caches, and exact form isolation."""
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
            cases=[
                ('Kyogre','Primal','normal','Waterfall','Avalanche','Waterfall','Surf'),
                ('Lucario','Mega','normal','Counter','Meteor Mash','Counter','Aura Sphere'),
                ('Samurott','Hisuian','hisuian','Waterfall','Sacred Sword','Waterfall','Razor Shell'),
                ('Ludicolo','Normal','normal','Bubble','Weather Ball Water','Bubble','Hydro Pump'),
                ('Bronzong','Normal','normal','Confusion','Weather Ball Water','Confusion','Psychic'),
                ('Lunatone','Normal','normal','Rock Throw','Weather Ball Ice','Rock Throw','Rock Slide'),
                ('Solrock','Normal','normal','Rock Throw','Weather Ball Fire','Rock Throw','Rock Slide'),
                ('Cetitan','Normal','normal','Ice Shard','Super Power','Ice Shard','Avalanche'),
            ]
            for name,form,dex_form,fast,charged,old_fast,old_charged in cases:
                page.evaluate("""async input=>{
                    const [name,form,dexForm,fast,charged,oldFast,oldCharged]=input;
                    const dex=await GoPokedex.load();
                    const p=dex.species.find(p=>p.name===name),entry=p.forms.find(f=>f.id===dexForm);
                    const stale={name,form,fast:[oldFast],charged:[oldCharged],eliteFast:[],eliteCharged:[]};
                    speciesDB={records:[stale]};typeDB={records:[{name,form,types:entry.t}]};
                    moveStatsDB={fast:{},charged:{}};
                    for(const [k,v] of Object.entries(dex.moves)){
                        const [slot,...parts]=k.split(':');if(!v.r)continue;
                        moveStatsDB[slot]??={};moveStatsDB[slot][parts.join(':').toLowerCase()]={type:v.t,power:v.r[0],energy:v.r[1],duration:v.r[2]};
                    }
                    data.pokemon=[{id:'synthetic-current',name,form,cp:2000,fast,charged}];
                    editPokemon('synthetic-current');
                }""",[name,form,dex_form,fast,charged,old_fast,old_charged])
                panel=page.get_by_role('region',name='Raid moveset rating')
                status=panel.get_by_role('status')
                expect(status).to_have_text(re.compile(r'^\d+(\.\d+)?% · '+re.escape(fast+' + '+charged)+r'$'))
                fast_picker=panel.locator('#raidRating-fast')
                expect(fast_picker).to_have_value(fast)
                expect(panel.locator('#raidRating-charged')).to_have_value(charged)
                page.locator('#modal').get_by_role('button',name='Cancel',exact=True).click()
                assert page.evaluate("data.pokemon[0].charged")==charged
            assert ctx.request.get(origin+'/saved-revision',headers=headers).json()==saved
            ctx.close()
        browser.close()
    print('Verified current moves for Kyogre, Mega Lucario, Hisuian Samurott and typed move-name cases in both account fixtures; no account changes.')
finally:
    server.terminate()
    server.wait(timeout=12)
