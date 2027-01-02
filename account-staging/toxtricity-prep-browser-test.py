"""Unconfirmed Toxtricity guide keeps prep optional and linked to correct evidence."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9210');origin='http://127.0.0.1:'+port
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
  for who in ('A','B'):
   with browser.new_context(viewport={'width':320,'height':800},timezone_id='Australia/Brisbane',is_mobile=True,has_touch=True) as c:
    c.add_cookies([{'name':'fixture','value':who,'url':origin}]);writes=[]
    c.add_init_script("localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app','2027-01-17')")
    def route(r):
     if r.request.method not in ('GET','HEAD'):
      writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    c.route('**/*',route)
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-17T14:00:00+10:00'))
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.get_by_role('button',name='Raids',exact=True).tap()
    p.evaluate("""()=>{
      raidScheduleCache={checked:Date.now(),rows:RaidSchedule.normalize({'Max Battles':[{
       category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day',
       article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',
       start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true}]})};
      raidScheduleBusy=false;raidScheduleError='';renderRaidLookahead();
    }""")
    look=p.locator('#raidLookahead');look.get_by_role('button',name='Hundo',exact=True).tap();look.get_by_role('button',name='Max Particles',exact=True).tap()
    card=look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name='Gigantamax Toxtricity',exact=True))
    expect(card).to_have_count(1);expect(card).to_contain_text('Community-listed timing and tier; awaiting official confirmation')
    detail=card.locator('details.raid-lookahead-source');expect(detail).not_to_have_attribute('open','')
    detail.locator('summary').tap();expect(detail).to_contain_text('Dynamax Excadrill with Mud Shot or Mud-Slap')
    expect(detail).to_contain_text('Ground-type Max Quake')
    expect(detail).to_contain_text('Dynamax Gigalith with Mud-Slap')
    expect(detail).to_contain_text('wait for the official event details before spending heavily')
    expect(detail.get_by_role('link',name='Official Max Move rules')).to_have_attribute('href','https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/')
    expect(detail.get_by_role('link',name='Dynamax Excadrill move reference')).to_have_attribute('href','https://db.pokemongohub.net/pokemon/530-Dynamax')
    expect(detail).to_contain_text('community references report retained Max Move levels')
    expect(detail.get_by_role('link',name='Official Fast TM Max rules')).to_have_attribute('href','https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1213-collecting-max-particles-and-dynamaxing-or-gigantamaxing-pokemon/')
    copy=detail.get_by_role('button',name='Copy Ground Max GO search');expect(copy).to_be_visible()
    p.evaluate("""()=>{window.copiedGroundSearch='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedGroundSearch=text;}}})}""")
    copy.tap();expect(detail.locator('[data-ground-search-status]')).to_have_text('Copied. Paste into Pokémon GO.')
    assert p.evaluate('window.copiedGroundSearch')=='dynamax&!gigantamax&@1ground'
    p.evaluate("""()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Fixture denied');}}})""")
    copy.tap();expect(detail.locator('[data-ground-search-fallback]')).to_be_visible()
    expect(detail.locator('[data-ground-search-fallback] textarea')).to_have_value('dynamax&!gigantamax&@1ground')
    expect(card.locator('[data-event-calendar]')).to_have_count(0)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
    assert not writes;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(f'PASS {engine} {who}: optional Ground prep, unconfirmed event, no calendar or writes.',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
