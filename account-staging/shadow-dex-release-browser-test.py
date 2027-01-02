"""Exact officially released Shadow catalogue entries and read-only account badges."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9249');origin='http://127.0.0.1:'+port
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
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-02T18:40:00+10:00'));assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    p.evaluate("""who=>{data.pokemon=who==='A'?[{id:'a',name:'Dialga',form:'normal',flags:'Shadow'},{id:'a2',name:'Palkia',form:'normal',flags:'Purified'}]:[{id:'b',name:'Dialga (Origin)',flags:'Shiny'},{id:'b2',name:'Palkia',form:'normal',flags:'Shadow'}]}""",identity)
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    p.locator('[data-tab="Pokémon"]').dispatch_event('click');p.locator('#pokemonOpenDex').dispatch_event('click');search=p.get_by_role('searchbox');expect(search).to_be_visible()
    for q,badge,slug in [('Shadow Dialga',identity=='A','crown-clash-tgr-2025'),('Shadow Palkia',identity=='B','fashion-week-taken-over-by-TGR'),('Purified Palkia',identity=='A','fashion-week-taken-over-by-TGR'),('Shadow Onix',False,'greedy-gluttons')]:
     search.fill(q);row=p.locator('.dex-result');expect(row).to_have_count(1);expect(row).to_contain_text(q.split()[0]+' Standard');expect(row.locator('.dex-collected')).to_have_count(int(badge));row.click();detail=p.locator('.dex-detail');expect(detail).to_contain_text('This exact form has been released as Shadow');expect(detail).to_contain_text('does not confirm a current encounter or Shiny Shadow availability');expect(detail.locator('a[href$="'+slug+'"]')).to_be_visible();expect(detail.locator('.dex-collected')).to_have_count(int(badge));assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');p.get_by_role('button',name='Back to results',exact=False).click()
    for q in ('Shadow Origin Dialga','Purified Origin Palkia'):
     search.fill(q);expect(p.locator('.dex-result')).to_have_count(0)
    search.fill('Origin Palkia');expect(p.locator('.dex-result')).to_have_count(1)
    for q in ('Shadow Natu','Shadow Oshawott','Shadow Tyrunt','Purified Bunnelby'):
     search.fill(q);expect(p.locator('.dex-result')).to_have_count(1)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before;assert not writes
    print(f'PASS {engine} {identity}: official Shadow/Purified form cards, source links, exact variant ownership and no writes',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
