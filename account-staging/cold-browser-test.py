"""Loopback-only comparison of slow OCR model mirrors using real browser OCR."""
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright
import os, subprocess, time

root=Path(__file__).resolve().parents[1]
base='http://127.0.0.1:8794'
with sync_playwright() as pw:
    webkit=os.environ.get('PC_COLD_OCR_WEBKIT')=='1'
    browser=pw.webkit.launch() if webkit else pw.chromium.launch(executable_path=os.environ['PC_CHROMIUM'])
    for mode in ['sequential','hedged']:
        server=subprocess.Popen(['node','account-staging/browser-server.mjs'],cwd=root,
            env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1','PC_SYNTHETIC_MIRRORS':mode})
        try:
            for _ in range(80):
                try: urlopen(base+'/',timeout=.4)
                except HTTPError as error:
                    assert error.code==403
                    break
                except OSError: time.sleep(.1)
            else: raise RuntimeError('Fixture did not start')
            phone=pw.devices['iPhone 13'] if webkit else {'viewport':{'width':390,'height':830},'is_mobile':True,'has_touch':True}
            with browser.new_context(**phone) as context:
                context.add_cookies([{'name':'fixture','value':'A','url':base}])
                context.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
                page=context.new_page()
                requests=[]
                page.on('request',lambda r: requests.append(r.method))
                page.goto(base+'/?collection=1')
                expect(page.locator('html')).to_have_attribute('data-stage-open','',timeout=20000)
                result=page.evaluate("""async () => {
                 const start=performance.now();
                 try {
                   await bulkLoadOCR();
                   const worker=await bulkAccountOcrReady();
                   const ms=performance.now()-start;
                   const canvas=document.createElement('canvas');
                   canvas.width=410;canvas.height=120;
                   const ctx=canvas.getContext('2d');
                   ctx.fillStyle='white';ctx.fillRect(0,0,410,120);
                   ctx.fillStyle='black';ctx.font='bold 54px sans-serif';ctx.fillText('CP 2451',10,76);
                   const result=await worker.recognize(canvas);
                   return {ok:true,text:result.data.text,ms,revision:stageRevision};
                 } catch (error) {return {ok:false,message:error.message,ms:performance.now()-start,revision:stageRevision};}
                }""")
                print(mode,result,flush=True)
                assert result['revision']==0
                assert all(method in ('GET','HEAD') for method in requests)
                if mode=='sequential': assert not result['ok'] and 'text reader' in result['message'],result
                else: assert result['ok'] and '2451' in result['text'] and result['ms']<22500,result
        finally:
            server.terminate()
            server.wait(timeout=5)
    browser.close()
