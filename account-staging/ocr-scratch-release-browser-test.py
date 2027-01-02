"""Real canvas/screenshot decoding and mocked OCR; verify scratch stores release."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9114')
base='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1',
    'PC_PAIRED_RELEASE_FIXTURE':'1'})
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
        webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
        engine=pw.webkit if webkit else pw.chromium
        browser=engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
        for identity in ('A','B'):
            ctx=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':base}])
            requests=[]
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/', 'blob:'+base+'/')) else r.abort())
            page=ctx.new_page()
            page.bring_to_front()
            page.on('request',lambda r:requests.append(r.method))
            assert page.goto(base+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            before=page.evaluate('()=>[data.pokemon.length,stagePhotos.size,stageRevision]')
            awaitable='''async(testFailure)=>{
              bulkGuide();
              const cleared=[];
              const release=bulkReleaseScratchCanvas;
              bulkReleaseScratchCanvas=canvas=>{if(canvas){const original=[canvas.width,canvas.height];release(canvas);cleared.push({original,after:[canvas.width,canvas.height]})}};
              window.scratchCleared=cleared;

              bulkLoadOCR=async()=>{};
              const realStartup=bulkAccountOcrReady;
              bulkAccountOcrReady=async()=>{};
              bulkEnsureReferences=async()=>{};
              bulkAutoReport=async()=>{};
              bulkOCRRegions=async()=>[{text:'Eevee'}];
              bulkResolveFields=async()=>({name:'Eevee',cp:'452',maxHP:'82'});
              AppraisalScanner.scan=()=>({atk:15,def:8,hp:4});
              const c=document.createElement('canvas');
              c.width=240;c.height=520;
              const bg=c.getContext('2d');bg.fillStyle='#663399';bg.fillRect(0,0,240,520);
              const png=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
              bulkChooseImages({files:[
                new File([png],'local-one.png',{type:'image/png'}),
                new File(['not a PNG'],'local-unreadable.png',{type:'image/png'}),
                new File([png],'local-three.png',{type:'image/png'})
              ]});
              let blocked=null;
              if(testFailure){
                const files=bulkState.imageFiles;
                window.Tesseract={createWorker:async(_lang,_mode,options)=>{
                  options.logger({status:'initializing api'});
                  options.errorHandler(new Error('internal test detail'));
                  return new Promise(()=>{});
                }};
                bulkAccountOcrReady=realStartup;
                await bulkAnalyseImages();
                blocked={
                  status:document.getElementById('bulkVideoStatus').textContent,
                  button:document.getElementById('bulkAnalyseImages').disabled,
                  sameFiles:bulkState.imageFiles===files,
                  rows:bulkState.rows.length,
                  attempts:bulkState.logs.filter(e=>e.stage==='image-error').length
                };
                bulkAccountOcrReady=async()=>{};
              }
              // Real browser CP canvas pixels; mock only OCR text.
              bulkRecognize=async canvas=>{
                if(!canvas.width||!canvas.height)throw Error('Scratch released during OCR');
                await Promise.resolve();
                if(!canvas.width||!canvas.height)throw Error('Scratch released during OCR');
                return {data:{text:'CP 452',confidence:90}};
              };
              if(await bulkReadCPHeader(c)!=='452')throw Error('CP regression');
              const original=await Promise.all([bulkState.imageFiles[0],bulkState.imageFiles[2]].map(async f=>Array.from(new Uint8Array(await f.arrayBuffer()))));
              await bulkAnalyseImages();
              const preserved=await Promise.all(bulkState.rows.map(async r=>Array.from(new Uint8Array(await r.blob.arrayBuffer()))));
              if(JSON.stringify(original)!==JSON.stringify(preserved))throw Error('Original screenshot bytes changed');
              return blocked;
            }'''
            check_startup=os.environ.get('PC_VERIFY_SCREENSHOT_STARTUP')=='1'
            blocked=page.evaluate(awaitable,check_startup)
            if check_startup:
                assert blocked['sameFiles'] and not blocked['button'] and blocked['rows']==0,blocked
                assert blocked['attempts']==1,blocked
                assert 'tap Analyse screenshots to try again' in blocked['status'],blocked
                assert 'Nothing was imported' in blocked['status'] and 'internal test detail' not in blocked['status'],blocked
            cleared=page.evaluate('scratchCleared')
            assert len(cleared)==5,cleared # 3 CP crops, 2 decoded screenshot main canvases
            assert all(c['original'][0]>0 and c['original'][1]>0 and c['after']==[0,0] for c in cleared),cleared
            results=page.locator('#bulkResults')
            expect(results.locator('h3')).to_have_text('Review 2 candidates')
            expect(results.locator('.bulk-row small')).to_have_text(['Screenshot 1 of 3','Screenshot 3 of 3'])
            expect(page.locator('#bulkVideoStatus')).to_have_text(
                'No result for screenshot 2. Review 2 results. No Pokémon were imported.')
            expect(results.get_by_text('Screenshot 2 of 3',exact=True)).to_have_count(0)
            assert not any(results.locator('input[data-bulk-include]').all()[i].is_checked() for i in (0,1))
            results.get_by_role('button',name='View screenshot',exact=True).last.press('Enter',timeout=30000)
            photo=results.get_by_role('img',name='Pokémon appraisal screenshot',exact=True)
            expect(photo).to_be_visible()
            page.wait_for_function("()=>document.querySelector('.bulk-frame')?.naturalWidth===240")
            page.evaluate("()=>bulkChooseImages({files:[new File(['bad image'],'invalid.png',{type:'image/png'})]})")
            expect(results.get_by_role('group',name='Replace scan review?')).to_be_visible()
            results.get_by_role('button',name='Replace review',exact=True).tap()
            page.evaluate('()=>bulkAnalyseImages()')
            expect(results.locator('.bulk-row')).to_have_count(0)
            expect(page.locator('#bulkVideoStatus')).to_have_text(
                'No result for screenshot 1. Try clearer screenshots. No Pokémon were imported.')
            page.evaluate('''()=>{
              bulkState.imageFiles=[];
              bulkState.rows=[{name:'Eevee',cp:'452',time:12.5,observations:2}];
              bulkReview();
            }''')
            expect(results.locator('.bulk-row small')).to_have_text('Frame at 12.5s · 2 observation(s)')
            expect(results.get_by_role('button',name='View captured frame',exact=True)).to_be_visible()
            assert page.evaluate('()=>[data.pokemon.length,stagePhotos.size,stageRevision]')==before
            assert all(method in ('GET','HEAD') for method in requests),requests
            print(f'PASS {engine.name} {identity}: scratch CP and screenshot canvas backing stores released, exact original bytes preserved, no collection writes.',flush=True)
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
