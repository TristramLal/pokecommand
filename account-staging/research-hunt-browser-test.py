"""Synthetic signed-in paired browser exercise for Field Research Hundo hunts."""
from datetime import datetime
import json,os,re,subprocess,time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect,sync_playwright
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9121');origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(150):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError("fixture unavailable")
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium');binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  browser=getattr(pw,engine).launch(executable_path=binary)
  def context(who,day):
   c=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
   c.add_cookies([{'name':'fixture','value':who,'url':origin}])
   c.add_init_script("window.localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app',"+json.dumps(day)+")")
   c.route('**/*',lambda route:route.continue_() if route.request.url.startswith((origin+'/','blob:'+origin+'/')) else route.abort())
   return c
  def state(c):
   response=c.request.get(origin+'/?collection=1');assert response.status==200
   m=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',response.text(),re.S);assert m
   b=json.loads(m.group(1));return {'revision':b['revision'],'snapshot':b['snapshot']}
  for who,peer,day,name,cp in [('A','B','2027-01-02','Treecko',451),('B','A','2027-01-05','Clobbopus',487),('A','B','2027-01-16','Charcadet',313)]:
   with context(who,day) as c,context(peer,day) as other:
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat(day+'T14:15:00+10:00'));p.bring_to_front()
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    before,other_before=state(c),state(other)
    p.get_by_role('button',name='Hunts',exact=True).tap()
    box=p.locator('#huntSuggestions');box.get_by_role('button',name='Hundo',exact=True).tap();box.get_by_role('button',name='Running now',exact=True).tap()
    box.locator('#huntSuggestionOrder').select_option('best')
    card=box.locator('article').filter(has=p.get_by_role('heading',name=name,exact=True)).filter(has_text='Field Research')
    expect(card).to_have_count(1)
    expect(card).to_contain_text('1 in 216 if usual research IV floor applies')
    expect(card).to_contain_text(f'Hundo CP: {cp} · Level 15 research catch')
    expect(card).not_to_contain_text('weather boosted')
    card.locator('summary').tap();expect(card).to_contain_text('per actual research encounter, not per task')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert state(c)==before and state(other)==other_before
    card.get_by_role('button',name=f'Start {name} Hundo hunt from Field Research',exact=True).tap()
    expect(p.locator('#activeHuntRows').get_by_role('heading',name=name,exact=True)).to_have_count(1)
    expect(box.locator('article').filter(has=p.get_by_role('heading',name=name,exact=True))).to_have_count(0)
    p.wait_for_function('(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving',arg=before['revision']+1,timeout=30000)
    saved=state(c);assert state(other)==other_before
    hunts=saved['snapshot']['collection']['hunts']
    previous=(before['snapshot'] or {}).get('collection') or {}
    assert len(hunts)==len(previous.get('hunts',[]))+1
    hunt=next(h for h in hunts if h['name']==name);assert hunt['goal']=='hundo' and hunt['originalSuggestion']['kind']=='Field Research'
    assert saved['snapshot']['collection']['pokemon']==previous.get('pokemon',[])
    assert hunt['originalSuggestion']['cp']=={'normal':cp,'level':15}
    # On a fresh device, the original catch reference remains useful even
    # after the event ends. Opening it is read-only.
    with context(who,'2027-01-20') as reopened:
     q=reopened.new_page();q.clock.set_fixed_time(datetime.fromisoformat('2027-01-20T11:00:00+10:00'))
     assert q.goto(origin+'/?collection=1').status==200;q.locator('html[data-stage-open]').wait_for(state='attached')
     q.get_by_role('button',name='Hunts',exact=True).tap()
     original=q.locator('.hunt-original').filter(has_text=name)
     original.locator('summary').tap()
     expect(original).to_contain_text(f'Hundo CP: {cp} · Level 15 research catch')
     expect(original).to_contain_text('This event window has ended. Your hunt is unchanged.')
     query=f"{ {'Treecko':252,'Clobbopus':852,'Charcadet':935}[name]}&4*"
     q.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.testCopied=value}}})")
     copy=original.get_by_role('button',name='Copy GO search',exact=True)
     copy.tap()
     expect(original.locator('[data-hunt-go-copy-status]')).to_contain_text('Copied. Paste into the Pokémon GO search bar.')
     assert q.evaluate('window.testCopied')==query
     q.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})")
     copy.tap()
     text=original.locator('textarea');expect(text).to_be_visible();expect(text).to_have_value(query)
     expect(original.locator('[data-hunt-go-copy-status]')).to_contain_text('Select and copy')
     assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
     assert state(reopened)==saved and state(other)==other_before
    expect(p.locator('#stage-panel')).to_be_hidden()
    print(f'PASS {who}: {name} research CP and conditional odds, duplicate target suppressed, one quiet save, peer unchanged.',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
