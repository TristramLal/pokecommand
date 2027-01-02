"""Signed-in fixture, read-only hunts filter; no real account data or network."""
import os,subprocess,time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
port=os.getenv('PC_BROWSER_FIXTURE_PORT','9113');origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(100):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as error:assert error.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('Fixture not ready')
 with sync_playwright() as pw:
  webkit=os.getenv('PC_CARD_WEBKIT')=='1';engine=pw.webkit if webkit else pw.chromium
  b=engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
  for account in ('A','B'):
   with b.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as c:
    c.add_cookies([{'name':'fixture','value':account,'url':origin}]);writes=[]
    def route(r):
     if r.request.method not in ('GET','HEAD'):writes.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith(origin+'/') else r.abort()
    c.route('**/*',route)
    p=c.new_page();p.clock.set_fixed_time(1798860000000)
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    p.get_by_role('button',name='Hunts',exact=True).tap()
    p.evaluate("""account=>{
     const targets=[['Landorus (Therian)','5★ raid'],['Landorus (Incarnate)','5★ raid'],['Dynamax Beldum','Max Battle'],['Shadow Palkia','Shadow raid'],['Treecko','Community Day Classic · wild']];
     currentHuntSuggestions=(now=Date.now())=>targets.map(([name,kind])=>({key:JSON.stringify([suggestionGoal,name,kind]),name,kind,goal:suggestionGoal,start:now-60000,end:now+600000,rotation:false,odds:'Fixture only',note:'Synthetic targets',source:'',url:''}));
     data.pokemon=account==='A'?[{id:'l1',name:'Landorus',form:'Therian',flags:'Shiny'},{id:'l2',name:'Landorus',form:'Therian',atk:15,def:15,hp:15},{id:'b',name:'Beldum',flags:'Dynamax',atk:15,def:15,hp:15},{id:'p',name:'Palkia',flags:'Shadow',atk:15,def:15,hp:15},{id:'t',name:'Treecko',flags:'Shiny',atk:15,def:15,hp:15}]:[{id:'l',name:'Landorus',form:'Incarnate',flags:'Shiny'},{id:'b',name:'Beldum',atk:15,def:15,hp:15},{id:'p',name:'Palkia',flags:'Purified',atk:15,def:15,hp:15}];
     paintHuntSuggestions();
    }""",account)
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision])')
    root=p.locator('#huntSuggestions');toggle=root.get_by_role('button',name='Not collected',exact=True)
    expect(toggle).to_have_attribute('aria-pressed','false')
    expect(root.locator('[data-start-suggested-hunt]')).to_have_count(5)
    toggle.tap();expect(toggle).to_have_attribute('aria-pressed','true')
    expect(root.locator('[data-start-suggested-hunt]')).to_have_count(3 if account=='A' else 4)
    expect(root.get_by_role('button',name='Start Landorus (Therian) Shiny hunt',exact=True)).to_have_count(0 if account=='A' else 1)
    expect(root.get_by_role('button',name='Start Landorus (Incarnate) Shiny hunt',exact=True)).to_have_count(1 if account=='A' else 0)
    root.get_by_role('button',name='Hundo',exact=True).tap()
    expect(root.locator('[data-start-suggested-hunt]')).to_have_count(1 if account=='A' else 5)
    expect(root.get_by_role('button',name='Start Dynamax Beldum Hundo hunt',exact=True)).to_have_count(0 if account=='A' else 1)
    expect(root.get_by_role('button',name='Start Shadow Palkia Hundo hunt',exact=True)).to_have_count(0 if account=='A' else 1)
    root.get_by_role('button',name='Shundo',exact=True).tap()
    expect(root.get_by_role('button',name='Start Landorus (Therian) Shundo hunt',exact=True)).to_be_visible()
    expect(root.locator('[data-start-suggested-hunt]')).to_have_count(4 if account=='A' else 5)
    toggle.tap();expect(root.locator('[data-start-suggested-hunt]')).to_have_count(5)
    if account=='A':
     p.evaluate("()=>{const original=currentHuntSuggestions;currentHuntSuggestions=()=>original().filter(o=>o.name==='Treecko');paintHuntSuggestions()}")
     toggle.tap()
     expect(root.locator('[data-start-suggested-hunt]')).to_have_count(0)
     expect(root.get_by_text('All matching targets are already recorded for this goal.',exact=False)).to_be_visible()
     expect(toggle).to_be_focused()
     toggle.tap();expect(root.locator('[data-start-suggested-hunt]')).to_have_count(1)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision])')==before and not writes
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS:',account,'read-only filter, exact form/mode and same-record Shundo, no collection modifications or overflow.',flush=True)
  b.close()
finally:server.terminate();server.wait(timeout=10)
