"""Validate video CP parity against the prior signed-in build with synthetic votes."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

port=os.environ.get('PC_BROWSER_FIXTURE_PORT','8969')
base='http://127.0.0.1:'+port
legacy=os.environ.get('PC_VIDEO_CP_LEGACY')=='1'
webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1',
    'PC_OWNER_PANEL_FIXTURE':'1'})
try:
    for _ in range(180):
        try:
            urlopen(base+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture did not start')
    with sync_playwright() as pw:
        browser=(pw.webkit.launch(executable_path=os.environ['PC_WEBKIT']) if webkit
                 else pw.chromium.launch(executable_path=os.environ['PC_CHROMIUM']))
        ctx=browser.new_context(viewport={'width':390,'height':844},
                                is_mobile=True,has_touch=True)
        ctx.add_cookies([{'name':'fixture','value':'A','url':base}])
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        page=ctx.new_page()
        requests=[]
        page.on('request',lambda r:requests.append((r.method,r.url)))
        assert page.goto(base+'/?collection=1').status==200
        page.locator('html[data-stage-open]').wait_for(state='attached')
        result=page.evaluate('''async()=>{
          const canvas=document.createElement('canvas');canvas.width=320;canvas.height=696;
          const bars={atk:15,def:11,hp:13};
          bulkPossibleCP=()=>['3813','3815'];
          const raw=['CP 3813','Zekrom','168 / 168 HP','This Zekrom was caught.'].join(String.fromCharCode(10));
          async function run(other,confidence,video){
            let calls=0;
            bulkRecognize=async()=>{
              calls++;
              return {data:calls===2?{text:other,confidence}:{text:'CP 3813',confidence:95}};
            };
            const row=await bulkResolveFields(canvas,raw,bars,{video});
            return {
              calls,cp:row.cp,readings:row.cpReadings,
              hp:row.maxHP,validation:row.validation
            };
          }
          try{
            return {video:await run('CP 3815',45,true),weak:await run('CP 3815',44,true),
              screenshot:await run('CP 3815',45,false),collection:data.pokemon.length,
              photos:stagePhotos.size,rev:stageRevision};
          }finally{canvas.width=0;canvas.height=0;}
        }''')
        expected={'cp':'3813','readings':['3813'],'hp':'168','validation':'OCR supported by HP and IVs'}
        assert result=={'video':{'calls':12 if legacy else 2,**expected},
                        'weak':{'calls':12,**expected},'screenshot':{'calls':12,**expected},
                        'collection':0,'photos':0,'rev':0},result
        assert all(method in ('GET','HEAD') for method,_ in requests),requests
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
print('PASS: '+('WebKit' if webkit else 'Chromium')+(' incumbent' if legacy else ' candidate')+
      ' retained the same CP, HP and validation without any writes.')
