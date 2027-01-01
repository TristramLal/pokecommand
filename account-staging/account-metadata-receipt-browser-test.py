"""Verify lost metadata acknowledgements without another write or opening a tab."""
from datetime import datetime
from io import BytesIO
import json, os, re, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from PIL import Image
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_METADATA_RECEIPT_PORT', '9045')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node','account-staging/browser-server.mjs'], env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1',
})
try:
    for _ in range(180):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('Fixture server not ready')
    with sync_playwright() as p:
        engine=getattr(p,os.getenv('PC_TEST_ENGINE','chromium'))
        browser=engine.launch(executable_path=os.getenv('PC_BROWSER_BINARY'))
        png=BytesIO();Image.new('RGB',(96,160),'#4b87d9').save(png,format='PNG');photo=png.getvalue()
        def device(who):
            ctx=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
            ctx.add_cookies([{'name':'fixture','value':who,'url':origin}])
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
            page=ctx.new_page();page.bring_to_front();page.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T10:00:00+10:00'))
            assert page.goto(origin+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            page.get_by_role('button',name='Pokémon',exact=True).tap()
            return ctx,page
        def boot(ctx):
            response=ctx.request.get(origin+'/?collection=1');assert response.status==200
            match=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',response.text(),re.S)
            assert match is not None
            return json.loads(match.group(1))
        def add(page):
            page.get_by_role('button',name='+ Add Pokémon',exact=True).tap()
            modal=page.locator('#modal');modal.locator('[name="name"]').fill('Eevee');modal.locator('[name="cp"]').fill('100')
            modal.locator('[name="stageAppraisal"]').set_input_files({'name':'synthetic.png','mimeType':'image/png','buffer':photo})
            modal.get_by_role('button',name='Save',exact=True).tap()
            page.wait_for_function('()=>stageRevision===1 && stageDraft===stageSaved && !stageSaving',timeout=20000)
        def edit(page,cp):
            page.locator('[data-tile-id]').first.tap();page.locator('#detailEdit').tap();page.locator('#detail-cp').fill(str(cp));page.locator('#detailSave').tap();page.locator('#detailClose').tap()
        for who,other in [('A','B'),('B','A')]:
            ctx,page=device(who);other_ctx,other_page=device(other)
            other_before=boot(other_ctx)
            page.bring_to_front();page.locator('html[data-stage-open]').wait_for(state='attached');add(page)
            initial=boot(ctx);assert initial['revision']==1;photo_id=initial['snapshot']['collection']['pokemon'][0]['id']
            requests=[];nav=[];page.on('framenavigated',lambda f:nav.append(f.url) if f==page.main_frame else None)
            # Commit exactly once at the server, but lose the acknowledgement to the client.
            reads=[]
            page.on('request',lambda req:reads.append(req.url) if req.method=='GET' and req.url==origin+'/saved-revision' else None)
            def lost(route):
                requests.append(route.request.method);response=route.fetch();assert response.status==200;route.abort()
            page.route(origin+'/metadata',lost,times=1)
            edit(page,200)
            page.wait_for_function('()=>stageRevision===2 && stageDraft===stageSaved && !stageSaveUnconfirmed && !stageCheckingReceipt',timeout=20000)
            expect(page.locator('#myPokemonSyncStatus')).to_contain_text('Saved to account')
            expect(page.locator('#stage-panel')).to_be_hidden()
            committed=boot(ctx);assert committed['revision']==2 and int(committed['snapshot']['collection']['pokemon'][0]['cp'])==200
            other_calls=[];page.on('request',lambda req:other_calls.append(req.method) if req.method not in ('GET','HEAD') else None)
            page.wait_for_timeout(3500);assert requests==['PUT'] and not other_calls and len(reads)==1
            assert boot(ctx)==committed and not nav and len(ctx.pages)==1
            original=ctx.request.get(origin+'/photo',params={'id':photo_id,'revision':2},headers={'x-stage-account':committed['account']})
            assert original.status==200 and original.body()==photo and boot(other_ctx)==other_before
            # Commit an edit while the prior tab loses its acknowledgement,
            # then create a conflicting newer server version on a second device.
            # Fail the one automatic read-only verification before the peer saves.
            # The draft must remain pending, without automatic retry or opening Account.
            page.route(origin+'/saved-revision',lambda route:route.fulfill(status=503),times=1)
            page.route(origin+'/metadata',lost,times=1);edit(page,300)
            page.wait_for_function('()=>stageSaveUnconfirmed && !!stageMetadataReceipt && !stageSaving && !stageCheckingReceipt && !stageAutoReceiptPending',timeout=20000)
            expect(page.locator('#stage-panel')).to_be_hidden()
            expect(page.locator('#myPokemonSyncStatus')).to_contain_text('Save not confirmed')
            page.wait_for_timeout(3500);assert len(reads)==2 and other_calls==['PUT']
            peer_ctx,peer=device(who);edit(peer,400)
            peer.wait_for_function('()=>stageRevision===4 && stageDraft===stageSaved && !stageSaving',timeout=20000)
            newer=boot(peer_ctx);assert int(newer['snapshot']['collection']['pokemon'][0]['cp'])==400
            page.bring_to_front();page.locator('html[data-stage-open]').wait_for(state='attached')
            if page.locator('#stage-panel').is_hidden():
                page.get_by_role('button',name='Account',exact=True).click()
            page.get_by_role('button',name='Check for updates from other devices',exact=True).click()
            page.wait_for_function('()=>stageNewerSave && stageSaveUnconfirmed && !stageCheckingReceipt')
            assert page.evaluate('()=>String(data.pokemon[0].cp)')=='300'
            assert boot(peer_ctx)==newer and boot(other_ctx)==other_before and not nav and len(ctx.pages)==1
            page.wait_for_timeout(3500);assert requests==['PUT','PUT'] and other_calls==['PUT'] and len(reads)==3
            page.evaluate('()=>stageForget()');peer_ctx.close();ctx.close();other_ctx.close()
            print(f'PASS {who}: automatic one-time read-only metadata confirmation without Account, exact photo, no reload or duplicate writes; failed check remains pending and newer revision rejects unsafe merge.',flush=True)
        # Confirm a lost acknowledgement on a user-confirmed photo-linked deletion.
        # The other original and the other account must remain byte-identical.
        for who,other in [('A','B'),('B','A')]:
            ctx,page=device(who);other_ctx,other_page=device(other)
            other_before=boot(other_ctx)
            page.bring_to_front();page.locator('html[data-stage-open]').wait_for(state='attached')
            initial=boot(ctx);revision=initial['revision']
            remove_id=initial['snapshot']['collection']['pokemon'][0]['id']
            page.get_by_role('button',name='+ Add Pokémon',exact=True).tap()
            modal=page.locator('#modal');modal.locator('[name="name"]').fill('Pikachu')
            modal.locator('[name="stageAppraisal"]').set_input_files({'name':'synthetic.png','mimeType':'image/png','buffer':photo})
            modal.get_by_role('button',name='Save',exact=True).tap()
            page.wait_for_function('(rev)=>stageRevision===rev&&stageDraft===stageSaved&&!stageSaving',arg=revision+1,timeout=20000)
            keep=boot(ctx);keep_id=next(x['id'] for x in keep['snapshot']['collection']['pokemon'] if x['name']=='Pikachu')
            reads=[];writes=[];confirmations=[]
            page.on('request',lambda req:reads.append(req.url) if req.method=='GET' and req.url==origin+'/saved-revision' else None)
            page.on('request',lambda req:writes.append(req.method) if req.method not in ('GET','HEAD') else None)
            page.on('dialog',lambda dialog:(confirmations.append(dialog.message),dialog.accept()))
            def lost_delete(route):
                assert route.request.headers['x-pc-confirmed-delete']
                response=route.fetch()
                assert response.status==200 and response.json()['revision']==revision+2
                route.abort()
            page.route(origin+'/metadata',lost_delete,times=1)
            page.locator(f'[data-tile-id="{remove_id}"]').tap()
            page.locator('#detailDelete').tap()
            assert confirmations and 'saved appraisal photo' in confirmations[0]
            page.wait_for_function('(rev)=>stageRevision===rev&&stageDraft===stageSaved&&!stageSaveUnconfirmed&&!stageCheckingReceipt',arg=revision+2,timeout=20000)
            expect(page.locator('#stage-panel')).to_be_hidden()
            expect(page.locator('#stage-status')).to_have_text('Last save confirmed. Your collection is saved to account.')
            assert page.evaluate('id=>!stageRemoteIds.has(id)&&!stageRemoteTypes.has(id)&&!stageConfirmedPhotoDeletions.has(id)',remove_id)
            committed=boot(ctx)
            assert [p['id'] for p in committed['snapshot']['collection']['pokemon']]==[keep_id]
            assert [p['id'] for p in committed['snapshot']['photos']]==[keep_id]
            headers={'x-stage-account':committed['account']}
            assert ctx.request.get(origin+'/photo',params={'id':remove_id,'revision':revision+2},headers=headers).status==404
            retained=ctx.request.get(origin+'/photo',params={'id':keep_id,'revision':revision+2},headers=headers)
            assert retained.status==200 and retained.body()==photo
            page.get_by_role('button',name='Hunts',exact=True).tap()
            page.get_by_role('button',name='+ New hunt',exact=True).tap()
            modal.get_by_label('Pokémon name').fill('Eevee')
            modal.get_by_role('button',name='Save',exact=True).tap()
            page.wait_for_function('(rev)=>stageRevision===rev&&stageDraft===stageSaved&&!stageSaving',arg=revision+3,timeout=20000)
            expect(page.locator('#stage-panel')).to_be_hidden()
            assert writes==['PUT','PUT'] and len(reads)==1 and boot(other_ctx)==other_before
            retained=ctx.request.get(origin+'/photo',params={'id':keep_id,'revision':revision+3},headers=headers)
            assert retained.status==200 and retained.body()==photo
            print(f'PASS {who}: exact one-time confirmation of approved photo deletion, retained original bytes, next hunt autosaves, no duplicate write or Account popup.',flush=True)
            ctx.close();other_ctx.close()
        browser.close()
finally:
    server.terminate();server.wait(timeout=15)
