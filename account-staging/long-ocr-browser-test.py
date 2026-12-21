"""Run opt-in against the owner fixture: two minutes of generated appraisals.

Requires Pillow, ffmpeg with libvpx, Chromium/Playwright and the three
byte-pinned large OCR members in PC_OCR_FIXTURE_DIRECTORY. No real footage.
For repeated still screens, PC_TEST_FIXTURE_FPS=1 speeds up encoding
without changing the two-minute duration or the scanner sampling cadence.
Set PC_TEST_PROFILE_SCAN=1 to print aggregate timings for synthetic clips.
OCR timings are nested and are not additive. No production inputs are logged.

To verify a stopped review through an account save, set
PC_TEST_STOP_AND_REVIEW=1, PC_VERIFY_FRAME_IMPORT=1, and
PC_TEST_SAVE_STOPPED_REVIEW=1. Use the paired fixture to verify the save
stays isolated from the second test account without touching real accounts.
With PC_TEST_STOP_AND_REVIEW=1, PC_VERIFY_VIDEO_PROGRESS=1 also checks the
visible status with real decoding but mocked recognition; use legacy against
the incumbent. The default tests still exercise real recognition.
PC_TEST_DECODER_ONLY=1 keeps real video seeking and IV rail detection but
substitutes pixel markers for text recognition to isolate long-video decoding.
"""
from pathlib import Path
from datetime import datetime
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import urlopen
import os, subprocess, time
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:'+os.environ.get('PC_BROWSER_FIXTURE_PORT','8794')
w,h=886,1920
segment=int(os.environ.get('PC_TEST_SEGMENT_SECONDS','60'))
fps=int(os.environ.get('PC_TEST_FIXTURE_FPS','8'))
assert 1<=fps<=8
root=Path(__file__).resolve().parent.parent
webkit=os.environ.get('PC_LONG_OCR_WEBKIT')=='1'
verify_photos=os.environ.get('PC_VERIFY_FRAME_IMPORT')=='1'
interrupt=os.environ.get('PC_TEST_INTERRUPTED_SCAN')=='1'
stop_and_review=os.environ.get('PC_TEST_STOP_AND_REVIEW')=='1'
video_progress=os.environ.get('PC_VERIFY_VIDEO_PROGRESS','')
save_stopped_review=os.environ.get('PC_TEST_SAVE_STOPPED_REVIEW')=='1'
profile=os.environ.get('PC_TEST_PROFILE_SCAN')=='1'
decoder_only=os.environ.get('PC_TEST_DECODER_ONLY')=='1'
assert not profile or not (interrupt or stop_and_review)
assert not decoder_only or not (profile or interrupt or stop_and_review or verify_photos)
assert not save_stopped_review or (stop_and_review and verify_photos)
assert video_progress in ('','1','legacy') and (not video_progress or stop_and_review)
assert not (interrupt and stop_and_review)
layouts=os.environ.get('PC_TEST_SHIFTED_RAILS')=='1'
species=['Eevee','Pikachu','Treecko'] if layouts else ['Eevee','Pikachu']
shifts=[0,-.025,-.05] if layouts else [0,0]
duration=len(species)*segment
font=os.environ.get('PC_TEST_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
assert Path(os.environ['PC_OCR_FIXTURE_DIRECTORY']).is_dir()
def generate(directory):
    for i,(name,shift) in enumerate(zip(species,shifts)):
        frame=Image.new('RGB',(w,h),(222,222,222))
        draw=ImageDraw.Draw(frame)
        if decoder_only:
            draw.rectangle((0,12,96,70),fill=((255,0,0),(0,255,0),(0,0,255))[i])
        for text,y,size in [('CP 452',120,72),(name,480,72),('82 / 82 HP',555,56),
                            ('This '+name+' was caught.',1720,48)]:
            draw.text((w//2,y),text,fill='black',anchor='mt',font=ImageFont.truetype(font,size))
        for position,value in zip([.776,.818,.86],[15,8,4]):
            y=round(h*(position+shift))
            x0,x1=round(w*.118),round(w*.465)
            draw.rectangle((x0,y-8,x1-1,y+8),fill=(175,175,179))
            draw.rectangle((x0,y-8,x0+round((x1-x0)*value/15)-1,y+8),fill=(231,135,85))
        frame.save(directory/(name+'.png'))
    clip=directory/('synthetic-appraisals.mp4' if webkit else 'synthetic-appraisals.webm')
    codec=['-c:v','libx264','-profile:v','baseline','-preset','ultrafast','-movflags','+faststart'] if webkit else ['-c:v','libvpx','-deadline','realtime','-cpu-used','8']
    inputs=[arg for name in species for arg in ('-loop','1','-framerate',str(fps),'-i',str(directory/(name+'.png')))]
    trim=''.join(f'[{i}:v]trim=duration={segment}[v{i}];' for i in range(len(species)))
    concat=''.join(f'[v{i}]' for i in range(len(species)))+f'concat=n={len(species)}:v=1:a=0[v]'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-filter_complex_threads','1',*inputs,
        '-filter_complex',trim+concat,'-map','[v]','-pix_fmt','yuv420p',*codec,
        '-b:v','500k','-g',str(4*fps),'-threads','2','-y',str(clip)],check=True,timeout=150)
    return clip

with TemporaryDirectory(prefix='pc-long-video-fixture-') as td:
    clip=generate(Path(td))
    server=subprocess.Popen(['node','account-staging/browser-server.mjs'],cwd=root,
        env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1'})
    try:
        for _ in range(80):
            try: urlopen(base+'/',timeout=.4)
            except HTTPError as error:
                assert error.code==403
                break
            except OSError: time.sleep(.1)
        else: raise RuntimeError('Isolated browser fixture did not start')
        with sync_playwright() as playwright:
            browser=playwright.webkit.launch(executable_path=os.environ.get('PC_WEBKIT')) if webkit else playwright.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
            context=browser.new_context(**playwright.devices['iPhone 13']) if webkit else browser.new_context(viewport={'width':390,'height':830},is_mobile=True,has_touch=True)
            context.add_cookies([{'name':'fixture','value':'A','url':base}])
            # Real engine and browser decoding, but no external references or uploads.
            requests=[]
            context.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/','blob:'+base+'/')) else route.abort())
            page=context.new_page()
            page.bring_to_front()
            page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T18:03:00+10:00'))
            page.on('request',lambda r:requests.append((r.method,r.url)))
            assert page.goto(base+'/?collection=1').status == 200
            page.locator("html[data-stage-open]").wait_for(state="attached")
            if verify_photos:
                page.get_by_role('button',name='Pokémon',exact=True).click()
            page.evaluate('bulkGuide()')
            page.locator('#bulkVideoFile').set_input_files(clip)
            if decoder_only:
                page.evaluate('''names=>{
                  bulkLoadOCR=async()=>{};
                  bulkAccountOcrReady=async()=>{};
                  bulkEnsureReferences=async()=>{};
                  bulkReadCPHeader=async()=> '452';
                  const sample=bulkSampleVideoFrame,log=bulkLog;
                  const probe=window.decoderProbe={frames:0,errors:0};
                  bulkSampleVideoFrame=async(...args)=>{
                    const result=await sample(...args);
                    probe.frames++;
                    return result;
                  };
                  bulkLog=(stage,details)=>{
                    if(['video-frame-error','scan-error','ocr-error'].includes(stage))probe.errors++;
                    return log(stage,details);
                  };
                  bulkOCRRegions=async canvas=>{
                    const data=canvas.getContext('2d').getImageData(
                      Math.round(canvas.width*.05),Math.round(canvas.height*.02),1,1
                    ).data;
                    const colour=Array.from(data.slice(0,3));
                    const index=colour.findIndex((value,i)=>value>160&&colour.every((v,j)=>j===i||v<85));
                    const name=names[index];
                    if(!name)throw new Error('Did not decode a fixture marker');
                    return [{region:'synthetic-decoder-marker',confidence:99,
                      text:['CP 452',name,'82 / 82 HP','This '+name+' was caught.'].join(String.fromCharCode(10))}];
                  };
                }''',species)
            if profile:
                page.evaluate('''() => {
                  const entries=Object.create(null);
                  const record=(name,start)=>{
                    const elapsed=performance.now()-start;
                    const entry=entries[name]??={calls:0,totalMs:0,firstMs:elapsed,maxMs:0};
                    entry.calls++;
                    entry.totalMs+=elapsed;
                    entry.maxMs=Math.max(entry.maxMs,elapsed);
                  };
                  const timed=(name,fn)=>function(...args){
                    const start=performance.now();
                    let result;
                    try{result=fn.apply(this,args)}
                    catch(error){record(name,start);throw error}
                    if(result && typeof result.finally==='function'){
                      return result.finally(()=>record(name,start));
                    }
                    record(name,start);
                    return result;
                  };
                  bulkSampleVideoFrame=timed('sampleFrame',bulkSampleVideoFrame);
                  BulkVideoAppraisalScanner.scan=timed('scanRails',BulkVideoAppraisalScanner.scan);
                  bulkOCRRegions=timed('readRegions',bulkOCRRegions);
                  bulkResolveFields=timed('resolveFields',bulkResolveFields);
                  bulkReadCPHeader=timed('readCPHeader',bulkReadCPHeader);
                  bulkRecognize=timed('recognise',bulkRecognize);
                  window.scanProfile=entries;
                }''')
            if interrupt:
                page.evaluate("""() => {
                  const sample=bulkSampleVideoFrame;
                  bulkSampleVideoFrame=(...args)=>{
                    if(bulkState.rows.length)throw new Error('Synthetic decoder interruption');
                    return sample(...args);
                  };
                }""")
            if stop_and_review:
                page.evaluate('''() => {
                  const sample=bulkSampleVideoFrame;
                  window.releaseReviewFrame=null;
                  bulkSampleVideoFrame=async(...args)=>{
                    if(bulkState.rows.length && !window.releaseReviewFrame){
                      await new Promise(resolve=>window.releaseReviewFrame=resolve);
                    }
                    return sample(...args);
                  };
                }''')
            if video_progress:
                page.evaluate('''() => {
                  bulkLoadOCR=async()=>{};
                  bulkAccountOcrReady=async()=>{};
                  bulkEnsureReferences=async()=>{};
                  bulkRecognize=async(_canvas,whitelist)=>({data:{
                    text:whitelist?'CP 452':['CP 452','Eevee','82 / 82 HP','This Eevee was caught.'].join(String.fromCharCode(10)),
                    confidence:94
                  }});
                  const holdOnce=fn=>{
                    let waited=false;
                    return async(...args)=>{
                      if(!waited){
                        waited=true;
                        await new Promise(resolve=>window.releaseProgressStage=resolve);
                      }
                      return fn(...args);
                    };
                  };
                  bulkOCRRegions=holdOnce(bulkOCRRegions);
                  bulkResolveFields=holdOnce(bulkResolveFields);
                }''')
            page.locator('#bulkAnalyse').click()
            if video_progress:
                for stage in ('Reading Pokémon text at ','Checking CP and HP at '):
                    page.wait_for_function('()=>Boolean(window.releaseProgressStage)||!bulkState.busy',timeout=120000)
                    expected='Checking video ' if video_progress=='legacy' else stage
                    expect(page.locator('#bulkVideoStatus')).to_contain_text(expected)
                    expect(page.locator('#bulkVideoStatus')).to_contain_text('0 recognised')
                    assert page.evaluate('()=>bulkState.busy && data.pokemon.length===0 && stageRevision===0')
                    page.evaluate('''()=>{
                      const release=window.releaseProgressStage;
                      window.releaseProgressStage=null;
                      release();
                    }''')
            if stop_and_review:
                page.wait_for_function('()=>Boolean(window.releaseReviewFrame)||!bulkState.busy',timeout=120000)
                stop=page.get_by_role('button',name='Stop and review',exact=True)
                expect(stop).to_be_visible()
                stop.click()
                expect(stop).to_be_disabled()
                expect(page.locator('#bulkVideoStatus')).to_contain_text('Stopping after the current frame')
                page.evaluate('()=>window.releaseReviewFrame()')
                page.wait_for_function('()=>!bulkState.busy')
                expect(stop).to_have_count(0)
                expect(page.locator('#bulkResults h3')).to_have_text('Review 1 candidate')
                expect(page.locator('#bulkResults h3')).to_be_focused()
                expect(page.locator('#bulkVideoStatus')).to_contain_text('No Pokémon were imported.')
                expect(page.locator('[data-bulk-include]')).to_have_count(1)
                expect(page.locator('[data-bulk-include]')).not_to_be_checked()
                expect(page.locator('#bulkAnalyse')).to_be_enabled()
                assert page.evaluate('()=>bulkState.rows[0].name===\"Eevee\" && data.pokemon.length===0 && stagePhotos.size===0 && stageRevision===0')
                assert all(method in ('GET','HEAD') for method,_ in requests),requests
                if save_stopped_review:
                    retained_photo=page.evaluate('''async () => {
                      const blob=bulkState.rows[0].blob;
                      return Array.from(new Uint8Array(await blob.arrayBuffer()));
                    }''')
                    assert retained_photo[:3]==[255,216,255] and len(retained_photo)>3
                page.locator('[data-bulk-row="0"][data-bulk-field="cp"]').fill('452')
                page.locator('[data-bulk-include="0"]').check()
                page.get_by_role('button',name='Import selected Pokémon').click()
                page.get_by_role('button',name='Add to collection',exact=True).click()
                expect(page.locator('#modal')).to_be_hidden()
                assert page.evaluate('()=>data.pokemon.length===1 && stagePhotos.size===1 && stageRevision===0')
                assert all(method in ('GET','HEAD') for method,_ in requests),requests
                print('PASS: stop kept one row; explicit import added only that draft and no account write.',flush=True)
                if save_stopped_review:
                    photos=page.locator('#pokeList img[data-saved-poke-photo]')
                    expect(photos).to_have_count(1)
                    page.wait_for_function("()=>document.querySelector('#pokeList img[data-saved-poke-photo]')?.naturalWidth>0")
                    item_id=page.evaluate('()=>data.pokemon[0].id')
                    toggle=page.get_by_role('button',name='Account',exact=True)
                    if toggle.get_attribute('aria-expanded')!='true':
                        toggle.click()
                    page.get_by_role('button',name='Save to account').click()
                    expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
                    page.reload()
                    page.get_by_role('button',name='Pokémon',exact=True).click()
                    expect(photos).to_have_count(1)
                    page.wait_for_function("()=>document.querySelector('#pokeList img[data-saved-poke-photo]')?.naturalWidth>0")
                    assert page.evaluate('''id => stageRevision===1 && stageRemoteIds.has(id) &&
                      data.pokemon.length===1 && data.pokemon[0].id===id && data.pokemon[0].name==='Eevee'
                    ''',item_id)
                    # The display revokes its object URL after loading the JPEG.
                    # Inspect the same authenticated photo loader, not that URL.
                    reopened_photo=page.evaluate('''async id => {
                      const photo=await stageLoadPhoto(id);
                      if(!photo)throw Error('Saved photo unavailable');
                      return Array.from(new Uint8Array(await photo.arrayBuffer()));
                    }''',item_id)
                    assert reopened_photo==retained_photo, 'Reloaded appraisal photo differs from the retained frame'
                    with browser.new_context() as other:
                        other.add_cookies([{'name':'fixture','value':'B','url':base}])
                        other.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base+'/') else route.abort())
                        other_page=other.new_page()
                        other_page.clock.set_fixed_time(1797213600000)
                        assert other_page.goto(base+'/?collection=1').status==200
                        other_page.locator('html[data-stage-open]').wait_for(state='attached')
                        assert other_page.evaluate('()=>stageRevision===0 && data.pokemon.length===0 && stageRemoteIds.size===0')
                    print('PASS: the stopped review saved the original JPEG only for the first account.',flush=True)
                browser.close()
                raise SystemExit(0)
            deadline=time.monotonic()+float(os.environ.get('PC_TEST_DEADLINE_SECONDS','180'))
            observed=''
            while time.monotonic()<deadline:
                sample=page.evaluate("() => ({busy:bulkState.busy,status:document.getElementById('bulkVideoStatus')?.textContent,stage:bulkState.logs.at(-1)?.stage,count:bulkState.rows.length})")
                if str(sample)!=observed:
                    observed=str(sample)
                    print('Fixture progress',observed,flush=True)
                if not sample['busy']: break
                time.sleep(1.5)
            else:
                if profile:
                    print('Incomplete scan profile (ms)',page.evaluate('window.scanProfile'),flush=True)
                raise AssertionError(f'Fixture scan did not finish. Last state {observed}')
            if profile:
                measurements=page.evaluate('window.scanProfile')
                print('Scan profile (ms)',measurements,flush=True)
            expect(page.locator('#modal')).to_be_visible()
            output=page.evaluate("""() => ({
              rows:bulkState.rows.map(({name,time,atk,def,hp})=>({name,time,ivs:[atk,def,hp]})),
              events:bulkState.logs.filter(x=>['video-metadata','scan-summary','scan-error'].includes(x.stage)),
              revision:stageRevision
            })""")
            assert output['revision']==0,output
            if interrupt:
                assert [r['name'] for r in output['rows']]==species[:1],output
                assert output['rows'][0]['ivs']==[15,8,4],output
                assert len([x for x in output['events'] if x['stage']=='scan-error' and 'eight consecutive frames' in x['error']])==1,output
                assert not any(x['stage']=='scan-summary' for x in output['events']),output
                expect(page.locator('#bulkVideoStatus')).to_contain_text('no Pokémon were imported.')
                expect(page.locator('[data-bulk-include]')).to_have_count(1)
                expect(page.locator('[data-bulk-include]')).not_to_be_checked()
                expect(page.locator('#bulkAnalyse')).to_be_enabled()
                assert page.locator('#bulkVideoFile').evaluate('(f) => f.files.length')==1
                assert page.evaluate('() => data.pokemon.length===0 && stageDraft===stageSaved && !stageImportPending && stagePhotos.size===0'),output
                assert all(method in ('GET','HEAD') for method,_ in requests),requests
                if os.environ.get('PC_TEST_RESCAN_PROTECTION')=='1':
                    field=page.locator('[data-bulk-row="0"][data-bulk-field="cp"]')
                    field.fill('452')
                    count=page.evaluate("() => bulkState.logs.filter(e=>e.stage==='scan-start').length")
                    dialogs=[]
                    def reject_native(dialog):
                        dialogs.append(dialog.message)
                        dialog.dismiss()
                    page.on('dialog',reject_native)
                    page.locator('#bulkAnalyse').click()
                    confirm=page.get_by_role('group',name='Restart video analysis')
                    expect(confirm).to_be_visible()
                    expect(confirm.get_by_role('button',name='Keep review')).to_be_focused()
                    expect(field).to_have_value('452')
                    confirm.get_by_role('button',name='Keep review').click()
                    expect(confirm).to_be_hidden()
                    expect(field).to_have_value('452')
                    assert page.evaluate("() => bulkState.logs.filter(e=>e.stage==='scan-start').length")==count
                    # Stop the replacement before it recognises anything; old
                    # fields may disappear only after an explicit Start again.
                    page.evaluate("() => {bulkSampleVideoFrame=()=>{throw new Error('Synthetic retry failure')}}")
                    page.locator('#bulkAnalyse').click()
                    confirm.get_by_role('button',name='Start again').click()
                    expect(field).to_have_count(0)
                    expect(page.locator('#bulkVideoStatus')).to_contain_text('Video analysis stopped')
                    assert page.evaluate("() => bulkState.logs.filter(e=>e.stage==='scan-start').length")==count+1
                    page.locator('#bulkAnalyse').click()
                    expect(confirm).to_be_hidden()
                    expect(page.locator('#bulkVideoStatus')).to_contain_text('Video analysis stopped')
                    assert page.evaluate("() => bulkState.logs.filter(e=>e.stage==='scan-start').length")==count+2
                    assert page.evaluate("() => data.pokemon.length===0 && stageDraft===stageSaved && stagePhotos.size===0")
                    assert all(method in ('GET','HEAD') for method,_ in requests),requests
                    assert not dialogs,dialogs
                    print('PASS: Keep review preserved the edit; Start again and zero-row retry were explicit and safe.',flush=True)
                browser.close()
                print('PASS: interruption preserved recognised appraisal for review without adding anything.',flush=True)
                raise SystemExit(0)
            assert [r['name'] for r in output['rows']]==species,output
            assert all(i*segment<=row['time']<(i+1)*segment for i,row in enumerate(output['rows'])),output
            assert all(r['ivs']==[15,8,4] for r in output['rows']),output
            assert any(x['stage']=='scan-summary' and x['samples']==duration*10 for x in output['events']),output
            if decoder_only:
                probe=page.evaluate('window.decoderProbe')
                assert probe=={'frames':duration*10,'errors':0},probe
                assert page.evaluate('''()=>data.pokemon.length===0&&stagePhotos.size===0&&
                  !stageImportPending&&stageDraft===stageSaved''')
            if profile:
                summary=next(event for event in output['events'] if event['stage']=='scan-summary')
                print('Profile frame counters', {key:summary.get(key) for key in
                    ('samples','ocrAttempts','exactFrameReuses','candidates')},flush=True)
                assert all(measurements.get(key,{}).get('calls',0)>0 for key in
                    ('sampleFrame','scanRails','readRegions','resolveFields','readCPHeader','recognise')),measurements
            if os.environ.get('PC_EXPECT_EXACT_REUSE')=='1':
                summary=next(event for event in output['events'] if event['stage']=='scan-summary')
                print('Exact-frame counters',summary['ocrAttempts'],summary['exactFrameReuses'],flush=True)
                assert summary['exactFrameReuses']>summary['ocrAttempts'],summary
            assert all(method in ('GET','HEAD') for method,_ in requests),requests
            if verify_photos:
                report=page.evaluate("""async () => Promise.all(bulkState.rows.map(async row => ({
                  name:row.name,type:row.blob.type,size:row.blob.size,
                  header:Array.from(new Uint8Array(await row.blob.slice(0,3).arrayBuffer()))
                })))""")
                assert all(photo['type']=='image/jpeg' and photo['size']>0 and
                           photo['header']==[255,216,255] for photo in report),report
                page.get_by_role('button',name='Select all ready').click()
                # The generated image deliberately has stats-inconsistent CP; review synthetic
                # missing fields as an actual trainer would before importing.
                for i in range(len(species)):
                    page.locator(f'[data-bulk-row="{i}"][data-bulk-field="cp"]').fill('452')
                    page.locator(f'[data-bulk-row="{i}"][data-bulk-field="atk"]').fill('15')
                    page.locator(f'[data-bulk-row="{i}"][data-bulk-field="def"]').fill('8')
                    page.locator(f'[data-bulk-row="{i}"][data-bulk-field="hp"]').fill('4')
                    page.locator(f'[data-bulk-include="{i}"]').check()
                dialogs=[]
                def accept_fixture(dialog):
                    dialogs.append(dialog.message)
                    dialog.accept()
                page.on('dialog',accept_fixture)
                page.get_by_role('button',name='Import selected Pokémon').click()
                page.get_by_role('button',name='Add to collection',exact=True).click()
                expect(page.locator('#modal')).to_be_hidden()
                assert not dialogs,dialogs
                expect(page.locator('#bulkImportDone')).to_contain_text(f'Added {len(species)} Pokémon')
                expect(page.locator('#pokeList img[data-saved-poke-photo]')).to_have_count(len(species))
                page.wait_for_function("""count => Array.from(document.querySelectorAll(
                 '#pokeList img[data-saved-poke-photo]')).filter(i=>i.naturalWidth>0).length===count""", arg=len(species))
                ids=page.evaluate("()=>data.pokemon.map(p=>p.id)")
                assert page.evaluate("count=>stagePhotos.size===count && stageRevision===0",len(species))
                toggle=page.get_by_role('button',name='Account',exact=True)
                if toggle.get_attribute('aria-expanded')!='true':
                    toggle.click()
                page.get_by_role('button',name='Save to account').click()
                expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
                page.reload()
                page.get_by_role('button',name='Pokémon',exact=True).click()
                expect(page.locator('#pokeList img[data-saved-poke-photo]')).to_have_count(len(species))
                assert page.evaluate("(ids)=>stageRevision===1 && ids.every(id=>stageRemoteIds.has(id))",ids)
                print('PASS: the video-generated JPEGs decoded and survived explicit account save and reopen.',flush=True)
            browser.close()
    finally: server.terminate();server.wait(timeout=5)
print(f'PASS: {duration}-second signed-in '+('WebKit MP4' if webkit else 'Chromium VP8')+
      (' decoded appraisal segments with simulated text' if decoder_only else
       ' scan; all appraisal segments decoded and recognised')+
      (', synthetic photos imported and saved.' if verify_photos else ', nothing imported.'))
