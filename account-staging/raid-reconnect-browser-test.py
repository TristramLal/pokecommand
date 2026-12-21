"""Raid schedule reconnect regression using fixture accounts and a fake feed."""
from datetime import datetime
import os
import json
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.environ.get("PC_RAID_FIXTURE_PORT", "8916")
source_status = os.environ.get("PC_RAID_VERIFY_SOURCE_STATUS", "")
assert source_status in ("", "1", "legacy")
gender_search = os.environ.get("PC_RAID_VERIFY_GENDER_SEARCH", "")
assert gender_search in ("", "1", "legacy")
origin = "http://127.0.0.1:" + port
feed_url = "https://pokelitee.github.io/leak-duck/events.json"
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_OWNER_PANEL_FIXTURE": "1",
    "PC_PAIRED_RELEASE_FIXTURE": "1", "PC_BROWSER_FIXTURE_PORT": port,
})


def raid(name, start, end):
    return {
        "title": name + " in 5-star Raid Battles", "category": "Raid Battles",
        "article_url": "https://leekduck.com/events/synthetic-raid-fixture/",
        "start_time": "2026-12-21T" + start + ":00",
        "end_time": "2026-12-21T" + end + ":00",
        "is_local_time": True, "details": {"raids": [{"name": name}]},
    }


