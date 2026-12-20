"""Verify image refresh never reimports or saves the signed-in collection."""
import base64
from io import BytesIO
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from PIL import Image
from playwright.sync_api import sync_playwright, expect

origin = 'http://127.0.0.1:8794'
sample = BytesIO()
Image.new('RGB', (100, 120), '#e4adfe').save(sample, format='PNG')
png = sample.getvalue()
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'],
                          env={**os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1'})
try:
    for _ in range(100):
        try:
            urlopen(origin+'/', timeout=.3)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError('Fixture did not start')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
        ctx = browser.new_context(viewport={'width':320,'height':780}, is_mobile=True, has_touch=True)
        ctx.add_cookies([{'name':'fixture','value':'A','url':origin}])
        lost_art = []
        retried_art = [False]
        def routing(route):
            url = route.request.url
            if url.startswith(origin+'/'):
                return route.continue_()
            if url.startswith('https://raw.githubusercontent.com/PokeAPI/sprites/'):
                if 'pc-image-retry=' in url or retried_art[0]:
                    retried_art[0] = True
                    return route.fulfill(status=200, content_type='image/png', body=png)
                lost_art.append(url)
                return route.fulfill(status=503, body='Synthetic temporary image failure')
            return route.abort()
        ctx.route('**/*', routing)
        page = ctx.new_page()
        page.goto(origin+'/?collection=1')
        page.get_by_role('button',name='Pokémon',exact=True).click()
        page.get_by_role('button',name='+ Add Pokémon').click()
        page.locator('#editform [name=name]').fill('Eevee')
        for field, value in {'cp':'452','atk':'15','def':'8','hp':'4'}.items():
            page.locator(f'#editform [name={field}]').fill(value)
        page.locator('#editform').get_by_role('button',name='Save',exact=True).click()
        eevee = page.get_by_role('button',name='View Eevee details',exact=True)
        expect(eevee.locator('[data-poke-photo]')).to_be_visible()
        page.wait_for_function('() => !document.querySelector("#pokeList img.poke-artwork")')
        assert lost_art
        before = page.evaluate('''()=>JSON.stringify({data,draft:stageDraft,saved:stageSaved,revision:stageRevision})''')
        page.get_by_role('button',name='Refresh images',exact=True).click()
        expect(eevee.locator('img.poke-artwork')).to_be_visible()
        page.wait_for_function('() => document.querySelector("#pokeList img.poke-artwork")?.naturalWidth>0')
        after = page.evaluate('''()=>JSON.stringify({data,draft:stageDraft,saved:stageSaved,revision:stageRevision})''')
        assert before==after, 'Refresh must not write collection, edit the draft, or publish a revision'
        page.evaluate('''encoded=>{
          const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
          bulkGuide();bulkState.cancel=false;
          bulkState.rows=[{name:'Wooloo',cp:'386',atk:'9',def:'11',hp:'12',
                           time:0,blob:new Blob([bytes],{type:'image/png'}),include:false}];
          bulkReview();
        }''',base64.b64encode(png).decode())
        page.get_by_role('button',name='Select all ready').click()
        page.on('dialog',lambda dialog: dialog.accept())
        page.get_by_role('button',name='Import selected Pokémon').click()
        page.get_by_role('button',name='Add to collection',exact=True).click()
        tile = page.get_by_role('button',name='View Wooloo details',exact=True)
        expect(tile.locator('img[data-saved-poke-photo]')).to_be_visible()
        page.wait_for_function('() => document.querySelector("#pokeList img[data-saved-poke-photo]")?.naturalWidth>0')
        assert page.evaluate('''()=>stagePhotos.size===1 && stageRevision===0 &&
                                  data.pokemon.filter(p=>p.name==='Wooloo').length===1''')
        expect(eevee.locator('img.poke-artwork')).to_be_visible()
        # An actual account save is separate. Use only the loopback fixture.
        if page.get_by_role('button',name='Account',exact=True).get_attribute('aria-expanded')!='true':
            page.get_by_role('button',name='Account',exact=True).click()
        page.get_by_role('button',name='Save to account').click()
        expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
        page.route('**/photo?*',lambda route:route.fulfill(status=503,body='Temporary photo failure'))
        page.reload()
        page.get_by_role('button',name='Pokémon',exact=True).click()
        expect(tile.get_by_text('Saved appraisal couldn’t load.')).to_be_visible()
        page.unroute('**/photo?*')
        revision = page.evaluate('stageRevision')
        page.get_by_role('button',name='Refresh images',exact=True).click()
        expect(tile.locator('img[data-saved-poke-photo]')).to_be_visible()
        assert page.evaluate('stageRevision')==revision
        before_recovery=page.evaluate("JSON.stringify(data)")
        page.evaluate('''encoded=>{
          const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
          bulkGuide();bulkState.cancel=false;
          bulkState.rows=[
            {name:'Eevee',cp:'452',atk:'15',def:'8',hp:'4',time:0,blob:new Blob([bytes],{type:'image/png'}),include:true},
            {name:'Wooloo',cp:'386',atk:'9',def:'11',hp:'12',time:1,blob:new Blob([bytes],{type:'image/png'}),include:true}
          ];bulkReview();
        }''',base64.b64encode(png).decode())
        page.get_by_role('button',name='Find existing Pokémon for photos').click()
        expect(page.locator('[data-photo-recovery] [role=status]')).to_contain_text('1 unique')
        expect(page.locator('[data-photo-recovery] li')).to_contain_text('Eevee')
        page.get_by_role('button',name='Attach matched photos only').click()
        expect(page.locator('[data-photo-recovery] [role=status]')).to_contain_text('Attached 1 appraisal')
        assert page.evaluate('stageRevision')==revision
        assert page.evaluate('JSON.stringify(data)')==before_recovery
        assert page.evaluate("stagePhotos.size===1 && stagePhotos.has(data.pokemon.find(p=>p.name==='Eevee').id)")
        expect(eevee.locator('img[data-saved-poke-photo]')).to_be_attached()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=8)
print('PASS: collection refresh retries artwork and photos without modifying data; imports show saved frames automatically.')
