"""Exact Origin Adventure Effect move display, search, and stale-cache rating."""
import os,subprocess,time,re
from datetime import datetime
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9251');origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(200):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('fixture unavailable')
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium');binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  browser=getattr(pw,engine).launch(executable_path=binary)
  for identity in ('A','B'):
   with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as c:
    c.add_cookies([{'name':'fixture','value':identity,'url':origin}]);writes=[]
    def route(r):
     if r.request.method not in ('GET','HEAD'):writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    c.route('**/*',route);c.add_init_script("localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app','2027-01-02')")
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-02T18:50:00+10:00'));assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='Pokémon',exact=True).tap()
    p.evaluate("""async()=>{const dex=await GoPokedex.load();collectionSearchReference=dex;const rows=[['Dialga',483,'Roar Of Time'],['Palkia',484,'Spacial Rend']];speciesDB={records:rows.flatMap(([name])=>['Origin Forme','Normal'].map(form=>({name,form,fast:['Dragon Breath'],charged:['Draco Meteor'],eliteFast:[],eliteCharged:[]})))};typeDB={records:rows.flatMap(([name,n])=>['Origin Forme','Normal'].map(form=>({name,form,types:dex.species.find(p=>p.n===n).forms[0].t})))};moveStatsDB={fast:{},charged:{}};for(const [key,v] of Object.entries(dex.moves)){const [slot,...parts]=key.split(':');if(!v.r||['charged:Roar Of Time','charged:Spacial Rend'].includes(key))continue;moveStatsDB[slot][parts.join(':').toLowerCase()]={type:v.t,power:v.r[0],energy:v.r[1],duration:v.r[2]}}data.pokemon=rows.flatMap(([name,n,charged])=>[{id:'origin-'+n,name,dexNumber:n,form:'Origin',cp:2300,fast:'Dragon Breath',charged},{id:'ordinary-'+n,name,dexNumber:n,form:'Normal',flags:'Shadow',cp:2200,fast:'Dragon Breath',charged}]);filterPokemon(collectionQuery)}""")
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    search=p.get_by_role('searchbox',name='Search collection');search.fill('@special');expect(p.locator('#pokeList .poke-tile')).to_have_count(2);expect(p.locator('[data-tile-id="origin-483"]')).to_be_visible();expect(p.locator('[data-tile-id="origin-484"]')).to_be_visible();search.fill('!@special');expect(p.locator('#pokeList .poke-tile')).to_have_count(0)
    for n,move in [(483,'Roar Of Time'),(484,'Spacial Rend')]:
     p.evaluate('id=>editPokemon(id)','origin-'+str(n));panel=p.get_by_role('region',name='Raid moveset rating');expect(panel.get_by_role('status')).to_have_text(re.compile(r'\d+(\.\d+)?% · Dragon Breath \+ '+re.escape(move)+r' · Adventure Effect signature'));expect(panel.locator('#raidRating-charged')).to_have_value(move);expect(panel).to_contain_text('100% benchmark: Dragon Breath + Draco Meteor.');p.locator('#modal').get_by_role('button',name='Cancel',exact=True).click()
    # Reference check reads both populated Charged slots, never saves or
    # implies ordinary acquisition of an Adventure Effect signature move.
    p.evaluate("""()=>{for(const row of data.pokemon){row.charged2=row.charged;row.charged='Draco Meteor'}data.pokemon.push({id:'unknown-form',name:'Palkia',dexNumber:484,form:'Unconfirmed',fast:'Dragon Breath',charged:'Draco Meteor',charged2:'Spacial Rend'},{id:'empty-second',name:'Palkia',dexNumber:484,form:'Origin',fast:'Dragon Breath',charged:'Draco Meteor',charged2:''})}""")
    read_only_before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    for record,move,outcome in [('origin-483','Roar Of Time','Adventure Effect signature'),('origin-484','Spacial Rend','Adventure Effect signature'),('ordinary-484','Spacial Rend','Not listed for this form'),('unknown-form','Spacial Rend','Form not confirmed'),('empty-second','','')]:
     p.evaluate('id=>editPokemon(id)',record)
     p.locator('#modal').get_by_role('button',name='View available moves',exact=True).tap()
     modal=p.locator('#modal');expect(modal.get_by_role('heading',name=re.compile('Moveset check'))).to_be_visible()
     line=modal.locator('p').filter(has_text='Recorded Second Charged Attack:')
     if move:
      expect(line).to_contain_text(move);expect(line).to_contain_text(outcome)
     else:expect(line).to_have_count(0)
     expect(modal.get_by_role('button',name='Save',exact=True)).to_have_count(0)
     expect(modal).to_contain_text('Reference only. No saved moves will be changed.')
     modal.get_by_role('button',name='Close',exact=True).tap()
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==read_only_before;assert not writes
    p.evaluate("""()=>{data.pokemon=data.pokemon.filter(row=>!['unknown-form','empty-second'].includes(row.id));for(const row of data.pokemon){row.charged=row.charged2;delete row.charged2}}""")
    p.locator('#pokemonOpenDex').dispatch_event('click');dexsearch=p.get_by_role('searchbox');expect(dexsearch).to_be_visible()
    for name,move in [('Dialga','Roar Of Time'),('Palkia','Spacial Rend')]:
     dexsearch.fill('Origin '+name);p.locator('.dex-result').first.click();detail=p.locator('.dex-detail');expect(detail.get_by_role('heading',name='Signature move')).to_be_visible();expect(detail.locator('.dex-move').filter(has_text=move)).to_have_count(1);expect(detail).to_contain_text('Elite TM access was limited to an announced July 2026 event');expect(detail.get_by_role('link',name='Official Adventure Effect details')).to_be_visible();p.get_by_role('combobox',name='Pokémon form').select_option('normal');expect(detail.get_by_role('heading',name='Signature move')).to_have_count(0);expect(detail.locator('.dex-move').filter(has_text=move)).to_have_count(0);p.get_by_role('button',name='Back to results',exact=False).click()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before;assert not writes
    print(f'PASS {engine} {identity}: exact Origin signature rating, special move search, Dex note, no ordinary leakage or writes',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
