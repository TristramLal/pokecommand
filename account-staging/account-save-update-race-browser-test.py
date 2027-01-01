"""An offered app update must not interrupt a real save or discard an uncertain draft."""
from datetime import datetime
from io import BytesIO
import os
import re
from pathlib import Path
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from PIL import Image
from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_BROWSER_FIXTURE_PORT", "8915")
origin = f"http://127.0.0.1:{port}"
install = origin + "/?collection=1"
metadata = origin + "/metadata"
photo_mode = os.getenv("PC_SAVE_RACE_PHOTO") == "1"
save_url = re.compile(re.escape(origin) + r"/photo-save/batch/[^/]+/publish$") if photo_mode else metadata
save_method = "POST" if photo_mode else "PUT"
photo = None
if photo_mode:
    generated = BytesIO()
    Image.new("RGB", (160, 320), "#f19174").save(generated, format="PNG")
    photo = generated.getvalue()


def final_write(request):
    return request.method == save_method and (
        bool(save_url.fullmatch(request.url)) if photo_mode else request.url == save_url)


def local_photo_bytes(page):
    return bytes(page.evaluate("""async () => {
        const blob = await stageLoadPhoto(data.pokemon[0].id);
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }"""))
server = subprocess.Popen(["node", str(Path(__file__).with_name("browser-server.mjs"))], env={
    **os.environ, "PC_BROWSER_FIXTURE_PORT": port, "PC_ACCOUNT_BETA_FIXTURE": "1",
    "PC_PAIRED_RELEASE_FIXTURE": "1",
})


def ready(page):
    expect(page.locator("html")).to_have_attribute("data-stage-open", "", timeout=15000)


def collection(page):
    return page.evaluate("data.pokemon.map(p=>p.name)")


def add(page, name):
    page.get_by_role("button", name="Pokémon", exact=True).click()
    page.get_by_role("button", name="+ Add Pokémon", exact=True).click()
    modal = page.locator("#modal")
    modal.locator('[name="name"]').fill(name)
    if photo_mode:
        modal.locator('[name="stageAppraisal"]').set_input_files({
            "name": "generated-appraisal.png", "mimeType": "image/png", "buffer": photo,
        })
    modal.get_by_role("button", name="Save", exact=True).click()
    if photo_mode:
        page.wait_for_function("()=>stagePhotos.size===1 && !stageReadingPhoto")


