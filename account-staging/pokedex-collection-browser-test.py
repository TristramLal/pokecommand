"""Read-only collection badges through the shared signed-in app."""
import os, subprocess, time
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

port=os.getenv('PC_BROWSER_FIXTURE_PORT','8896')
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
        for identity, owned in (('A',True),('B',False)):
            ctx=browser.new_context(viewport={'width':320,'height':790},is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
            page=ctx.new_page()
            page.bring_to_front()
            page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T18:03:00+10:00'))
            page.goto(origin+'/?collection=1')
            page.locator('html[data-stage-open]').wait_for(state='attached')
            page.evaluate("""owned=>{data.pokemon=owned?[
             {id:'dex-a1',name:'Crowned Sword Zacian',flags:'Shiny'},
             {id:'dex-a2',name:'Kyurem Black'},
             {id:'dex-a3',name:'Charmander',flags:'Shiny'},
             {id:'dex-a4',name:'Charmander',flags:'Shadow'},
             {id:'dex-a5',name:'Rattata',form:'Alolan'},
             {id:'dex-a6',name:'Charmander',flags:'Shiny, Purified'},
             {id:'dex-a7',name:'Necrozma'},
             {id:'dex-a8',name:'Dusk Mane Necrozma'}
            ]:[{id:'dex-b1',name:'Pikachu'}];}""",owned)
            # Open the two views without waiting on mouse layout stability.
            # The candidate filter recovery below is tested with a real touch tap.
            page.locator('[data-tab="Pokémon"]').dispatch_event("click")
            page.locator('#pokemonOpenDex').dispatch_event("click")
            search=page.get_by_role('searchbox')
            expect(search).to_be_visible()
            status=page.get_by_role('combobox',name='Collection status')
            def badge():
                return page.locator('.dex-result .dex-collected')
            clear_query=page.get_by_role('button',name='Clear search',exact=True)
            expect(clear_query).to_have_count(0)
            reset=page.get_by_role('button',name='Clear search and filters',exact=True)
            expect(reset).to_have_count(0)
            search.fill('Zacian')
            expect(reset).to_be_visible()
            reset.click()
            expect(search).to_have_value('')
            expect(search).to_be_focused()
            expect(reset).to_have_count(0)
            search.fill('Zacian')
            expect(badge()).to_have_count(1 if owned else 0)
            status.select_option('collected')
            expect(page.locator('.dex-result')).to_have_count(1 if owned else 0)
            status.select_option('missing')
            expect(page.locator('.dex-result')).to_have_count(0 if owned else 1)
            status.select_option('')
            page.locator('.dex-result').first.click()
            detail=page.locator('.dex-detail')
            expect(detail.locator('.dex-collected')).to_have_count(0)
            page.get_by_role('combobox',name='Pokémon form').select_option('crownedsword')
            expect(detail.locator('.dex-collected')).to_have_count(2 if owned else 0)
            page.get_by_role('button',name='Back to results',exact=False).click()
            search.fill('Black Kyurem')
            expect(badge()).to_have_count(1 if owned else 0)
            search.fill('Rattata Alola')
            expect(badge()).to_have_count(1 if owned else 0)
            search.fill('Charmander')
            expect(badge()).to_have_count(1 if owned else 0)
            category=page.get_by_role('combobox',name='Form category')
            category.select_option('Shadow')
            expect(badge()).to_have_count(1 if owned else 0)
            page.get_by_label('Shiny recorded',exact=False).check()
            expect(badge()).to_have_count(0)  # separate shiny and shadow entries are not a Shiny Shadow
            category.select_option('Purified')
            expect(badge()).to_have_count(1 if owned else 0)
            scope=page.get_by_text('Missing checks species by default.',exact=False)
            expect(scope).to_be_hidden()
            page.get_by_label('Shiny recorded',exact=False).uncheck()
            category.select_option('')
            status.select_option('missing')
            expect(scope).to_be_visible()
            search.fill('Necrozma')
            expect(page.locator('.dex-result')).to_have_count(0 if owned else 1)
            search.fill('800')
            expect(page.locator('.dex-result')).to_have_count(0 if owned else 1)
            status.select_option('missing-forms')
            expect(page.get_by_text('Checks each documented form',exact=False)).to_be_visible()
            expect(page.get_by_role('button',name='Necrozma · Dawn Wings',exact=True)).to_be_visible()
            expect(page.get_by_role('button',name='Necrozma · Dusk Mane',exact=True)).to_have_count(0 if owned else 1)
            expect(page.get_by_role('button',name='Necrozma · Standard',exact=True)).to_have_count(0 if owned else 1)
            expect(page.get_by_role('button',name='Necrozma · Ultra',exact=True)).to_have_count(0)
            search.fill('Zacian')
            expect(page.get_by_role('button',name='Zacian · Hero of Many Battles',exact=True)).to_be_visible()
            expect(page.get_by_role('button',name='Zacian · Crowned Sword',exact=True)).to_have_count(0 if owned else 1)
            status.select_option('missing')
            search.fill('Necrozma')
            category.select_option('Fusion')
            expect(page.get_by_role('button',name='Necrozma · Dawn Wings',exact=True)).to_be_visible()
            expect(page.get_by_role('button',name='Necrozma · Dusk Mane',exact=True)).to_have_count(0 if owned else 1)
            category.select_option('')
            search.fill('Dawn Wings')
            expect(page.get_by_role('button',name='Necrozma · Dawn Wings',exact=True)).to_be_visible()
            status.select_option('')
            expect(scope).to_be_hidden()
            type_filter=page.get_by_role('combobox',name='Type',exact=True)
            type_filter.select_option('Fire')
            unverified=page.get_by_label('Include species with unverified release',exact=False)
            if os.environ.get('PC_DEX_VERIFY_FILTER_RESET')=='1':
                search.fill('Zacian')
                status.select_option('collected')
                unverified.check()
                recover=page.get_by_role('button',name='Clear filters, keep search',exact=True)
                expect(page.locator('.dex-result')).to_have_count(0)
                expect(recover).to_be_visible()
                recover.tap(timeout=45000)
                expect(search).to_have_value('Zacian')
                expect(type_filter).to_have_value('')
                expect(type_filter).to_be_focused()
                expect(status).to_have_value('')
                expect(category).to_have_value('')
                expect(unverified).not_to_be_checked()
                expect(page.locator('.dex-result')).to_have_count(1)
                expect(badge()).to_have_count(1 if owned else 0)
                expect(recover).to_have_count(0)
                search.fill('not-a-pokemon-1234')
                expect(page.locator('.dex-result')).to_have_count(0)
                expect(recover).to_have_count(0)
                type_filter.select_option('Fire')
            unverified.check()
            status.select_option('missing')
            search.fill('not-a-pokemon-1234')
            expect(clear_query).to_be_visible()
            expect(page.locator('.dex-result')).to_have_count(0)
            clear_query.tap(timeout=45000)
            expect(search).to_have_value('')
            expect(search).to_be_focused()
            expect(clear_query).to_have_count(0)
            expect(type_filter).to_have_value('Fire')
            expect(status).to_have_value('missing')
            expect(unverified).to_be_checked()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            search.fill('not-a-pokemon-1234')
            reset=page.get_by_role('button',name='Clear search and filters',exact=True)
            expect(reset).to_be_visible()
            reset.click()
            for control in (search,status,category,type_filter):
                expect(control).to_have_value('')
            expect(unverified).not_to_be_checked()
            expect(page.get_by_label('Shiny recorded',exact=False)).not_to_be_checked()
            expect(search).to_be_focused()
            expect(page.locator('.dex-result')).to_have_count(36)
            expect(reset).to_have_count(0)
            assert page.evaluate('stageRevision')==0
            assert page.evaluate('data.pokemon.length')==(8 if owned else 1)
            assert page.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth')
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: collection badges, exact forms, variant filters and account isolation; no writes.')
