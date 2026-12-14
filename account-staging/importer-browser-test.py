from pathlib import Path
import base64, copy, hashlib, json, os, subprocess, time, tempfile
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent
site='http://127.0.0.1:8794'
test_mode=os.environ.get('PC_TEST_IMPORT_MODE','1')
proc=subprocess.Popen(['node',str(root/'browser-server.mjs')],env={**os.environ,'PC_ENABLE_IMPORT':test_mode,'PC_ENABLE_RECOVERY_FIXTURE':'1'})
try:
    for _ in range(80):
        try: urlopen(site+'/private-import/',timeout=.3)
        except HTTPError as e:
            assert e.code==403
            break
        except OSError: time.sleep(.05)
    else: raise AssertionError('Fixture not available')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM','/tmp/chromium') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':320,'height':820},has_touch=True,is_mobile=True)
        context.add_cookies([{'name':'fixture','value':'A','url':site}])
        base=context.request
        account=base.get(site+'/session').json()['account']
        headers={'x-stage-account':account,'origin':site}
        assert base.get(site+'/private-import/revision').json()['error'].startswith('Account changed')
        blank={'version':1,'trainer':'Test trainer','pokemon':[],'hunts':[],'community':[]}
        # A photo-free account should still be able to export its saved profile.
        profile_context=browser.new_context(viewport={'width':320,'height':820},has_touch=True,is_mobile=True)
        profile_context.add_cookies([{'name':'fixture','value':'B','url':site}])
        profile_page=profile_context.new_page()
        profile_page.route('https://**',lambda route:route.abort())
        profile_page.goto(site+'/')
        export=profile_page.get_by_role('button',name='Prepare staging backup')
        expect(export).to_be_hidden()
        profile_page.get_by_role('button',name='Trainer profile',exact=True).click()
        profile_page.locator('[name=trainerName]').fill('Profile only test')
        profile_page.locator('[name=trainerLevel]').fill('31')
        profile_page.locator('#trainerProfileForm').get_by_role('button',name='Save profile').click()
        profile_page.get_by_role('button',name='Save test snapshot').click()
        expect(profile_page.locator('#stage-status')).to_have_text('Test snapshot saved.')
        expect(export).to_be_visible()
        export.click()
        link=profile_page.get_by_role('link',name='Download staging JSON')
        expect(link).to_be_visible()
        with profile_page.expect_download() as profile_download:
            link.click()
        profile_backup=json.loads(Path(profile_download.value.path()).read_bytes())
        assert profile_backup['stagingProfile']=={'version':1,'name':'Profile only test','level':31}
        assert profile_backup['photos']==[] and profile_backup['records']['pokemon']==[]
        profile_context.close()
        print('PASS: saved photo-free profile exports a staging backup')
        fixtures=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require(process.argv[1])))",str(root/'rehearsal/photo-fixtures.cjs')]))
        heic=base64.b64decode(fixtures[3]['data'])
        old={'id':'collision','name':'Pikachu','nickname':'Keep this','cp':301}
        keep_photo={'id':old['id'],'type':'image/png','data':fixtures[0]['data']}
        keep_team={'boss':{'kind':'Standard','name':'Mewtwo'},'members':[{'id':old['id'],'name':'Pikachu'}],'lineupName':'Existing team'}
        meet={'id':'stage-meet','name':'Keep this meetup','date':'2027-01-02T14:00','place':'Sample park','notes':'Sample only'}
        snapshot={'collection':{**blank,'pokemon':[old],'community':[meet]},'photos':[keep_photo],
                  'profile':{'version':1,'name':'Test trainer','level':42},'teams':[keep_team]}
        assert base.put(site+'/state',headers=headers,data={'revision':0,'snapshot':snapshot}).ok
        incoming=[{'id':f'batch{i:02}','name':'Eevee','cp':200+i,'atk':10,'def':11,'hp':12} for i in range(47)]
        photos=[]
        for i,r in enumerate(incoming[:44]):
            n=(287026 if i==43 else 229873+i%3)-len(heic)
            chunk=n.to_bytes(4,'big')+b'free'+bytes([i+1])*(n-8)
            photos.append({'id':r['id'],'type':'image/heif','data':base64.b64encode(heic+chunk).decode()})
        photos.append({**keep_photo,'data':fixtures[0]['data']})
        hunt={'id':'source-hunt','name':'Imported hunt','history':[],'normal':61,'shiny':6}
        new_team={'boss':{'kind':'Shadow','name':'Mewtwo'},'members':[{'id':'batch00','name':'Eevee'}],'lineupName':'Imported team'}
        draft={'format':'pokecommand-backup','version':3,'records':{**blank,'pokemon':incoming+[{**old,'cp':32}],'hunts':[hunt],'community':[{'id':'omit-meet','name':'Not imported'}]},'photos':photos,'teams':[new_team]}
        with tempfile.NamedTemporaryFile(suffix='.json') as f:
            f.write(json.dumps(draft).encode());f.flush()
            page=context.new_page()
            page.route('https://**',lambda route:route.abort())
            page.goto(site+'/private-import/')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            expect(page.get_by_text('Select a backup to preview it.')).to_be_visible()
            page.locator('#file').set_input_files(f.name)
            expect(page.get_by_text('Would add: 47 Pokémon, 44 photos, 1 hunts, 1 raid teams',exact=True)).to_be_visible(timeout=30000)
            expect(page.get_by_text('Conflicts kept as-is: 1 Pokémon',exact=False)).to_be_visible()
            added_bytes=sum(len(base64.b64decode(p['data'])) for p in photos[:44])
            fmt=lambda n: str(round(n/(1024*1024),2)).rstrip('0').rstrip('.') if n>=1024*1024/100 else 'less than 0.01'
            remaining=24*1024*1024-len(base64.b64decode(keep_photo['data']))-added_bytes
            expect(page.locator('#photo-capacity')).to_have_text('Original photo storage: less than 0.01 MiB already saved, '+fmt(added_bytes)+' MiB would be added. '+fmt(remaining)+' MiB would remain after import. This preview saves nothing.')
            assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
            if test_mode=='preview':
                expect(page.get_by_role('status')).to_contain_text('Saving is disabled.')
                expect(page.get_by_role('button',name='Prepare reviewed import')).to_be_hidden()
                assert base.post(site+'/private-import/begin',headers=headers,data={}).status==403
                assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
                # A backup can fit by itself yet still exceed the destination capacity.
                n=8*1024*1024-len(heic)
                original=base64.b64encode(heic+n.to_bytes(4,'big')+b'free'+bytes(n-8)).decode()
                cap_records=[{'id':f'cap{i}','name':'Eevee'} for i in range(3)]
                cap_file={'format':'pokecommand-backup','version':3,
                   'records':{**blank,'pokemon':cap_records},'teams':[],
                   'photos':[{'id':p['id'],'type':'image/heif','data':original} for p in cap_records]}
                page.locator('#file').set_input_files({'name':'full.json','mimeType':'application/json','buffer':json.dumps(cap_file).encode()})
                expect(page.locator('#status')).to_contain_text('The backup would exceed the 24 MiB staging limit with the originals already saved here.',timeout=45000)
                expect(page.get_by_role('button',name='Prepare reviewed import')).to_be_hidden()
                assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
                print('PASS: hosted-style preview only; clear over-capacity explanation; no save controls or data changes.')
                raise SystemExit(0)
            interrupted=[]
            def abort_once(route):
                if interrupted: route.continue_()
                else: interrupted.append(True);route.abort()
            page.route('**/part?id=batch00&n=0',abort_once)
            page.get_by_role('button',name='Prepare reviewed import').click()
            expect(page.get_by_text('Retry preparation',exact=False)).to_be_visible(timeout=30000)
            assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
            page.get_by_role('button',name='Discard pending import').click()
            expect(page.get_by_text('Pending import discarded.',exact=False)).to_be_visible()
            assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
            page.locator('#file').set_input_files(f.name)
            expect(page.get_by_text('Preview ready.',exact=False)).to_be_visible(timeout=30000)
            page.get_by_role('button',name='Prepare reviewed import').click()
            expect(page.get_by_text('Prepared and not yet saved',exact=False)).to_be_visible(timeout=60000)
            assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
            assert base.get(site+'/photo?id=batch00&revision=1',headers=headers).status==404
            lost=[]
            def hide_result(route):
                if lost: route.continue_();return
                r=route.fetch()
                assert r.ok, r.text()
                lost.append(r.json())
                route.abort()
            page.route('**/batch/*/publish',hide_result)
            confirm=page.get_by_role('button',name='Confirm and add to staging')
            confirm.click()
            expect(page.get_by_text('A retry will not duplicate',exact=False)).to_be_visible()
            assert lost==[{'revision':2}]
            confirm.click()
            expect(page.get_by_text('Saved revision 2.',exact=False)).to_be_visible()
            for photo in photos[:44]:
                img=base.get(site+'/photo',headers=headers,params={'id':photo['id'],'revision':2})
                assert img.status==200 and img.headers['content-type']=='image/heic'
                assert img.body()==base64.b64decode(photo['data'])
            assert base.get(site+'/photo?id=collision&revision=2',headers=headers).body()==base64.b64decode(keep_photo['data'])
            assert base.get(site+'/state',headers=headers).status==409
            page.goto(site+'/')
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            assert page.evaluate("data.pokemon.length")==48
            assert page.evaluate("data.community[0].id")==meet['id']
            assert page.evaluate("data.hunts[0].id")==hunt['id']
            assert page.evaluate("RaidParties.list(localStorage,PARTIES_KEY).length")==2
            page.get_by_role('button',name='Pokémon',exact=True).click()
            page.get_by_role('button',name='+ Add Pokémon').click()
            form=page.locator('#editform')
            form.locator('[name=name]').fill('Bulbasaur')
            form.locator('[name=cp]').fill('333')
            form.get_by_role('button',name='Save',exact=True).click()
            page.get_by_role('button',name='Save test snapshot').click()
            expect(page.get_by_text('Test snapshot saved.',exact=True)).to_be_visible()
            page.reload()
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            assert page.evaluate('data.pokemon.length')==49
            for photo in photos[:44]:
                img=base.get(site+'/photo',headers=headers,params={'id':photo['id'],'revision':3})
                assert img.ok and img.body()==base64.b64decode(photo['data'])
            page.goto(site+'/private-import/')
            page.locator('#file').set_input_files(f.name)
            expect(page.get_by_text('Nothing new to add.',exact=True)).to_be_visible(timeout=30000)
            expect(page.locator('#photo-capacity')).to_contain_text('0 MiB would be added.')
            context.add_cookies([{'name':'fixture','value':'B','url':site}])
            assert base.get(site+'/private-import/revision',headers=headers).status==403
            b=base.get(site+'/session').json()['account']
            # The profile-only export saved B once. Ask for B's current revision
            # so the missing-photo check tests isolation, not stale-revision rejection.
            b_state=base.get(site+'/state',headers={'x-stage-account':b}).json()
            assert b_state['revision']==1 and b_state['snapshot']['profile']==profile_backup['stagingProfile']
            assert base.get(site+'/photo',headers={'x-stage-account':b},params={'id':'batch00','revision':b_state['revision']}).status==404
            print('PASS: 47/44 add-only import, conflict protection, explicit publish, interrupt/retry, original bytes, ordinary edit and separate accounts')
            context.add_cookies([{'name':'fixture','value':'A','url':site}])
            page.goto(site+'/')
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            page.get_by_role('button',name='Pokémon',exact=True).click()
            page.get_by_role('button',name='+ Add Pokémon').click()
            form=page.locator('#editform')
            form.locator('[name=name]').fill('Charmander')
            png=base64.b64decode(fixtures[0]['data'])
            form.locator('[name=stageAppraisal]').set_input_files({'name':'add.png','mimeType':'image/png','buffer':png})
            form.get_by_role('button',name='Save',exact=True).click()
            page.wait_for_function("stagePhotos.size===1")
            new_id=page.evaluate("data.pokemon.find(p=>p.name==='Charmander').id")
            page.route('**/photo-save/batch/*/publish',hide_result)
            lost.clear()
            page.get_by_role('button',name='Save test snapshot').click()
            expect(page.locator('#stage-status')).to_contain_text('Save not confirmed')
            assert lost==[{'revision':4}]
            page.get_by_role('button',name='Save test snapshot').click()
            expect(page.locator('#stage-status')).to_have_text('Test snapshot saved.')
            assert base.get(site+'/photo',headers=headers,params={'id':new_id,'revision':4}).body()==png
            page.reload()
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            stale=context.new_page()
            stale.goto(site+'/')
            expect(stale.get_by_text('Private staging · synthetic data only')).to_be_visible()
            page.bring_to_front()
            page.evaluate("editPokemon('batch00')")
            form=page.locator('#editform')
            replacement=base64.b64decode(fixtures[1]['data'])
            form.locator('[name=stageAppraisal]').set_input_files({'name':'replace.jpg','mimeType':'image/jpeg','buffer':replacement})
            form.get_by_role('button',name='Save',exact=True).click()
            page.wait_for_function("stagePhotos.has('batch00')")
            interruptions=[]
            def interrupted_edit(route):
                if interruptions: route.continue_()
                else: interruptions.append(True);route.abort()
            page.route('**/photo-save/batch/*/part?*',interrupted_edit)
            page.get_by_role('button',name='Save test snapshot').click()
            expect(page.locator('#stage-status')).to_contain_text('Save not confirmed')
            assert base.get(site+'/photo',headers=headers,params={'id':'batch00','revision':4}).body()==base64.b64decode(photos[0]['data'])
            page.get_by_role('button',name='Save test snapshot').click()
            expect(page.locator('#stage-status')).to_have_text('Test snapshot saved.')
            page.reload()
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            assert base.get(site+'/photo',headers=headers,params={'id':'batch00','revision':5}).body()==replacement
            for photo in photos[1:44]:
                img=base.get(site+'/photo',headers=headers,params={'id':photo['id'],'revision':5})
                assert img.ok and img.body()==base64.b64decode(photo['data'])
            assert base.get(site+'/photo',headers=headers,params={'id':new_id,'revision':5}).body()==png
            stale.bring_to_front()
            expect(stale.get_by_text('Private staging · synthetic data only')).to_be_visible()
            stale.evaluate("editPokemon('batch00')")
            stale.locator('[name=stageAppraisal]').set_input_files({'name':'stale.png','mimeType':'image/png','buffer':png})
            stale.locator('#editform').get_by_role('button',name='Save',exact=True).click()
            stale.wait_for_function("stagePhotos.has('batch00')")
            stale.get_by_role('button',name='Save test snapshot').click()
            expect(stale.locator('#stage-status')).to_contain_text('Another session saved newer data')
            assert base.get(site+'/photo',headers=headers,params={'id':'batch00','revision':5}).body()==replacement
            stale.close()
            page.bring_to_front()
            page.get_by_role('button',name='Prepare staging backup').click()
            download_link=page.get_by_role('link',name='Download staging JSON')
            expect(download_link).to_be_visible(timeout=45000)
            with page.expect_download(timeout=45000) as download:
                download_link.click()
            exported=json.loads(Path(download.value.path()).read_bytes())
            assert exported['stagingProfile']==snapshot['profile']
            assert exported['records']['community']==[meet]
            assert set(p['id'] for p in exported['photos'])=={'collision',new_id,*[p['id'] for p in photos[:44]]}
            assert next(x for x in exported['photos'] if x['id']=='batch01')['type']=='image/heif'
            context.add_cookies([{'name':'fixture','value':'C','url':site}])
            fresh=base.get(site+'/session').json()['account']
            fresh_headers={'x-stage-account':fresh,'origin':site}
            assert base.post(site+'/photo-save/begin',headers=headers,data={}).status==409
            page.goto(site+'/private-import/')
            datafile={'name':'staging.json','mimeType':'application/json','buffer':json.dumps(exported).encode()}
            with page.expect_request(lambda r:r.url.endswith('/private-import/preview')) as preview:
                page.locator('#file').set_input_files(datafile)
            payload=preview.value.post_data_json['source']
            assert 'profile' not in payload and payload['records']['community']==[]
            expect(page.get_by_text('Would add: 50 Pokémon, 46 photos, 1 hunts, 2 raid teams',exact=True)).to_be_visible(timeout=45000)
            page.locator('#include-recovery').check()
            expect(page.locator('#report')).to_be_hidden()
            with page.expect_request(lambda r:r.url.endswith('/private-import/preview')) as preview:
                page.locator('#file').set_input_files(datafile)
            payload=preview.value.post_data_json['source']
            assert payload['profile']==snapshot['profile'] and payload['records']['community']==[meet]
            expect(page.get_by_text('Would add: 50 Pokémon, 46 photos, 1 hunts, 2 raid teams, 1 trainer profiles, 1 meetups',exact=True)).to_be_visible(timeout=45000)
            page.get_by_role('button',name='Prepare reviewed import').click()
            expect(page.get_by_text('Prepared and not yet saved',exact=False)).to_be_visible(timeout=60000)
            page.get_by_role('button',name='Confirm and add to staging').click()
            expect(page.get_by_text('Saved revision 1.',exact=False)).to_be_visible()
            for photo in exported['photos']:
                restored=base.get(site+'/photo',headers=fresh_headers,params={'id':photo['id'],'revision':1})
                assert restored.ok and restored.body()==base64.b64decode(photo['data'])
            page.goto(site+'/')
            expect(page.get_by_text('Private staging · synthetic data only')).to_be_visible()
            assert page.evaluate("JSON.parse(localStorage.getItem(stageProfileKey))")==snapshot['profile']
            assert page.evaluate("data.community")==[meet]
            print('PASS: opted-in trainer profile and meetup round-trip, defaults do not send those details')
            print('PASS: appraisal attachment and replacement, interrupted save, lost response retry, original bytes after refresh and backup recovery into a clean account')
        browser.close()
finally:
    proc.terminate();proc.wait(timeout=5)
