"""Signed-in 320px Shundo raid lookahead, conditional evidence and account isolation."""
from datetime import datetime
import json
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_SHUNDO_LOOKAHEAD_PORT", "8998")
origin = f"http://127.0.0.1:{port}"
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
            resp = ctx.request.get(origin+"/?collection=1")
            assert resp.status == 200
            match = re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>', resp.text(), re.S)
            assert match
            data = json.loads(match.group(1))
            return {"revision": data["revision"], "snapshot": data["snapshot"]}

        for who, other in (("A", "B"), ("B", "A")):
            with context(who) as ctx, context(other) as peer:
                page = ctx.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T21:32:00+10:00"))
                page.bring_to_front()
                assert page.goto(origin+"/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                peer_before = state(peer)
                # Generated records: one account gets a true Shundo, the other
                # a shiny with one imperfect IV. Use the normal account autosave.
                page.get_by_role("button", name="Pokémon", exact=True).tap()
                page.get_by_role("button", name="+ Add Pokémon", exact=True).tap()
                modal = page.locator("#modal")
                modal.locator('[name="name"]').fill("Landorus")
                modal.get_by_role("combobox", name="Form", exact=True).select_option("__manual_form__")
                modal.get_by_role("textbox", name="Custom form").fill("Therian")
                modal.locator('[name="flags"]').fill("Shiny")
                for key, iv in (("atk","15"),("def","15"),("hp","15" if who=="A" else "14")):
                    modal.locator(f'[name="{key}"]').fill(iv)
                modal.get_by_role("button", name="Save", exact=True).tap()
                expect(modal).to_be_hidden()
                page.wait_for_function("()=>stageSaved===stageDraft&&!stageSaving&&data.pokemon.length===1", timeout=25000)
                before = state(ctx)
                assert len(before["snapshot"]["collection"]["pokemon"]) == 1
                assert state(peer) == peer_before
                writes = []
                page.on("request", lambda request: writes.append((request.method, request.url))
                        if request.method not in ("GET", "HEAD") and request.url.startswith(origin+"/") else None)
                page.get_by_role("button", name="Raids", exact=True).tap()
                look = page.locator("#raidLookahead")
                look.get_by_role("button", name="Shundo", exact=True).tap()
                expect(look.get_by_role("button", name="Shundo", exact=True)).to_have_attribute("aria-pressed","true")
                cards = look.locator("article[data-look-row-key]")
                expect(cards).to_have_count(3)
                for name in ("Landorus", "Thundurus", "Tornadus"):
                    card = cards.filter(has=page.get_by_role("heading",name=name+" (Therian)",exact=True))
                    expect(card).to_have_count(1)
                    expect(card).to_contain_text("~1 in 4,320 if independent")
                expect(look.locator('[data-resource="max"]').first).to_contain_text("No reviewed Shundo odds yet")
                landorus = cards.filter(has=page.get_by_role("heading", name="Landorus (Therian)", exact=True))
                callout=look.locator(".raid-lookahead-callouts [data-resource=raid]")
                if who=="A":
                    expect(landorus).to_contain_text("Shundo already in My Pokémon")
                    expect(callout).to_contain_text("Thundurus")
                else:
                    expect(landorus).not_to_contain_text("Shundo already in My Pokémon")
                    expect(callout).to_contain_text("Landorus")
                landorus.get_by_text("Details & source", exact=True).tap()
                expect(landorus.get_by_role("link", name="Historical shiny estimate")).to_be_visible()
                expect(landorus.get_by_role("link", name="IV odds basis")).to_be_visible()
                expect(landorus).to_contain_text("Weather-boosted catch: Sunny/Clear or Windy")
                budget=landorus.get_by_role("region", name="Shundo encounter projection")
                expect(budget).to_contain_text("Conditional ~1 in 4,320")
                expect(budget).to_contain_text("not a measured rate")
                expect(budget).to_contain_text("0.5%")
                # Not collected is based on this account and selected goal;
                # it must not alter the underlying collection or odds.
                look.get_by_role("button", name="Not collected", exact=True).tap()
                expect(look.get_by_role("button", name="Not collected", exact=True)).to_have_attribute("aria-pressed","true")
                expect(cards).to_have_count(2 if who=="A" else 3)
                expect(landorus).to_have_count(0 if who=="A" else 1)
                expect(look.locator("[data-look-owned-hidden]")).to_contain_text("not recorded in My Pokémon")
                if who=="A":
                    expect(look.locator("[data-look-owned-hidden]")).to_contain_text("1 collected target hidden")
                    expect(callout).to_contain_text("Thundurus")
                else:
                    expect(callout).to_contain_text("Landorus")
                look.get_by_role("button", name="Show all", exact=True).tap()
                expect(cards).to_have_count(3)
                expect(landorus).to_have_count(1)
                look.get_by_role("button", name="Max Particles", exact=True).tap()
                expect(cards).to_have_count(0)
                expect(look).to_contain_text("No reviewed Shundo odds yet")
                look.get_by_role("button", name="Raid Passes", exact=True).tap()
                expect(cards).to_have_count(3)
                look.get_by_role("button", name="Following 7 days", exact=True).tap()
                expect(cards).to_have_count(0)
                expect(look).to_contain_text("No reviewed Shundo odds yet")
                look.get_by_role("button", name="Next 7 days", exact=True).tap()
                expect(cards).to_have_count(3)
                look.get_by_role("button", name="Hundo", exact=True).tap()
                expect(look.get_by_role("button", name="Hundo", exact=True)).to_have_attribute("aria-pressed","true")
                expect(landorus).to_contain_text("1 in 216 per encounter")
                expect(page.locator("#stage-panel")).to_be_hidden()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                page.wait_for_timeout(3500)
                assert not writes and state(ctx)==before and state(peer)==peer_before
        browser.close()
        print("Shundo Lookahead: verified 320px controls, exact combined odds, distinct ownership, source links, projections, no search writes and isolated sample accounts.")
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
