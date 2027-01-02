"""Actual packaged OCR on synthetic images; verify released scratch canvases and exact original bytes."""
from datetime import datetime
from io import BytesIO
import hashlib
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright

port = os.environ.get('PC_BROWSER_FIXTURE_PORT', '9115')
base = 'http://127.0.0.1:' + port
font = os.environ.get('PC_TEST_FONT', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_BROWSER_FIXTURE_PORT': port, 'PC_ACCOUNT_BETA_FIXTURE': '1',
    'PC_PAIRED_RELEASE_FIXTURE': '1',
})

def png(name):
    w, h = 886, 1920
    im = Image.new('RGB',(w,h),(222,222,222))
    draw = ImageDraw.Draw(im)
    for text, y, size in [('CP 452',120,72),(name,480,72),('82 / 82 HP',555,56),
                          ('This '+name+' was caught.',1720,48)]:
        draw.text((w//2,y),text,fill='black',anchor='mt',font=ImageFont.truetype(font,size))
    for position, value in zip([.776,.818,.86],[15,8,4]):
        y = round(h*position)
        x0,x1 = round(w*.118),round(w*.465)
        draw.rectangle((x0,y-8,x1,y+8),fill=(175,175,179))
        draw.rectangle((x0,y-8,x0+round((x1-x0)*value/15)-1,y+8),fill=(231,135,85))
    output = BytesIO()
    im.save(output, format='PNG')
    return output.getvalue()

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
        ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        ctx.add_cookies([{'name':'fixture','value':os.environ.get('PC_OCR_ACCOUNT','B' if webkit else 'A'),'url':base}])
        methods=[]
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/', 'blob:'+base+'/')) else r.abort())
        page=ctx.new_page()
        page.bring_to_front()
        page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T18:03:00+10:00'))
        page.on('request',lambda r:methods.append(r.method))
        page.on('response',lambda r:print('OCR asset',r.status,r.url.split('/')[-1],flush=True) if '/account-ocr/' in r.url else None)
        page.on('pageerror',lambda exc:print('Page error',exc,flush=True))
        assert page.goto(base+'/?collection=1').status==200
        page.locator('html[data-stage-open]').wait_for(state='attached')
        before=page.evaluate('()=>[data.pokemon.length,stagePhotos.size,stageRevision]')
        page.evaluate('''()=>{
          bulkGuide();
          const release=bulkReleaseScratchCanvas;
          window.scratchSizes=[];
          bulkReleaseScratchCanvas=c=>{if(c){const before=[c.width,c.height];release(c);scratchSizes.push([before,[c.width,c.height]])}};
        }''')
        eevee,pikachu=png('Eevee'),png('Pikachu')
        page.locator('#bulkImageFiles').set_input_files([
            {'name':'generated-eevee.png','mimeType':'image/png','buffer':eevee},
            {'name':'invalid.png','mimeType':'image/png','buffer':b'not a PNG'},
            {'name':'generated-pikachu.png','mimeType':'image/png','buffer':pikachu},
        ])
        go=page.locator('#bulkAnalyseImages')
        expect(go).to_be_enabled(timeout=30000)
        go.dispatch_event('click')
        page.wait_for_function("()=>bulkState.logs.some(entry=>entry.stage==='image-scan-start')",timeout=30000)
        page.wait_for_function('()=>!bulkState.busy',timeout=360000)
        result=page.evaluate('''()=>({
          rows:bulkState.rows.map(x=>({name:x.name,index:x.screenshotIndex,count:x.screenshotCount,include:x.include})),
          log:bulkState.logs,
          storage:[data.pokemon.length,stagePhotos.size,stageRevision]
        })''')
        assert result['rows']==[
            {'name':'Eevee','index':1,'count':3,'include':False},
            {'name':'Pikachu','index':3,'count':3,'include':False},
        ],result
        assert len([x for x in result['log'] if x['stage']=='image-error' and x['index']==1])==1,result
        assert result['storage']==before and all(m in ('GET','HEAD') for m in methods),result
        scratch=page.evaluate('scratchSizes')
        assert len(scratch)>=8,scratch
        assert all(before[0]>0 and before[1]>0 and after==[0,0] for before,after in scratch),scratch
        hashes=page.evaluate('''async()=>Promise.all(bulkState.rows.map(async row=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await row.blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('')))''')
        assert hashes==[hashlib.sha256(eevee).hexdigest(),hashlib.sha256(pikachu).hexdigest()]
        print('PASS: actual packaged OCR recognises both generated Pokémon, releases '+str(len(scratch))+' temporary canvas stores, preserves exact source PNG hashes, no writes.',flush=True)
        expect(page.locator('#bulkVideoStatus')).to_have_text('No result for screenshot 2. Review 2 results. No Pokémon were imported.')
        if os.environ.get("PC_VERIFY_EMPTY_SCAN_ADVICE") == "1":
            # A real all-unreadable screenshot batch must never give video instructions.
            page.locator("#bulkCancel").dispatch_event("click")
            discard = page.get_by_role("button", name="Discard review", exact=True)
            expect(discard).to_be_visible()
            discard.dispatch_event("click")
            expect(page.locator("#modal")).to_be_hidden()
            page.evaluate("bulkGuide()")
            page.locator("#bulkImageFiles").set_input_files(
                {"name":"corrupt-sample.png","mimeType":"image/png","buffer":b"not a PNG"})
            expect(go).to_be_enabled()
            go.dispatch_event("click")
            page.wait_for_function("()=>bulkState.logs.some(entry=>entry.stage==='image-scan-summary') && !bulkState.busy",timeout=90000)
            results=page.locator("#bulkResults")
            expect(results).to_contain_text("No Pokémon were recognised in these screenshots.")
            expect(results).to_contain_text("uncropped Appraise screenshot")
            expect(results).not_to_contain_text("this video")
            expect(page.locator("#bulkVideoStatus")).to_contain_text("No Pokémon were imported.")
            expect(page.get_by_role("button",name="Import selected Pokémon")).to_have_count(0)
            assert page.evaluate("()=>[data.pokemon.length,stagePhotos.size,stageRevision]")==before
            assert all(m in ("GET","HEAD") for m in methods)
            # Exercise only the video empty-review UI, not text recognition.
            page.evaluate("()=>{bulkState.imageFiles=[];bulkState.file=new File([], 'empty.mp4',{type:'video/mp4'});bulkReview()}")
            expect(results).to_contain_text("No Pokémon were recognised in this video.")
            expect(results).to_contain_text("try a short clip first.")
            expect(results).not_to_contain_text("these screenshots")
            expect(page.get_by_role("button",name="Import selected Pokémon")).to_have_count(0)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
print(f'PASS: real {engine.name} OCR identified both surviving PNGs and isolated the unreadable image without importing.')
