"""An offered app update must not interrupt a real save or discard an uncertain draft."""
from datetime import datetime
import os
from pathlib import Path
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_BROWSER_FIXTURE_PORT", "8915")
origin = f"http://127.0.0.1:{port}"
install = origin + "/?collection=1"
metadata = origin + "/metadata"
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
    modal.get_by_role("button", name="Save", exact=True).click()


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
              AbortSignal.timeout=ms=>timeout(ms===10000?45000:ms);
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
            writer.route(metadata, lambda route: delayed.append(route), times=1)
            writer.bring_to_front()
            add(writer, "Eevee")
            with writer.expect_request(lambda req: req.url == metadata and req.method == "PUT"):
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
            assert collection(writer) == ["Eevee"] and not navs and writes == [("PUT", metadata)]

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
            assert writes == [("PUT", metadata)]

            same.bring_to_front()
            same.get_by_role("button", name="Account", exact=True).click()
            with same.expect_navigation(wait_until="domcontentloaded"):
                same.get_by_role("button", name="Check for updates from other devices", exact=True).click()
            ready(same)
            assert same.url == install and same.evaluate("stageRevision") == 1
            assert collection(same) == ["Eevee"]

            other.bring_to_front()
            other.get_by_role("button", name="Account", exact=True).click()
            other.get_by_role("button", name="Check for updates from other devices", exact=True).click()
            expect(other.locator("#stage-status")).to_have_text("You have the latest saved account collection.")
            assert other.evaluate("stageRevision") == 0 and collection(other) == []
            assert not navs
            print("PASS: actual pending save and dropped acknowledgement block app updates; "
                  "same-account device sees one saved record, separate account remains empty.")
        finally:
            for context in (writer_ctx, same_ctx, other_ctx):
                context.close()
            browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
