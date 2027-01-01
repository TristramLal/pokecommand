"""Real mobile synthetic accounts: no automatic Account panel, quiet saves throughout the app."""
from datetime import datetime
import os,json,re,subprocess,time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect

port=os.getenv('PC_QUIET_ACCOUNT_PORT','9106')
origin=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
    for _ in range(150):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as err:
            assert err.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('Fixture server not ready')
    with sync_playwright() as pw:
        browser=getattr(pw,os.getenv('PC_TEST_ENGINE','chromium')).launch(executable_path=os.getenv('PC_BROWSER_BINARY'))
        def boot(ctx):
            resp=ctx.request.get(origin+'/?collection=1')
            assert resp.status==200
            match=re.search(r'<script id="stage-boot" type="application/json">([^<]*)</script>',resp.text())
            assert match
            parsed=json.loads(match.group(1))
            return {'revision':parsed['revision'],'snapshot':parsed['snapshot']}
        def device(who):
            ctx=browser.new_context(viewport={'width':320,'height':790},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
            ctx.add_cookies([{'name':'fixture','value':who,'url':origin}])
            ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
            page=ctx.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T15:00:00+10:00'))
            assert page.goto(origin+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            page.on('dialog',lambda dialog:dialog.accept())
            return ctx,page
        for who,other in [('A','B'),('B','A')]:
            ctx,page=device(who);other_ctx,other_page=device(other)
            page.bring_to_front();page.locator('html[data-stage-open]').wait_for(state='attached')
            before=boot(ctx);other_before=boot(other_ctx);initial=before['revision']
            writes=[]
            page.on('request',lambda req:writes.append((req.method,req.url)) if req.method not in ('GET','HEAD') else None)
            panel=page.locator('#stage-panel');toggle=page.get_by_role('button',name='Account',exact=True);status=page.locator('#stage-sync-status')
            def closed():
                expect(panel).to_be_hidden()
                expect(toggle).to_have_attribute('aria-expanded','false')
            def saved(rev):
                page.wait_for_function('(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving',arg=rev,timeout=20000)
                closed();expect(status).to_have_text('Saved to account')
                assert boot(other_ctx)==other_before
            closed()
            page.get_by_role('button',name='Hunts',exact=True).tap()
            page.get_by_role('button',name='+ New hunt',exact=True).tap()
            modal=page.locator('#modal')
            modal.get_by_label('Pokémon name').fill('Eevee' if who=='A' else 'Pikachu')
            modal.get_by_label('Hunt goal').select_option('hundo')
            modal.get_by_role('button',name='Save',exact=True).tap()
            closed();expect(status).to_contain_text('Saving automatically')
            assert not writes and boot(ctx)==before
            closed();saved(initial+1)
            # Synchronous DOM clicks exercise coalescing without depending on runner speed.
            page.evaluate("()=>{document.querySelector('[data-hunt-tally=normal]').click();document.querySelector('[data-hunt-tally=hundo]').click()}")
            closed();saved(initial+2);assert len(writes)==2
            hunt=boot(ctx)['snapshot']['collection']['hunts'][0]
            assert hunt['normal']==1 and hunt['hundo']==1
            page.get_by_role('button',name='✓ Complete hunt',exact=True).tap()
            closed();saved(initial+3)
            assert boot(ctx)['snapshot']['collection']['hunts'][0]['completedAt']
            page.locator('#completedHuntsSummary').tap()
            page.get_by_role('button',name='Reopen hunt',exact=True).tap()
            closed();saved(initial+4)
            page.get_by_role('button',name='Today',exact=True).tap()
            page.get_by_role('button',name='Trainer profile',exact=True).tap()
            modal.locator('[name="trainerName"]').fill('Sample '+who)
            modal.locator('[name="trainerLevel"]').fill('42')
            modal.get_by_role('button',name='Save profile',exact=True).tap()
            closed();saved(initial+5)
            snap=boot(ctx)['snapshot'];assert snap['profile']['name']=='Sample '+who and snap['collection']['hunts'][0]['completedAt'] is None
            page.get_by_role('button',name='Community',exact=True).tap()
            page.get_by_role('button',name='+ Plan meetup',exact=True).tap()
            modal.locator('[name="name"]').fill('Sample meetup '+who)
            modal.locator('[name="date"]').fill('2027-01-04T18:00')
            modal.locator('[name="place"]').fill('Test only')
            modal.get_by_role('button',name='Save',exact=True).tap()
            closed();saved(initial+6)
            assert boot(ctx)['snapshot']['collection']['community'][0]['name']=='Sample meetup '+who
            page.get_by_role('button',name='Pokémon',exact=True).tap()
            page.get_by_role('button',name='+ Add Pokémon',exact=True).tap()
            modal.locator('[name="name"]').fill('Mewtwo')
            modal.get_by_role('button',name='Save',exact=True).tap()
            closed();saved(initial+7)
            page.evaluate("()=>RaidParties.save(localStorage,stageTeamPrefix,{name:'Dialga',kind:'Standard'},[data.pokemon[0].id],data.pokemon)")
            closed();saved(initial+8)
            assert len(boot(ctx)['snapshot']['teams'])==1
            page.evaluate("()=>RaidParties.remove(localStorage,stageTeamPrefix,{name:'Dialga',kind:'Standard'})")
            closed();saved(initial+9)
            page.locator('[data-tile-id]').first.tap()
            page.locator('#detailDelete').tap()
            closed();saved(initial+10)
            snap=boot(ctx)['snapshot'];assert snap['teams']==[] and snap['collection']['pokemon']==[]
            assert writes==[('PUT',origin+'/metadata')]*10
            toggle.tap();expect(panel).to_be_visible();toggle.tap();closed()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            print(f'PASS {who}: hunt changes, completion/reopen, profile, Pokémon and team sync automatically; Account only opens on request; independent snapshots.',flush=True)
            ctx.close();other_ctx.close()
        browser.close()
finally:
    server.terminate();server.wait(timeout=15)
