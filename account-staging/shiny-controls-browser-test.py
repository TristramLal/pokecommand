"""Exercise Shiny controls from the signed-in PokéCommand app with synthetic accounts."""
import os, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

port=os.getenv('PC_BROWSER_FIXTURE_PORT','8902')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
    for _ in range(100):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('fixture did not start')
    with sync_playwright() as pw:
        browser=(pw.webkit.launch(executable_path=os.getenv('PC_WEBKIT')) if os.getenv('PC_CARD_WEBKIT')=='1'
                 else pw.chromium.launch(executable_path=os.getenv('PC_CHROMIUM')))
        def fresh_device(identity):
            device=browser.new_context(viewport={'width':350,'height':790},is_mobile=True,has_touch=True)
            device.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            device.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
            opened=device.new_page()
            opened.goto(origin+'/?collection=1')
            opened.locator('html[data-stage-open]').wait_for(state='attached')
            return device,opened

        for identity in ('A','B'):
            ctx,page=fresh_device(identity)
            page.locator('[data-tab="Pokémon"]').click()
            page.get_by_role('button',name='+ Add Pokémon',exact=True).click()
            dialog=page.locator('#modal')
            btn=dialog.get_by_role('button',name='Shiny',exact=True)
            expect(btn).to_have_attribute('aria-pressed','false')
            dialog.locator('[name="name"]').fill('Charmander')
            dialog.locator('[name="flags"]').fill('Shadow, Favourite, Not shiny')
            for iv in ('atk','def','hp'):
                dialog.locator(f'[name="{iv}"]').fill('15')
            btn.click()
            expect(btn).to_have_attribute('aria-pressed','true')
            dialog.get_by_role('button',name='Save',exact=True).click()
            assert page.evaluate('data.pokemon.map(p=>p.flags)')==['Shadow, Favourite, Not shiny, Shiny']
            assert page.evaluate('stageRevision')==0

            page.locator('.filter-panel summary').click()
            status_filter=page.get_by_label('Special status')
            tile=page.get_by_role('button',name='View Charmander details',exact=True)
            for choice in ('Shiny','Shundo'):
                status_filter.select_option(choice)
                expect(tile).to_be_visible()
            tile.click()
            expect(btn).to_have_attribute('aria-pressed','true')
            btn.click()
            expect(btn).to_have_attribute('aria-pressed','false')
            expect(dialog.locator('[data-value="flags"]')).to_have_text('Shadow, Favourite, Not shiny')
            dialog.locator('#detailEdit').click()
            btn.click()
            dialog.locator('#detailCancel').click()
            expect(btn).to_have_attribute('aria-pressed','false')
            assert page.evaluate('data.pokemon.map(p=>p.flags)')==['Shadow, Favourite, Not shiny']
            dialog.locator('#detailClose').click()
            for choice in ('Shiny','Shundo'):
                status_filter.select_option(choice)
                expect(tile).to_have_count(0)
            status_filter.select_option('')
            expect(tile).to_be_visible()
            tile.click()
            btn.click()
            expect(btn).to_have_attribute('aria-pressed','true')
            dialog.locator('#detailClose').click()

            # Appraisal review uses the same add control without assuming Shininess from OCR.
            page.evaluate("()=>{appraisalDraft={name:'Eevee'};openAppraisalReview();}")
            expect(btn).to_have_attribute('aria-pressed','false')
            btn.click()
            dialog.get_by_role('button',name='Save',exact=True).click()
            expect(dialog.get_by_role('heading',name='Edit Pokémon',exact=True)).to_be_visible()
            expect(btn).to_have_attribute('aria-pressed','true')
            dialog.get_by_role('button',name='Cancel',exact=True).click()
            assert page.evaluate('stageRevision')==0
            page.evaluate("document.getElementById('stage-save').click()")
            page.wait_for_function('()=>stageRevision===1 && stageSaved===stageDraft',timeout=10000)
            page.reload()
            page.locator('html[data-stage-open]').wait_for(state='attached')
            assert page.evaluate('data.pokemon.map(p=>p.flags)')==['Shadow, Favourite, Not shiny, Shiny','Shiny']
            page.locator('[data-tab="Pokémon"]').click()
            if not page.locator('.filter-panel').evaluate('el=>el.open'):
                page.locator('.filter-panel summary').click()
            status_filter.select_option('Shundo')
            expect(tile).to_be_visible()
            expect(page.locator('#pokeList [data-tile-id]')).to_have_count(1)
            status_filter.select_option('')
            page.locator('#pokemonOpenDex').click()
            page.get_by_role('searchbox').fill('Shiny Charmander')
            expect(page.locator('.dex-result .dex-collected')).to_have_text('✓ Shiny collected')
            # Both bulk file entry points use the same review.
            page.locator('#pokemonOpenCollection').click()
            page.evaluate("""async()=>{
             const canvas=document.createElement('canvas');canvas.width=48;canvas.height=48;
             const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
             bulkGuide();bulkState.cancel=false;
             bulkState.rows=[
              {name:'Squirtle',cp:'400',atk:'9',def:'11',hp:'12',flags:'Shadow',time:1,blob,include:true},
              {name:'Treecko',cp:'500',atk:'9',def:'11',hp:'12',flags:'Favourite',time:2,blob,include:false}
             ];bulkReview();
            }""")
            first=page.get_by_role('button',name='Shiny for candidate 1',exact=True)
            second=page.get_by_role('button',name='Shiny for candidate 2',exact=True)
            first.click();second.click()
            expect(first).to_have_attribute('aria-pressed','true')
            expect(second).to_have_attribute('aria-pressed','true')
            assert page.evaluate("()=>[...document.querySelectorAll('[data-bulk-include]')].map(x=>x.checked)")==[True,False]
            assert page.evaluate('()=>data.pokemon.length===2 && stageRevision===1')
            page.get_by_role('button',name='Import selected Pokémon').click()
            first.click()
            page.get_by_role('button',name='Add to collection',exact=True).click()
            expect(page.locator('#bulkImportFeedback')).to_contain_text('selection changed')
            assert page.evaluate('()=>data.pokemon.length===2 && stagePhotos.size===0')
            first.click()
            page.get_by_role('button',name='Import selected Pokémon').click()
            page.get_by_role('button',name='Add to collection',exact=True).click()
            expect(dialog).to_be_hidden()
            assert page.evaluate('()=>data.pokemon.map(p=>p.flags)')==['Shadow, Favourite, Not shiny, Shiny','Shiny','Shadow, Shiny']
            assert page.evaluate('()=>stagePhotos.size===1 && stageRevision===1')
            # An independent install sees the new Shiny only after explicit save.
            before,old=fresh_device(identity)
            assert old.evaluate("()=>!data.pokemon.some(p=>p.name==='Squirtle')")
            before.close()
            page.evaluate("document.getElementById('stage-save').click()")
            page.wait_for_function('()=>stageRevision===2 && stageSaved===stageDraft',timeout=10000)
            synced,fresh=fresh_device(identity)
            assert fresh.evaluate("()=>data.pokemon.find(p=>p.name==='Squirtle').flags")== 'Shadow, Shiny'
            fresh.locator('[data-tab="Pokémon"]').click()
            fresh.locator('#pokemonOpenDex').click()
            fresh.get_by_role('searchbox').fill('Shiny Squirtle')
            expect(fresh.locator('.dex-result .dex-collected')).to_have_text('✓ Shiny collected')
            synced.close()
            if identity=='A':
                other,empty=fresh_device('B')
                assert empty.evaluate('()=>data.pokemon.length===0 && stageRevision===0')
                other.close()
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: add, detail, appraisal and bulk controls preserve flags; explicit sync updates the Dex on another install without crossing accounts.')
