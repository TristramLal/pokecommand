"""Exercise the signed-in Next 7 days News filter without external requests."""
from datetime import datetime
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_NEWS_FIXTURE_PORT", "8930")
clear_search = os.getenv("PC_NEWS_VERIFY_CLEAR_SEARCH", "")
assert clear_search in ("", "1", "legacy")
origin = f"http://127.0.0.1:{port}"
monday_aest = datetime.fromisoformat("2026-12-21T18:03:00+10:00")
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_BROWSER_FIXTURE_PORT": port, "PC_ACCOUNT_BETA_FIXTURE": "1",
    "PC_PAIRED_RELEASE_FIXTURE": "1",
})


feed_url = "https://pokelitee.github.io/leak-duck/events.json"


def event(title, start, end, category, local=True):
    return {"title": title, "start_time": start, "end_time": end, "is_local_time": local,
            "category": category, "article_url": "https://leekduck.com/events/synthetic-news-window/"}


fixture = {"Fixtures": [
    event("Local ongoing fixture", "2026-12-19T22:00:00Z", "2026-12-22T08:00:00Z", "Raid Battles", local=False),
    event("Sunday scope fixture", "2026-12-27T18:00:00", "2026-12-27T22:00:00", "Pokémon Spotlight Hour"),
    event("Next Monday fixture", "2026-12-28T00:00:00", "2026-12-28T12:00:00", "Raid Battles"),
    event("Soonest ending fixture", "2026-12-21T17:00:00", "2026-12-21T18:15:00", "Timed Research"),
    event("Outside deadline fixture", "2026-12-21T10:00:00", "2026-12-22T18:04:00", "Timed Research"),
    event("Later tonight fixture", "2026-12-21T20:00:00", "2026-12-21T21:00:00", "Timed Research"),
]}

if os.environ.get("PC_NEWS_VERIFY_POKEMON_PREVIEW") == "1":
    fixture["Fixtures"][1]["details"]={"spawns":[
        {"name":"Stretchy Form Tatsugiri"},{"name":"Eevee"},{"name":"Unknown specimen"},{"name":"Pikachu"}
    ]}

