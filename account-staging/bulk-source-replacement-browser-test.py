"""Signed-in media replacement keeps review edits until explicit confirmation."""
import os
from datetime import datetime
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_BULK_REPLACEMENT_PORT', '9003')
video_type = 'video/quicktime' if os.getenv('PC_GENERIC_VIDEO_CONTROL') == '1' else 'application/octet-stream'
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
                page.clock.set_fixed_time(datetime.fromisoformat("2026-12-21T18:03:00+10:00"))
                assert page.goto(origin + '/?collection=1').status == 200
                page.locator('html[data-stage-open]').wait_for(state='attached')
                page.get_by_role('button', name='Pokémon', exact=True).tap(timeout=45000)
                page.evaluate('()=>bulkGuide()')
                status = page.locator('#bulkVideoStatus')
                video = page.locator('#bulkVideoFile')
                images = page.locator('#bulkImageFiles')
                cp = page.locator('[data-bulk-row="0"][data-bulk-field="cp"]')
                included = page.locator('[data-bulk-include="0"]')
                video_button = page.locator('#bulkAnalyse')
                image_button = page.locator('#bulkAnalyseImages')
                picker = page.get_by_role('group', name='Replace scan review?')
                keep = picker.get_by_role('button', name='Keep review', exact=True)
                replace = picker.get_by_role('button', name='Replace review', exact=True)
                def seed():
                    page.evaluate("""()=> {
                      const frame=bulkState.file ?? bulkState.imageFiles[0];
                      bulkState.rows=[{name:'Eevee',cp:'400',time:1,atk:15,def:15,hp:15,
                        blob:frame,include:true}]; bulkReview();
                    }""")
                    cp.fill('452')
                    included.check()
                images.set_input_files({'name':'original.png','mimeType':'image/png','buffer':b'fixture'})
                seed()
                video.set_input_files({'name':'new.mov','mimeType':video_type,'buffer':b'fixture'})
                expect(picker).to_be_visible()
                expect(keep).to_be_focused()
                expect(cp).to_have_value('452')
                expect(included).to_be_checked()
                assert page.evaluate("()=>bulkState.imageFiles[0].name==='original.png' && !bulkState.file")
                keep.click()
                expect(picker).to_have_count(0)
                expect(cp).to_have_value('452')
                expect(included).to_be_checked()
                images.set_input_files({'name':'other.png','mimeType':'image/png','buffer':b'fixture'})
                expect(picker).to_be_visible()
                video.set_input_files({'name':'wrong.txt','mimeType':'text/plain','buffer':b'fixture'})
                expect(picker).to_have_count(0)
                expect(cp).to_have_value('452')
                video.set_input_files({'name':'confirmed.mov','mimeType':video_type,'buffer':b'fixture'})
                expect(picker).to_be_visible()
                replace.click()
                expect(picker).to_have_count(0)
                expect(cp).to_have_count(0)
                expect(video_button).to_be_enabled()
                expect(image_button).to_be_disabled()
                assert page.evaluate("()=>bulkState.file.name==='confirmed.mov' && !bulkState.imageFiles.length && !bulkState.rows.length")
                seed()
                images.set_input_files({'name':'confirmed.png','mimeType':'image/png','buffer':b'fixture'})
                expect(picker).to_be_visible()
                expect(cp).to_have_value('452')
                replace.click()
                expect(picker).to_have_count(0)
                expect(cp).to_have_count(0)
                expect(image_button).to_be_enabled()
                expect(video_button).to_be_disabled()
                assert page.evaluate("()=>bulkState.imageFiles[0].name==='confirmed.png' && !bulkState.file && !bulkState.rows.length")
                seed()
                video.set_input_files({'name':'abandoned.mov','mimeType':video_type,'buffer':b'fixture'})
                expect(picker).to_be_visible()
                page.locator('#bulkCancel').click()
                expect(picker).to_have_count(0)
                page.get_by_role('button',name='Keep reviewing',exact=True).click()
                expect(cp).to_have_value('452')
                assert page.evaluate('()=> stageRevision === 0 && !data.pokemon.length && !stagePhotos.size')
                assert not writes, writes
                print(f'PASS {engine.name} {identity}: valid media replacements require explicit review discard; no collection writes',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
