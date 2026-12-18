"""Isolate the actual WebKit OCR startup from routing, video codecs and real accounts."""
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright
import os,re,subprocess,time
origin='http://127.0.0.1:8794'
assert Path(os.environ['PC_OCR_FIXTURE_DIRECTORY']).is_dir()
server=subprocess.Popen(['node',str(Path(__file__).with_name('browser-server.mjs'))],
 env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1'})
try:
 for _ in range(60):
  try: urlopen(origin+'/?collection=1',timeout=.3)
  except HTTPError as e:
   assert e.code==403
   break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('Fixture server did not start')
 with sync_playwright() as pw:
  browser=pw.webkit.launch()
  results={}
  for name,core in [('auto','/account-ocr'),('portable','/account-ocr/tesseract-core-lstm.wasm.js')]:
   with browser.new_context(**pw.devices['iPhone 13'],service_workers='block') as ctx:
    ctx.add_cookies([{'name':'fixture','value':'A','url':origin}])
    ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
    page=ctx.new_page()
    loaded=page.goto(origin+'/?collection=1')
    assert loaded.ok
    assert 'wasm-unsafe-eval' in loaded.headers['content-security-policy']
    results[name]=page.evaluate('''async (core)=>{
      await bulkLoadOCR();
      const opts={corePath:core,workerPath:'/account-ocr/worker.min.js',
        langPath:'/account-ocr',workerBlobURL:false,cacheMethod:'none'};
      let stage='worker startup',worker,timer,closed=false;
      try {
        worker=await new Promise((resolve,reject)=>{
          timer=setTimeout(()=>{closed=true;reject(Error('deadline'))},35000);
          Tesseract.createWorker('eng',1,{...opts,logger:p=>{
            if(['loading tesseract core','initializing tesseract','loading language traineddata','initializing api'].includes(p.status))stage=p.status;
          },errorHandler:e=>reject(Error(String(e?.message||e)))})
          .then(w=>{if(closed)void w.terminate();else resolve(w)},reject);
        });
        stage='recognition';
        const sample=document.createElement('canvas');sample.width=650;sample.height=130;
        const c=sample.getContext('2d');c.fillStyle='white';c.fillRect(0,0,650,130);
        c.fillStyle='black';c.font='bold 60px sans-serif';c.fillText('CP 2451',28,85);
        return {ok:true,text:(await worker.recognize(sample)).data.text};
      }catch(e){return {ok:false,stage,message:String(e.message||e).slice(0,160)}}
      finally{clearTimeout(timer);if(worker)void worker.terminate();}
    }''',core)
    assert page.evaluate('stageRevision')==0
  browser.close()
  print('WebKit OCR modes:',results,flush=True)
  assert results['portable']['ok'] and 'CP2451' in re.sub(r'\s+','',results['portable']['text']),results
finally:server.terminate();server.wait(timeout=5)
