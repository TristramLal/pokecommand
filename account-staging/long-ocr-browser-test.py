"""Run opt-in against the owner fixture: two minutes of generated appraisals.

Requires Pillow, ffmpeg with libvpx, Chromium/Playwright and the three
byte-pinned large OCR members in PC_OCR_FIXTURE_DIRECTORY. No real footage.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import urlopen
import os, subprocess, time
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:'+os.environ.get('PC_BROWSER_FIXTURE_PORT','8794')
w,h=886,1920
segment=int(os.environ.get('PC_TEST_SEGMENT_SECONDS','60'))
root=Path(__file__).resolve().parent.parent
webkit=os.environ.get('PC_LONG_OCR_WEBKIT')=='1'
font=os.environ.get('PC_TEST_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
assert Path(os.environ['PC_OCR_FIXTURE_DIRECTORY']).is_dir()
def generate(directory):
    for name in ['Eevee','Pikachu']:
        frame=Image.new('RGB',(w,h),(222,222,222))
        draw=ImageDraw.Draw(frame)
        for text,y,size in [('CP 452',120,72),(name,480,72),('82 / 82 HP',555,56),
                            ('This '+name+' was caught.',1720,48)]:
            draw.text((w//2,y),text,fill='black',anchor='mt',font=ImageFont.truetype(font,size))
        for position,value in zip([.776,.818,.86],[15,8,4]):
            y=round(h*position)
            x0,x1=round(w*.118),round(w*.465)
            draw.rectangle((x0,y-8,x1-1,y+8),fill=(175,175,179))
            draw.rectangle((x0,y-8,x0+round((x1-x0)*value/15)-1,y+8),fill=(231,135,85))
        frame.save(directory/(name+'.png'))
    clip=directory/('synthetic-appraisals.mp4' if webkit else 'synthetic-appraisals.webm')
    codec=['-c:v','libx264','-profile:v','baseline','-preset','ultrafast','-movflags','+faststart'] if webkit else ['-c:v','libvpx','-deadline','realtime','-cpu-used','8']
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error',
        '-loop','1','-framerate','8','-i',str(directory/'Eevee.png'),
        '-loop','1','-framerate','8','-i',str(directory/'Pikachu.png'),
        '-filter_complex',f'[0:v]trim=duration={segment}[v0];[1:v]trim=duration={segment}[v1];[v0][v1]concat=n=2:v=1:a=0[v]',
        '-map','[v]','-pix_fmt','yuv420p',*codec,
        '-b:v','500k','-g','32','-y',str(clip)],check=True,timeout=90)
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
            page.clock.set_fixed_time(1797213600000)  # Weekday fixture; avoid real weekend alerts.
            page.on('request',lambda r:requests.append((r.method,r.url)))
            page.goto(base+'/?collection=1')
            page.locator("html[data-stage-open]").wait_for(state="attached")
            page.evaluate('bulkGuide()')
            page.locator('#bulkVideoFile').set_input_files(clip)
            page.locator('#bulkAnalyse').click()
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
                raise AssertionError(f'Fixture scan did not finish. Last state {observed}')
            expect(page.locator('#modal')).to_be_visible()
            output=page.evaluate("""() => ({
              rows:bulkState.rows.map(({name,time,atk,def,hp})=>({name,time,ivs:[atk,def,hp]})),
              events:bulkState.logs.filter(x=>['video-metadata','scan-summary','scan-error'].includes(x.stage)),
              revision:stageRevision
            })""")
            assert output['revision']==0,output
            assert [r['name'] for r in output['rows']]==['Eevee','Pikachu'],output
            assert output['rows'][0]['time']<segment<=output['rows'][1]['time'],output
            assert all(r['ivs']==[15,8,4] for r in output['rows']),output
            assert any(x['stage']=='scan-summary' and x['samples']==segment*20 for x in output['events']),output
            assert all(method in ('GET','HEAD') for method,_ in requests),requests
            browser.close()
    finally: server.terminate();server.wait(timeout=5)
print(f'PASS: {segment*2}-second signed-in '+('WebKit MP4' if webkit else 'Chromium VP8')+' scan; both appraisal segments decoded and recognised, nothing imported.')
