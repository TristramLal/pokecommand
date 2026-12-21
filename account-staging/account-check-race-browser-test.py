"""Exercise the live account shell when a local edit races another device's save."""
from datetime import datetime
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_BROWSER_FIXTURE_PORT", "8906")
origin = "http://127.0.0.1:" + port
install = origin + "/?collection=1"
revision_path = origin + "/saved-revision"
env = {**os.environ, "PC_BROWSER_FIXTURE_PORT": port, "PC_ACCOUNT_BETA_FIXTURE": "1",
       "PC_PAIRED_RELEASE_FIXTURE": "1"}
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env=env)

def ready(page):
    expect(page.locator("html")).to_have_attribute("data-stage-open", "", timeout=10000)

def saved_check(page):
    panel = page.locator("#stage-panel")
    if not panel.is_visible():
        page.get_by_role("button", name="Account", exact=True).click()
    return panel.get_by_role("button", name="Check for updates from other devices", exact=True)

def add(page, name):
    page.locator('[data-tab="Pokémon"]').click()
    page.get_by_role("button", name="+ Add Pokémon", exact=True).click()
    modal = page.locator("#modal")
    modal.locator('[name="name"]').fill(name)
    modal.get_by_role("button", name="Save", exact=True).click()

def names(page):
    return page.evaluate("data.pokemon.map(p=>p.name)")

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
        use_webkit = os.getenv("PC_CARD_WEBKIT") == "1"
        browser = (pw.webkit.launch(executable_path=os.environ["PC_WEBKIT"]) if use_webkit else
                   pw.chromium.launch(executable_path=os.environ["PC_CHROMIUM"]))

        def device(identity):
            context = browser.new_context(viewport={"width": 350, "height": 800}, is_mobile=True,
                                          has_touch=True, timezone_id="Australia/Brisbane")
            context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(origin + "/") else route.abort())
            page = context.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat("2026-12-21T07:00:00+10:00"))
            assert page.goto(install).status == 200
            ready(page)
            expected = os.environ.get("PC_EXPECT_BUILD")
            if expected:
                expect(page.locator('meta[name="pc-account-build-id"]')).to_have_attribute("content", expected)
            return context, page

        writer_ctx, writer = device("A")
        dirty_ctx, dirty = device("A")
        clean_ctx, clean = device("A")
        other_ctx, other = device("B")
        try:
            assert all(names(page) == [] for page in (writer, dirty, clean, other))
            dirty_writes, read_writes = [], []
            dirty.on("request", lambda req: dirty_writes.append((req.method, req.url))
                     if req.method not in ("GET", "HEAD") else None)
            for page in (clean, other):
                page.on("request", lambda req: read_writes.append((req.method, req.url))
                        if req.method not in ("GET", "HEAD") else None)

            writer.bring_to_front()
            add(writer, "Eevee")
            writer.get_by_role("button", name="Save to account", exact=True).click()
            expect(writer.locator("#stage-status")).to_have_text("Account collection saved.", timeout=10000)
            assert writer.evaluate("stageRevision") == 1
            assert names(dirty) == [] and names(clean) == []

            # Keep the real check in flight while a second phone drafts an edit.
            dirty.bring_to_front()
            delayed = []
            dirty.route(revision_path, lambda route: delayed.append(route))
            reloads = []
            dirty.on("framenavigated", lambda frame: reloads.append(frame.url)
                     if frame == dirty.main_frame else None)
            button = saved_check(dirty)
            with dirty.expect_request(lambda req: req.url == revision_path and req.method == "GET"):
                button.click()
            expect(button).to_be_disabled()
            add(dirty, "Squirtle")
            assert names(dirty) == ["Squirtle"] and dirty.evaluate("stageDraft !== stageSaved")
            assert len(delayed) == 1
            delayed.pop().fulfill(json={"revision": writer.evaluate("stageRevision")})
            expect(dirty.locator("#stage-status")).to_contain_text("Your unsaved edits are still here.")
            expect(dirty.locator("#stage-draft-review a")).to_have_attribute("href", "/?collection=1")
            assert not reloads and not dirty_writes and names(dirty) == ["Squirtle"]
            dirty.unroute(revision_path)

            # A stale explicit save is rejected rather than overwriting the first phone.
            dirty.get_by_role("button", name="Save to account", exact=True).click()
            expect(dirty.locator("#stage-status")).to_contain_text("newer", ignore_case=True)
            assert names(dirty) == ["Squirtle"] and dirty.evaluate("stageDraft !== stageSaved")
            assert not reloads

            # A clean device intentionally reloads the same installed app and sees the newer copy.
            clean.bring_to_front()
            button = saved_check(clean)
            with clean.expect_navigation(wait_until="domcontentloaded") as response:
                button.click()
            assert response.value.ok and clean.url == install
            ready(clean)
            assert names(clean) == ["Eevee"] and clean.evaluate("stageRevision") == 1

            other.bring_to_front()
            saved_check(other).click()
            expect(other.locator("#stage-status")).to_have_text("You have the latest saved account collection.")
            assert names(other) == [] and other.evaluate("stageRevision") == 0
            assert not read_writes
            print("PASS: signed-in check preserves an in-flight draft, rejects stale save, "
                  "loads the newer revision on a clean phone, and keeps accounts separate.")
        finally:
            # Close fixture tabs with an intentionally preserved draft without a GUI prompt.
            for context in (writer_ctx, dirty_ctx, clean_ctx, other_ctx):
                context.close()
            browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
