"""Read-only encounter planning benchmark for reviewed rates in both accounts."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9181')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,
 'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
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
     if r.request.method not in ('GET','HEAD'):
      writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    c.route('**/*',route)
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T21:32:00+10:00'))
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.get_by_role('button',name='Raids',exact=True).tap()
    look=p.locator('#raidLookahead')
    for goal,n,expected_region in [('Shiny','14','Shiny'),('Hundo','150','natural hundo'),('Shundo','2,995','Shundo')]:
     look.get_by_role('button',name=goal,exact=True).tap()
     card=look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name='Landorus (Therian)',exact=True))
     expect(card).to_have_count(1)
     detail=card.locator('details.raid-lookahead-source')
     if detail.get_attribute('open') is None:detail.locator('summary').tap()
     budget=card.get_by_role('region',name=expected_region+' encounter projection')
     expect(budget.locator('[data-encounter-median]')).to_have_text('At least 50% chance: '+n+' encounters')
     expect(budget).to_contain_text('not passes spent')
     expect(budget).to_contain_text('No guarantee')
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    look.get_by_role('button',name='Max Particles',exact=True).tap()
    expect(look.locator('[data-encounter-median]')).to_have_count(0)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
    assert not writes
    print(f'PASS {engine} {identity}: reviewed Shiny/Hundo/Shundo even-chance benchmark, unreviewed Max hidden, read-only and no horizontal overflow.',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
