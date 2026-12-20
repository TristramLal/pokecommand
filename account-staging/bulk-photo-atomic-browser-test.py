"""Generated JPEG regression for a lock in the middle of video import."""
from io import BytesIO
import os, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from base64 import b64encode

origin='http://127.0.0.1:8828'
legacy=os.getenv('PC_PHOTO_EXPECT_LEGACY')=='1'
webkit=os.getenv('PC_CARD_WEBKIT')=='1'
image=BytesIO()
Image.new('RGB',(160,320),'#f19174').save(image,format='JPEG')
payload=b64encode(image.getvalue()).decode()
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':'8828','PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
    for _ in range(100):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('fixture did not start')
    with sync_playwright() as pw:
        browser=(pw.webkit.launch(executable_path=os.getenv('PC_WEBKIT')) if webkit
                 else pw.chromium.launch(executable_path=os.getenv('PC_CHROMIUM')))
        for identity in (['A'] if legacy else ['A','B']):
            ctx=browser.new_context(viewport={'width':390,'height':845},is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
            page=ctx.new_page()
            page.clock.set_fixed_time(1797213600000)
            page.goto(origin+'/?collection=1')
            page.get_by_role('button',name='Pokémon',exact=True).click()
            messages=[]
            def accept(dialog):
                messages.append(dialog.message)
                dialog.accept()
            page.on('dialog',accept)
            page.evaluate("""encoded=>{
              const photo=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/jpeg'});
              const slice=photo.slice.bind(photo);
              let interrupt=true;
              Object.defineProperty(photo,'slice',{value:(...args)=>{
                const result=slice(...args);
                if(interrupt){interrupt=false;stageHide();}
                return result;
              }});
              bulkGuide();bulkState.cancel=false;
              bulkState.rows=Array.from({length:6},(_,i)=>({
                name:['Eevee','Wooloo','Pikachu','Treecko','Chikorita','Mudkip'][i],
                cp:String(400+i),atk:'9',def:'11',hp:'12',time:i,blob:photo,include:true
              }));
              bulkReview();
            }""",payload)
            requests=[]
            page.on('request',lambda request:requests.append(request.method))
            page.get_by_role('button',name='Import selected Pokémon').click()
            page.wait_for_function('()=>!bulkState.busy')
            if legacy:
                assert any('6 appraisal image(s) could not be saved' in m for m in messages),messages
                assert page.evaluate('()=>data.pokemon.length===6 && stagePhotos.size===0 && stageRevision===0')
                ctx.close()
                continue
            assert page.evaluate('()=>data.pokemon.length===0 && stagePhotos.size===0 && stageRevision===0')
            assert all(method in ('GET','HEAD') for method in requests)
            page.evaluate('async()=>await stageRecheck()')
            expect(page.locator('#bulkVideoStatus')).to_contain_text('Nothing was added.')
            expect(page.locator('#modal')).to_be_visible()
            assert page.evaluate('()=>bulkState.rows.length===6')
            page.get_by_role('button',name='Import selected Pokémon').click()
            expect(page.locator('#modal')).to_be_hidden()
            assert page.evaluate('()=>data.pokemon.length===6 && stagePhotos.size===6 && stageRevision===0')
            assert all(method in ('GET','HEAD') for method in requests)
            assert not any('could not be saved' in m for m in messages),messages
            account=page.get_by_role('button',name='Account',exact=True)
            if account.get_attribute('aria-expanded')!='true': account.click()
            page.locator('#stage-save').click(timeout=8000)
            expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
            page.reload()
            page.get_by_role('button',name='Pokémon',exact=True).click()
            expect(page.locator('#pokeList img[data-saved-poke-photo]')).to_have_count(6)
            assert page.evaluate('()=>stageRevision===1 && stageRemoteIds.size===6')
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: '+('prior build reproduces six missing images' if legacy else 'interrupted import changes nothing; retry saves six images without duplicates for both invites'))
