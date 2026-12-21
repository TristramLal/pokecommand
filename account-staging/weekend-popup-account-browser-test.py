"""Exact signed-in app regression for the weekend pop-up's local daily choice."""
from datetime import datetime
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

port = os.environ.get("PC_WEEKEND_FIXTURE_PORT", "8934")
origin = f"http://127.0.0.1:{port}"
feed_url = "https://pokelitee.github.io/leak-duck/events.json"
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_PAIRED_RELEASE_FIXTURE": "1",
    "PC_BROWSER_FIXTURE_PORT": port,
})

sat_title = "Sample Saturday Research Day"
sun_title = "Sample Sunday Research Day"


def event(title, date, start, end):
    return {
        "title": title, "category": "Research Day", "is_local_time": True,
        "start_time": f"{date}T{start}:00", "end_time": f"{date}T{end}:00",
        "article_url": "https://leekduck.com/events/synthetic-weekend-popup/",
    }


fixture = {"Research Day": [
    event(sat_title, "2027-01-30", "14:00", "17:00"),
    event(sun_title, "2027-01-31", "12:00", "15:00"),
]}


def local(date, hhmm):
    return datetime.fromisoformat(f"{date}T{hhmm}:00+10:00")


def reopen(page, clock):
    page.clock.set_fixed_time(clock)
    assert page.goto(origin + "/?collection=1", wait_until="domcontentloaded").status == 200
    page.locator("html[data-stage-open]").wait_for(state="attached", timeout=20000)
    assert page.url == origin + "/?collection=1"
    expected = os.getenv("PC_EXPECT_BUILD")
    if expected:
        expect(page.locator('meta[name="pc-account-build-id"]')).to_have_attribute("content", expected)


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
                                     has_touch=True, timezone_id="Australia/Brisbane") as context:
                context.add_cookies([{"name": "fixture", "value": identity, "url": origin}])

                def route_request(route):
                    url, method = route.request.url, route.request.method
                    if method not in ("GET", "HEAD"):
                        writes.append((method, url))
                    if url.startswith(origin + "/"):
                        return route.continue_()
                    if url.split("?")[0] == feed_url:
                        return route.fulfill(json=fixture, headers={"access-control-allow-origin": "*"})
                    return route.abort()

                context.route("**/*", route_request)
                page = context.new_page()
                page.bring_to_front()
                banner = page.locator("#weekendHighlight")
                popup = page.locator("#weekendEventPopup")
                saturday = popup.get_by_role("heading", name=sat_title, exact=True)
                sunday = popup.get_by_role("heading", name=sun_title, exact=True)

                reopen(page, local("2027-01-30", "13:30"))
                expect(saturday).to_be_visible(timeout=15000)
                expect(popup).to_contain_text("later today")
                expect(banner).to_contain_text(sat_title)
                popup.get_by_role("button", name="Not now", exact=True).tap(timeout=45000)
                expect(popup).to_be_hidden()

                reopen(page, local("2027-01-30", "13:31"))
                expect(saturday).to_be_visible(timeout=15000)
                popup.get_by_role("button", name="Hide pop-ups for today", exact=True).tap(timeout=45000)
                expect(popup).to_be_hidden()

                reopen(page, local("2027-01-30", "14:01"))
                expect(banner).to_contain_text(sat_title, timeout=15000)
                expect(banner).to_contain_text("On now")
                expect(page.locator("body")).to_have_attribute("data-weekend-theme", "research")
                expect(popup).to_be_hidden()
                banner.get_by_role("button", name="Event pop-up", exact=True).tap(timeout=45000)
                expect(saturday).to_be_visible()
                expect(popup.get_by_role("button", name="Hide pop-ups for today", exact=True)).to_have_count(0)
                popup.get_by_role("button", name="Not now", exact=True).tap(timeout=45000)

                reopen(page, local("2027-01-31", "11:30"))
                expect(sunday).to_be_visible(timeout=15000)
                expect(popup.get_by_role("button", name="Hide pop-ups for today", exact=True)).to_be_visible()
                popup.get_by_role("button", name="See event details", exact=True).tap(timeout=45000)
                expect(popup).to_be_hidden()
                news = page.locator("#liveEvents")
                expect(news.get_by_role("heading", name=sun_title, exact=True)).to_be_visible()
                expect(news.get_by_role("heading", name=sat_title, exact=True)).to_have_count(0)

                reopen(page, local("2027-01-31", "15:00"))
                expect(banner).to_be_hidden()
                expect(popup).to_be_hidden()
                assert page.evaluate("stageRevision===0 && stageDraft===stageSaved")
                assert not writes, writes
                print(f"PASS {identity}: dismiss, per-day opt-out, manual replay, Sunday reset, "
                      "expiry and account data untouched.", flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
