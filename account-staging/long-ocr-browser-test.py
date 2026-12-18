"""Run opt-in against the owner fixture: two minutes of generated appraisals.

Requires Pillow, ffmpeg with libvpx/libx264, Playwright and the three
byte-pinned large OCR members in PC_OCR_FIXTURE_DIRECTORY. No real footage.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import urlopen
import os, re, subprocess, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:8794'
w,h=886,1920
root=Path(__file__).resolve().parent.parent
webkit=os.environ.get('PC_LONG_OCR_WEBKIT')=='1'
font=os.environ.get('PC_TEST_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
assert Path(os.environ['PC_OCR_FIXTURE_DIRECTORY']).is_dir()
def generate(directory, mp4=False):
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
    clip=directory/('synthetic-appraisals.mp4' if mp4 else 'synthetic-appraisals.webm')
    codec=['-c:v','libx264','-preset','ultrafast','-profile:v','baseline','-movflags','+faststart'] if mp4 else ['-c:v','libvpx','-deadline','realtime','-cpu-used','8']
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error',
        '-loop','1','-framerate','8','-i',str(directory/'Eevee.png'),
        '-loop','1','-framerate','8','-i',str(directory/'Pikachu.png'),
        '-filter_complex','[0:v]trim=duration=60[v0];[1:v]trim=duration=60[v1];[v0][v1]concat=n=2:v=1:a=0[v]',
        '-map','[v]','-pix_fmt','yuv420p',*codec,
        '-b:v','500k','-g','32','-y',str(clip)],check=True,timeout=90)
    return clip

class LocalMediaProbe(BaseHTTPRequestHandler):
    def __init__(self,*args,clip,**kwargs):
        self.clip=clip
        super().__init__(*args,**kwargs)
    def do_GET(self):
        if self.path=='/':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(b'<title>Synthetic video codec check</title>')
            return
        if self.path!='/fixture':
            self.send_error(404)
            return
        data=self.clip.read_bytes()
        match=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''))
        start=int(match[1]) if match else 0
        end=min(int(match[2]),len(data)-1) if match and match[2] else len(data)-1
        if start>end:
            self.send_error(416)
            return
        self.send_response(206 if match else 200)
        self.send_header('Content-Type','video/mp4' if self.clip.suffix=='.mp4' else 'video/webm')
        self.send_header('Accept-Ranges','bytes')
        self.send_header('Content-Length',str(end-start+1))
        if match:
            self.send_header('Content-Range',f'bytes {start}-{end}/{len(data)}')
        self.end_headers()
        try: self.wfile.write(data[start:end+1])
        except (BrokenPipeError,ConnectionResetError): pass

def isolated_http_probe(browser,clip):
    with ThreadingHTTPServer(('127.0.0.1',0),partial(LocalMediaProbe,clip=clip)) as http:
        thread=Thread(target=http.serve_forever,daemon=True)
        thread.start()
        page=browser.new_page(**{'viewport':{'width':390,'height':830}})
        try:
            page.goto(f'http://127.0.0.1:{http.server_port}/')
            return page.evaluate("""() => new Promise(resolve => {
                const v=document.createElement('video');
                let timer;
                const finish=outcome => {
                    clearTimeout(timer);
                    resolve({outcome,code:v.error?.code||0,duration:v.duration||0});
                };
                v.muted=true; v.playsInline=true; v.preload='auto';
                v.onloadeddata=()=>finish('decoded');
                v.onerror=()=>finish('error');
                timer=setTimeout(()=>finish('timeout'),12000);
                document.body.append(v);
                v.src='/fixture';
            })""")
        finally:
            page.close()
            http.shutdown()
            thread.join()

with TemporaryDirectory(prefix='pc-long-video-fixture-') as td:
    clip=generate(Path(td),mp4=webkit)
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
            browser=playwright.webkit.launch() if webkit else playwright.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
            context=browser.new_context(**playwright.devices['iPhone 13']) if webkit else browser.new_context(viewport={'width':390,'height':830},is_mobile=True,has_touch=True)
            context.add_cookies([{'name':'fixture','value':'A','url':base}])
            # Real engine and browser decoding, but no external references or uploads.
            requests=[]
            context.route('**/*',lambda route:route.continue_() if route.request.url.startswith((base+'/','blob:'+base+'/')) else route.abort())
            page=context.new_page()
            page.on('request',lambda r:requests.append((r.method,r.url)))
            page.goto(base+'/?collection=1')
            expect(page.locator('html')).to_have_attribute('data-stage-open','',timeout=30000)
            page.evaluate('()=>{bulkGuide()}')
            file_input=page.locator('#bulkVideoFile')
            file_input.set_input_files(clip)
            if webkit:
                # Separate the runner's codec support from the app's scanner.
                def probe():
                    return file_input.evaluate("""input => new Promise(resolve => {
                      const v=document.createElement('video'), file=input.files[0];
                      const url=URL.createObjectURL(file);
                      let timer;
                      let policy='';
                      const onCsp=e=>{ policy=e.effectiveDirective; };
                      window.addEventListener('securitypolicyviolation',onCsp);
                      const finish=outcome => {
                        clearTimeout(timer);
                        v.onloadeddata=v.onerror=null;
                        const result={outcome,mime:file.type,support:v.canPlayType(file.type),
                                      code:v.error?.code||0,duration:v.duration||0,policy};
                        window.removeEventListener('securitypolicyviolation',onCsp);
                        v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url);
                        resolve(result);
                      };
                      v.muted=true; v.playsInline=true; v.preload='auto';
                      v.onloadeddata=()=>finish('decoded');
                      v.onerror=()=>finish('error');
                      timer=setTimeout(()=>finish('timeout'),12000);
                      document.body.append(v);
                      v.src=url;
                    })""")
                result=probe()
                print('WebKit H.264 fixture codec probe:',result,flush=True)
                if result['outcome']!='decoded':
                    print('WebKit independent HTTP H.264:',isolated_http_probe(browser,clip),flush=True)
                    clip=generate(Path(td),mp4=False)
                    file_input.set_input_files(clip)
                    result=probe()
                    print('WebKit VP8 fixture codec probe:',result,flush=True)
                if result['outcome']!='decoded':
                    print('WebKit independent HTTP VP8:',isolated_http_probe(browser,clip),flush=True)
                assert result['outcome']=='decoded' and abs(result['duration']-120)<1,result
            if webkit:
                page.evaluate("""() => {
                  window.pcFixtureSnapshots=[];
                  // The unmodified control produced transparent frames at every sampled seek.
                  // Change only DOM attachment; leave the media loading and scanner logic intact.
                  const analyse=bulkAnalyse;
                  bulkAnalyse=async (...args) => {
                    const create=document.createElement;
                    let scanVideo=null, pending;
                    document.createElement=function(tag,...rest){
                      const node=create.call(this,tag,...rest);
                      if(tag==='video'&&!scanVideo){
                        scanVideo=node;
                        node.setAttribute('aria-hidden','true');
                        node.tabIndex=-1;
                        Object.assign(node.style,{position:'fixed',left:'1px',bottom:'1px',width:'2px',
                          height:'2px',opacity:'.01',pointerEvents:'none'});
                        document.querySelector('dialog[open]').append(node);
                      }
                      return node;
                    };
                    try { pending=analyse(...args); }
                    finally { document.createElement=create; }
                    try { await pending; }
                    finally { scanVideo?.remove(); }
                  };
                  const original=bulkSampleVideoFrame;
                  bulkSampleVideoFrame=async (...args) => {
                    const pixels=await original(...args);
                    const [video,canvas,ctx,,,t]=args;
                    if([.1,.2,1,20,59,60,61,95,119].some(sample=>Math.abs(sample-t)<.001)){
                      const w=canvas.width,h=canvas.height;
                      const colour=(x,y)=>[...ctx.getImageData(Math.round(w*x),Math.round(h*y),1,1).data];
                      const result=BulkVideoAppraisalScanner.scan(canvas);
                      window.pcFixtureSnapshots.push({t,w,h,current:video.currentTime,ready:video.readyState,
                        attached:video.isConnected,background:colour(.1,.1),rails:[.776,.818,.86].map(y=>colour(.17,y)),
                        bars:result.reason?{reason:result.reason,detail:result.diagnostic}:{atk:result.atk,def:result.def,hp:result.hp}});
                    }
                    return pixels;
                  };
                }""")
            page.locator('#bulkAnalyse').click()
            expect(page.locator('#bulkVideoStatus')).to_have_text(re.compile(r'^(?:Scan finished|Video analysis stopped|Video scan stopped)'),timeout=420000)
            expect(page.get_by_role('dialog')).to_be_visible()
            output=page.evaluate("""() => ({
              rows:bulkState.rows.map(({name,time,atk,def,hp})=>({name,time,ivs:[atk,def,hp]})),
              events:bulkState.logs.filter(x=>['video-metadata','scan-summary','scan-error'].includes(x.stage)),
              revision:stageRevision, snapshots:window.pcFixtureSnapshots || []
            })""")
            if webkit: print('Scanner frame samples:',output['snapshots'],flush=True)
            if webkit:
                assert output['snapshots'] and all(s['attached'] and s['background'][3]==255 for s in output['snapshots']), output
                expect(page.locator('dialog[open] video')).to_have_count(0)
            assert output['revision']==0,output
            assert [r['name'] for r in output['rows']]==['Eevee','Pikachu'],output
            assert output['rows'][0]['time']<60<=output['rows'][1]['time'],output
            assert all(r['ivs']==[15,8,4] for r in output['rows']),output
            assert any(x['stage']=='scan-summary' and x['samples']==1200 for x in output['events']),output
            assert all(method in ('GET','HEAD') for method,_ in requests),requests
            browser.close()
    finally: server.terminate();server.wait(timeout=5)
print('PASS: two-minute signed-in '+(('WebKit '+clip.suffix) if webkit else 'Chromium VP8')+' scan; both appraisal segments decoded and recognised, nothing imported.')
