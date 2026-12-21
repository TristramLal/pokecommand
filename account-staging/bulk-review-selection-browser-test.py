"""Live account import readiness follows review controls, without collection writes."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_BULK_SUMMARY_PORT', '8966')
origin = f'http://127.0.0.1:{port}'
server = subprocess.Popen(['node', 'account-staging/browser-server.mjs'], env={
    **os.environ, 'PC_ACCOUNT_BETA_FIXTURE': '1', 'PC_PAIRED_RELEASE_FIXTURE': '1',
    'PC_BROWSER_FIXTURE_PORT': port,
})

try:
    for _ in range(250):
        try:
            urlopen(origin + '/', timeout=.3)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError('Fixture server did not start')

    with sync_playwright() as pw:
        webkit = os.getenv('PC_CARD_WEBKIT') == '1'
        engine = pw.webkit if webkit else pw.chromium
        browser = engine.launch(executable_path=os.environ['PC_WEBKIT' if webkit else 'PC_CHROMIUM'])
        for identity in ('A', 'B'):
            with browser.new_context(viewport={'width': 320, 'height': 800},
                                     is_mobile=True, has_touch=True) as ctx:
                ctx.add_cookies([{'name': 'fixture', 'value': identity, 'url': origin}])
                writes = []

                def route(request_route):
                    req = request_route.request
                    if req.method not in ('GET', 'HEAD'):
                        writes.append(req.method)
                        return request_route.abort()
                    if req.url.startswith((origin + '/', 'blob:' + origin + '/')):
                        return request_route.continue_()
                    return request_route.abort()

                ctx.route('**/*', route)
                page = ctx.new_page()
                page.bring_to_front()
                assert page.goto(origin + '/?collection=1').status == 200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button', name='Pokémon', exact=True).tap(timeout=45000)
                page.evaluate("""()=> {
                  bulkGuide();
                  const blob = new Blob(['fixture'], {type:'image/jpeg'});
                  bulkState.rows = [
                    {name:'Eevee',cp:'400',time:1,atk:15,def:15,hp:15,blob},
                    {name:'Pikachu',cp:'',time:2,atk:15,def:15,hp:15,blob},
                    {name:'Treecko',cp:'650',time:3,atk:15,def:15,hp:15}
                  ];
                  bulkReview();
                }""")
                status = page.locator('#bulkReviewReady')
                jump = page.get_by_role('button', name='Go to first correction')
                correction = page.locator('.bulk-row-correction')
                one = page.locator('[data-bulk-include="0"]')
                two = page.locator('[data-bulk-include="1"]')
                three = page.locator('[data-bulk-include="2"]')
                cp = page.locator('[data-bulk-row="1"][data-bulk-field="cp"]')
                expect(status).to_have_text('0 selected · 1 ready to select')
                expect(jump).to_be_hidden()
                expect(correction).to_have_count(0)
                two.check()
                expect(status).to_have_text('1 selected · 1 needs a correction')
                expect(jump).to_be_visible()
                expect(correction).to_have_text('Row 2: valid name and CP required')
                jump.click(timeout=45000)
                expect(correction).to_be_focused()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                cp.fill('250')
                expect(status).to_have_text('1 selected · ready to import')
                expect(jump).to_be_hidden()
                expect(correction).to_be_hidden()
                page.get_by_role('button',name='Select all ready',exact=True).click(timeout=45000)
                expect(status).to_have_text('2 selected · ready to import')
                expect(one).to_be_checked()
                expect(two).to_be_checked()
                expect(three).not_to_be_checked()
                cp.fill('5')
                expect(status).to_have_text('2 selected · 1 needs a correction')
                expect(two).to_be_checked()
                expect(correction).to_be_visible()
                page.get_by_role('button',name='Clear selection',exact=True).click(timeout=45000)
                expect(status).to_have_text('0 selected · 1 ready to select')
                expect(jump).to_be_hidden()
                expect(correction).to_be_hidden()
                page.evaluate('()=> { bulkState.rows=bulkState.rows.slice(0,1); bulkReview(); }')
                expect(status).to_have_count(1)
                expect(status).to_have_text('0 selected · 1 ready to select')
                one.check()
                expect(status).to_have_text('1 selected · ready to import')
                assert page.evaluate('()=> stageRevision === 0 && !data.pokemon.length && !stagePhotos.size')
                assert not writes,writes
                print(f'PASS: {engine.name} {identity} counts checked, corrected and unavailable review rows',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
