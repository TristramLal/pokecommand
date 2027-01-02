"""Official overlapping shiny boost outranks a generic unboosted feed hint."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9247');origin='http://127.0.0.1:'+port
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
    c.route('**/*',route);p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-07T18:30:00+10:00'));assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='News',exact=True).tap();p.evaluate('()=>{eventFeed=null;eventFeedError="Offline";renderLiveEvents()}')
    card=p.locator('#liveEvents article').filter(has=p.get_by_role('heading',name='Machop Spotlight Hour',exact=True));expect(card).to_have_count(1);expect(card).to_contain_text('increased Shiny Machop chance, exact rate unannounced');expect(card).to_contain_text('2× Transfer Candy')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.get_by_role('button',name='Hunts',exact=True).tap();p.evaluate("""()=>{eventFeed={checked:Date.now(),huntRaidRows:[],events:[{category:'Spotlight Hour',start:Date.parse('2027-01-07T18:00:00+10:00'),end:Date.parse('2027-01-07T19:00:00+10:00'),url:'https://leekduck.com/events/pokemonspotlighthour20270107/',wild:[{name:'Machop',shiny:true},{name:'Scraggy',shiny:true},{name:'Shroomish',shiny:true}],shinyBoostHint:false}]};paintHuntSuggestions()}""")
    root=p.locator('#huntSuggestions');root.get_by_role('button',name='Running now').tap();expect(root.locator('[data-hunt-boost-notice]')).to_be_visible();expect(root.locator('[data-hunt-boost-notice]')).to_contain_text('not ranked here');expect(root.get_by_role('button',name='Start Machop Shiny hunt')).to_have_count(0);expect(root.get_by_role('button',name='Start Scraggy Shiny hunt')).to_have_count(0);expect(root.get_by_role('button',name='Start Shroomish Shiny hunt')).to_be_visible()
    root.get_by_role('button',name='Hundo',exact=True).tap();expect(root.locator('[data-hunt-boost-notice]')).to_have_count(0);expect(root.get_by_role('button',name='Start Machop Hundo hunt')).to_be_visible()
    root.get_by_role('button',name='Shiny',exact=True).tap();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-07T19:00:00+10:00'));p.evaluate('paintHuntSuggestions()');expect(root.locator('[data-hunt-boost-notice]')).to_have_count(0)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before;assert not writes
    print(f'PASS {engine} {identity}: known overlap removes fabricated shiny rank, exact note, hundo preserved, no writes',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
