"""Local browser OCR with synthetic pixels; no actual trainer, collection, or outside fetch."""
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
import os,time,subprocess,re,base64
origin='http://127.0.0.1:8794'
server=subprocess.Popen(['node',str(Path(__file__).with_name('browser-server.mjs'))],
 env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1'})
try:
 for _ in range(50):
  try:
   with urlopen(origin+'/account-ocr/tesseract.min.js'):raise AssertionError('anonymous fixture admitted')
  except HTTPError as error:
   assert error.code==403
   break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('fixture server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME'))
  with browser.new_context(viewport={'width':390,'height':830},is_mobile=True,has_touch=True) as ctx:
   ctx.add_cookies([{'name':'fixture','value':'A','url':origin}])
   ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   page=ctx.new_page()
   ocr_responses={}
   page.on('response',lambda r:ocr_responses.update({r.url.rsplit('/',1)[-1]:r.status}) if r.url.startswith(origin+'/account-ocr/') else None)
   main=page.goto(origin+'/?collection=1')
   csp=main.headers['content-security-policy']
   assert 'cdn.jsdelivr.net' not in csp and 'projectnaptha' not in csp
   page.wait_for_function("() => typeof bulkRecognize === 'function' && !!document.getElementById('stage-account-toggle')")
   outcome=page.evaluate("""async () => {
    const canvas=document.createElement('canvas');canvas.width=700;canvas.height=140;
    const drawing=canvas.getContext('2d');
    drawing.fillStyle='white';drawing.fillRect(0,0,700,140);
    drawing.fillStyle='black';drawing.font='bold 64px sans-serif';
    drawing.fillText('CP 2451',40,90);
    await bulkLoadOCR();
    const bulk=(await bulkRecognize(canvas,'CP0123456789','7')).data.text;
    const single=(await Tesseract.recognize(canvas,'eng',{
       workerPath:'/account-ocr/worker.min.js',corePath:'/account-ocr',langPath:'/account-ocr',
       workerBlobURL:false,cacheMethod:'none'
    })).data.text;
    return {bulk,single};
   }""")
   assert 'CP2451' in re.sub(r'\s+','',outcome['bulk']),outcome
   assert 'CP2451' in re.sub(r'\s+','',outcome['single']),outcome
   assert all(s==200 for s in ocr_responses.values()) and len(ocr_responses)==4,ocr_responses
   assert 'eng.traineddata.gz' in ocr_responses and 'worker.min.js' in ocr_responses,ocr_responses
   offline_name=page.evaluate('''async ()=>{
    const canvas=document.createElement('canvas');canvas.width=430;canvas.height=930;
    const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,430,930);
    c.fillStyle='black';c.font='bold 30px sans-serif';c.fillText('This Eevee was caught.',34,775);
    baseStatsDB=null;dexMap={};
    const regions=await bulkOCRRegions(canvas);
    return bulkKnownSpecies(regions.map(q=>q.text||'').join(String.fromCharCode(10)));
   }''')
   assert offline_name=='Eevee',offline_name
   page.evaluate('bulkGuide()')
   page.get_by_text('How to record on iPhone',exact=True).click()
   page.get_by_role('button',name='Test text reader',exact=True).click()
   expect(page.locator("#pc-ocr-check-status")).to_contain_text("Text reader passed.")
   assert page.evaluate("bulkState.file===null && bulkState.rows.length===0 && stageRevision===0")


   # Generated 1.2 second VP8 clip (white field), no trainer or device recording.
   sample=base64.b64decode('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAANaEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEkTbuMU6uEHFO7a1OsggNE7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAksAAAAAAABZUrmvJrgEAAAAAAABA14EBc8WIHpaSbWo0cu6cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JGwgZC6ggEAmoECVbCEVbmBARJUw2f7c3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3Nz1mPAi2PFiB6Wkm1qNHLuZ8ihRaOHRU5DT0RFUkSHlExhdmM2MS4xOS4xMDEgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMS4yMDAwMDAwMDAAH0O2dUGa54EAo+GBAACA0AkAnQEqkAAAAQBHCIWFiIWEiAICAAYWBPcGgWSfa9ubJzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7Jzh7JzhkAP7/o94Ao5qBAGQAUQIAARAQABgAGFgv9AAIgOsAXYbAAKOagQDIAFECAAEQEAAYABhYL/QACIDrAF2GwACjmoEBLABRAgABEBAAGAAYWC/0AAiA6wBdhsAAo5qBAZAAUQIAARAQABgAGFgv9AAIgOsAXYbAAKOagQH0AFECAAEQEAAYABhYL/QACIDrAF2GwACjmoECWABRAgABEBAAGAAYWC/0AAiA6wBdhsAAo5qBArwAUQIAARAQFGAAYWC/0AAiA6wBdhsAAKOagQMgAFECAAEQEAAYABhYL/QACIDrAF2GwACjmoEDhABRAgABEBAAGAAYWC/0AAiA6wBdhsAAo5qBA+gAUQIAARAQABgAGFgv9AAIgOsAXYbAAKOagQRMAFECAAEQEAAYABhYL/QACIDrAF2GwAAcU7trkbuPs4EAt4r3gQHxggGk8IED')
   video=ctx.new_page()
   video.goto(origin+'/?collection=1')
   video.wait_for_function("document.documentElement.hasAttribute('data-stage-open')")
   video.evaluate('bulkGuide()')
   video.locator('#bulkVideoFile').set_input_files({'name':'generated.webm','mimeType':'video/webm','buffer':sample})
   # Force the callback-style failure seen when a dependency cannot initialise.
   # Do not remove or reselect the file before retrying.
   video.evaluate('''async ()=>{await bulkLoadOCR(); window.fixtureCreate=Tesseract.createWorker;
    Tesseract.createWorker=(_language,_mode,opts)=>{opts.logger({status:'loading language traineddata'});opts.errorHandler(new Error('fixture engine unavailable'));return new Promise(()=>{});};
   }''')
   video.locator('#bulkAnalyse').click()
   video.wait_for_function("() => !bulkState.busy && document.querySelector('#bulkVideoStatus').textContent.includes('Keep this recording selected')",timeout=30000)
   assert video.locator('#bulkVideoFile').evaluate('input=>input.files.length')==1
   assert video.evaluate('!bulkState.busy && bulkWorkerPromise===null && stageRevision===0')
   assert 'loading English text recognition' in video.locator('#bulkVideoStatus').inner_text()
   # Reject only the startup failure's status check. Do not disturb the
   # regular signed-in fixture or expose a real Access redirect.
   video.route(origin+'/session',lambda route:route.fulfill(status=403) if route.request.headers.get('x-pc-scan-check')=='1' else route.fallback())
   video.locator('#bulkAnalyse').click()
   video.wait_for_function("() => !bulkState.busy && document.querySelector('#bulkVideoStatus').textContent.includes('verify your account sign-in')",timeout=10000)
   assert video.locator('#bulkVideoFile').evaluate('input=>input.files.length')==1

   video.evaluate('() => { Tesseract.createWorker=window.fixtureCreate; delete window.fixtureCreate; }')

   video.locator('#bulkAnalyse').click()
   video.wait_for_function("() => !bulkState.busy",timeout=30000)
   assert video.evaluate("() => bulkState.logs.some(log=>log.stage==='video-metadata')")
   assert 'Scan finished' in video.locator('#bulkVideoStatus').inner_text()
   assert video.evaluate('stageRevision')==0
   video.get_by_text('How to record on iPhone',exact=True).click()
   video.get_by_role('button',name='Copy scanner summary',exact=True).click()
   result=video.get_by_role('textbox',name='Scanner summary').input_value()
   assert 'Status: Finished' in result and 'generated.webm' not in result
   build=video.locator('meta[name=pc-account-build-id]').get_attribute('content')
   assert 'Account build: '+build[:8] in result

   video.get_by_text('Scan part of the recording',exact=True).click()
   video.get_by_label('Start at (seconds)').fill('0.5')
   video.get_by_label('Stop at (seconds)').fill('0.9')
   video.locator('#bulkAnalyse').click()
   video.wait_for_function("() => !bulkState.busy",timeout=30000)
   assert video.evaluate("() => bulkState.logs.some(log=>log.stage==='scan-range' && log.start===.5 && log.end===.9)")
   assert video.evaluate('bulkState.file.size')==len(sample)

   assert video.evaluate('stageRevision')==0

  browser.close()
finally:server.terminate();server.wait(timeout=5)
print('PASS: both OCR entry points read synthetic CP 2451; a fresh signed-in video scan loads and completes without importing.')
