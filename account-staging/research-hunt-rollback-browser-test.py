"""Paired synthetic upgrade/rollback: original catch metadata survives an older-app edit."""
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from urllib.error import HTTPError
import json,os,re,subprocess,time
from playwright.sync_api import expect,sync_playwright
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9122');origin='http://127.0.0.1:'+port
candidate=os.environ['PC_EXPECT_CANDIDATE_BUILD'];rollback=os.environ['PC_EXPECT_ROLLBACK_BUILD']
assert candidate!=rollback
entry=str(Path(os.environ['PC_PAIRED_ROLLBACK_ENTRY']).resolve(strict=True))
with TemporaryDirectory() as td:
 flag=Path(td)/'rollback'
 server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port,'PC_PAIRED_ROLLBACK_ENTRY':entry,'PC_PAIRED_ROLLBACK_FLAG':str(flag)})
 try:
  for _ in range(200):
   try:urlopen(origin+'/',timeout=.4)
   except HTTPError as e:assert e.code==403;break
   except OSError:time.sleep(.1)
  else:raise AssertionError('fixture unavailable')
  with sync_playwright() as pw:
   engine=os.getenv('PC_TEST_ENGINE','chromium');binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
   browser=getattr(pw,engine).launch(executable_path=binary)
   def device(who):
    ctx=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
    ctx.add_cookies([{'name':'fixture','value':who,'url':origin}])
    ctx.add_init_script("localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app','2027-01-02')")
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
    page=ctx.new_page();page.clock.set_fixed_time(datetime.fromisoformat('2027-01-02T14:15:00+10:00'))
    return ctx,page
   def open_app(ctx,p,build):
    p.bring_to_front();assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    assert ctx.request.get(origin+'/account-app-build').json()['build']==build
    expect(p.locator('meta[name=pc-account-build-id]')).to_have_attribute('content',build)
   def state(c):
    response=c.request.get(origin+'/?collection=1');assert response.status==200
    m=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',response.text(),re.S);assert m
    b=json.loads(m.group(1));return {'revision':b['revision'],'snapshot':b['snapshot']}
   def wait_save(p,revision):
    p.wait_for_function('(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving',arg=revision,timeout=30000)
   a,ap=device('A');b,bp=device('B')
   for ctx,p in ((a,ap),(b,bp)):
    open_app(ctx,p,candidate);p.get_by_role('button',name='Hunts',exact=True).tap()
    suggestions=p.locator('#huntSuggestions');suggestions.get_by_role('button',name='Hundo',exact=True).tap();suggestions.get_by_role('button',name='Running now',exact=True).tap()
    suggestions.get_by_role('button',name='Start Treecko Hundo hunt from Field Research',exact=True).tap()
    wait_save(p,1);assert state(ctx)['snapshot']['collection']['hunts'][0]['originalSuggestion']['cp']=={'normal':451,'level':15}
   originals={ctx:state(ctx) for ctx in (a,b)}
   flag.touch()
   for ctx,p in ((a,ap),(b,bp)):
    open_app(ctx,p,rollback);p.get_by_role('button',name='Hunts',exact=True).tap()
    expect(p.locator('#activeHuntRows').get_by_role('heading',name='Treecko',exact=True)).to_be_visible()
    assert state(ctx)==originals[ctx]
   ap.bring_to_front()
   ap.locator('#activeHuntRows').get_by_role('button',name='+1 Normal',exact=True).tap()
   wait_save(ap,2)
   edited=state(a)
   assert edited['snapshot']['collection']['hunts'][0]['originalSuggestion']==originals[a]['snapshot']['collection']['hunts'][0]['originalSuggestion']
   assert edited['snapshot']['collection']['hunts'][0]['normal']==1
   assert state(b)==originals[b]
   flag.unlink()
   for ctx,p,stored in ((a,ap,edited),(b,bp,originals[b])):
    open_app(ctx,p,candidate);p.get_by_role('button',name='Hunts',exact=True).tap()
    original=p.locator('.hunt-original').filter(has_text='Treecko');original.locator('summary').tap()
    expect(original.locator('[data-original-hunt-cp]')).to_contain_text('451 · Level 15 research catch')
    assert state(ctx)==stored
    expect(p.locator('#stage-panel')).to_be_hidden()
   browser.close()
  print('PASS: candidate research hunt survives rollback edit, account B unchanged, re-upgrade restores original CP.',flush=True)
 finally:server.terminate();server.wait(timeout=10)
