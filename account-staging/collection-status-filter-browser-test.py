"""Small-screen signed-in collection search and explicit status-tag test."""
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.environ.get("PC_COLLECTION_FILTER_PORT", "8940")
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_PAIRED_RELEASE_FIXTURE": "1",
    "PC_BROWSER_FIXTURE_PORT": port,
})


def add(page, name, flags):
    page.get_by_role("button", name="+ Add Pokémon", exact=True).tap(timeout=45000)
    dialog = page.locator("#modal")
    dialog.locator('[name="name"]').fill(name)
    dialog.locator('[name="flags"]').fill(flags)
    dialog.get_by_role("button", name="Save", exact=True).tap(timeout=45000)
    expect(dialog).to_be_hidden()


try:
    for _ in range(200):
        try:
            urlopen(origin + "/", timeout=.3)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError("Fixture server did not start")
    with sync_playwright() as pw:
        webkit = os.getenv("PC_CARD_WEBKIT") == "1"
        engine = pw.webkit if webkit else pw.chromium
        browser = engine.launch(executable_path=os.environ["PC_WEBKIT" if webkit else "PC_CHROMIUM"])
        for identity in ("A", "B"):
            writes = []
            with browser.new_context(viewport={"width": 320, "height": 800}, is_mobile=True,
                                     has_touch=True) as context:
                context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])

                def route_request(route):
                    request = route.request
                    if request.method not in ("GET", "HEAD"):
                        writes.append((request.method, request.url))
                    if request.url.startswith((origin + "/", "blob:" + origin + "/")):
                        return route.continue_()
                    return route.abort()

                context.route("**/*", route_request)
                page = context.new_page()
                page.bring_to_front()
                assert page.goto(origin + "/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.get_by_role("button", name="Pokémon", exact=True).tap(timeout=45000)
                expect(page.locator("#pokeList")).to_contain_text("0 of 0 Pokémon")
                add(page, "Eevee", "Purified; No Dynamax | Not Shadow")
                add(page, "Charmander", "Shadow; Dynamax")
                page.locator(".filter-panel summary").tap(timeout=45000)

                status = page.get_by_label("Special status")
                sort = page.get_by_label("Sort by")
                search = page.get_by_role("searchbox", name="Search collection")
                clear = page.get_by_role("button", name="Clear search", exact=True)
                eevee = page.get_by_role("button", name="View Eevee details", exact=True)
                charmander = page.get_by_role("button", name="View Charmander details", exact=True)
                expect(clear).to_be_hidden()
                sort.select_option("name")
                status.select_option("Purified")
                expect(eevee).to_be_visible()
                expect(charmander).to_have_count(0)
                search.fill("Charmander")
                expect(clear).to_be_visible()
                expect(page.locator("#pokeList")).to_contain_text("0 of 2 Pokémon")
                clear.tap(timeout=45000)
                expect(search).to_have_value("")
                expect(search).to_be_focused()
                expect(clear).to_be_hidden()
                expect(eevee).to_be_visible()
                expect(status).to_have_value("Purified")
                expect(sort).to_have_value("name")
                for flag in ("Dynamax", "Shadow"):
                    status.select_option(flag)
                    expect(charmander).to_be_visible()
                    expect(eevee).to_have_count(0)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert page.evaluate("stageRevision===0 && stageDraft!==stageSaved"), identity
                assert not writes, writes
                print(f"PASS {identity}: clear search retains filters and sorting; explicit status tags only.",
                      flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