def local_time(hhmm):
    return datetime.fromisoformat("2026-12-21T" + hhmm + ":00+10:00")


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
        raise AssertionError("Fixture did not start")
    with sync_playwright() as pw:
        webkit = os.environ.get("PC_CARD_WEBKIT") == "1"
        engine = pw.webkit if webkit else pw.chromium
        browser = engine.launch(executable_path=os.environ["PC_WEBKIT" if webkit else "PC_CHROMIUM"])

        for identity in ("A", "B"):
            writes, requests = [], []
            feed = {"mode": "initial"}
            with browser.new_context(viewport={"width": 320, "height": 800}, is_mobile=True,
                                     has_touch=True, timezone_id="America/Los_Angeles",
                                     service_workers="block") as context:
                context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])

                def route_request(route):
                    url, method = route.request.url, route.request.method
                    if method not in ("GET", "HEAD"):
                        writes.append((method, url))
                    if url.startswith(origin + "/"):
                        return route.continue_()
                    if url.split("?")[0] != feed_url:
                        return route.abort()
                    requests.append(feed["mode"])
                    if feed["mode"] == "error":
                        return route.abort("internetdisconnected")
                    rows = [raid("Lugia", "10:00", "12:00"), raid("Ho-Oh", "10:00", "16:00")]
                    if gender_search:
                        rows.extend(raid(name, "10:00", "16:00") for name in ("Nidoran♀", "Nidoran♂"))
                    if feed["mode"] == "initial":
                        rows.extend(raid("Practice Boss " + suffix, "10:00", "16:00")
                                    for suffix in ("Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf"))
                    if feed["mode"] == "restored":
                        rows = [raid("Lugia", "12:00", "18:00"), *rows]
                    route.fulfill(json={"Raid Battles": rows},
                                  headers={"access-control-allow-origin": "*"})

                context.route("**/*", route_request)
                page = context.new_page()
                page.clock.set_fixed_time(local_time("11:50"))
                assert page.goto(origin + "/?collection=1").status == 200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.get_by_role("button", name="Raids", exact=True).tap(timeout=45000)
                schedule = page.locator("#raidSchedule")
                fresh = schedule.get_by_text("Community listings updated", exact=False)
                expect(fresh).to_be_visible()
                search = page.get_by_label("Find a scheduled boss")
                practice = schedule.get_by_role("heading", name="Practice Boss Golf", exact=True)
                overflow = schedule.locator('details[data-raid-disclosure="more:current"]')
                expect(overflow).to_be_visible()
                expect(practice).to_be_hidden()
                if gender_search:
                    female=schedule.get_by_role("heading", name="Nidoran♀", exact=True)
                    male=schedule.get_by_role("heading", name="Nidoran♂", exact=True)
                    search.fill("nidoran")
                    expect(page.locator("#raidBossSearchStatus")).to_have_text("2 matching bosses")
                    expect(female).to_be_visible()
                    expect(male).to_be_visible()
                    search.fill("nidoran♀")
                    if gender_search == "legacy":
                        expect(page.locator("#raidBossSearchStatus")).to_have_text("2 matching bosses")
                    else:
                        expect(page.locator("#raidBossSearchStatus")).to_have_text("1 matching boss")
                        expect(female).to_be_visible()
                        expect(male).to_have_count(0)
                        search.fill("nidoran male")
                        expect(page.locator("#raidBossSearchStatus")).to_have_text("1 matching boss")
                        expect(male).to_be_visible()
                        expect(female).to_have_count(0)
                search.fill("practice boss")
                expect(page.locator("#raidBossSearchStatus")).to_have_text("7 matching bosses")
                expect(schedule.get_by_role("heading", name="Practice Boss")).to_have_count(7)
                expect(practice).to_be_visible()
                expect(overflow).to_have_count(0)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                page.get_by_role("button", name="Clear search", exact=True).tap(timeout=45000)
                expect(overflow).to_be_visible()
                expect(practice).to_be_hidden()
                search.fill("Lugia")
                schedule.get_by_text("Filters & refresh", exact=True).tap(timeout=45000)
                running = schedule.get_by_role("button", name="Running windows only")
                running.tap(timeout=45000)
                tier = schedule.get_by_label("Raid tier")
                tier.select_option("5")
                expect(schedule.get_by_role("heading", name="Lugia")).to_be_visible()
                expect(schedule.get_by_role("heading", name="Ho-Oh")).to_have_count(0)
                expect(schedule.locator("[data-raid-window-closing]")).to_have_count(1)

                if os.environ.get("PC_RAID_EMPTY_FILTER_RESET") == "1":
                    filters = schedule.get_by_text("Filters & refresh", exact=True)
                    empty_clear = schedule.get_by_role("button", name="Clear raid filters", exact=True)
                    expect(empty_clear).to_have_count(0)
                    tier.select_option("1")
                    expect(page.locator("#raidBossSearchStatus")).to_have_text("0 matching bosses")
                    filters.tap(timeout=45000)
                    expect(empty_clear).to_be_visible()
                    empty_clear.tap(timeout=45000)
                    expect(search).to_have_value("Lugia")
                    expect(search).to_be_focused()
                    expect(empty_clear).to_have_count(0)
                    expect(schedule.get_by_role("heading", name="Lugia")).to_be_visible()
                    filters.tap(timeout=45000)
                    expect(running).to_have_attribute("aria-pressed", "false")
                    expect(tier).to_have_value("")
                    running.tap(timeout=45000)
                    tier.select_option("5")
                    expect(schedule.get_by_role("heading", name="Lugia")).to_be_visible()

                feed["mode"] = "error"
                refresh = schedule.get_by_role("button", name="Refresh schedule")
                refresh.tap(timeout=45000)
                expect(schedule.get_by_text("Refresh failed. Showing recent saved community listings.",
                                            exact=True)).to_be_visible()
                assert requests.count("error") == 1
                expect(search).to_have_value("Lugia")

                if source_status:
                    search.fill("Unlisted example boss")
                    expect(page.locator("#raidBossSearchStatus")).to_have_text("0 matching bosses")
                    expected = ("Community listings unavailable. Manual planning still works."
                                if source_status == "legacy" else
                                "Refresh failed. Saved community listings are available, but none match this view.")
                    expect(schedule.get_by_text(expected, exact=True)).to_be_visible()
                    expect(tier).to_have_value("5")
                    expect(running).to_have_attribute("aria-pressed", "true")
                    assert requests.count("error") == 1
                    search.fill("Lugia")
                    expect(schedule.get_by_text("Refresh failed. Showing recent saved community listings.",
                                                exact=True)).to_be_visible()
                    expect(schedule.get_by_role("heading", name="Lugia")).to_be_visible()

                feed["mode"] = "restored"
                page.get_by_role("button", name="Build Team", exact=True).tap(timeout=45000)
                page.evaluate("window.dispatchEvent(new Event('online'))")
                assert requests.count("restored") == 0
                page.get_by_role("button", name="Schedule", exact=True).tap(timeout=45000)
                page.clock.set_fixed_time(local_time("12:00"))
                tier.focus()
                page.evaluate("window.dispatchEvent(new Event('online'))")
                expect(fresh).to_be_visible()
                expect(search).to_have_value("Lugia")
                expect(tier).to_have_value("5")
                expect(tier).to_be_focused()
                expect(running).to_have_attribute("aria-pressed", "true")
                expect(schedule.locator("[data-raid-window-closing]")).to_have_count(0)
                expect(schedule.get_by_role("heading", name="Lugia")).to_have_count(1)
                expect(schedule.get_by_role("heading", name="Ho-Oh")).to_have_count(0)
                assert requests.count("restored") == 1

                page.clock.set_fixed_time(datetime.fromisoformat("2026-12-22T10:01:00+10:00"))
                tier.select_option("")
                search.fill("Rolycoly")
                card = schedule.locator("article.raid-slot").filter(
                    has=page.get_by_role("heading", name="Rolycoly", exact=True))
                expect(card).to_be_visible()
                expect(card.get_by_text("Shiny possible", exact=True)).to_be_visible()
                card.get_by_text("Catch details", exact=True).tap(timeout=45000)
                expect(card.get_by_text("100% IV catch CP:", exact=False)).to_contain_text(
                    "349 normal · 437 weather-boosted")
                expect(card.get_by_text("Boosted in-game weather: Partly Cloudy", exact=True)).to_be_visible()
                button = card.get_by_role("button", name="Download infographic: Rolycoly", exact=True)
                config = json.loads(button.get_attribute("data-pc-infographic"))
                assert config["tier"] == "1" and config["shiny"] is True
                assert config["cp"] == {"normal": 349, "boosted": 437, "weather": ["Partly Cloudy"]}
                assert page.evaluate("RaidSchedule.catchCP('Rolycoly','Max') === null && "
                                     "RaidSchedule.catchCP('Shadow Rolycoly','Shadow') === null")
                assert page.evaluate("stageRevision===0 && stageDraft===stageSaved"), identity
                assert not writes, writes
                print(f"PASS {identity}: failed feed recovers on reconnect, keeps filters and focus, "
                      "drops the expired window, and does not write account data.", flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
