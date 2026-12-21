"""Small-screen signed-in collection search and explicit status-tag test."""
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from datetime import datetime

from playwright.sync_api import expect, sync_playwright

port = os.environ.get("PC_COLLECTION_FILTER_PORT", "8940")
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_PAIRED_RELEASE_FIXTURE": "1",
    "PC_BROWSER_FIXTURE_PORT": port,
})


def add(page, name, flags="", *, form="", nickname="", dex="", cp="", iv=""):
    page.get_by_role("button", name="+ Add Pokémon", exact=True).tap(timeout=45000)
    dialog = page.locator("#modal")
    dialog.locator('[name="name"]').fill(name)
    dialog.locator('[name="flags"]').fill(flags)
    if form:
        dialog.get_by_role("combobox", name="Form", exact=True).select_option("__manual_form__")
        dialog.get_by_role("textbox", name="Custom form").fill(form)
    if dex:
        dialog.locator('[name="dexNumber"]').fill(dex)
    if nickname:
        dialog.locator('[name="nickname"]').fill(nickname)
    if cp:
        dialog.locator('[name="cp"]').fill(cp)
    if iv:
        for stat in ("atk", "def", "hp"):
            dialog.locator(f'[name="{stat}"]').fill(iv)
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
                page.clock.set_fixed_time(datetime.fromisoformat("2026-12-21T18:03:00+10:00"))
                assert page.goto(origin + "/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.get_by_role("button", name="Pokémon", exact=True).tap(timeout=45000)
                expect(page.locator("#pokeList")).to_contain_text("0 of 0 Pokémon")
                if os.environ.get("PC_COLLECTION_VERIFY_EMPTY") == "1":
                    expect(page.locator("#pokeList")).to_contain_text("No Pokémon in this collection yet.")
                    expect(page.get_by_role("button", name="Clear collection filters")).to_have_count(0)
                # Give the fixture offline type references after the signed-in shell opens.
                page.evaluate("""typeDB={fetchedAt: Date.now(), records: [
                    {name:'Eevee',form:'Normal',types:['Normal']},
                    {name:'Charmander',form:'Normal',types:['Fire']}
                ]}""")
                assert page.evaluate("resolvedPokemonTypes({name:'Charmander'}).types[0]") == "Fire"
                add(page, "Eevee", "Purified; No Dynamax | Not Shadow", cp="300", iv="14")
                add(page, "Charmander", "Shadow; Dynamax", cp="500", iv="15")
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
                if os.environ.get("PC_COLLECTION_VERIFY_EMPTY") == "1":
                    empty_clear = page.get_by_role("button", name="Clear collection filters")
                    search.fill("Charmander")
                    expect(empty_clear).to_be_visible()
                    empty_clear.tap(timeout=45000)
                    expect(search).to_have_value("Charmander")
                    expect(status).to_have_value("")
                    expect(sort).to_have_value("name")
                    expect(charmander).to_be_visible()
                    expect(eevee).to_have_count(0)
                    expect(page.locator(".filter-panel summary")).to_be_focused()
                    search.fill("Nonexistent")
                    expect(page.locator("#pokeList")).to_contain_text("No Pokémon match your search.")
                    expect(empty_clear).to_have_count(0)
                    search.fill("")
                for flag in ("Dynamax", "Shadow"):
                    status.select_option(flag)
                    expect(charmander).to_be_visible()
                    expect(eevee).to_have_count(0)
                status.select_option("")
                type_filter = page.get_by_label("Pokémon type")
                type_filter.select_option("Fire")
                expect(charmander).to_be_visible()
                expect(eevee).to_have_count(0)
                low = page.get_by_label("Minimum CP")
                high = page.get_by_label("Maximum CP")
                low.fill("501")
                expect(charmander).to_have_count(0)
                low.fill("500")
                expect(charmander).to_be_visible()
                high.fill("499")
                expect(charmander).to_have_count(0)
                high.fill("500")
                expect(charmander).to_be_visible()
                page.locator("#pokeIV").select_option("45")
                expect(charmander).to_be_visible()
                type_filter.select_option("")
                expect(eevee).to_have_count(0)
                page.get_by_role("button", name="Clear filters", exact=True).tap(timeout=45000)
                expect(eevee).to_be_visible()
                expect(charmander).to_be_visible()
                add(page, "Flabébé", nickname="Flower keeper")
                add(page, "Nidoran♀", nickname="Nidoran male", dex="29")
                add(page, "Nidoran♂", nickname="Nidoran female", dex="32")
                add(page, "Zacian", form="Crowned Sword")
                add(page, "Sirfetch’d")
                tiles = page.locator("#pokeList .poke-tile")
                for query, expected in (
                    ("flabebe", "Flabébé"),
                    ("keeper Flabebe", "Flabébé"),
                    ("sirfetchd", "Sirfetch’d"),
                    ("sword zacian", "Zacian"),
                    ("nidoran female", "Nidoran♀"),
                    ("nidoran-m", "Nidoran♂"),
                    ("nidoran♂", "Nidoran♂"),
                ):
                    search.fill(query)
                    expect(tiles).to_have_count(1)
                    expect(tiles.first).to_have_accessible_name(re.compile(expected))
                search.fill("nidoran")
                expect(tiles).to_have_count(2)
                search.fill("#0029")
                expect(tiles).to_have_count(1)
                expect(tiles.first).to_have_accessible_name(re.compile("Nidoran♀"))
                expect(tiles.first.locator(".dex-label")).to_have_text("#0029")
                search.fill("#002")
                expect(tiles).to_have_count(0)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert page.evaluate("stageRevision===0 && stageDraft!==stageSaved"), identity
                assert not writes, writes
                print(f"PASS {identity}: clear search retains filters and sorting; explicit status tags only.",
                      flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
