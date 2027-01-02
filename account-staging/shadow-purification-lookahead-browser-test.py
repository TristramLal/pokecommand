"""Separate optional purification estimate on the two reviewed Shadow raid rows."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9242');origin='http://127.0.0.1:'+port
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
    c.route('**/*',lambda r:(writes.append(r.request.method),r.abort()) if r.request.method not in ('GET','HEAD') else r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
    c.add_init_script("localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app','2027-01-02')")
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-02T18:00:00+10:00'));assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])');p.get_by_role('button',name='Raids',exact=True).tap();look=p.locator('#raidLookahead');look.get_by_role('button',name='Hundo',exact=True).tap()
    for name in ('Shadow Dialga','Shadow Palkia'):
     card=look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name=name,exact=True));expect(card).to_have_count(1)
     note=card.get_by_role('region',name='Purification possibility');expect(note).to_be_hidden();card.locator('details.raid-lookahead-source summary').tap()
     expect(note).to_be_visible();expect(note).to_contain_text('2.7% (27 in 1,000)');expect(note).to_contain_text('All three IVs must be at least 13');expect(note).to_contain_text('not a natural Shadow hundo');expect(card.get_by_role('region',name='natural hundo encounter projection')).to_contain_text('1 in 1,000');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    expect(look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name='Landorus (Therian)',exact=True)).get_by_role('region',name='Purification possibility')).to_have_count(0)
    for goal in ('Shiny','Shundo'):
     look.get_by_role('button',name=goal,exact=True).tap();expect(look.get_by_role('region',name='Purification possibility',include_hidden=True)).to_have_count(0)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before;assert not writes
    print(f'PASS {engine} {identity}: distinct purification odds on only reviewed Shadows, natural odds unchanged, no writes or overflow',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
