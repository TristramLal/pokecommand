from subprocess import Popen
from time import sleep
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect
import os

base = 'http://127.0.0.1:8794'
with Popen(['node', 'account-staging/browser-server.mjs']) as server:
    try:
        for _ in range(60):
            try:
                urlopen(base, timeout=.5)
            except HTTPError as e:
                assert e.code == 403
                break
            except OSError:
                sleep(.07)
        else:
            raise AssertionError('Fixture not ready')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
            for user, width in [('A',320),('B',1050)]:
                ctx=browser.new_context(viewport={'width':width,'height':765}, is_mobile=width<500, has_touch=width<500)
                ctx.add_cookies([{'name':'fixture','value':user,'url':base}])
                ctx.route('https://**/*',lambda route: route.abort())
                page=ctx.new_page()
                errors=[]; calls=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.on('request',lambda req:calls.append((req.method,req.url)))
                page.goto(base)
                launcher=page.get_by_role('button',name='Try read-only destination preview')
                expect(launcher).to_be_visible()
                before=page.evaluate('JSON.stringify(data)')
                calls.clear()
                launcher.click()
                dialog=page.get_by_role('dialog',name='Read-only destination preview')
                expect(dialog).to_be_visible()
                expect(dialog.locator('[data-additions]')).to_have_text('45 Pokémon, 42 appraisal photos, 1 hunt, 0 raid teams')
                expect(dialog.locator('[data-conflicts]')).to_have_text('1')
                expect(dialog.locator('[data-already]')).to_have_text('1')
                expect(dialog.locator('[data-matches]')).to_have_text('1')
                dialog.get_by_label('Sample destination').select_option('empty')
                expect(dialog.locator('[data-additions]')).to_have_text('47 Pokémon, 44 appraisal photos, 1 hunt, 0 raid teams')
                expect(dialog.locator('[data-conflicts]')).to_have_text('0')
                expect(dialog.locator('[data-matches]')).to_have_text('0')
                assert dialog.locator('input[type=file], form').count()==0
                assert dialog.get_by_role('button').count()==1
                assert dialog.evaluate('(d)=>d.scrollWidth<=d.clientWidth')
                dialog.get_by_role('button',name='Close').click()
                expect(dialog).not_to_be_visible()
                expect(launcher).to_be_focused()
                assert page.evaluate('JSON.stringify(data)')==before
                assert not [call for call in calls if '/state' in call[1] or call[0]!='GET'],calls
                page.get_by_role('button',name='Preview sample backup').click()
                expect(page.get_by_text('Will add: 1 Pokémon',exact=False)).to_be_visible()
                page.get_by_role('button',name='Close',exact=True).click()
                launcher.click()
                page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))")
                expect(dialog).not_to_be_visible()
                expect(page.locator('[data-additions]')).to_have_text('')
                page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
                expect(launcher).to_be_visible()
                launcher.click()
                expect(dialog).to_be_visible()
                current_rev=page.evaluate('stageRevision')
                other='B' if user=='A' else 'A'
                ctx.add_cookies([{'name':'fixture','value':other,'url':base}])
                page.evaluate('stageRecheck()')
                expect(page.get_by_text('This staging session ended.',exact=False)).to_be_visible()
                expect(page.locator('[data-additions]')).to_have_count(0)
                expect(dialog).not_to_be_visible()
                page.reload()
                expect(launcher).to_be_visible()
                assert page.evaluate('stageRevision')==current_rev
                expect(dialog).not_to_be_visible()
                assert not [call for call in calls if call[0]!='GET'],calls
                assert not errors,errors
                ctx.close()
            browser.close()
        print('PASS: read-only generated scenarios at 320px and 1050px across two accounts; no account reads or writes on preview.')
    finally:
        server.terminate()
