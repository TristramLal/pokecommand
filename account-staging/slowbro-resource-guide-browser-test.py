"""Read-only guide cross-reference in both sample signed-in app variants."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import expect,sync_playwright
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9123');origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(200):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('fixture unavailable')
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium');binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  b=getattr(pw,engine).launch(executable_path=binary)
  for who in ('A','B'):
   with b.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as c:
    c.add_cookies([{'name':'fixture','value':who,'url':origin}]);writes=[]
    def route(r):
     if r.request.method not in ('GET','HEAD'):
      writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    c.route('**/*',route)
    for day,title,guide_name,words in [
     ('2027-01-11','Dynamax Slowpoke during Max Monday','Max Monday guide',['standard Dynamax Slowpoke','Slowbro rather than Slowking','19–25 Jan','free Field Research','task amounts are unannounced','cannot Dynamax while Mega Evolved']),
     ('2027-01-19','Gone Fishing','Raid, Rainy Lure and GO Pass guide',['standard Dynamax Slowpoke','Slowbro (not Slowking)','free research','regular Slowpoke cannot replace the Dynamax catch','cannot Dynamax while Mega Evolved'])]:
     p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat(day+'T14:15:00+10:00'));p.bring_to_front()
     assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
     before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
     p.get_by_role('button',name='News',exact=True).tap()
     card=p.locator('#view article.event-tile').filter(has=p.get_by_role('heading',name=title,exact=True))
     expect(card).to_have_count(1)
     guide=card.locator('details.event-companion').filter(has=p.get_by_text(guide_name,exact=True))
     expect(guide).not_to_have_attribute('open','');guide.locator('summary').tap()
     for word in words:expect(guide).to_contain_text(word)
     if 'Max Monday' in title:
      expect(guide.get_by_role('link',name='Gone Fishing Field Research')).to_have_attribute('href','https://pokemongo.com/news/gone-fishing-2027')
      expect(guide.get_by_role('link',name='Official Max and Mega rules')).to_have_attribute('href','https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1211-what-are-max-pokemon/')
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
     assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
     assert not writes
     p.close()
    print(f'PASS: {who} two-mode Slowbro preparation in both expanded guides; no overflow or writes.',flush=True)
  b.close()
finally:server.terminate();server.wait(timeout=10)
