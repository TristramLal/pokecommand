"""Synthetic decoder-gap UI contract; no live collection or diagnostic writes."""
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9156')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_BROWSER_FIXTURE_PORT':port,
 'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
 for _ in range(200):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('fixture unavailable')
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium')
  binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  browser=getattr(pw,engine).launch(executable_path=binary)
  for identity,failures,recognise,stop in (
   ('A',[4,12],True,False),('B',[26,27,28,29,30],True,False),
   ('A',[4,12],False,False),('B',list(range(10,18)),True,True),
   ('A',[],True,False)):
   with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as context:
    context.add_cookies([{'name':'fixture','value':identity,'url':origin}])
    requests=[]
    def route(r):
     if r.request.method not in ('GET','HEAD'):
      requests.append(r.request.method);return r.abort()
     return r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort()
    context.route('**/*',route)
    page=context.new_page()
    assert page.goto(origin+'/?collection=1').status==200
    page.locator('html[data-stage-open]').wait_for(state='attached')
    before=page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    result=page.evaluate('''async ({failures,recognise})=>{
      bulkGuide();bulkState.file=new File(['synthetic'],'sample.mp4',{type:'video/mp4'});
      bulkLoadOCR=async()=>{};bulkAccountOcrReady=async()=>{};bulkEnsureReferences=async()=>{};bulkAutoReport=async()=>{};
      bulkVideoReady=async video=>Object.defineProperties(video,{
        duration:{value:3},videoWidth:{value:240},videoHeight:{value:520}});
      let tries=0,decoded=0;const pixels=new Uint8ClampedArray(32*56*4);
      bulkSampleVideoFrame=async()=>{tries++;if(failures.includes(tries))throw Error('Synthetic decoder seek failure');decoded++;return pixels};
      BulkVideoAppraisalScanner.scan=()=>({atk:15,def:8,hp:4});
      bulkOCRRegions=async()=>[{text:recognise?'Eevee':'Unknown fixture'}];
      bulkResolveFields=async()=>recognise?{name:'Eevee',cp:'452',maxHP:'82',validation:'OCR supported'}:{name:''};
      await bulkAnalyse();
      return {tries,decoded,status:document.getElementById('bulkVideoStatus').textContent,
       rows:bulkState.rows.map(x=>({name:x.name,include:x.include,ivs:[x.atk,x.def,x.hp]})),
       summary:bulkState.logs.find(e=>e.stage==='scan-summary')||null,
       finish:bulkState.logs.find(e=>e.stage==='scan-finished')||null,
       errors:bulkState.logs.filter(e=>e.stage==='video-frame-error').length,
       stop:bulkState.logs.find(e=>e.stage==='scan-error')||null};
    }''', {'failures':failures,'recognise':recognise})
    assert result['errors']==len(failures),result
    assert result['rows']==([{'name':'Eevee','include':False,'ivs':[15,8,4]}] if recognise else []),result
    if stop:
     assert result['tries']==17 and result['decoded']==9, result
     assert 'eight consecutive frames' in result['status'] and 'no Pokémon were imported' in result['status'], result
     assert not result['summary'] and not result['finish'] and result['stop'],result
    else:
     assert result['tries']==30 and result['decoded']==30-len(failures),result
     assert result['summary']['samples']==result['finish']['frames']==30,result
     for log in (result['summary'],result['finish']):
      assert log['decodedFrames']==30-len(failures) and log['skippedFrames']==len(failures),result
     if failures:
      assert f'Video decoding missed {len(failures)} of 30 sampled frames' in result['status'],result
      assert 'Results may be incomplete' in result['status'],result
     else:
      assert 'missed' not in result['status'] and 'incomplete' not in result['status'],result
     if not recognise:
      assert 'No Pokémon were recognised or imported' in result['status'],result
    assert page.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
    assert not requests
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(f'PASS {engine} {identity}: {result["decoded"]}/{result["tries"]} decoded; {len(failures)} misses; stop={stop}, rows={len(result["rows"])}; no writes.',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