try:
    for _ in range(100):
        try:
            urlopen(origin + "/", timeout=.4)
        except HTTPError as err:
            assert err.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError("Fixture server did not start")

    with sync_playwright() as pw:
        engine = pw.webkit if os.getenv("PC_CARD_WEBKIT") == "1" else pw.chromium
        executable = os.getenv("PC_WEBKIT" if os.getenv("PC_CARD_WEBKIT") == "1" else "PC_CHROMIUM")
        browser = engine.launch(executable_path=executable)

        def device(identity):
            context = browser.new_context(viewport={"width": 350, "height": 800}, is_mobile=True,
                                          has_touch=True, timezone_id="Australia/Brisbane")
            context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(origin + "/") else route.abort())
            # The response is deliberately held by the fixture. Exercise save state, not timeout length.
            context.add_init_script("""if(location.hostname==='127.0.0.1'){
              const timeout=AbortSignal.timeout.bind(AbortSignal);
              AbortSignal.timeout=ms=>timeout(ms===10000||ms===18000?60000:ms);
            }""")
            page = context.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat("2026-12-21T07:00:00+10:00"))
            assert page.goto(install).status == 200
            ready(page)
            expected = os.getenv("PC_EXPECT_BUILD")
            if expected:
                expect(page.locator('meta[name="pc-account-build-id"]')).to_have_attribute("content", expected)
            return context, page

        writer_ctx, writer = device("A")
        same_ctx, same = device("A")
        other_ctx, other = device("B")
        try:
            assert all(collection(page) == [] for page in (writer, same, other))
            navs = []
            writer.on("framenavigated", lambda frame: navs.append(frame.url)
                      if frame == writer.main_frame else None)
            writes = []
            writer.on("request", lambda req: writes.append((req.method, req.url))
                      if req.method not in ("GET", "HEAD") else None)
            delayed = []
            writer.route(save_url, lambda route: delayed.append(route), times=1)
            writer.bring_to_front()
            add(writer, "Eevee")
            expect(writer.locator("#stage-panel")).to_be_hidden()
            writer.get_by_role("button", name="Account", exact=True).click()
            with writer.expect_request(final_write, timeout=45000):
                writer.get_by_role("button", name="Save to account", exact=True).click()
            expect(writer.get_by_role("button", name="Save to account", exact=True)).to_be_disabled()
            assert writer.evaluate("stageSaving && stageRevision===0 && stageDraft!==stageSaved")

            writer.route(origin + "/account-app-build", lambda route: route.fulfill(json={"build": "d" * 32}))
            writer.get_by_role("button", name="Settings", exact=False).click()
            updates = writer.get_by_role("region", name="App updates", exact=True)
            updates.get_by_role("button", name="Check for app updates", exact=True).click()
            apply = updates.get_by_role("button", name="Update app", exact=True)
            expect(apply).to_be_visible()
            apply.click()
            expect(updates.get_by_role("status")).to_contain_text("Your account is saving.")
            assert collection(writer) == ["Eevee"] and not navs
            before = list(writes)
            if photo_mode:
                assert len(before) == 3, before
                assert before[0] == ("POST", origin + "/photo-save/begin")
                assert before[1][0] == "POST" and "/part?" in before[1][1]
                assert before[2][0] == "POST" and save_url.fullmatch(before[2][1])
                assert local_photo_bytes(writer) == photo
            else:
                assert before == [("PUT", metadata)]

            # The Worker really commits the delayed request, but the browser never sees its confirmation.
            assert len(delayed) == 1
            route = delayed.pop()
            response = route.fetch()
            assert response.ok and response.json()["revision"] == 1
            route.abort()
            writer.wait_for_function("()=>!stageSaving && stageSaveUnconfirmed")
            apply.click()
            expect(updates.get_by_role("status")).to_contain_text("Your last save wasn’t confirmed.")
            assert not navs and collection(writer) == ["Eevee"]
            assert writer.evaluate("stageRevision===0 && stageDraft!==stageSaved && stageSaveUnconfirmed")
            assert writes == before
            if photo_mode:
                assert local_photo_bytes(writer) == photo
                assert writer.evaluate("stagePhotos.size===1 && !!stagePendingPhotoSave")

            same.bring_to_front()
            same.get_by_role("button", name="Account", exact=True).click()
            with same.expect_navigation(wait_until="domcontentloaded"):
                same.get_by_role("button", name="Check for updates from other devices", exact=True).click()
            ready(same)
            assert same.url == install and same.evaluate("stageRevision") == 1
            assert collection(same) == ["Eevee"]
            if photo_mode:
                assert same.evaluate("stageRemoteIds.size===1 && stagePhotos.size===0")
                assert local_photo_bytes(same) == photo

            other.bring_to_front()
            other.get_by_role("button", name="Account", exact=True).click()
            other.get_by_role("button", name="Check for updates from other devices", exact=True).click()
            expect(other.locator("#stage-status")).to_have_text("You have the latest saved account collection.")
            assert other.evaluate("stageRevision") == 0 and collection(other) == []
            assert not navs
            assert other.evaluate("stageRemoteIds.size===0 && stagePhotos.size===0")
            if photo_mode:
                # Retry the same saved appraisal rather than send the photo again.
                writer.bring_to_front()
                ready(writer)
                settings = writer.get_by_role("dialog")
                settings.get_by_role("button", name="Close", exact=True).click()
                expect(settings).to_be_hidden()
                account = writer.get_by_role("button", name="Account", exact=True)
                if account.get_attribute("aria-expanded") != "true":
                    account.click()
                with writer.expect_request(final_write, timeout=45000):
                    writer.get_by_role("button", name="Save to account", exact=True).click()
                expect(writer.locator("#stage-status")).to_have_text("Account collection saved.")
                assert writer.evaluate("""stageRevision===1 && !stageSaving &&
                    stageDraft===stageSaved && !stagePendingPhotoSave && !stageSaveUnconfirmed &&
                    stageRemoteIds.size===1 && stagePhotos.size===0""")
                assert writes == [*before, before[-1]], writes
                assert local_photo_bytes(writer) == photo and not navs
            kind = "appraisal photo publication" if photo_mode else "collection metadata save"
            print(f"PASS: pending {kind} and dropped acknowledgement block app updates; "
                  "same-account device sees one exact saved record, separate account remains empty."
                  + (" Retrying confirms the same revision without re-uploading." if photo_mode else ""),
                  flush=True)
        finally:
            for context in (writer_ctx, same_ctx, other_ctx):
                context.close()
            browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