try:
    for _ in range(100):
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
        for identity, timezone in (("A", "America/Los_Angeles"), ("B", "Pacific/Kiritimati")):
            writes = []
            feed_mode = "initial-failure"
            with browser.new_context(viewport={"width": 320, "height": 800}, is_mobile=True,
                                     has_touch=True, timezone_id=timezone) as context:
                context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])

                def route_request(route):
                    if route.request.method not in ("GET", "HEAD"):
                        writes.append((route.request.method, route.request.url))
                    if route.request.url.startswith(origin + "/"):
                        return route.continue_()
                    if route.request.url.split("?")[0] == feed_url:
                        if feed_mode.endswith("failure"):
                            return route.fulfill(status=503, headers={"access-control-allow-origin": "*"})
                        if feed_mode == "invalid":
                            return route.fulfill(json={"fixtures": [{"title": "Untimed"}]},
                                                 headers={"access-control-allow-origin": "*"})
                        return route.fulfill(json=fixture, headers={"access-control-allow-origin": "*"})
                    return route.abort()

                context.route("**/*", route_request)
                page = context.new_page()
                page.bring_to_front()
                page.clock.set_fixed_time(monday_aest)
                assert page.goto(origin + "/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.get_by_role("button", name="News", exact=True).tap(timeout=45000)
                timing = page.get_by_role("combobox", name="Event timing")
                live = page.locator("#liveEvents")
                ongoing = live.get_by_text("Local ongoing fixture", exact=True)
                sunday = live.get_by_text("Sunday scope fixture", exact=True)
                next_monday = live.get_by_text("Next Monday fixture", exact=True)
                refresh = live.get_by_role("button", name="Refresh events")
                failure = live.get_by_text("Could not load events: HTTP 503. Use Refresh events to try again.")
                expect(failure).to_be_visible()
                expect(next_monday).to_have_count(0)
                feed_mode = "healthy"
                refresh.tap(timeout=45000)
                expect(next_monday).to_be_visible()
                expect(failure).to_have_count(0)
                search_recovery = page.get_by_role("searchbox", name="Search events or Pokémon")
                search_recovery.fill("Local ongoing fixture")
                feed_mode = "cached-failure"
                refresh.tap(timeout=45000)
                expect(live.get_by_text("Feed unavailable · showing cached results", exact=False)).to_be_visible()
                expect(ongoing).to_be_visible()
                expect(failure).to_have_count(0)
                feed_mode = "invalid"
                refresh.tap(timeout=45000)
                expect(live.get_by_text("Feed unavailable · showing cached results", exact=False)).to_be_visible()
                expect(ongoing).to_be_visible()
                feed_mode = "healthy"
                refresh.tap(timeout=45000)
                expect(live.get_by_text("Community event feed · Local times", exact=False)).to_be_visible()
                expect(search_recovery).to_have_value("Local ongoing fixture")
                expect(ongoing).to_be_visible()
                search_recovery.fill("")
                timing.select_option("ending")
                expect(live.get_by_text("Running events, reward claims and item expiry reminders", exact=False)).to_be_visible()
                expect(live.get_by_text("Soonest ending fixture", exact=True)).to_be_visible()
                expect(ongoing).to_be_visible()
                expect(sunday).to_have_count(0)
                expect(live.get_by_text("Outside deadline fixture", exact=True)).to_have_count(0)
                expect(live.get_by_text("Later tonight fixture", exact=True)).to_have_count(0)
                headings = live.get_by_role("heading", level=3).all_text_contents()
                assert headings.index("Soonest ending fixture") < headings.index("Local ongoing fixture")
                expect(live.get_by_role("heading", name="January dates announced", exact=True)).to_have_count(0)
                timing.select_option("week")
                expect(live.get_by_text(re.compile(r"^Today and the next six days: Mon,? 21 Dec to Sun,? 27 Dec \(AEST\)\.$"))).to_be_visible()
                expect(ongoing).to_be_visible()
                expect(sunday).to_be_visible()
                ongoing_card = live.locator("article").filter(has=page.get_by_text("Local ongoing fixture", exact=True))
                sunday_card = live.locator("article").filter(has=page.get_by_text("Sunday scope fixture", exact=True))
                expect(ongoing_card.locator("time").first).to_have_attribute(
                    "datetime", "2026-12-19T22:00:00.000Z")
                expect(sunday_card.locator("time").first).to_have_attribute(
                    "datetime", "2026-12-27T08:00:00.000Z")
                expect(sunday_card).to_contain_text("6:00 pm")
                expect(sunday_card).to_contain_text("AEST")
                if os.environ.get("PC_NEWS_VERIFY_POKEMON_PREVIEW") == "1":
                    preview=sunday_card.get_by_role("list",name="Pokémon listed for this event")
                    expect(preview).to_be_visible()
                    expect(preview.get_by_text("Stretchy Form Tatsugiri",exact=True)).to_be_visible()
                    expect(preview.get_by_text("Unknown specimen",exact=True)).to_be_visible()
                    expect(preview.get_by_text("+1 more",exact=True)).to_be_visible()
                    expect(preview.locator("img")).to_have_count(2)
                    assert preview.locator("img").first.get_attribute("src")==page.evaluate(
                        "()=>PokemonArtwork.artwork({name:'Tatsugiri (Stretchy)'})")
                    expect(preview.locator("img").first).to_have_attribute("loading","lazy")
                    expect(ongoing_card.get_by_role("list",name="Pokémon listed for this event")).to_have_count(0)
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

                expect(next_monday).to_have_count(0)
                event_type = page.get_by_role("combobox", name="Event type")
                event_type.select_option("raids")
                expect(ongoing).to_be_visible()
                expect(sunday).to_have_count(0)
                search = page.get_by_role("searchbox", name="Search events or Pokémon")
                search.fill("Next Monday fixture")
                expect(next_monday).to_have_count(0)
                if clear_search:
                    query_clear = page.get_by_role("button", name="Clear search", exact=True)
                    if clear_search == "legacy":
                        expect(query_clear).to_have_count(0)
                    else:
                        expect(query_clear).to_be_visible()
                        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                        query_clear.tap(timeout=45000)
                        expect(query_clear).to_be_hidden()
                        expect(search).to_have_value("")
                        expect(search).to_be_focused()
                        expect(timing).to_have_value("week")
                        expect(event_type).to_have_value("raids")
                        expect(ongoing).to_be_visible()
                        expect(next_monday).to_have_count(0)
                        expect(sunday).to_have_count(0)
                        search.fill("Next Monday fixture")
                if os.environ.get("PC_NEWS_VERIFY_KEEP_QUERY") != "legacy":
                    empty_clear = live.get_by_role("button", name="Clear event filters", exact=True)
                    expect(empty_clear).to_be_visible()
                    empty_clear.tap(timeout=45000)
                    expect(timing).to_have_value("all")
                    expect(timing).to_be_focused()
                    expect(event_type).to_have_value("all")
                    expect(search).to_have_value("Next Monday fixture")
                    expect(next_monday).to_be_visible()
                    expect(ongoing).to_have_count(0)
                    expect(empty_clear).to_have_count(0)
                    timing.select_option("week")
                    event_type.select_option("raids")
                    expect(empty_clear).to_be_visible()
                    page.get_by_role("button", name="Clear filters", exact=True).tap(timeout=45000)
                    expect(timing).to_have_value("all")
                    expect(event_type).to_have_value("all")
                    expect(search).to_have_value("Next Monday fixture")
                    expect(next_monday).to_be_visible()
                    search.fill("Nonexistent fixture")
                    expect(empty_clear).to_have_count(0)
                    search.fill("")
                else:
                    page.get_by_role("button", name="Clear filters", exact=True).tap(timeout=45000)
                    expect(timing).to_have_value("all")
                    expect(search).to_have_value("")
                    expect(next_monday).to_be_visible()

                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-19T16:00:00+10:00"))
                timing.select_option("week")
                date_notes = live.locator("section").filter(has=page.get_by_role("heading",
                                                   name="January dates announced", exact=True))
                expect(date_notes.get_by_text("Max Battle Day", exact=True)).to_be_visible()
                expect(date_notes.get_by_text("Super Mega Raid Day", exact=True)).to_have_count(0)
                expect(date_notes.get_by_text("Dates only.", exact=False)).to_be_visible()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-26T21:00:00+10:00"))
                timing.select_option("ending")
                expect(live.get_by_role("heading", name=re.compile(r"^Claim rewards"))).to_be_visible()
                expect(live.get_by_role("heading", name=re.compile(r"Gone Fishing", re.I))).to_be_visible()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-27T20:00:00+10:00"))
                timing.select_option("all")
                timing.select_option("ending")
                expect(live.get_by_role("heading", name=re.compile(r"Gone Fishing", re.I))).to_have_count(0)
                if os.environ.get("PC_NEWS_VERIFY_MORE_MATCHES") == "1":
                    page.clock.set_fixed_time(monday_aest)
                    timing.select_option("all")
                    page.evaluate('''()=>{
                      const start=Date.now()+3600000;
                      eventFeed={...eventFeed,checked:Date.now(),events:Array.from({length:27},(_,i)=>({
                        title:'Indexed search fixture '+String(i+1).padStart(2,'0'),
                        category:'Timed Research',start:start+i*60000,end:start+7200000,
                        url:'https://leekduck.com/events/synthetic-news-window/',pokemon:[]
                      }))};
                      renderLiveEvents();
                    }''')
                    last_match=live.get_by_role("heading",name="Indexed search fixture 27",exact=True,include_hidden=True)
                    overflow=live.locator('details[data-event-disclosure="more:Coming up"]')
                    expect(overflow).to_be_visible()
                    expect(last_match).to_be_hidden()
                    search.fill("indexed search fixture")
                    expect(last_match).to_be_visible()
                    expect(live.get_by_role("heading",name=re.compile(r"^Indexed search fixture "))).to_have_count(27)
                    expect(overflow).to_have_count(0)
                    expect(search).to_have_value("indexed search fixture")
                    search.fill("")
                    expect(overflow).to_be_visible()
                    expect(last_match).to_be_hidden()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert page.evaluate("stageRevision===0 && stageDraft===stageSaved"), identity
                assert not writes, writes
                print(f"PASS {identity}: Brisbane range, filters, date-only notes, and zero writes in {timezone}.",
                      flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
