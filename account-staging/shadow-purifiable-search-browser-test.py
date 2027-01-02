"""Read-only exact candidate search and reviewed raid-to-collection navigation."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9244');origin='http://127.0.0.1:'+port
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
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-02T18:00:00+10:00'));assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='Pokémon',exact=True).tap()
    # Synthetic in-memory fixture, no save invocation. Real account state is untouched.
    p.evaluate("""()=>{const base={name:'Dialga',dexNumber:483,flags:'Shadow',cp:2300,atk:13,def:13,hp:13};data.pokemon=[{...base,id:'valid'},{...base,id:'perfect',atk:15,def:15,hp:15},{...base,id:'low',hp:12},{...base,id:'unknown',hp:''},{...base,id:'conflict',flags:'Shadow;Purified'},{...base,id:'purified',flags:'Purified',atk:15,def:15,hp:15},{...base,id:'palkia',name:'Palkia',dexNumber:484,flags:'Shadow;Shiny'},{...base,id:'normal',flags:''}];filterPokemon(collectionQuery)}""")
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    search=p.get_by_role('searchbox',name='Search collection');search.fill('Dialga');p.locator('#collectionSearchHint summary').tap();p.get_by_role('button',name='Purifiable hundos').tap()
    expect(search).to_have_value('purifiablehundo');expect(p.locator('#collectionSearchReviewStatus')).to_be_visible();expect(p.locator('#pokeList .poke-tile')).to_have_count(3)
    search.fill('purifiablehundo&!4*');expect(p.locator('#pokeList .poke-tile')).to_have_count(2);search.fill('!purifiablehundo');expect(p.locator('#pokeList .poke-tile')).to_have_count(1);expect(p.locator('[data-tile-id="low"]')).to_be_visible()
    search.fill('Palkia');p.get_by_role('button',name='Raids',exact=True).tap();look=p.locator('#raidLookahead');look.get_by_role('button',name='Hundo',exact=True).tap()
    card=look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name='Shadow Dialga',exact=True));card.locator('details.raid-lookahead-source summary').tap();card.get_by_role('button',name='Find in My Pokémon').tap()
    expect(search).to_have_value('483&purifiablehundo');expect(p.locator('#pokeList .poke-tile')).to_have_count(2);expect(p.locator('#collectionSearchReviewStatus')).to_contain_text('not Pokémon GO')
    p.get_by_role('button',name='Restore previous search').tap();expect(search).to_have_value('Palkia');expect(p.locator('#pokeList .poke-tile')).to_have_count(1);expect(p.locator('[data-tile-id="palkia"]')).to_be_visible();expect(p.locator('#stage-panel')).to_be_hidden()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before;assert not writes
    print(f'PASS {engine} {identity}: exact Shadow IV search, mixed goals, app-only caveat, reviewed raid shortcut, undo and no writes',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
