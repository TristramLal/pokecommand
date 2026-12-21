"""Media picker dismissal and same-source rescan keep signed-in review edits."""
import os
from datetime import datetime
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv('PC_BULK_PICKER_PORT', '8952')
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
                for control in (video, images):
                    control.dispatch_event('cancel')
                    control.dispatch_event('change')
                expect(status).to_have_text('Choose a video to begin.')
                expect(video_button).to_be_disabled()
                expect(image_button).to_be_disabled()
                for source, other, file, active, inactive in (
                    (video, images, ('screen.mov',video_type), video_button, image_button),
                    (images, video, ('screen.png','image/png'), image_button, video_button),
                ):
                    source.set_input_files({'name': file[0], 'mimeType': file[1], 'buffer': b'fixture'})
                    expect(active).to_be_enabled()
                    expect(inactive).to_be_disabled()
                    page.evaluate("""()=> {
                      bulkState.rows = [{name:'Eevee',cp:'400',time:1,atk:15,def:15,hp:15}];
                      bulkReview();
                    }""")
                    cp.fill('452')
                    included.check()
                    choose_message = status.inner_text()
                    for control in (other, source):
                        control.dispatch_event('cancel')
                        control.set_input_files([])
                        control.dispatch_event('change')
                        expect(cp).to_have_value('452')
                        expect(included).to_be_checked()
                        expect(active).to_be_enabled()
                        expect(inactive).to_be_disabled()
                        expect(status).to_have_text(choose_message)
                    assert page.evaluate("""file => bulkState.rows.length === 1 &&
                        (bulkState.file ?? bulkState.imageFiles[0])?.name === file""",file[0])
                    # A wrong file must not clear the active source, review edits or selection.
                    for control in (other, source):
                        control.set_input_files({'name':'wrong.txt','mimeType':'text/plain','buffer':b'fixture'})
                        expect(status).to_contain_text('Your current review was kept.')
                        expect(cp).to_have_value('452')
                        expect(included).to_be_checked()
                        expect(active).to_be_enabled()
                        expect(inactive).to_be_disabled()
                        assert page.evaluate("file => (bulkState.file ?? bulkState.imageFiles[0])?.name === file",
                                             file[0])
                    if file[0].endswith('.mov'):
                        for wrong, mime in (('scan.exe','application/octet-stream'),('scan.mov','application/pdf')):
                            video.set_input_files({'name':wrong,'mimeType':mime,'buffer':b'fixture'})
                            expect(status).to_contain_text('Your current review was kept.')
                            expect(cp).to_have_value('452')
                            expect(included).to_be_checked()
                            expect(active).to_be_enabled()
                            assert page.evaluate("()=>bulkState.file?.name==='screen.mov'")
                    # An empty selection cannot overwrite progress while a scan is active.
                    page.evaluate("()=> { bulkState.busy = true; bulkStatus('Synthetic scan in progress'); }")
                    other.dispatch_event('change')
                    expect(status).to_have_text('Synthetic scan in progress')
                    expect(cp).to_have_value('452')
                    page.evaluate('()=> { bulkState.busy = false; }')
                    # Re-analysing the same source must require an explicit replacement.
                    description = 'Restart video analysis' if file[0].endswith('.mov') else 'Restart screenshot analysis'
                    confirm = page.get_by_role('group', name=description)
                    keep = confirm.get_by_role('button', name='Keep review', exact=True)
                    start = confirm.get_by_role('button', name='Start again', exact=True)
                    page.evaluate("""()=> {
                      window.__fixtureRetryCount = 0;
                      bulkLoadOCR = async () => {
                        window.__fixtureRetryCount++;
                        throw Error('Synthetic retry stopped');
                      };
                    }""")
                    active.click(timeout=45000)
                    expect(confirm).to_be_visible()
                    expect(keep).to_be_focused()
                    keep.click(timeout=45000)
                    expect(active).to_be_focused()
                    expect(confirm).to_have_count(0)
                    expect(cp).to_have_value('452')
                    expect(included).to_be_checked()
                    assert page.evaluate('()=> window.__fixtureRetryCount === 0')
                    close_choice = page.get_by_role('group', name='Discard scan review?')
                    keep_reviewing = close_choice.get_by_role('button', name='Keep reviewing', exact=True)
                    cancel = page.locator('#bulkCancel')
                    cancel.click(timeout=45000)
                    expect(close_choice).to_be_visible()
                    expect(keep_reviewing).to_be_focused()
                    expect(cp).to_have_value('452')
                    keep_reviewing.click(timeout=45000)
                    expect(included).to_be_focused()  # Keep moves focus back into the selected review.
                    expect(close_choice).to_have_count(0)
                    cp.focus()
                    page.keyboard.press('Escape')
                    expect(close_choice).to_be_visible()
                    expect(keep_reviewing).to_be_focused()
                    keep_reviewing.click(timeout=45000)
                    expect(cp).to_be_focused()
                    expect(cp).to_have_value('452')
                    expect(included).to_be_checked()
                    active.click(timeout=45000)
                    start.click(timeout=45000)
                    expect(confirm).to_have_count(0)
                    expect(cp).to_have_count(0)
                    expect(status).to_contain_text('Synthetic retry stopped')
                    assert page.evaluate('()=> window.__fixtureRetryCount === 1')
                    # With no review there is nothing to replace: retry immediately.
                    active.click(timeout=45000)
                    expect(confirm).to_have_count(0)
                    expect(status).to_contain_text('Synthetic retry stopped')
                    assert page.evaluate('()=> window.__fixtureRetryCount === 2')
                    # Choosing an actual replacement still invalidates old results.
                    other.set_input_files({'name':'replacement.txt','mimeType':'text/plain','buffer':b'fixture'})
                    expect(cp).to_have_count(0)
                    expect(active).to_be_disabled()
                    expect(inactive).to_be_disabled()
                    expect(status).to_contain_text('Choose')
                assert page.evaluate('()=> stageRevision === 0 && !data.pokemon.length && !stagePhotos.size')
                modal = page.locator('#modal')
                page.locator('#bulkCancel').click(timeout=45000)
                expect(modal).to_be_hidden()  # no candidates after the synthetic failed rescan
                page.evaluate("""()=>{bulkGuide();bulkState.rows=[{name:'Pikachu',cp:'400',time:0}];bulkReview();}""")
                modal.get_by_role('button', name='Cancel', exact=True).click(timeout=45000)
                page.get_by_role('button', name='Discard review', exact=True).click(timeout=45000)
                expect(modal).to_be_hidden()
                assert page.evaluate('()=>bulkState.cancel && !data.pokemon.length && stageRevision===0')
                assert not writes, writes
                print(f'PASS: {engine.name} identity {identity} kept edits on either picker dismissal and required explicit rescans',flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
