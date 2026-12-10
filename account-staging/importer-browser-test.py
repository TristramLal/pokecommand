from pathlib import Path
import base64, copy, hashlib, json, os, subprocess, time, tempfile
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent
site='http://127.0.0.1:8794'
test_mode=os.environ.get('PC_TEST_IMPORT_MODE','1')
proc=subprocess.Popen(['node',str(root/'browser-server.mjs')],env={**os.environ,'PC_ENABLE_IMPORT':test_mode})
try:
    for _ in range(80):
        try: urlopen(site+'/private-import/',timeout=.3)
        except HTTPError as e:
            assert e.code==403
            break
        except OSError: time.sleep(.05)
    else: raise AssertionError('Fixture not available')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        context=browser.new_context(viewport={'width':320,'height':820},has_touch=True,is_mobile=True)
        context.add_cookies([{'name':'fixture','value':'A','url':site}])
        base=context.request
        account=base.get(site+'/session').json()['account']
        headers={'x-stage-account':account,'origin':site}
        assert base.get(site+'/private-import/revision').json()['error'].startswith('Account changed')
        blank={'version':1,'trainer':'Test trainer','pokemon':[],'hunts':[],'community':[]}
        fixtures=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require(process.argv[1])))",str(root/'rehearsal/photo-fixtures.cjs')]))
        heic=base64.b64decode(fixtures[3]['data'])
        old={'id':'collision','name':'Pikachu','nickname':'Keep this','cp':301}
        keep_photo={'id':old['id'],'type':'image/png','data':fixtures[0]['data']}
        keep_team={'boss':{'kind':'Standard','name':'Mewtwo'},'members':[{'id':old['id'],'name':'Pikachu'}],'lineupName':'Existing team'}
        meet={'id':'stage-meet','name':'Keep this meetup'}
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
            assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
            if test_mode=='preview':
                expect(page.get_by_role('status')).to_contain_text('Saving is disabled.')
                expect(page.get_by_role('button',name='Prepare reviewed import')).to_be_hidden()
                assert base.post(site+'/private-import/begin',headers=headers,data={}).status==403
                assert base.get(site+'/state',headers=headers).json()=={'revision':1,'snapshot':snapshot}
                print('PASS: hosted-style preview only; prepare hidden, direct prepare denied, collection untouched.')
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
            context.add_cookies([{'name':'fixture','value':'B','url':site}])
            assert base.get(site+'/private-import/revision',headers=headers).status==403
            b=base.get(site+'/session').json()['account']
            assert base.get(site+'/photo?id=batch00&revision=0',headers={'x-stage-account':b}).status==404
            print('PASS: 47/44 add-only import, conflict protection, explicit publish, interrupt/retry, original bytes, ordinary edit and separate accounts')
        browser.close()
finally:
    proc.terminate();proc.wait(timeout=5)
