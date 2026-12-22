"""Exercise Hunt history end to end with two isolated synthetic accounts.

Use the embedded paired app build and the local Chromium or WebKit executable.
This fixture processes no real trainer data.
"""
import os
import subprocess
import time
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port=os.environ.get('PC_HUNT_FIXTURE_PORT','8894')
origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1',
    'PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port,
})
try:
    for _ in range(100):
        try:
            urlopen(origin+'/',timeout=.3)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture did not start')
    with sync_playwright() as pw:
        webkit=os.environ.get('PC_HUNT_WEBKIT')=='1'
        engine=pw.webkit if webkit else pw.chromium
        browser=engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])

        def open_account(context,identity):
            context.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
            page=context.new_page()
            page.bring_to_front()
            page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T11:10:00+10:00'))
            assert page.goto(origin+'/?collection=1').status==200
            page.locator('html[data-stage-open]').wait_for(state='attached')
            page.get_by_role('button',name='Hunts',exact=True).click()
            return page

        with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as signed_in:
            page=open_account(signed_in,'A')
            requests=[]
            page.on('request',lambda r:requests.append((r.method,r.url)))
            dialogs=[]
            def acknowledge(dialog):
                dialogs.append((dialog.type,dialog.message))
                dialog.accept()
            page.on('dialog',acknowledge)

            def create(name,goal):
                page.get_by_role('button',name='+ New hunt',exact=True).click()
                dialog=page.get_by_role('dialog')
                dialog.get_by_label('Pokémon name').fill(name)
                dialog.get_by_label('Hunt goal').select_option(goal)
                dialog.get_by_role('button',name='Save',exact=True).click()
                expect(dialog).to_be_hidden()

            create('Treecko','hundo')
            for name in ['+1 Normal','+1 Hundo','+1 Shundo']:
                page.get_by_role('button',name=name,exact=True).click()
            page.get_by_role('button',name='✓ Complete hunt',exact=True).click()
            assert dialogs==[('confirm','Complete Treecko and move it to Completed hunts? You can reopen it later.')]
            create('Eevee','shiny')
            completed=page.locator('details.hunt-completed')
            expect(completed.get_by_text('Completed hunts (1)',exact=True)).to_be_visible()
            assert not completed.evaluate('el=>el.open')
            completed.locator('summary').first.click()
            goal=completed.get_by_label('Show completed goals')
            goal.select_option('shundo')
            expect(completed.get_by_text('No completed shundo hunts yet.',exact=True)).to_be_visible()
            expect(page.locator('.active-hunt').get_by_role('heading',name='Eevee',exact=True)).to_be_visible()
            goal.select_option('hundo')
            expect(completed.get_by_text('Hundo first logged on encounter 2 of 3.',exact=True)).to_be_visible()
            expect(completed.get_by_role('heading',name='Lifetime hundo hunt totals')).to_be_visible()
            results=completed.get_by_label('Show completed results')
            results.select_option('notLogged')
            expect(results).to_be_focused()
            expect(completed.get_by_text('No completed hunts match these filters.',exact=True)).to_be_visible()
            expect(completed.get_by_role('heading',name='Lifetime hundo hunt totals')).to_be_visible()
            results.select_option('reached')
            expect(completed.get_by_text('Hundo first logged on encounter 2 of 3.',exact=True)).to_be_visible()

            assert page.evaluate('stageRevision===0 && stageDraft!==stageSaved')
            assert not any(method not in ('GET','HEAD') for method,_ in requests),requests
            account=page.get_by_role('button',name='Account',exact=True)
            if account.get_attribute('aria-expanded')!='true':
                account.click()
            page.get_by_role('button',name='Save to account').click()
            expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
            page.reload()
            page.get_by_role('button',name='Hunts',exact=True).click()
            assert not completed.evaluate('el=>el.open')
            completed.locator('summary').first.click()
            expect(goal).to_have_value('all')
            expect(results).to_have_value('all')
            goal.select_option('hundo')
            expect(completed.get_by_text('Hundo first logged on encounter 2 of 3.',exact=True)).to_be_visible()
            assert page.evaluate("""() => {
              const h=data.hunts.find(h=>h.name==='Treecko');
              const total=huntTotals([h]);
              return stageRevision===1 && total.raids===3 && total.hundos===2 &&
                total.shinies===1 && total.shundos===1 && h.history.length===3;
            }""")
            create('Nidoran♀','shiny')
            create('Nidoran♂','shiny')
            active=page.locator('#activeHuntRows')
            search=page.get_by_label('Find an active hunt')
            search.fill('nidoran female')
            expect(active.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_visible()
            expect(active.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_hidden()
            if os.environ.get('PC_VERIFY_HUNT_EMPTY_GOAL')=='1':
                active_goal=page.get_by_label('Show active goals')
                recover=page.get_by_role('button',name='Show all active goals',exact=True)
                expect(recover).to_be_hidden()
                before=page.evaluate('JSON.stringify(data.hunts)')
                before_requests=list(requests)
                active_goal.select_option('hundo')
                expect(recover).to_be_visible()
                expect(active.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_hidden()
                recover.tap(timeout=45000)
                expect(active_goal).to_have_value('all')
                expect(active_goal).to_be_focused()
                expect(search).to_have_value('nidoran female')
                expect(active.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_visible()
                expect(active.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_hidden()
                expect(recover).to_be_hidden()
                search.fill('Missing name')
                expect(recover).to_be_hidden()
                search.fill('nidoran female')
                assert page.evaluate('JSON.stringify(data.hunts)')==before
                assert all(method in ('GET','HEAD') for method,url in requests[len(before_requests):])
            active.get_by_role('button',name='✓ Complete hunt',exact=True).click()
            search.fill('nidoran♂')
            expect(active.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_visible()
            active.get_by_role('button',name='✓ Complete hunt',exact=True).click()
            if not completed.evaluate('el=>el.open'):
                completed.locator('summary').first.click()
            goal.select_option('shiny')
            finished=completed.get_by_label('Find a completed hunt')
            results.select_option('reached')
            finished.fill('nidoran f')
            expect(completed.get_by_text('No completed hunts match these filters.',exact=True)).to_be_visible()
            reset=completed.get_by_role('button',name='Clear completed hunt filters',exact=True)
            expect(reset).to_be_visible()
            hunt_snapshot=page.evaluate('JSON.stringify(data.hunts)')
            requests_before=len(requests)
            reset.click()
            expect(goal).to_have_value('all')
            expect(goal).to_be_focused()
            expect(results).to_have_value('all')
            expect(finished).to_have_value('nidoran f')
            expect(completed.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_visible()
            expect(completed.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_hidden()
            expect(reset).to_be_hidden()
            finished.fill('Missing name')
            expect(reset).to_be_hidden()
            finished.fill('nidoran f')
            assert page.evaluate('JSON.stringify(data.hunts)')==hunt_snapshot
            assert not any(method not in ('GET','HEAD') for method,_ in requests[requests_before:])
            goal.select_option('shiny')
            results.select_option('notLogged')
            expect(finished).to_have_value('nidoran f')
            expect(completed.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_visible()
            expect(completed.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_hidden()
            finished.fill('nidoran')
            expect(completed.get_by_role('heading',name='Nidoran♀',exact=True)).to_be_visible()
            expect(completed.get_by_role('heading',name='Nidoran♂',exact=True)).to_be_visible()
            assert page.evaluate('stageRevision===1 && stageDraft!==stageSaved')
            with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as other:
                second=open_account(other,'B')
                expect(second.get_by_text('Completed hunts (0)',exact=True)).to_be_visible()
                assert second.evaluate('stageRevision===0 && data.hunts.length===0')
            print('PASS: explicit save and reopen preserve exact typed Hunt history; second account stays empty.',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
