"""Exercise the active scanner and review copy with synthetic decoder metadata."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

port=os.environ.get('PC_BROWSER_FIXTURE_PORT','8988')
base='http://127.0.0.1:'+port
webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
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
        browser=(pw.webkit.launch(executable_path=os.environ['PC_WEBKIT']) if webkit
                 else pw.chromium.launch(executable_path=os.environ['PC_CHROMIUM']))
        for identity, duration, count, capped, result_limit in [
                ('A',361,3600,True,False),('B',3,30,False,False),('B',361,0,True,True)]:
            ctx=browser.new_context(viewport={'width':390,'height':844},
                                    is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':base}])
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
            page=ctx.new_page()
            page.bring_to_front()
            requests=[]
            page.on('request',lambda r:requests.append((r.method,r.url)))
            assert page.goto(base+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            before=page.evaluate('()=>[data.pokemon.length,stagePhotos.size,stageRevision]')
            result=page.evaluate('''async ({duration,result_limit})=>{
              bulkGuide();
              bulkState.file=new File(['synthetic'], 'example.mp4', {type:'video/mp4'});
              bulkLoadOCR=async()=>{};
              bulkAccountOcrReady=async()=>{};
              bulkEnsureReferences=async()=>{};
              bulkAutoReport=async()=>{};
              bulkVideoReady=async video=>{
                Object.defineProperties(video,{
                  duration:{value:duration},videoWidth:{value:240},videoHeight:{value:520}
                });
              };
              const log=bulkStatus;
              const messageSamples={};
              bulkStatus=msg=>{
                for(const key of ['Checking video','Reading Pokémon text','Checking CP and HP'])
                  if(msg.startsWith(key)&&!messageSamples[key])messageSamples[key]=msg;
                log(msg);
              };
              let frames=0,last=0;
              const pixels=new Uint8ClampedArray(32*56*4);
              bulkSampleVideoFrame=async (video,canvas,ctx,probe,probeCtx,t)=>{
                frames++;last=t;return pixels;
              };
              BulkVideoAppraisalScanner.scan=()=>({atk:15,def:8,hp:4});
              bulkOCRRegions=async()=>[{text:'Eevee'}];
              bulkResolveFields=async()=>({name:'Eevee',cp:'452',maxHP:'82',validation:'OCR supported'});
              if(result_limit){
                bulkMergeFrame=()=>false;
                bulkShouldReadFrame=()=>true;
                bulkReadExactVideoFrame=()=>null;
                bulkTryCaptureFrame=async()=>new Blob(['fixture frame'],{type:'image/jpeg'});
              }
              await bulkAnalyse();
              return {
                frames,last,messages:Object.values(messageSamples),
                finished:document.getElementById('bulkVideoStatus').textContent,
                rows:bulkState.rows.map(row=>({name:row.name,include:row.include})),
                writes:[data.pokemon.length,stagePhotos.size,stageRevision],
                summary:bulkState.logs.find(e=>e.stage==='scan-summary'),
                finishEvent:bulkState.logs.find(e=>e.stage==='scan-finished')
              };
            }''',{'duration':duration,'result_limit':result_limit})
            assert result['summary']['samples']==result['finishEvent']['frames']==result['frames'],result
            assert result['finishEvent']['stoppedAtCandidateLimit']==result_limit,result
            if result_limit:
                assert 100<=result['frames']<3600 and result['last']<360,result
                assert result['finished'].startswith('Scan stopped after 100 possible Pokémon.'),result
                assert len(result['rows'])==100,result
            else:
                assert result['frames']==count,result
                assert abs(result['last']-min(duration-.05,360))<.001,result
            assert len(result['messages'])==3,result
            assert all(('First 6 minutes only' in msg)==capped for msg in result['messages']),result
            assert ('Only the first 6 minutes were scanned' in result['finished'])==(capped and not result_limit),result
            assert ('Split the recording' in result['finished'])==capped,result
            assert result['rows']==[{'name':'Eevee','include':False}]*(100 if result_limit else 1),result
            assert result['writes']==before and all(method in ('GET','HEAD') for method,_ in requests),result
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
print('PASS: the current scan and review explain the cutoff in both account variants; sampling and collection state are unchanged.')
