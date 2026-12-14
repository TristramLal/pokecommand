"""Two independent mobile browser profiles, fake local staging identities only."""
import base64, json, os, subprocess, sys, time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect
stage=Path(sys.argv[1])
source_bytes=Path(sys.argv[2]).read_bytes()
source=json.loads(source_bytes)
site='http://127.0.0.1:8794'
proc=subprocess.Popen(['node',str(stage/'account-staging/browser-server.mjs')],env={**os.environ,'PC_ENABLE_IMPORT':'1'})

def device(browser,who,width):
    ctx=browser.new_context(viewport={'width':width,'height':820},is_mobile=True,has_touch=True)
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(site+'/') else r.abort())
    ctx.add_cookies([{'name':'fixture','value':who,'url':site}])
    return ctx,ctx.new_page()
def opened(page):
    page.goto(site+'/')
    expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
def check(page,expected_profile,mon_name):
    assert page.evaluate('JSON.parse(localStorage.getItem(stageProfileKey))')==expected_profile
    assert page.evaluate('data.pokemon[0].name')==mon_name
    assert page.evaluate('data.hunts')==source['records']['hunts']
    assert page.evaluate('data.community')==source['records']['community']
    assert page.evaluate('RaidParties.list(localStorage,PARTIES_KEY)')==source['teams']
    page.get_by_role('button',name='Pokémon',exact=True).click()
    photo=page.locator('img[data-saved-poke-photo="same-id"]')
    expect(photo).to_be_visible()
    assert photo.evaluate('async im=>{await im.decode();return im.naturalWidth>0}')
    assert bytes(page.evaluate("async()=>Array.from(new Uint8Array(await (await stageLoadPhoto('same-id')).arrayBuffer()))"))==base64.b64decode(source['photos'][0]['data'])
def change_nickname(page,message):
    page.evaluate("editPokemon('same-id')")
    form=page.locator('#editform')
    form.locator('[name=nickname]').fill(message)
    form.get_by_role('button',name='Save',exact=True).click()
def change_level(page,level):
    page.get_by_role('button',name='Trainer profile',exact=True).click()
    page.locator('[name=trainerLevel]').fill(str(level))
    page.locator('#trainerProfileForm').get_by_role('button',name='Save profile').click()

try:
    for _ in range(80):
        try: urlopen(site+'/private-import/',timeout=.3)
        except HTTPError as e:
            assert e.code==403
            break
        except OSError: time.sleep(.05)
    else: raise AssertionError('Fixture server unavailable')
    has_refresh=os.environ.get('PC_TEST_REFRESH')=='1'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/tmp/chromium')
        first, a=device(browser,'A',390)
        a.goto(site+'/private-import/')
        expect(a.locator('#file')).to_be_enabled()
        a.locator('#include-recovery').check()
        a.locator('#file').set_input_files({'name':'sample-stable-backup.json','mimeType':'application/json','buffer':source_bytes})
        expect(a.get_by_text('Would add: 1 Pokémon, 1 photos, 1 hunts, 1 raid teams, 1 trainer profiles, 1 meetups',exact=True)).to_be_visible()
        a.get_by_role('button',name='Prepare reviewed import').click()
        expect(a.get_by_text('Prepared and not yet saved',exact=False)).to_be_visible()
        a.get_by_role('button',name='Confirm and add to staging').click()
        expect(a.get_by_text('Saved revision 1.',exact=False)).to_be_visible()
        opened(a)
        check(a,source['stagingProfile'],'Eevee')
        second,b=device(browser,'A',320)
        opened(b)
        check(b,source['stagingProfile'],'Eevee')
        assert b.evaluate("window.localStorage.getItem('pokecommand:data:v1')") is None
        print('PASS: separate second phone opening the same account gets the full saved sample, without a second import')
        other,c=device(browser,'B',320)
        opened(c)
        assert c.evaluate('data.pokemon.length===0 && data.hunts.length===0 && data.community.length===0 && stageRemoteIds.size===0 && RaidParties.list(localStorage,PARTIES_KEY).length===0 && readTrainerProfile().level===null')
        change_level(c,20)
        c.get_by_role('button',name='Save test snapshot').click()
        expect(c.locator('#stage-status')).to_have_text('Test snapshot saved.')
        other.close()
        b.bring_to_front()
        expect(b.get_by_text('Private staging · synthetic data only')).to_be_visible()
        change_nickname(b,'Saved from phone two')
        b.get_by_role('button',name='Save test snapshot').click()
        expect(b.locator('#stage-status')).to_have_text('Test snapshot saved.')
        a.bring_to_front()
        expect(a.get_by_text('Private staging · synthetic data only')).to_be_visible()
        change_nickname(a,'Stale phone one draft')
        if has_refresh:
            a.get_by_role('button',name='Check for saved changes').click()
            expect(a.locator('#stage-status')).to_contain_text('Unsaved staging changes are still here')
            assert a.evaluate('data.pokemon[0].nickname')=='Stale phone one draft'
        a.get_by_role('button',name='Save test snapshot').click()
        expect(a.locator('#stage-status')).to_contain_text('newer')
        a.reload()
        expect(a.get_by_text('Private staging · synthetic data only')).to_be_visible()
        assert a.evaluate('data.pokemon[0].nickname')=='Saved from phone two'
        check(a,source['stagingProfile'],'Eevee')
        print('PASS: separate account starts empty; second-phone save reaches first after reload, and stale save does not overwrite it')
        if has_refresh:
            a.get_by_role('button',name='Check for saved changes').click()
            expect(a.locator('#stage-status')).to_have_text('You have the latest saved staging copy.')
            b.bring_to_front()
            expect(b.get_by_text('Private staging · synthetic data only')).to_be_visible()
            change_nickname(b,'Second update from phone two')
            b.get_by_role('button',name='Save test snapshot').click()
            expect(b.locator('#stage-status')).to_have_text('Test snapshot saved.')
            a.bring_to_front()
            expect(a.get_by_text('Private staging · synthetic data only')).to_be_visible()
            with a.expect_navigation(wait_until='domcontentloaded'):
                a.get_by_role('button',name='Check for saved changes').click()
            expect(a.get_by_text('Private staging · synthetic data only')).to_be_visible()
            assert a.evaluate("data.pokemon[0].nickname")=='Second update from phone two'
            check(a,source['stagingProfile'],'Eevee')
            print('PASS: refresh shows latest saved revision, does not reload a local draft, and opens newer saved version on a clean phone')
        browser.close()
finally:
    proc.terminate()
    proc.wait(timeout=10)
