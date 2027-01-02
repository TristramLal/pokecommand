"""Synthetic two-account signed-in News: post-claim item expiry is not gameplay."""
from datetime import datetime
import os, subprocess, time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect
port=os.getenv('PC_BROWSER_FIXTURE_PORT','9225')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
def set_time(page, stamp):
 page.clock.set_fixed_time(datetime.fromisoformat(stamp+'+10:00'))
 page.evaluate('renderLiveEvents()')
try:
 for _ in range(200):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('fixture not ready')
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium')
  binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  browser=getattr(pw,engine).launch(executable_path=binary)
  for who in ('A','B'):
   with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as c:
    c.add_cookies([{'name':'fixture','value':who,'url':origin}]);c.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-07T09:59:59+10:00'))
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    writes=[];p.on('request',lambda r:writes.append(r.method) if r.method not in ('GET','HEAD') else None)
    p.get_by_role('button',name='News',exact=True).tap()
    root=p.locator('#liveEvents')
    timing=p.get_by_role('combobox',name='Event timing')
    search=p.get_by_role('searchbox',name='Search events or Pokémon')
    for title,old,claim,close in (
      ('Timed Incubator · December GO Pass','GO Pass: December','2027-01-07T10:00:00','2027-01-12T10:00:00'),
      ('Lucky Trinket · January GO Pass','GO Pass: January','2027-02-04T10:00:00','2027-02-07T23:59:00')):
     from datetime import timedelta
     previous=(datetime.fromisoformat(claim)-timedelta(seconds=1)).isoformat()
     set_time(p,previous)
     card=root.locator('article').filter(has=p.get_by_role('heading',name=title,exact=True))
     expect(card).to_have_count(0)
     old_card=root.locator('article').filter(has=p.get_by_role('heading',name=old,exact=True))
     expect(old_card).to_be_visible();expect(old_card.get_by_text('Claim rewards before',exact=False)).to_be_visible()
     set_time(p,claim)
     expect(old_card).to_have_count(0);expect(card).to_be_visible()
     expect(root.get_by_role('heading',name='Use before expiry',exact=False)).to_be_visible()
     expect(card.get_by_text('Item expiry',exact=True)).to_be_visible()
     expect(card.get_by_text('Use before',exact=False)).to_be_visible()
     expect(card.get_by_text('Only if you already claimed',exact=False)).to_be_visible()
     expect(card.locator('[data-event-calendar],[data-event-plan-key],[data-event-countdown-start]')).to_have_count(0)
     assert card.locator('[data-pc-infographic]').first.get_attribute('data-pc-infographic').find('Use before')!=-1
     search.fill(title.split(' · ')[0]);expect(card).to_be_visible()
     timing.select_option('ending');expect(card).to_have_count(0)
     set_time(p,(datetime.fromisoformat(close)-timedelta(hours=23)).isoformat());expect(card).to_be_visible()
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
     p.get_by_role('button',name='Today',exact=True).tap()
     expect(p.get_by_role('heading',name=title,exact=True)).to_have_count(0)
     p.get_by_role('button',name='News',exact=True).tap()
     expect(card).to_be_visible()
     set_time(p,close);expect(card).to_have_count(0)
     search.fill('');timing.select_option('all')
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
    assert not writes
    print(f'PASS {engine} {who}: separate item expiry timing, search, ending filter, no gameplay actions or account writes',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
