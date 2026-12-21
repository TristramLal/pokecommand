"""Generated JPEG regression for a lock in the middle of video import."""
from io import BytesIO
from datetime import datetime
import os, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from base64 import b64encode

port=os.getenv('PC_BROWSER_FIXTURE_PORT','8828')
origin=f'http://127.0.0.1:{port}'
legacy=os.getenv('PC_PHOTO_EXPECT_LEGACY')=='1'
webkit=os.getenv('PC_CARD_WEBKIT')=='1'
image=BytesIO()
Image.new('RGB',(160,320),'#f19174').save(image,format='JPEG')
payload=b64encode(image.getvalue()).decode()
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
    for _ in range(200):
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
            page.bring_to_front()
            page.clock.set_fixed_time(datetime.fromisoformat("2026-12-21T18:03:00+10:00"))
            assert page.goto(origin+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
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
              bulkState.rows=Array.from({length:11},(_,i)=>({
                name:['Eevee','Wooloo','Pikachu','Treecko','Chikorita','Mudkip','Necrozma','Zacian','Kyogre','Groudon','Xurkitree'][i],
                cp:String(400+i),atk:'9',def:'11',hp:'12',time:i,blob:photo,include:true
              }));
              bulkReview();
            }""",payload)
            requests=[]
            page.on('request',lambda request:requests.append(request.method))
            if not legacy:
                import_button=page.get_by_role('button',name='Import selected Pokémon')
                feedback=page.locator('#bulkImportFeedback')
                checkbox=page.locator('[data-bulk-include="0"]')
                first_cp=page.locator('[data-bulk-row="0"][data-bulk-field="cp"]')
                second_hp=page.locator('[data-bulk-row="1"][data-bulk-field="hp"]')
                confirmation=page.get_by_role('group',name='Confirm Pokémon import')
                page.get_by_role('button',name='Clear selection').click()
                import_button.click()
                expect(feedback).to_have_text('Nothing was added. Select at least one complete Pokémon.')
                expect(feedback).to_be_focused()
                expect(confirmation).to_have_count(0)
                first_cp.fill('8')
                second_hp.fill('19')
                checkbox.check()
                page.locator('[data-bulk-include="1"]').check()
                import_button.click()
                expect(feedback).to_contain_text('Row 1: valid name and CP required')
                expect(feedback).to_contain_text('Row 2: all three IVs must be 0–15')
                assert '\n' in feedback.inner_text()
                expect(first_cp).to_have_value('8')
                expect(second_hp).to_have_value('19')
                expect(checkbox).to_be_checked()
                expect(confirmation).to_have_count(0)
                go_to_correction=page.get_by_role('button',name='Go to first correction',exact=True)
                issues=page.locator('.bulk-row-correction')
                first_issue=issues.get_by_text('Row 1: valid name and CP required',exact=True)
                second_issue=issues.get_by_text('Row 2: all three IVs must be 0–15',exact=True)
                expect(first_issue).to_be_visible()
                expect(second_issue).to_be_visible()
                go_to_correction.click(timeout=45000)
                expect(first_issue).to_be_focused()
                first_cp.fill('400')
                expect(first_issue).to_have_count(0)
                go_to_correction.click(timeout=45000)
                expect(second_issue).to_be_focused()
                second_hp.fill('12')
                expect(go_to_correction).to_have_count(0)
                assert page.evaluate('()=>data.pokemon.length===0 && stagePhotos.size===0 && stageRevision===0')
                assert all(method in ('GET','HEAD') for method in requests),requests
                page.get_by_role('button',name='Select all ready').click()
                import_button.click()
                expect(feedback).to_be_hidden()
                expect(confirmation).to_be_visible()
                first_cp.fill('7')
                confirmation.get_by_role('button',name='Add to collection').click()
                expect(feedback).to_contain_text('Row 1: valid name and CP required')
                expect(confirmation).to_have_count(0)
                expect(first_cp).to_have_value('7')
                assert page.evaluate('()=>data.pokemon.length===0 && stagePhotos.size===0 && stageRevision===0')
                assert all(method in ('GET','HEAD') for method in requests),requests
                assert not messages,messages
                first_cp.fill('400')
                print('PASS: invalid or empty selection stays in the review without native alerts or writes for '+identity,flush=True)
            page.get_by_role('button',name='Import selected Pokémon').click()
            if not legacy:
                expect(page.get_by_role('group',name='Confirm Pokémon import')).to_be_visible()
                assert page.evaluate('()=>data.pokemon.length===0 && stagePhotos.size===0')
                page.get_by_role('button',name='Back to review',exact=True).click()
                expect(page.get_by_role('group',name='Confirm Pokémon import')).to_have_count(0)
                assert page.evaluate('()=>data.pokemon.length===0 && bulkState.rows.length===11')
                page.get_by_role('button',name='Import selected Pokémon').click()
                page.get_by_role('button',name='Add to collection',exact=True).click()
            page.wait_for_function('()=>!bulkState.busy')
            if legacy:
                assert any('11 appraisal image(s) could not be saved' in m for m in messages),messages
                assert page.evaluate('()=>data.pokemon.length===11 && stagePhotos.size===0 && stageRevision===0')
                ctx.close()
                continue
            assert page.evaluate('()=>data.pokemon.length===0 && stagePhotos.size===0 && stageRevision===0')
            assert all(method in ('GET','HEAD') for method in requests)
            page.evaluate('async()=>await stageRecheck()')
            expect(page.locator('#bulkImportFeedback')).to_contain_text('Nothing was added.')
            expect(page.locator('#modal')).to_be_visible()
            assert page.evaluate('()=>bulkState.rows.length===11')
            page.get_by_role('button',name='Import selected Pokémon').click()
            if not legacy: page.get_by_role('button',name='Add to collection',exact=True).click()
            expect(page.locator('#modal')).to_be_hidden()
            assert page.evaluate('()=>data.pokemon.length===11 && stagePhotos.size===11 && stageRevision===0')
            assert all(method in ('GET','HEAD') for method in requests)
            assert not messages,messages
            expect(page.locator('#bulkImportDone')).to_contain_text('Added 11 Pokémon')
            account=page.get_by_role('button',name='Account',exact=True)
            if account.get_attribute('aria-expanded')!='true': account.click()
            page.locator('#stage-save').click(timeout=25000)
            expect(page.locator('#stage-status')).to_have_text('Account collection saved.',timeout=22000)
            page.reload()
            page.get_by_role('button',name='Pokémon',exact=True).click()
            expect(page.locator('#pokeList img[data-saved-poke-photo]')).to_have_count(11,timeout=22000)
            assert page.evaluate('()=>stageRevision===1 && stageRemoteIds.size===11')
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: '+('prior build reproduces 11 missing images' if legacy else 'interrupted import changes nothing; retry saves 11 images without duplicates for both invites'))
