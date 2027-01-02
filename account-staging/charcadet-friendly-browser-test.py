"""Local signed-in account fixture only; no private collections or external writes."""
import os,subprocess,time
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9112')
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
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-15T11:00:00+10:00'))
    assert p.goto(origin+'/?collection=1').status==200
    p.locator('html[data-stage-open]').wait_for(state='attached')
    snapshot=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.get_by_role('button',name='News',exact=True).tap()
    card=p.locator('#view article.event-tile').filter(has=p.get_by_text('Charcadet Community Day',exact=True))
    expect(card).to_have_count(1)
    guide=card.locator('details').filter(has=p.get_by_text('Charcadet catch and evolution guide',exact=True))
    expect(guide).not_to_have_attribute('open','')
    guide.locator('summary').tap()
    expect(guide).to_contain_text('psychic&cp-500 for Armarouge')
    expect(guide).to_contain_text('ghost&cp-500 for Ceruledge')
    expect(guide).to_contain_text('friendly-battle credit during this event is not confirmed')
    expect(guide).to_contain_text('usual 1 in 216 per encounter')
    expect(guide).to_contain_text('1 in 216 per actual research encounter assuming equally likely IVs, not per task')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.clock.set_fixed_time(datetime.fromisoformat('2027-01-16T17:30:00+10:00'))
    p.reload(wait_until='domcontentloaded');p.locator('html[data-stage-open]').wait_for(state='attached')
    if p.locator('#weekendEventPopup').is_visible():p.get_by_role('button',name='Hide pop-ups for today').tap()
    p.get_by_role('button',name='News',exact=True).tap()
    expect(p.get_by_text('Trying a friendly battle?',exact=False)).to_be_visible()
    expect(p.get_by_text('event-specific credit is unconfirmed',exact=False)).to_be_visible()
    late=p.locator('#view article.event-tile').filter(has=p.get_by_text('Charcadet Community Day',exact=False)).filter(has_text='Trying a friendly battle?')
    expect(late).to_have_count(1)
    expect(late).not_to_contain_text('1 in 216')
    p.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T11:00:00+10:00'))
    p.reload(wait_until='domcontentloaded');p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='News',exact=True).tap()
    tree=p.locator('#view article.event-tile').filter(has=p.get_by_text('Treecko Community Day Classic',exact=True))
    tg=tree.locator('details').filter(has=p.get_by_text('Treecko catch guide',exact=True))
    tg.locator('summary').tap()
    expect(tg).to_contain_text('451 CP (Lv 15); usual 1 in 216 per actual research encounter')
    expect(tg).to_contain_text('not per task')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not writes
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==snapshot
    print('PASS: signed-in',account,'compact pre-event guide and after-hours tip, no overflow, data writes or collection change.',flush=True)
  b.close()
finally:server.terminate();server.wait(timeout=10)
