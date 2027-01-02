"""Local signed-in account fixture only; no private collections or external writes."""
import os,subprocess,time
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9116')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(100):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('server unavailable')
 with sync_playwright() as pw:
  webkit=os.environ.get('PC_CARD_WEBKIT')=='1';engine=pw.webkit if webkit else pw.chromium
  b=engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
  for account in ('A','B'):
   with b.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as c:
    c.add_cookies([{'name':'fixture','value':account,'url':origin}])
    writes=[]
    def route(r):
     if r.request.method not in ('GET','HEAD'):
      writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    c.route('**/*',route)
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-08T11:00:00+10:00'))
    assert p.goto(origin+'/?collection=1').status==200
    p.locator('html[data-stage-open]').wait_for(state='attached')
    snapshot=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.get_by_role('button',name='News',exact=True).tap()
    card=p.locator('#view article.event-tile').filter(has=p.get_by_text('Froslass Super Mega Raid Day',exact=True))
    expect(card).to_have_count(1)
    guide=card.locator('details').filter(has=p.get_by_text('Froslass raid and Mega Energy guide',exact=True))
    expect(guide).not_to_have_attribute('open','')
    guide.locator('summary').tap()
    expect(guide).to_contain_text('Before pressing Ready, check your selected party has a Mega-Evolved Pokémon')
    expect(guide).to_contain_text('can still enter when the lobby timer expires')
    expect(guide).to_contain_text('full lobby may not have enough Mega shield breakers')
    expect(guide.get_by_role('link',name='Official Super Mega Raid help')).to_have_attribute('href','https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1199-how-can-i-join-mega-raid-battles/')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    guide.locator('summary').tap();expect(guide).not_to_have_attribute('open','')
    p.clock.set_fixed_time(datetime.fromisoformat('2027-01-09T14:01:00+10:00'))
    p.reload(wait_until='domcontentloaded');p.locator('html[data-stage-open]').wait_for(state='attached')
    if p.locator('#weekendEventPopup').is_visible():p.get_by_role('button',name='Hide pop-ups for today').tap()
    p.get_by_role('button',name='News',exact=True).tap()
    current=p.locator('#view article.event-tile').filter(has=p.get_by_text('Froslass Super Mega Raid Day',exact=True))
    expect(current).to_have_count(1)
    g=current.locator('details').filter(has=p.get_by_text('Froslass raid and Mega Energy guide',exact=True));g.locator('summary').tap()
    expect(g).to_contain_text('full lobby may not have enough Mega shield breakers')
    p.clock.set_fixed_time(datetime.fromisoformat('2027-01-09T17:01:00+10:00'))
    p.reload(wait_until='domcontentloaded');p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='News',exact=True).tap();expect(p.locator('#view article.event-tile').filter(has=p.get_by_text('Froslass Super Mega Raid Day',exact=True))).to_have_count(0)
    assert not writes
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==snapshot
    print('PASS: signed-in',account,'compact pre-event and in-window guide, correct expiry, no overflow, data writes or collection change.',flush=True)
  b.close()
finally:server.terminate();server.wait(timeout=10)
