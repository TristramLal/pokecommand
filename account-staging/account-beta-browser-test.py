"""Generated identities against the unpublished account beta, on loopback only."""
import os, subprocess, time, random, struct, zlib, hashlib, base64
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect

url='http://127.0.0.1:8794'

def png_noise(seed=13057):
    rng=random.Random(seed)
    width=640
    row_size=width*3
    scan=b''.join(b'\0'+rng.randbytes(row_size) for _ in range(width))
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    sig=b'\x89PNG\r\n\x1a\n'
    return sig+chunk(b'IHDR',struct.pack('>IIBBBBB',width,width,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(scan))+chunk(b'IEND',b'')
original=png_noise()
assert 1024*1024<len(original)<8*1024*1024
paused=TemporaryDirectory(prefix='pokecommand-account-rehearsal-')
pause_file=Path(paused.name)/'paused'
p=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_ACCOUNT_BETA_PAUSE_FILE':str(pause_file)})
try:
 for _ in range(80):
    try: urlopen(url+'/',timeout=.3)
    except HTTPError as r:
       assert r.code==403
       break
    except OSError: time.sleep(.05)
 else: raise AssertionError('Fixture did not start.')
 with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM') or None)
    def device(person):
       c=browser.new_context(viewport={'width':320,'height':780},has_touch=True,is_mobile=True)
       c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
       c.add_cookies([{'name':'fixture','value':person,'url':url}])
       return c,c.new_page()
    def account_panel(page):
       toggle=page.get_by_role('button',name='Account',exact=True)
       if toggle.get_attribute('aria-expanded')!='true':
          toggle.click()
    a,first=device('A')
    first.goto(url+'/')
    expect(first.get_by_text('Nothing is copied or uploaded by signing in.',exact=False)).to_be_visible()
    first.get_by_role('link',name='Open my account collection').click()
    expect(first.locator('#appVersionBadge')).to_have_text('Version 0.13.118')
    expect(first.locator('#headerRegion')).to_be_visible()
    first.wait_for_function('''()=>{
      const region=document.querySelector('#headerRegion');
      const header=region.closest('header').getBoundingClientRect(), chosen=region.getBoundingClientRect();
      const style=getComputedStyle(region);
      return chosen.top-header.top>=24 && Number(style.fontWeight)>=700 && style.color==='rgb(255, 244, 250)';
    }''',timeout=5000)
    expect(first.locator('#stage-panel')).to_be_hidden()
    expect(first.get_by_role('button',name='Account',exact=True)).to_be_visible()
    # Signed-in events use the same visual cards and never write account data.
    event_url='https://pokelitee.github.io/leak-duck/events.json'
    event_start='2026-12-16T18:00:00+10:00'
    event_end='2026-12-16T19:00:00+10:00'
    def event_fixture(title,slug):
       return {'title':title,'start_time':event_start,'end_time':event_end,'is_local_time':True,
               'article_url':'https://leekduck.com/events/'+slug+'/'}
    first.route(event_url+'*',lambda route:route.fulfill(json={
       'Raid Hour':[event_fixture('Fixture Ho-Oh Raid Hour','fixture-ho-oh')],
       'Timed Research':[{**event_fixture('Fixture Timed Research','fixture-research'),'details':{'research':[{'name':'Fixture Chatot'}]}}]
    }))
    first.clock.set_fixed_time('2026-12-15T11:00:00+10:00')
    first.get_by_role('button',name='Today',exact=True).click()
    with first.expect_response(lambda response:response.url.startswith(event_url) and response.ok):
       first.get_by_role('button',name='Refresh events',exact=True).click()
    expect(first.locator('#todayEvent > .event-highlight .event-art svg')).to_have_count(1)
    expect(first.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_be_visible()
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour')).to_be_visible()
    expect(first.locator('.event-feed-foot time')).to_be_visible()
    armored=first.locator('article[data-event-compact]').filter(has=first.get_by_role('heading',name='Armored Mewtwo',exact=True))
    armored.locator('details.event-compact-actions > summary').click()
    companion=armored.get_by_text('Other Clone raids',exact=True)
    companion.click()
    expect(companion.locator('..')).to_have_attribute('open','')
    with first.expect_response(lambda response:response.url.startswith(event_url) and response.ok):
       first.get_by_role('button',name='Refresh events',exact=True).click()
    expect(companion.locator('..')).to_have_attribute('open','')
    first.get_by_role('button',name='News',exact=True).click()
    expect(first.get_by_role('heading',name='News & events',exact=True)).to_be_visible()
    expect(first.get_by_role('link',name='Details: Fixture Timed Research')).to_be_visible()
    expect(first.locator('[data-event-art="research"]').filter(has=first.get_by_role('heading',name='Fixture Timed Research',exact=True)).locator('.event-art svg')).to_have_count(1)
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_be_visible()
    timing=first.get_by_role('combobox',name='Event timing')
    expect(timing).to_have_value('all')
    timing.select_option('active')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_have_count(0)
    timing.select_option('upcoming')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_be_visible()
    first.clock.set_fixed_time('2026-12-16T18:00:00+10:00')
    timing.select_option('active')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_be_visible()
    timing.select_option('upcoming')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_have_count(0)
    assert timing.evaluate('''e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth}''')
    first.clock.set_fixed_time('2026-12-16T19:00:00+10:00')
    timing.select_option('active')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_have_count(0)
    first.clock.set_fixed_time('2026-12-15T11:00:00+10:00')
    first.get_by_role('button',name='Clear filters',exact=True).click()
    expect(timing).to_have_value('all')
    expect(first.get_by_role('heading',name='Fixture Ho-Oh Raid Hour',exact=True)).to_be_visible()
    print('PASS: News timing filter uses the exact start and fits a 320px phone')
    find=first.get_by_role('searchbox',name='Search events or Pokémon')
    find.fill('Chatot')
    expect(first.get_by_role('heading',name='Fixture Timed Research',exact=True)).to_be_visible()
    expect(first.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_have_count(0)
    expect(find).to_be_focused()
    first.get_by_role('combobox',name='Event type').select_option('raids')
    expect(first.get_by_text('No matching events.',exact=False)).to_be_visible()
    first.get_by_role('button',name='Clear filters',exact=True).click()
    expect(find).to_have_value('')
    featured=first.get_by_role('heading',name='Armored Mewtwo',exact=True).locator('xpath=ancestor::article[1]')
    expect(featured).to_contain_text('AEST')
    expect(featured.get_by_role('link',name='Details: Armored Mewtwo')).to_have_attribute('href','https://pokemongo.com/news/clone-special-raid-day-2026')
    featured.get_by_role('link',name='Details: Armored Mewtwo',exact=True).evaluate('''a=>{
      const link=a.getBoundingClientRect(), label=a.querySelector('span').getBoundingClientRect();
      const card=a.closest('article').getBoundingClientRect();
      if(link.height<44 || Math.max(link.right,label.right)>card.right-4 ||
         Math.min(link.left,label.left)<card.left+4 || link.bottom>card.bottom-4)
        throw Error('Featured raid link overlaps the card or loses its tap target');
    }''')
    featured.get_by_role('button',name='Plan this event',exact=True).click()
    plan=first.locator('#modal')
    expect(plan.get_by_role('heading',name='My Event Plan',exact=True)).to_be_visible()
    passes=plan.get_by_role('region',name='Raid pass bonuses',exact=True)
    expect(passes).to_contain_text('Up to 6 free in-person Raid Passes')
    expect(passes).to_contain_text('Remote Raid limit: 20')
    expect(passes).to_contain_text('You still need Remote Raid Passes.')
    assert 'Sat, 19 Dec' in passes.inner_text() and 'Sun, 20 Dec' in passes.inner_text()
    expect(plan).to_contain_text('1 in 216')
    expect(plan).to_contain_text('1821')
    expect(plan).to_contain_text('Shiny and Shundo aren’t available')
    expect(plan.locator('[data-event-plan-phase]')).to_have_text('Upcoming')
    with first.expect_download() as exported:
       plan.get_by_role('link',name='Download calendar file',exact=True).click()
    ics=exported.value
    assert ics.suggested_filename=='pokecommand-clone-raid-day-armored-mewtwo-2026.ics'
    calendar=ics.path().read_bytes().decode('utf-8').replace('\r\n ','')
    assert 'DTSTART:20261219T040000Z\r\nDTEND:20261219T070000Z\r\n' in calendar
    assert calendar.count('BEGIN:VEVENT\r\n')==1 and 'SUMMARY:Armored Mewtwo raid\r\n' in calendar
    assert first.evaluate('stageDraft')==0

    plan.locator('[data-event-plan-hunt]').evaluate('''button=>{
      const box=button.getBoundingClientRect(), dialog=button.closest('dialog').getBoundingClientRect();
      if(box.left<dialog.left || box.right>dialog.right || button.scrollWidth>button.clientWidth)throw Error('Plan button spills out on mobile');
    }''')
    assert first.evaluate('stageDraft')==0
    plan.get_by_role('button',name='Build my best team',exact=True).click()
    expect(first.locator('#raidPlanHeading')).to_have_text('Planning: Armored Mewtwo')
    expect(first.locator('.raid-readiness')).to_contain_text('0 of 6 have a recorded attack that hits a weakness')
    expect(first.locator('.raid-readiness')).to_contain_text('6 empty slots')
    first.get_by_role('button',name='← Back to raid schedule',exact=True).click()
    expect(first.get_by_role('button',name='Schedule',exact=True)).to_be_focused()
    boss=first.get_by_role('heading',name='Armored Mewtwo',exact=True)
    expect(boss).to_be_visible()
    expect(boss.locator('xpath=ancestor::article[1]')).to_contain_text('Shiny unavailable for this event')
    battle=boss.locator('xpath=ancestor::article[1]').get_by_role('button',name='Plan battle',exact=True)
    battle.click()
    expect(first.locator('#raidPlanHeading')).to_be_focused()
    # Simulate an incoming schedule refresh while the planner is open.
    first.evaluate("document.getElementById('raidSchedule').raidViewKey='__rerender_fixture__'; renderRaidSchedule()")
    back=first.get_by_role('button',name='← Back to raid schedule',exact=True)
    expect(back).to_be_visible()
    back.click()
    expect(battle).to_be_focused()
    expect(battle).to_be_in_viewport()
    print('PASS: the raid planner returns to the same schedule card after a refresh')
    assert first.evaluate('stageDraft')==0
    first.clock.set_fixed_time('2026-12-26T10:30:00+10:00')
    first.get_by_role('button',name='News',exact=True).click()
    popup=first.locator('#weekendEventPopup')
    if popup.is_visible():
       popup.get_by_role('button',name='Not now',exact=True).click()
    chingling=first.get_by_role('heading',name='Chingling Hatch Day',exact=True).locator('xpath=ancestor::article[1]')
    hatch_cta=chingling.get_by_role('button',name='Plan this event',exact=True)
    hatch_cta.focus()
    first.evaluate("document.getElementById('liveEvents').eventMarkup='__rerender_fixture__'; renderLiveEvents()")
    expect(hatch_cta).to_be_focused()
    hatch_cta.press('Enter')
    hatch_plan=first.locator('#modal')
    expect(hatch_plan.get_by_role('heading',name='Hatch Day checklist')).to_be_visible()
    expect(hatch_plan).to_contain_text('half hatch distance')
    expect(hatch_plan).to_contain_text('claim the Incubator and XP before 5:00 pm AEST')
    expect(hatch_plan.get_by_role('button',name='Build my best team',exact=True)).to_have_count(0)
    expect(hatch_plan.get_by_role('button',name='Start Hundo hunt',exact=True)).to_have_count(0)
    expect(hatch_plan).to_contain_text('double Candy')
    with first.expect_download() as hatch_download:
       hatch_plan.get_by_role('link',name='Download calendar file',exact=True).click()
    hatch_ics=hatch_download.value.path().read_bytes().decode('utf-8').replace('\r\n ','')
    assert 'DTSTART:20261226T010000Z\r\nDTEND:20261226T070000Z\r\n' in hatch_ics
    assert 'SUMMARY:Chingling Hatch Day\r\n' in hatch_ics
    assert hatch_ics.count('BEGIN:VEVENT\r\n')==1
    print('PASS: Chingling Hatch Day offers an optional exact Queensland calendar download')
    hatch_plan.get_by_role('button',name='Close',exact=True).click()
    assert first.evaluate('stageDraft')==0
    first.get_by_role('button',name='Today',exact=True).click()
    first.clock.set_fixed_time(time.time())
    print('PASS: invite-only Today and News render event imagery and headings without changing account data')

    first.get_by_role('button',name='⚙ Settings',exact=True).click()
    menu=first.get_by_role('dialog')
    expect(menu.get_by_role('heading',name='Invite-only account')).to_be_visible()
    expect(menu.get_by_text('Generated backups only')).to_have_count(0)
    expect(menu.get_by_role('link',name='Open large backup rehearsal')).to_have_count(0)
    expect(menu.get_by_role('link',name='Open invite-only sign-in')).to_have_count(0)
    menu.get_by_role('button',name='Close',exact=True).click()
    first.get_by_role('button',name='Pokémon',exact=True).click()
    expect(first.get_by_text('0 of 0 Pokémon')).to_be_visible()
    sync_status=first.locator('#myPokemonSyncStatus')
    expect(sync_status).to_have_text('No account save yet')
    first.get_by_role('button',name='Account sync',exact=True).click()
    expect(first.get_by_role('button',name='Check for saved changes')).to_be_focused()
    assert first.evaluate('stageRevision')==0
    expect(first.get_by_role('button',name='Preview sample backup')).to_be_hidden()
    first.get_by_role('button',name='+ Add Pokémon').click()
    edit=first.locator('#editform')
    edit.locator('[name=name]').fill('Eevee')
    edit.locator('[name=nickname]').fill('Account fixture')
    edit.locator('[name=stageAppraisal]').set_input_files({'name':'synthetic-full-size.png','mimeType':'image/png','buffer':original})
    edit.get_by_role('button',name='Save',exact=True).click()
    assert first.evaluate('stageRevision')==0
    first.wait_for_function('()=>stagePhotos.size===1')
    expect(sync_status).to_have_text('Unsaved in this tab · Not synced to your other devices')
    interruptions=[]
    def interrupt(route):
       if not interruptions:
          interruptions.append(route.request.url)
          route.abort()
       else: route.continue_()
    first.route('**/photo-save/batch/*/part?*',interrupt)
    save=first.get_by_role('button',name='Save to account')
    save.click()
    expect(first.locator('#stage-status')).to_contain_text('Save not confirmed')
    expect(sync_status).to_contain_text('Save not confirmed')
    recent_draft=first.evaluate('stageDraft')
    first.get_by_role('button',name='Account sync',exact=True).click()
    expect(first.get_by_role('link',name='Open saved account in a new tab')).to_be_focused()
    assert first.evaluate('stageDraft')==recent_draft
    assert first.evaluate('stageRevision')==0
    assert interruptions and first.evaluate('stageRevision')==0
    fresh,empty=device('A')
    empty.goto(url+'/?collection=1')
    empty.get_by_role('button',name='Pokémon',exact=True).click()
    expect(empty.get_by_text('0 of 0 Pokémon')).to_be_visible()
    fresh.close()
    first.bring_to_front()
    expect(save).to_be_visible()
    save.click()
    expect(first.get_by_text('Account collection saved.',exact=True)).to_be_visible(timeout=30000)
    assert first.evaluate('stageRevision')==1
    expect(sync_status).to_contain_text('Saved to account · Last confirmed save from this tab:')
    a.set_offline(True)
    expect(first.locator('#stage-gate-text')).to_contain_text('offline')
    expect(sync_status).to_be_hidden()
    a.set_offline(False)
    expect(sync_status).to_contain_text('Saved to account · Last confirmed save from this tab:')
    assert first.evaluate('stageRevision')==1
    print('PASS: collection shows account-only sync state and never confirms a lost response or reveals data offline')
    a.close()
    a2,second=device('A')
    second.goto(url+'/?collection=1')
    second.get_by_role('button',name='Pokémon',exact=True).click()
    expect(second.get_by_role('heading',name='Eevee · Account fixture')).to_be_visible()
    saved_eevee=second.get_by_role('heading',name='Eevee · Account fixture',exact=True)
    expect(second.locator('#myPokemonSyncStatus')).to_have_text('Saved to account')
    assert second.evaluate('stageLastSaveAt') is None
    dex_search=second.get_by_role('searchbox',name='Search collection',exact=True)
    second.evaluate('()=>{dexMap={...dexMap,eevee:133}; render()}')
    expect(saved_eevee.locator('..').get_by_text('#0133',exact=True)).to_be_visible()
    dex_search.fill('#0133')
    expect(saved_eevee).to_be_visible()
    dex_search.fill('#13')
    expect(saved_eevee).to_have_count(0)
    dex_search.fill('# 133')
    expect(saved_eevee).to_be_visible()
    dex_search.fill('')
    assert second.evaluate('stageDraft')==0
    image=second.locator('img[data-saved-poke-photo]')
    expect(image).to_be_visible()
    assert image.evaluate('async im=>{await im.decode();return im.naturalWidth}')==640
    ident=second.evaluate('data.pokemon[0].id')
    account=a2.request.get(url+'/session').json()['account']
    actual=a2.request.get(url+'/photo',params={'id':ident,'revision':1},headers={'x-stage-account':account})
    assert actual.ok and hashlib.sha256(actual.body()).digest()==hashlib.sha256(original).digest()
    account_panel(second)
    second.get_by_role('button',name='Prepare account backup').click()
    protection=second.get_by_role('dialog',name='Protect this backup')
    expect(protection.get_by_role('button',name='Use plain JSON')).to_be_disabled()
    protection.get_by_role('checkbox',name='I understand anyone with the file can read it.').check()
    protection.get_by_role('button',name='Use plain JSON').click()
    with second.expect_download() as download:
       second.get_by_role('link',name='Download account JSON').click()
    import json
    recovered=json.loads(Path(download.value.path()).read_bytes())
    assert base64.b64decode(recovered['photos'][0]['data'])==original
    second.get_by_role('button',name='Prepare account backup').click()
    protection=second.get_by_role('dialog',name='Protect this backup')
    test_password='Only a synthetic account backup phrase'
    protection.get_by_label('Backup password',exact=True).fill(test_password)
    protection.get_by_label('Confirm backup password',exact=True).fill(test_password)
    protection.get_by_role('button',name='Protect backup',exact=True).click()
    with second.expect_download() as protected_download:
       second.get_by_role('link',name='Download protected account backup').click()
    protected_bytes=Path(protected_download.value.path()).read_bytes()
    assert protected_bytes.startswith(b'PCBACKUP1\n')
    assert protected_download.value.suggested_filename.endswith('.pcbackup')
    assert b'Account fixture' not in protected_bytes
    preview=a2.new_page()
    requests=[]
    preview.on('request',lambda req:requests.append((req.method,req.url)))
    preview.clock.install()
    preview.goto(url+'/')
    with preview.expect_navigation() as navigation:
       preview.get_by_role('link',name='Preview an existing backup (read only)').click()
    response=navigation.value
    protected_picker=preview.locator('#source')
    protected_picker.set_input_files(dict(name='fixture.pcbackup',mimeType='application/octet-stream',buffer=protected_bytes))
    unlock=preview.get_by_role('dialog',name='Unlock this backup')
    unlock.get_by_label('Backup password',exact=True).fill('Wrong synthetic password')
    unlock.get_by_role('button',name='Unlock backup',exact=True).click()
    expect(preview.locator('#status')).to_contain_text('Wrong password')
    expect(preview.locator('#results')).to_be_hidden()
    protected_picker.set_input_files(dict(name='fixture.pcbackup',mimeType='application/octet-stream',buffer=protected_bytes))
    unlock.get_by_label('Backup password',exact=True).fill(test_password)
    unlock.get_by_role('button',name='Unlock backup',exact=True).click()
    expect(preview.locator('#status')).to_contain_text('Read-only comparison complete.')
    expect(preview.locator('#results')).to_be_visible()
    preview.get_by_role('button',name='Clear',exact=True).click()
    assert response.ok and "connect-src 'none'" in response.headers['content-security-policy']
    expect(preview.get_by_text('Nothing can be uploaded, imported, or changed here.',exact=False)).to_be_visible()
    imported={**recovered,'stagingProfile':{'version':1,'name':'Backup fixture','level':42}}
    file={'name':'generated-backup.json','mimeType':'application/json','buffer':json.dumps(imported).encode()}
    request_count=len(requests)
    a2.set_offline(True)
    preview.get_by_label('Also compare trainer profile and meetups').check()
    preview.locator('#source').set_input_files(file)
    expect(preview.locator('#already')).to_contain_text('1 Pokémon, 1 appraisal photo')
    expect(preview.locator('#adds')).to_contain_text('1 trainer profile')
    preview.get_by_role('button',name='Clear').click()
    expect(preview.locator('#results')).to_be_hidden()
    preview.locator('#source').set_input_files(file)
    expect(preview.locator('#results')).to_be_visible()
    preview.clock.fast_forward(16*60*1000)
    expect(preview.locator('#source')).to_be_disabled()
    expect(preview.locator('#results')).to_be_hidden()
    assert len(requests)==request_count,requests
    a2.set_offline(False)
    preview.get_by_role('link',name='Leave preview and return to account beta').click()
    revision=a2.request.get(url+'/saved-revision',headers={'x-stage-account':account})
    assert revision.ok and revision.json()['revision']==1
    preview.close()
    retry,reopened=device('A')
    reopened.goto(url+'/compare/')
    reopened.get_by_label('Also compare trainer profile and meetups').check()
    reopened.locator('#source').set_input_files(file)
    expect(reopened.locator('#adds')).to_contain_text('1 trainer profile')
    expect(reopened.locator('#already')).to_contain_text('1 Pokémon, 1 appraisal photo')
    retry.close()
    assert a2.request.post(url+'/compare/',data={'fixture':1}).status==405
    print('PASS: offline backup comparison matched exact photo and existing record, listed missing profile, cleared and expired with no requests or saved changes')
    scope={'x-stage-account':account}
    pause_file.touch()
    for path in ['/', '/?collection=1', '/compare/', '/saved-revision', '/stage-client.js']:
       assert a2.request.get(url+path,headers=scope).status==503
    assert a2.request.put(url+'/metadata',data={'revision':1,'snapshot':{'collection':{}}},headers={**scope,'Origin':url}).status==503
    pause_file.unlink()
    assert a2.request.get(url+'/saved-revision',headers=scope).json()['revision']==1
    original_again=a2.request.get(url+'/photo',params={'id':ident,'revision':1},headers=scope)
    assert original_again.ok and original_again.body()==original
    second.goto(url+'/?collection=1')
    second.get_by_role('button',name='Pokémon',exact=True).click()
    writer,fresher=device('A')
    fresher.goto(url+'/?collection=1')
    fresher.get_by_role('button',name='Pokémon',exact=True).click()
    def add_fixture(page,species,nickname):
       page.get_by_role('button',name='+ Add Pokémon').click()
       form=page.locator('#editform')
       form.locator('[name=name]').fill(species)
       form.locator('[name=nickname]').fill(nickname)
       form.get_by_role('button',name='Save',exact=True).click()
       expect(page.get_by_role('heading',name=f'{species} · {nickname}')).to_be_visible()
    link=second.get_by_role('link',name='Open saved account in a new tab')
    expect(link).to_be_hidden()
    add_fixture(second,'Pikachu','Unsaved device edit')
    add_fixture(fresher,'Bulbasaur','Newer saved edit')
    fresher.get_by_role('button',name='Save to account').click()
    expect(fresher.locator('#stage-status')).to_have_text('Account collection saved.')
    assert fresher.evaluate('stageRevision')==2
    second.bring_to_front()
    second.get_by_role('button',name='Check for saved changes').click()
    expect(second.locator('#stage-status')).to_contain_text('Your unsaved edits are still here')
    expect(second.get_by_role('heading',name='Pikachu · Unsaved device edit')).to_be_visible()
    second.get_by_role('button',name='Save to account').click()
    expect(second.locator('#stage-status')).to_contain_text('newer')
    expect(second.get_by_role('heading',name='Pikachu · Unsaved device edit')).to_be_visible()
    assert second.evaluate('stageRevision')==1
    assert a2.request.get(url+'/saved-revision',headers=scope).json()['revision']==2
    expect(link).to_be_visible()
    second.get_by_role('button',name='Account sync',exact=True).click()
    expect(link).to_be_focused()
    expect(second.locator('#stage-draft-review')).to_contain_text('Closing or reloading it discards them.')
    checked=[]
    a2.on('request',lambda req: checked.append(req.method))
    with second.expect_popup() as new_tab:
       link.click()
    catchup=new_tab.value
    assert catchup.evaluate('window.opener===null')
    catchup.get_by_role('button',name='Pokémon',exact=True).click()
    expect(catchup.get_by_role('heading',name='Bulbasaur · Newer saved edit')).to_be_visible()
    expect(catchup.locator('#myPokemonSyncStatus')).to_have_text('Saved to account')
    expect(catchup.get_by_role('heading',name='Pikachu · Unsaved device edit')).to_have_count(0)
    retained=a2.request.get(url+'/photo',params={'id':ident,'revision':2},headers=scope)
    assert retained.ok and retained.body()==original
    assert checked and set(checked)=={'GET'},checked
    catchup.close()
    second.bring_to_front()
    expect(second.get_by_role('heading',name='Pikachu · Unsaved device edit')).to_be_visible()
    assert second.evaluate('stageRevision')==1
    writer.close()
    expect(second.locator('#myPokemonSyncStatus')).to_have_text('A newer account save exists · Your edits are still in this tab')
    print('PASS: a stale device note cannot overwrite a newer edit; refresh preserves the unsaved draft and the saved photo is byte-exact')
    # Simulate the stale tab being discarded: only the last saved account should survive.
    second.close(run_before_unload=False)
    again=a2.new_page()
    again.clock.set_system_time(int(time.time()*1000))
    again.goto(url+'/?collection=1')
    again.get_by_role('button',name='Pokémon',exact=True).click()
    expect(again.get_by_role('heading',name='Bulbasaur · Newer saved edit')).to_be_visible()
    expect(again.get_by_role('heading',name='Pikachu · Unsaved device edit')).to_have_count(0)
    assert again.evaluate('stageRevision')==2
    after_discard=a2.request.get(url+'/photo',params={'id':ident,'revision':2},headers=scope)
    assert after_discard.ok and after_discard.body()==original
    print('PASS: after discarding the stale tab, reopening shows only latest saved records and exact original photo')
    # The server may commit a save even when the confirmation never reaches this phone.
    lost_reply=[]
    def drop_confirmation(route):
       result=route.fetch()
       lost_reply.append(result.json()['revision'])
       route.abort()
    add_fixture(again,'Charmander','Confirmation lost')
    again.route('**/metadata',drop_confirmation,times=1)
    again.get_by_role('button',name='Save to account').click()
    expect(again.locator('#stage-status')).to_contain_text('Save not confirmed. The server may have saved this edit.',timeout=3500)
    assert lost_reply==[3] and again.evaluate('stageRevision')==2
    confirmed,verified=device('A')
    verified.goto(url+'/?collection=1')
    verified.get_by_role('button',name='Pokémon',exact=True).click()
    expect(verified.get_by_role('heading',name='Charmander · Confirmation lost')).to_be_visible()
    assert verified.evaluate('stageRevision')==3
    assert confirmed.request.get(url+'/photo',params={'id':ident,'revision':3},headers=scope).body()==original
    again.bring_to_front()
    again.get_by_role('button',name='Save to account').click()
    expect(again.locator('#stage-status')).to_contain_text('newer')
    assert a2.request.get(url+'/saved-revision',headers=scope).json()['revision']==3
    print('PASS: a lost success response does not claim failure or create a duplicate on a stale retry')
    # Dropping the outbound request looks identical to a lost acknowledgement, but a retry can now succeed.
    verified.bring_to_front()
    add_fixture(verified,'Squirtle','Retry after connection loss')
    verified.route('**/metadata',lambda route:route.abort(),times=1)
    verified.get_by_role('button',name='Save to account').click()
    expect(verified.locator('#stage-status')).to_contain_text('Save not confirmed.')
    expect(verified.get_by_role('link',name='Open saved account in a new tab')).to_be_visible()
    assert confirmed.request.get(url+'/saved-revision',headers=scope).json()['revision']==3
    verified.get_by_role('button',name='Save to account').click()
    expect(verified.locator('#stage-status')).to_have_text('Account collection saved.')
    assert verified.evaluate('stageRevision')==4
    expect(verified.get_by_role('heading',name='Squirtle · Retry after connection loss')).to_have_count(1)
    expect(verified.get_by_role('link',name='Open saved account in a new tab')).to_be_hidden()
    # An HTTP success that does not confirm the expected revision is not proof of a save.
    def wrong_revision(route):
       actual=route.fetch()
       assert actual.ok and actual.json()['revision']==5
       route.fulfill(status=200,json={'revision':52})
    add_fixture(verified,'Caterpie','Wrong reply revision')
    verified.route('**/metadata',wrong_revision,times=1)
    verified.get_by_role('button',name='Save to account').click()
    expect(verified.locator('#stage-status')).to_contain_text('Save not confirmed.')
    assert verified.evaluate('stageRevision')==4
    assert confirmed.request.get(url+'/saved-revision',headers=scope).json()['revision']==5
    assert confirmed.request.get(url+'/photo',params={'id':ident,'revision':5},headers=scope).body()==original
    confirmed.close()
    again.bring_to_front()
    print('PASS: a dropped request can retry once; an incorrect confirmation never advances the local save revision')
    photo_context,photo_editor=device('A')
    photo_editor.goto(url+'/?collection=1')
    photo_editor.get_by_role('button',name='Pokémon',exact=True).click()
    replacement=png_noise(13058)
    assert replacement!=original
    photo_editor.get_by_role('heading',name='Eevee · Account fixture',exact=True).click()
    details=photo_editor.get_by_role('dialog')
    change_photo=details.get_by_label('Change appraisal photo (optional)')
    expect(change_photo).to_be_hidden()
    details.get_by_role('button',name='✎ Edit',exact=True).click()
    expect(change_photo).to_be_visible()
    change_photo.set_input_files({'name':'wrong.png','mimeType':'image/png','buffer':b'not a supported image'})
    details.get_by_role('button',name='Save changes',exact=True).click()
    expect(details.locator('#detailPhotoStatus')).to_contain_text('The original was kept.')
    expect(details.get_by_text('Changes aren’t synced yet.',exact=False)).to_have_count(0)
    assert photo_editor.evaluate('stageDraft===stageSaved && stagePhotos.size===0')
    change_photo.set_input_files({'name':'replacement.png','mimeType':'image/png','buffer':replacement})
    details.get_by_role('button',name='Cancel editing',exact=True).click()
    expect(change_photo).to_be_hidden()
    assert photo_editor.evaluate('stageDraft===stageSaved && stagePhotos.size===0')
    details.get_by_role('button',name='✎ Edit',exact=True).click()
    assert change_photo.evaluate('input=>input.files.length')==0
    change_photo.set_input_files({'name':'replacement.png','mimeType':'image/png','buffer':replacement})
    details.get_by_role('button',name='Save changes',exact=True).click()
    expect(change_photo).to_be_hidden()
    photo_editor.wait_for_function('id=>stagePhotos.has(id)',arg=ident)
    expect(details.locator('#detailNotice')).to_have_text('Changes aren’t synced yet. Close this window, then tap Save to account.')
    assert photo_editor.evaluate('stageRevision')==5
    details.get_by_role('button',name='Close',exact=True).click()
    expect(photo_editor.locator('#stage-status')).to_have_text('Changes aren’t synced yet. Closing this tab discards unsaved edits. Tap Save to account and wait for confirmation.')
    lost_publish=[]
    def drop_photo_confirmation(route):
       response=route.fetch()
       assert response.ok
       lost_publish.append(response.json()['revision'])
       route.abort()
    photo_editor.route('**/photo-save/batch/*/publish',drop_photo_confirmation,times=1)
    photo_editor.get_by_role('button',name='Save to account').click()
    expect(photo_editor.locator('#stage-status')).to_contain_text('Save not confirmed')
    assert lost_publish==[6] and photo_editor.evaluate('stageRevision')==5
    reader,photo_view=device('A')
    photo_view.goto(url+'/?collection=1')
    photo_view.get_by_role('button',name='Pokémon',exact=True).click()
    expect(photo_view.get_by_role('heading',name='Eevee · Account fixture')).to_have_count(1)
    assert photo_view.evaluate('stageRevision')==6
    new_photo=reader.request.get(url+'/photo',params={'id':ident,'revision':6},headers=scope)
    assert new_photo.ok and new_photo.body()==replacement
    # A temporary read failure is not proof that the app lost the stored photo.
    reads_blocked=[]
    def no_photo_read(route):
       reads_blocked.append(route.request.method)
       route.fulfill(status=503,body='Transient test response')
    photo_view.route('**/photo?*',no_photo_read)
    photo_view.reload()
    photo_view.get_by_role('button',name='Pokémon',exact=True).click()
    photo_view.get_by_role('heading',name='Eevee · Account fixture',exact=True).click()
    read_detail=photo_view.get_by_role('dialog')
    expect(read_detail.get_by_text('Saved appraisal couldn’t load.')).to_be_visible()
    expect(read_detail.locator('img[data-saved-poke-photo]')).to_have_count(0)
    photo_view.unroute('**/photo?*',no_photo_read)
    read_detail.get_by_role('button',name='Retry photo').click()
    expect(read_detail.locator('img[data-saved-poke-photo]')).to_be_visible()
    assert reads_blocked and set(reads_blocked)=={'GET'}
    assert reader.request.get(url+'/saved-revision',headers=scope).json()['revision']==6
    print('PASS: reopening can show a saved photo read error without losing data; Retry photo restores the preview without another save')
    reader.close()
    photo_editor.bring_to_front()
    photo_editor.get_by_role('button',name='Save to account').click()
    expect(photo_editor.locator('#stage-status')).to_have_text('Account collection saved.')
    assert photo_editor.evaluate('stageRevision')==6
    assert photo_context.request.get(url+'/saved-revision',headers=scope).json()['revision']==6
    assert photo_context.request.get(url+'/photo',params={'id':ident,'revision':6},headers=scope).body()==replacement
    photo_context.close()
    again.bring_to_front()
    print('PASS: a replaced photo survives lost final acknowledgement and idempotent retry without another revision')
    full_context,full=device('A')
    full.goto(url+'/?collection=1')
    full.get_by_role('button',name='Trainer profile',exact=True).click()
    profile_form=full.locator('#trainerProfileForm')
    expect(profile_form).to_contain_text('then Save to account to see it on your other devices')
    profile_form.locator('[name=trainerName]').fill('Cross-device fixture')
    profile_form.locator('[name=trainerLevel]').fill('42')
    profile_form.get_by_role('button',name='Save profile').click()
    full.evaluate('editHunt()')
    hunt_form=full.locator('dialog[open] form')
    hunt_form.locator('[name=name]').fill('Fixture hunt')
    hunt_form.locator('[name=normal]').fill('8')
    hunt_form.locator('[name=shiny]').fill('1')
    hunt_form.get_by_role('button',name='Save',exact=True).click()
    full.evaluate('editMeetup()')
    meetup_form=full.locator('dialog[open] form')
    meetup_form.locator('[name=name]').fill('Fixture meetup')
    meetup_form.locator('[name=date]').fill('2027-01-02T14:00')
    meetup_form.locator('[name=place]').fill('Sample park')
    meetup_form.get_by_role('button',name='Save',exact=True).click()
    full.evaluate("id=>RaidParties.save(localStorage,PARTIES_KEY,{name:'Fixture boss',kind:'Standard'},[id],data.pokemon,'Fixture team')",ident)
    def all_account_items(p):
       return p.evaluate("""()=>({
         profile:readTrainerProfile(),hunts:data.hunts,meetups:data.community,
         teams:RaidParties.list(localStorage,PARTIES_KEY)
       })""")
    expected_details=all_account_items(full)
    assert expected_details['profile']['name']=='Cross-device fixture' and expected_details['profile']['level']==42
    assert expected_details['hunts'][0]['normal']==8 and expected_details['hunts'][0]['shiny']==1
    assert expected_details['meetups'][0]['name']=='Fixture meetup' and expected_details['meetups'][0]['date']=='2027-01-02T14:00'
    assert expected_details['teams'][0]['lineupName']=='Fixture team'
    full.get_by_role('button',name='Raids',exact=True).click()
    full.get_by_role('button',name='Saved Teams',exact=True).click()
    draft_before_search=full.evaluate('stageDraft')
    card=full.locator('.raid-saved-card').filter(has_text='Fixture team')
    card.get_by_text('More actions',exact=True).click()
    full.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Synthetic clipboard not granted')}}})")
    card.get_by_role('button',name='Copy Pokémon GO search for Fixture boss · Standard · Fixture team',exact=True).click()
    search=card.get_by_role('textbox',name='Pokémon GO search string',exact=True)
    expect(search).to_be_visible()
    expect(search).to_have_value('133')
    expect(search).to_be_focused()
    assert full.evaluate('stageDraft')==draft_before_search
    assert all_account_items(full)==expected_details
    full.evaluate("delete navigator.clipboard")
    print('PASS: saved team GO search falls back to selectable text without changing account data')
    receiver,other_phone=device('A')
    other_phone.goto(url+'/?collection=1')
    before_sync=all_account_items(other_phone)
    assert before_sync['profile']['level'] is None
    assert not before_sync['hunts'] and not before_sync['meetups'] and not before_sync['teams']
    full.bring_to_front()
    full.get_by_role('button',name='Save to account').click()
    expect(full.locator('#stage-status')).to_have_text('Account collection saved.')
    assert full.evaluate('stageRevision')==7
    other_phone.bring_to_front()
    # Observe the actual refresh instead of polling with JS eval under the private CSP.
    with other_phone.expect_navigation(wait_until='domcontentloaded') as account_refresh:
       account_panel(other_phone)
       other_phone.get_by_role('button',name='Check for saved changes').click()
    assert account_refresh.value.ok and other_phone.evaluate('()=>stageRevision')==7
    assert all_account_items(other_phone)==expected_details
    assert receiver.request.get(url+'/photo',params={'id':ident,'revision':7},headers=scope).body()==replacement
    account_panel(other_phone)
    other_phone.get_by_role('button',name='Prepare account backup').click()
    protection=other_phone.get_by_role('dialog',name='Protect this backup')
    expect(protection.get_by_role('button',name='Use plain JSON')).to_be_disabled()
    protection.get_by_role('checkbox',name='I understand anyone with the file can read it.').check()
    protection.get_by_role('button',name='Use plain JSON').click()
    expect(other_phone.locator('#stage-status')).to_contain_text('Account backup ready:')
    with other_phone.expect_download() as complete_download:
       other_phone.get_by_role('link',name='Download account JSON').click()
    assert complete_download.value.suggested_filename=='pokecommand-account-r7.json'
    full_bytes=Path(complete_download.value.path()).read_bytes()
    full_backup=json.loads(full_bytes)
    assert full_backup['stagingProfile']=={'version':1,**expected_details['profile']}
    assert full_backup['records']['hunts']==expected_details['hunts']
    assert full_backup['records']['community']==expected_details['meetups']
    assert full_backup['teams']==expected_details['teams']
    assert len(full_backup['photos'])==1 and base64.b64decode(full_backup['photos'][0]['data'])==replacement
    cross=receiver.new_page()
    cross.goto(url+'/compare/')
    expect(cross.locator('#capture')).to_contain_text('Saved destination revision 7')
    requests_after_open=[]
    cross.on('request',lambda req:requests_after_open.append(req.method))
    backup_file={'name':'generated-account-r7.json','mimeType':'application/json','buffer':full_bytes}
    receiver.set_offline(True)
    cross.locator('#source').set_input_files(backup_file)
    expect(cross.locator('#already')).to_contain_text('5 Pokémon, 1 appraisal photo, 1 hunt, 1 raid team')
    expect(cross.locator('#already')).not_to_contain_text('trainer profile')
    cross.get_by_label('Also compare trainer profile and meetups').check()
    cross.locator('#source').set_input_files(backup_file)
    expect(cross.locator('#already')).to_have_text('5 Pokémon, 1 appraisal photo, 1 hunt, 1 raid team, 1 trainer profile, 1 meetup')
    for outcome in ['#adds','#conflicts']:
       expect(cross.locator(outcome)).to_have_text('0 Pokémon, 0 appraisal photos, 0 hunts, 0 raid teams, 0 trainer profiles, 0 meetups')
    assert not requests_after_open
    receiver.set_offline(False)
    assert receiver.request.get(url+'/saved-revision',headers=scope).json()['revision']==7
    print('PASS: the synced phone exports a full account backup, then compares all six groups offline with no changes')
    full_context.close()
    receiver.close()
    again.bring_to_front()
    print('PASS: trainer profile, hunt, team and meetup sync to a second session without copying or touching the photo')
    account_panel(again)
    expect(again.get_by_role('link',name='Return to local PokéCommand')).to_have_attribute('href','https://tristramlal.github.io/pokecommand/')
    again.once('dialog',lambda dialog:dialog.accept())
    with again.expect_response('**/cdn-cgi/access/logout'):
       again.locator('#stage-signout').click()
    assert a2.request.get(url+'/compare/').status==403
    a2.close()
    print('PASS: pause blocked authenticated reads and writes; reopening retained exact revision and photo; sign-out blocked new reads')
    print('PASS: first photo save resumed after interruption; original 1+ MiB bytes matched on the second session and in account backup')
    b,other=device('B')
    other.goto(url+'/?collection=1')
    other.get_by_role('button',name='Pokémon',exact=True).click()
    expect(other.get_by_text('0 of 0 Pokémon')).to_be_visible()
    collection_search=other.get_by_role('searchbox',name='Search collection',exact=True)
    expect(other.locator('#myPokemonSyncStatus')).to_have_text('No account save yet')
    print('PASS: account sync status follows the saved revision without sharing confirmation times or drafts across tabs or accounts')
    collection_search.fill('Fixture Eevee')
    other.locator('.filter-panel > summary').click()
    other.get_by_label('Sort by').select_option('cpHigh')
    other.get_by_label('Minimum CP').fill('500')
    other.get_by_role('button',name='Pokédex',exact=True).click()
    lookup=other.get_by_role('searchbox',name='Search the Pokédex')
    expect(lookup).to_be_visible()
    lookup.fill('Crowned Sword')
    other.get_by_role('button',name='Zacian · Crowned Sword',exact=True).click()
    expect(other.get_by_text('Behemoth Blade',exact=True)).to_be_visible()
    expect(other.get_by_text('Poison ×0.625',exact=True)).to_be_visible()
    other.get_by_role('button',name='See the shiny odds guide',exact=True).click()
    expect(other.get_by_role('heading',name='Shiny odds',exact=True)).to_be_visible()
    expect(other.locator('.dex-odds-result')).to_contain_text('64.15%')
    other.get_by_label('Encounters',exact=True).fill('1')
    expect(other.locator('.dex-odds-result')).to_contain_text('5%')
    other.get_by_role('button',name='Browse species',exact=True).click()
    other.get_by_label('Shiny recorded (species level)').check()
    lookup.fill('Pikachu')
    expect(other.get_by_role('button',name='Pikachu ·',exact=False)).to_be_visible()
    print('PASS: the signed-in shiny guide and calculator do not mutate an empty account')

    other.get_by_label('Shiny recorded (species level)').uncheck()
    for variant in ['Shadow','Purified']:
       lookup.fill(variant+' Alolan Sandshrew')
       other.get_by_role('button',name='Sandshrew · '+variant+' Alolan',exact=True).click()
       expect(other.locator('.dex-detail-top .dex-chips')).to_contain_text('Ice')
       expect(other.locator('.dex-detail-top .dex-chips')).to_contain_text('Steel')
       expect(other.get_by_text('Fire ×2.56',exact=True)).to_be_visible()
       expect(other.get_by_role('link',name='Taken Treasures (2024)',exact=True)).to_be_visible()
       other.get_by_role('button',name='‹ Back to results',exact=True).click()
    print('PASS: exact regional Shadow and Purified entries show Ice/Steel and a primary source')

    assert other.evaluate('stageDraft')==0
    for filename,typ in [('pokedex.css','text/css'),('pokedex-data.json','application/json')]:
       assert b.request.get(url+'/'+filename).headers.get('content-type','').startswith(typ)
    other.get_by_role('button',name='My collection',exact=True).click()
    expect(other.get_by_text('0 of 0 Pokémon')).to_be_visible()
    expect(collection_search).to_have_value('Fixture Eevee')
    expect(other.get_by_label('Sort by')).to_have_value('cpHigh')
    expect(other.get_by_label('Minimum CP')).to_have_value('500')
    other.get_by_role('button',name='Clear filters',exact=True).click()
    expect(other.get_by_label('Sort by')).to_have_value('dex')
    expect(other.get_by_label('Minimum CP')).to_have_value('')
    expect(collection_search).to_have_value('Fixture Eevee')
    collection_search.fill('')
    assert other.evaluate('stageDraft')==0
    print('PASS: collection filters survive the Pokédex round trip without changing the signed-in draft')
    print('PASS: the full Pokédex is browsable on an empty signed-in account without mutating the collection')

    other_details=all_account_items(other)
    assert other_details['profile']['level'] is None and not other_details['hunts'] and not other_details['teams'] and not other_details['meetups']
    scanner_requests=[]
    other.on('request',lambda req:scanner_requests.append((req.method,req.url)))
    other.evaluate('''async()=>{
      bulkGuide();
      await bulkAutoReport([{kind:'sample',text:'Generated diagnostic fixture'}]);
    }''')
    expect(other.get_by_role('heading',name='🎥 Bulk appraisal importer')).to_be_visible()
    expect(other.locator('#bulkDiagStatus')).to_have_text('Automatic reports are disabled in staging.')
    assert not any(method!='GET' or 'diagnostic' in request_url or 'turnstile' in request_url for method,request_url in scanner_requests)
    other.locator('#bulkImageFiles').set_input_files({'name':'dismissed-sample.png','mimeType':'image/png','buffer':b'synthetic file selection; not decoded'})
    expect(other.get_by_role('button',name='Analyse screenshots')).to_be_enabled()
    other.evaluate("bulkState.cancel=false; bulkState.busy=true")
    other.keyboard.press('Escape')
    expect(other.locator('#modal')).to_be_hidden()
    assert other.evaluate('bulkState.cancel') is True
    assert other.evaluate('stageDraft')==0
    other.evaluate("bulkState.busy=false; bulkGuide()")
    expect(other.get_by_role('button',name='Analyse screenshots')).to_be_disabled()
    expect(other.get_by_role('button',name='Analyse video')).to_be_disabled()
    assert other.evaluate("bulkState.file === null && bulkState.imageFiles.length === 0 && bulkState.rows.length === 0")
    assert other.evaluate("document.querySelector('#bulkImageFiles').files.length") == 0
    print('PASS: reopening a dismissed signed-in scanner starts with no previous local files')
    other.get_by_role('button',name='Cancel / close').click()
    assert b.request.get(url+'/saved-revision',headers={'x-stage-account':b.request.get(url+'/session').json()['account']}).json()['revision']==0
    print('PASS: a fresh invited account has automatic scan reporting off and sends no diagnostic data')
    assert b.request.get(url+'/private-import/').status==404
    assert b.request.get(url+'/compare/').status==200
    other.goto(url+'/compare/')
    expect(other.locator('#capture')).to_contain_text('Saved destination revision 0')
    other.goto(url+'/?collection=1')
    monsters=other.get_by_role('button',name='Pokémon',exact=True)
    monsters.click()
    b.set_offline(True)
    gate=other.locator('#stage-gate-text')
    expect(gate).to_have_text('You’re offline. Reconnect and try again to open your account collection.')
    expect(other.get_by_role('link',name='Reopen account beta')).to_be_hidden()
    b.set_offline(False)
    expect(monsters).to_be_visible()
    other.get_by_role('button',name='+ Add Pokémon').click()
    draft=other.locator('#editform')
    draft.locator('[name=name]').fill('Pikachu')
    draft.locator('[name=nickname]').fill('Reconnect fixture')
    draft.get_by_role('button',name='Save',exact=True).click()
    b.set_offline(True)
    expect(gate).to_contain_text('Keep this tab open so you don’t lose your unsaved edits.')
    expect(other.get_by_role('button',name='Save to account')).to_be_hidden()
    expect(other.get_by_role('heading',name='Pikachu · Reconnect fixture')).to_be_hidden()
    witness,still_saved=device('B')
    still_saved.goto(url+'/?collection=1')
    still_saved.get_by_role('button',name='Pokémon',exact=True).click()
    expect(still_saved.get_by_text('0 of 0 Pokémon')).to_be_visible()
    b.set_offline(False)
    other.bring_to_front()
    expect(other.get_by_role('heading',name='Pikachu · Reconnect fixture')).to_be_visible()
    assert other.evaluate('stageRevision')==0
    other.get_by_role('button',name='Save to account').click()
    expect(other.locator('#stage-status')).to_have_text('Account collection saved.')
    still_saved.bring_to_front()
    still_saved.reload()
    still_saved.get_by_role('button',name='Pokémon',exact=True).click()
    expect(still_saved.get_by_role('heading',name='Pikachu · Reconnect fixture')).to_be_visible()
    print('PASS: an offline account locks, keeps its draft in the original tab, and syncs only after reconnect and explicit save')
    other.bring_to_front()
    other.get_by_role('button',name='+ Add Pokémon').click()
    draft=other.locator('#editform')
    draft.locator('[name=name]').fill('Eevee')
    draft.locator('[name=nickname]').fill('Unsaved close fixture')
    draft.get_by_role('button',name='Save',exact=True).click()
    expect(other.get_by_role('heading',name='Eevee · Unsaved close fixture')).to_be_visible()
    expect(other.locator('#stage-status')).to_have_text('Changes aren’t synced yet. Closing this tab discards unsaved edits. Tap Save to account and wait for confirmation.')
    # Model a browser or OS close that doesn't dispatch beforeunload.
    other.close(run_before_unload=False)
    reopened=b.new_page()
    reopened.goto(url+'/?collection=1')
    reopened.get_by_role('button',name='Pokémon',exact=True).click()
    expect(reopened.get_by_role('heading',name='Pikachu · Reconnect fixture')).to_be_visible()
    expect(reopened.get_by_role('heading',name='Eevee · Unsaved close fixture')).to_have_count(0)
    assert reopened.evaluate('stageRevision')==1
    still_saved.bring_to_front()
    still_saved.reload()
    still_saved.get_by_role('button',name='Pokémon',exact=True).click()
    expect(still_saved.get_by_role('heading',name='Pikachu · Reconnect fixture')).to_be_visible()
    expect(still_saved.get_by_role('heading',name='Eevee · Unsaved close fixture')).to_have_count(0)
    print('PASS: closing an unsaved online tab leaves only the confirmed save on both phones')
    reopened.bring_to_front()
    reopened.evaluate('''encoded=>{
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      bulkGuide();bulkState.cancel=false;
      bulkState.rows=[{name:'Wooloo',cp:'386',atk:'9',def:'11',hp:'12',
                       time:0,blob:new Blob([bytes],{type:'image/png'}),include:false}];
      bulkReview();
    }''',base64.b64encode(original).decode('ascii'))
    expect(reopened.get_by_text('Imports are added as unsaved changes.',exact=False)).to_be_visible()
    reopened.get_by_role('button',name='Select all ready').click()
    prompts=[]
    def record_import(dialog):
       prompts.append(dialog.message)
       dialog.accept()
    reopened.on('dialog',record_import)
    reopened.get_by_role('button',name='Import selected Pokémon').click()
    reopened.get_by_role('button',name='Add to collection',exact=True).click()
    expect(reopened.locator('#modal')).to_be_hidden()
    reopened.remove_listener('dialog',record_import)
    assert not prompts,prompts
    expect(reopened.locator('#bulkImportDone')).to_have_text('Added 1 Pokémon to this tab. Tap Save to account to keep them.')
    expect(reopened.get_by_role('button',name='View Wooloo details',exact=True)).to_be_visible()
    assert reopened.evaluate('stageRevision')==1
    still_saved.bring_to_front()
    still_saved.reload()
    still_saved.get_by_role('button',name='Pokémon',exact=True).click()
    expect(still_saved.get_by_role('button',name='View Wooloo details',exact=True)).to_have_count(0)
    assert still_saved.evaluate('stageRevision')==1
    reopened.bring_to_front()
    reopened.get_by_role('button',name='Save to account').click()
    expect(reopened.locator('#stage-status')).to_have_text('Account collection saved.')
    assert reopened.evaluate('stageRevision')==2
    imported_id=reopened.evaluate("()=>data.pokemon.find(p=>p.name==='Wooloo').id")
    still_saved.bring_to_front()
    still_saved.reload()
    still_saved.get_by_role('button',name='Pokémon',exact=True).click()
    expect(still_saved.get_by_role('button',name='View Wooloo details',exact=True)).to_be_visible()
    b_scope={'x-stage-account':witness.request.get(url+'/session').json()['account']}
    assert witness.request.get(url+'/photo',params={'id':imported_id,'revision':2},headers=b_scope).body()==original
    print('PASS: a bulk import is explained as an unsynced draft and its original image syncs only after explicit account save')
    reopened.bring_to_front()
    reopened.get_by_role('button',name='Hunts',exact=True).click()
    reopened.get_by_role('button',name='+ New hunt',exact=True).click()
    reopened.get_by_label('Pokémon name').fill('Fixture synced Shundo')
    reopened.locator('#editform select[name=goal]').select_option('shundo')
    reopened.get_by_role('button',name='Save',exact=True).click()
    tally=reopened.get_by_role('heading',name='Fixture synced Shundo',exact=True).locator('..')
    for outcome in ['Normal','Shundo']:
       button=tally.get_by_role('button',name='+1 '+outcome,exact=True)
       button.focus()
       button.press('Enter')
       expect(button).to_be_focused()
    undo=tally.get_by_role('button',name='Undo',exact=True)
    undo.focus()
    undo.press('Enter')
    expect(undo).to_be_focused()
    shundo=tally.get_by_role('button',name='+1 Shundo',exact=True)
    shundo.press('Enter')
    expect(shundo).to_be_focused()
    reopened.on('dialog',lambda dialog:dialog.accept())
    finish=tally.get_by_role('button',name='✓ Complete hunt',exact=True)
    finish.focus()
    finish.press('Enter')
    expect(reopened.locator('#completedHuntsSummary')).to_be_focused()
    expect(reopened.get_by_role('heading',name='Fixture synced Shundo',include_hidden=True)).to_be_hidden()
    reopened.get_by_role('button',name='Save to account').click()
    expect(reopened.locator('#stage-status')).to_have_text('Account collection saved.')
    still_saved.reload()
    still_saved.get_by_role('button',name='Hunts',exact=True).click()
    expect(still_saved.get_by_role('heading',name='Fixture synced Shundo',include_hidden=True)).to_be_hidden()
    completed=still_saved.locator('details.hunt-completed > summary')
    expect(completed).to_contain_text('(1)')
    completed.click()
    exact=still_saved.get_by_role('heading',name='Fixture synced Shundo',exact=True)
    expect(exact).to_be_visible()
    expect(exact.locator('..').locator('.hunt-stats')).to_contain_text('50.0%')
    timeline=exact.locator('..').locator('.hunt-history')
    expect(timeline).to_contain_text('Shundo first logged on encounter 2 of 2.')
    timeline.get_by_text('Recent encounters',exact=True).click()
    expect(timeline.get_by_text('#2 · Shundo',exact=False)).to_be_visible()
    expect(timeline.get_by_text('#1 · Normal',exact=False)).to_be_visible()
    synced=all_account_items(still_saved)
    assert synced['hunts'][0]['goal']=='shundo' and synced['hunts'][0]['shundo']==1
    assert [h['outcome'] for h in synced['hunts'][0]['history']]==['normal','shundo']
    still_saved.on('dialog',lambda dialog:dialog.accept())
    reopen=exact.locator('..').get_by_role('button',name='Reopen hunt',exact=True)
    reopen.focus()
    reopen.press('Enter')
    active=still_saved.locator('.active-hunt').get_by_role('heading',name='Fixture synced Shundo',exact=True)
    expect(active).to_be_visible()
    expect(active).to_be_focused()
    expect(active.locator('..').locator('.hunt-stats')).to_contain_text('50.0%')
    expect(still_saved.locator('#completedHuntsSummary')).to_contain_text('(0)')
    active.locator('..').get_by_role('button',name='✓ Complete hunt',exact=True).press('Enter')
    expect(still_saved.locator('#completedHuntsSummary')).to_be_focused()
    expect(still_saved.get_by_role('heading',name='Fixture synced Shundo',include_hidden=True)).to_be_hidden()
    print('PASS: completed Shundo hunt syncs across account devices and stays hidden by default')
    still_saved.clock.set_fixed_time('2026-12-15T20:00:00+10:00')
    still_saved.get_by_role('button',name='Hunts',exact=True).click()
    suggested=still_saved.locator('#huntSuggestions')
    still_saved.get_by_role('button',name='Browse suggestions',exact=True).click()
    expect(suggested.get_by_role('heading',name='Suggested hunts',exact=True)).to_be_focused()
    suggested.get_by_role('button',name='Hundo',exact=True).click()
    start=suggested.get_by_role('button',name='Start Armored Mewtwo Hundo hunt',exact=True)
    running=suggested.get_by_role('button',name='Running now',exact=True)
    expect(running).to_have_attribute('aria-pressed','false')
    running.click()
    expect(running).to_have_attribute('aria-pressed','true')
    expect(start).to_have_count(0)
    expect(suggested).to_contain_text('Timed events only')
    running.click()
    expect(running).to_have_attribute('aria-pressed','false')
    for _ in range(5):
       if start.count():break
       more=suggested.get_by_role('button',name='Show more suggestions',exact=True)
       if not more.count():break
       more.click()
    expect(start).to_be_visible()
    expect(start.locator('..')).to_contain_text('1 in 216')
    start.click()
    expect(still_saved.get_by_text('Hundo hunt started: Armored Mewtwo.',exact=True)).to_be_visible()
    expect(start).to_have_count(0)
    expect(still_saved.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_be_visible()
    expect(still_saved.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_be_focused()
    assert still_saved.evaluate("data.hunts.find(h=>h.name==='Armored Mewtwo').goal")=='hundo'
    assert not any(h['name']=='Armored Mewtwo' for h in all_account_items(reopened)['hunts'])
    still_saved.get_by_role('button',name='Save to account').click()
    expect(still_saved.locator('#stage-status')).to_have_text('Account collection saved.')
    reopened.reload()
    renewed=all_account_items(reopened)
    h=next(h for h in renewed['hunts'] if h['name']=='Armored Mewtwo')
    assert h['goal']=='hundo' and h['history']==[] and h['normal']==0
    assert h['originalSuggestion']['name']=='Armored Mewtwo'
    assert h['originalSuggestion']['odds']=='1 in 216'
    assert h['originalSuggestion']['url']=='https://pokemongo.com/news/clone-special-raid-day-2026'
    reopened.get_by_role('button',name='Hunts',exact=True).click()
    archived=reopened.get_by_role('heading',name='Armored Mewtwo',exact=True).locator('..').locator('details.hunt-original')
    archived.locator('summary').click()
    expect(archived).to_contain_text('19 Dec')
    expect(archived).to_contain_text('2:00 pm')
    expect(archived).to_contain_text('5:00 pm')
    expect(archived.get_by_role('link',name='Event source')).to_be_visible()
    print('PASS: selected Hundo suggestion creates one active hunt and syncs only on explicit save')

    # The morning Clone pop-up links straight to the separate afternoon raid.
    reopened.clock.set_fixed_time('2026-12-19T09:00:00+10:00')
    reopened.evaluate('renderLiveEvents()')
    morning_popup=reopened.locator('#weekendEventPopup')
    expect(morning_popup.get_by_role('heading',name='Other Clone raids',exact=True)).to_be_visible()
    morning_popup.get_by_role('button',name='Armored Mewtwo Later',exact=True).click()
    expect(morning_popup).to_be_hidden()
    other_event=reopened.locator('#liveEvents').get_by_role('heading',name='Armored Mewtwo',exact=True)
    expect(other_event).to_be_focused()
    expect(other_event).to_be_in_viewport()
    assert reopened.evaluate('stageDraft')==0

    # A synthetic signed-in weekend changes presentation only, even on Hunts.
    reopened.clock.set_fixed_time('2026-12-19T14:30:00+10:00')
    reopened.evaluate('renderLiveEvents()')
    highlight=reopened.locator('#weekendHighlight')
    expect(highlight).to_contain_text('Armored Mewtwo')
    expect(reopened.locator('body')).to_have_attribute('data-weekend-theme','raid')
    popup=reopened.locator('#weekendEventPopup')
    expect(popup).to_be_visible()
    expect(popup).to_contain_text('Armored Mewtwo')
    expect(popup).to_contain_text('Psystrike')
    popup.get_by_role('button',name='See event details',exact=True).click()
    expect(popup).to_be_hidden()
    exact_event=reopened.locator('#liveEvents').get_by_role('heading',name='Armored Mewtwo',exact=True)
    expect(exact_event).to_be_focused()
    expect(exact_event).to_be_in_viewport()
    reopened.evaluate("document.getElementById('liveEvents').eventMarkup='__force_popup_landing_refresh__'; renderLiveEvents()")
    expect(popup).to_be_hidden()
    expect(exact_event).to_be_focused()
    print('PASS: weekend pop-up lands on its exact News card and focus survives refresh')
    reopened.reload()
    expect(popup).to_be_visible()
    popup.get_by_role('button',name='Hide pop-ups for today',exact=True).click()
    expect(popup).to_be_hidden()
    assert reopened.evaluate("window.localStorage.getItem('pokecommand:hide-weekend-popups-today:v1:app')")==reopened.evaluate('weekendPopupDay()')
    reopened.reload()
    expect(highlight).to_contain_text('Armored Mewtwo')
    expect(popup).to_be_hidden()
    highlight.get_by_role('button',name='Event pop-up',exact=True).click()
    expect(popup).to_be_visible()
    popup.get_by_role('button',name='Not now',exact=True).click()
    reopened.get_by_role('button',name='Settings',exact=False).click()
    toggle=reopened.get_by_role('checkbox',name='Show weekend pop-ups today',exact=True)
    expect(toggle).not_to_be_checked()
    toggle.check()
    assert reopened.evaluate("window.localStorage.getItem('pokecommand:hide-weekend-popups-today:v1:app')") is None
    reopened.reload()
    expect(popup).to_be_visible()
    popup.get_by_role('button',name='Hide pop-ups for today',exact=True).click()
    expect(popup).to_be_hidden()

    reopened.clock.set_fixed_time('2026-12-19T21:00:00+10:00')
    reopened.evaluate('renderLiveEvents()')
    expect(highlight).to_be_hidden()
    assert reopened.locator('body').get_attribute('data-weekend-theme') is None
    reopened.clock.set_fixed_time('2026-12-20T17:16:00+10:00')
    reopened.evaluate("""eventFeed={checked:Date.now(),events:[{title:'Sunday signed-in fixture',category:'Community Day',start:Date.now()-60000,end:Date.now()+3600000}]};renderLiveEvents()""")
    expect(popup).to_be_visible()
    expect(popup).to_contain_text('Sunday signed-in fixture')
    popup.get_by_role('button',name='Not now',exact=True).click()
    assert all_account_items(reopened)==renewed
    print('PASS: signed-in dismiss, reopen, same-day hide and Sunday reset make no collection writes')

    witness.close()
    b.close()
    c,denied=device('C')
    response=denied.goto(url+'/?collection=1')
    assert response.status==403 and c.request.get(url+'/compare/').status==403
    expect(denied.get_by_text('This sign-in is not on the invite list.')).to_be_visible()
    browser.close()
    print('PASS: opt-in, isolated empty new account, same-account save visible on second browser, denied non-invite and no real import route')
finally:
 p.terminate()
 p.wait(timeout=8)
 paused.cleanup()
