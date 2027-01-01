"""Read-only review filters in the exact signed-in app, on isolated sample accounts."""
import json
import os
import re
import subprocess
import time
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_REVIEW_SEARCH_PORT", "8997")
origin = "http://127.0.0.1:" + port
server = subprocess.Popen(
    ["node", "account-staging/browser-server.mjs"],
    env={**os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1",
         "PC_PAIRED_RELEASE_FIXTURE": "1", "PC_BROWSER_FIXTURE_PORT": port},
)

try:
    for _ in range(200):
        try:
            urlopen(origin + "/", timeout=.4)
        except HTTPError as error:
            assert error.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError("Isolated fixture did not start")

    with sync_playwright() as pw:
        engine_name = os.getenv("PC_TEST_ENGINE", "webkit" if os.getenv("PC_CARD_WEBKIT") == "1" else "chromium")
        assert engine_name in ("webkit", "chromium")
        binary = os.getenv("PC_BROWSER_BINARY") or os.getenv("PC_WEBKIT" if engine_name == "webkit" else "PC_CHROMIUM")
        browser = getattr(pw, engine_name).launch(executable_path=binary)

        def context(identity):
            ctx = browser.new_context(viewport={"width": 320, "height": 800}, is_mobile=True,
                                      has_touch=True, timezone_id="Australia/Brisbane")
            ctx.add_cookies([{"name": "fixture", "value": identity, "url": origin}])
            ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((origin+"/", "blob:"+origin+"/")) else route.abort())
            return ctx

        def state(ctx):
            resp = ctx.request.get(origin + "/?collection=1")
            assert resp.status == 200
            match = re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>', resp.text(), re.S)
            assert match
            parsed = json.loads(match.group(1))
            return {"revision": parsed["revision"], "snapshot": parsed["snapshot"]}

        def add(page, name, iv, fast, charged):
            page.get_by_role("button", name="+ Add Pokémon", exact=True).tap()
            modal = page.locator("#modal")
            modal.locator('[name="name"]').fill(name)
            for stat in ("atk", "def", "hp"):
                modal.locator(f'[name="{stat}"]').fill(iv)
            # The rating editor hides these original input fields behind
            # reference-driven selectors. Seed the same real FormData values
            # as the established secondary-attack test, then use the normal
            # visible Save button and verify exact persisted values below.
            modal.evaluate("(form, values)=>{for(const [key, value] of Object.entries(values))form.querySelector('[name='+key+']').value=value}", {"fast": fast, "charged": charged})
            modal.get_by_role("button", name="Save", exact=True).tap()
            expect(modal).to_be_hidden()

        for who, other in (("A", "B"), ("B", "A")):
            with context(who) as ctx, context(other) as peer:
                page = ctx.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T20:40:00+10:00"))
                page.bring_to_front()
                assert page.goto(origin + "/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                peer_before = state(peer)
                page.get_by_role("button", name="Pokémon", exact=True).tap()
                complete, no_iv, no_move = (("Mewtwo", "Glaceon", "Blastoise") if who == "A" else ("Pikachu", "Eevee", "Lapras"))
                fast, charged = (("Psycho Cut", "Ice Beam") if who == "A" else ("Thunder Shock", "Wild Charge"))
                incomplete_fast, incomplete_charged = (("Frost Breath", "Avalanche") if who == "A" else ("Quick Attack", "Swift"))
                add(page, complete, "0", fast, charged)
                add(page, no_iv, "", incomplete_fast, incomplete_charged)
                add(page, no_move, "15", "", "Surf")
                page.wait_for_function("()=>stageSaved===stageDraft&&!stageSaving&&data.pokemon.length===3", timeout=25000)
                before = state(ctx)
                rows = {row["name"]: row for row in before["snapshot"]["collection"]["pokemon"]}
                assert set(rows) == {complete, no_iv, no_move}
                assert (rows[complete]["fast"], rows[complete]["charged"]) == (fast, charged)
                assert (rows[no_iv]["fast"], rows[no_iv]["charged"]) == (incomplete_fast, incomplete_charged)
                assert (rows[no_move]["fast"], rows[no_move]["charged"]) == ("", "Surf")
                assert all(str(rows[complete][key])=="0" for key in ("atk","def","hp"))
                assert all(str(rows[no_move][key])=="15" for key in ("atk","def","hp"))
                assert all(rows[no_iv].get(key) in ("", None) for key in ("atk","def","hp"))
                writes = []
                page.on("request", lambda request: writes.append((request.method, request.url))
                        if request.method not in ("GET", "HEAD") and request.url.startswith(origin+"/") else None)
                page.get_by_role("searchbox", name="Search collection").fill(complete)
                page.locator("#collectionSearchHint summary").tap()
                search = page.get_by_role("searchbox", name="Search collection")
                tiles = page.locator("#pokeList .poke-tile")
                for name, query, expected in (("Missing IVs", "missingiv", no_iv), ("Missing moves", "missingmoves", no_move)):
                    page.get_by_role("button", name=name, exact=True).tap()
                    expect(search).to_have_value(query)
                    expect(page.locator("#collectionSearchReviewStatus")).to_contain_text("not Pokémon GO")
                    expect(page.locator("#collectionSearchReviewStatus")).to_be_visible()
                    expect(tiles).to_have_count(1)
                    expect(tiles.first).to_have_accessible_name(re.compile(expected))
                page.get_by_role("button", name="Restore previous search", exact=True).tap()
                expect(search).to_have_value(complete)
                expect(page.locator("#collectionSearchReviewStatus")).to_be_hidden()
                expect(tiles.first).to_have_accessible_name(re.compile(complete))
                for query, count in (("missingiv,missingmoves", 2), ("missingmoves&4*", 1),
                                     ("!missingiv&!missingmoves", 1), ("missingiv&missingmoves", 0)):
                    search.fill(query)
                    expect(tiles).to_have_count(count)
                expect(page.locator("#stage-panel")).to_be_hidden()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                page.wait_for_timeout(3500)
                assert writes == [], writes
                assert state(ctx) == before and state(peer) == peer_before
        browser.close()
        print("Collection review searches passed: 320px, two isolated accounts, no search writes, reversible examples and complete IV/move checks.")
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
