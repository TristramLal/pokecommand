"""Paired 320px mobile regression for Shundo hunt save/backup and February notices.
Uses a generated fixture and blocks external HTTP; no real collection or account.
Run after the signed-in canary has built, with the same Chromium/WebKit CI bins.
"""
import json
import os
import re
import subprocess
import time
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port = os.getenv("PC_SHUNDO_FEB_PORT", "8996")
origin = "http://127.0.0.1:" + port
current = "2027-01-01T19:22:00+10:00"
future = "2027-02-01T08:00:00+10:00"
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
        raise AssertionError("Local synthetic fixture did not start")
    with sync_playwright() as pw:
        engine_name = os.getenv("PC_TEST_ENGINE", "webkit" if os.getenv("PC_CARD_WEBKIT")=="1" else "chromium")
        assert engine_name in ("chromium", "webkit")
        engine = getattr(pw, engine_name)
        binary = os.getenv("PC_BROWSER_BINARY") or os.getenv("PC_WEBKIT" if engine_name=="webkit" else "PC_CHROMIUM")
        browser = engine.launch(executable_path=binary)
        def context(identity):
            ctx = browser.new_context(viewport={"width":320,"height":800}, is_mobile=True, has_touch=True,
                                      accept_downloads=True, timezone_id="Australia/Brisbane")
            ctx.add_cookies([{"name":"fixture","value":identity,"url":origin}])
            ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((origin+"/","blob:"+origin+"/")) else route.abort())
            return ctx
        def boot(ctx, when):
            page = ctx.new_page()
            page.clock.set_fixed_time(datetime.fromisoformat(when))
            page.bring_to_front()
            assert page.goto(origin+"/?collection=1").status == 200
            page.locator("html[data-stage-open]").wait_for(state="attached")
            return page
        def state(ctx):
            response=ctx.request.get(origin+"/?collection=1")
            assert response.status==200
            match=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',response.text(),re.S)
            assert match
            data=json.loads(match.group(1))
            return {"revision":data["revision"],"snapshot":data["snapshot"]}
        for who,other in (("A","B"),("B","A")):
            with context(who) as ctx, context(other) as unrelated:
                page=boot(ctx,current)
                before=state(ctx)
                other_before=state(unrelated)
                writes=[]
                page.on("request",lambda r: writes.append((r.method,r.url)) if r.method not in ("GET","HEAD") and r.url.startswith(origin+"/") else None)
                page.get_by_role("button",name="Hunts",exact=True).tap()
                box=page.locator("#huntSuggestions")
                box.get_by_role("button",name="Shundo",exact=True).tap()
                expect(box.locator("[data-shundo-odds-explanation]")).to_contain_text("both a shiny estimate and a natural hundo IV floor")
                grow=box.locator("article").filter(has=page.get_by_role("heading",name="Landorus (Therian)",exact=True))
                expect(grow).to_be_visible()
                expect(grow).to_contain_text("1 in 4,320 if independent")
                expect(grow.locator("[data-hunt-catch-cp]")).to_contain_text("weather boosted (Sunny/Clear or Windy)")
                grow.get_by_text("Odds and sources",exact=True).tap()
                expect(grow.get_by_text("not a measured event rate",exact=False)).to_be_visible()
                expect(grow.get_by_role("link",name="Shiny reference")).to_be_visible()
                expect(grow.get_by_role("link",name="IV reference")).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert state(ctx)==before and not writes
                key=grow.locator("[data-start-suggested-hunt]").get_attribute("data-start-suggested-hunt")
                grow.get_by_role("button",name="Start Landorus (Therian) Shundo hunt").tap()
                expect(page.locator("#stage-panel")).to_be_hidden()
                assert page.evaluate("key=>!startSuggestedHunt(key)",key)
                page.wait_for_function("rev=>stageRevision===rev && stageDraft===stageSaved && !stageSaving",arg=before["revision"]+1,timeout=20000)
                saved=state(ctx)
                assert saved["revision"]==before["revision"]+1
                hunt=next(h for h in saved["snapshot"]["collection"]["hunts"] if h["name"]=="Landorus (Therian)" and h["goal"]=="shundo")
                assert "4,320 if independent" in hunt["originalSuggestion"]["odds"]
                assert hunt["originalSuggestion"]["source"] and hunt["originalSuggestion"]["ivSource"]
                assert hunt["originalSuggestion"]["cp"]["normal"]>0 and hunt["originalSuggestion"]["cp"]["boosted"]>hunt["originalSuggestion"]["cp"]["normal"]
                assert hunt["originalSuggestion"]["cp"]["weather"]==["Sunny/Clear","Windy"]
                assert writes==[("PUT",origin+"/metadata")]
                assert state(unrelated)==other_before
                # A genuinely fresh context proves the backup and saved hunt
                # come from the same account, not the first page's JS memory.
                with context(who) as fresh:
                    peer=boot(fresh,"2027-02-05T08:00:00+10:00")
                    peer_writes=[]
                    peer.on("request",lambda r: peer_writes.append((r.method,r.url)) if r.method not in ("GET","HEAD") and r.url.startswith(origin+"/") else None)
                    peer.get_by_role("button",name="Hunts",exact=True).tap()
                    original=peer.locator(".hunt-original").filter(has_text="Landorus (Therian)")
                    original.locator("summary").tap()
                    expect(original).to_contain_text("This event window has ended. Your hunt is unchanged.")
                    expect(original.locator("[data-original-hunt-cp]")).to_contain_text("weather boosted (Sunny/Clear or Windy)")
                    expect(original.get_by_role("link",name="IV reference")).to_have_attribute("href",hunt["originalSuggestion"]["ivSource"])
                    peer.get_by_role("button",name="Account",exact=True).tap()
                    panel=peer.locator("#stage-panel")
                    panel.get_by_text("More account options",exact=True).tap()
                    panel.locator("#stage-export").tap()
                    dialog=peer.locator(".backup-password-dialog")
                    dialog.locator("[data-backup-plain-confirm]").check()
                    dialog.locator("[data-backup-plain]").tap()
                    link=panel.locator("#stage-export-link")
                    expect(link).to_be_visible(timeout=15000)
                    with peer.expect_download() as download:
                        link.tap()
                    content=json.loads(Path(download.value.path()).read_text())
                    assert content["records"]==saved["snapshot"]["collection"]
                    assert not peer_writes and state(fresh)==saved and state(unrelated)==other_before
                page.bring_to_front()
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.clock.set_fixed_time(datetime.fromisoformat(future))
                page.get_by_role("button",name="News",exact=True).tap()
                page.evaluate("()=>{eventFeed=null;eventFeedError='Offline';renderLiveEvents()}")
                dates=page.locator(".event-section").filter(has=page.get_by_role("heading",name="February dates announced",exact=True))
                expect(dates).to_contain_text("February Community Day · 6 February")
                expect(dates).to_contain_text("Raid Day · 13 February")
                expect(dates.get_by_role("button",name="Add to calendar",exact=False)).to_have_count(0)
                page.locator("#newsEventGroup").select_option("raids")
                expect(dates).not_to_contain_text("February Community Day")
                page.locator("#newsEventGroup").select_option("all")
                page.evaluate("""()=>{eventFeed={checked:Date.now(),events:[{
                  title:'February Community Day',category:'Community Day',url:'https://leekduck.com/events/february-communityday2027/',
                  start:Date.parse('2027-02-06T14:00:00+10:00'),end:Date.parse('2027-02-06T17:00:00+10:00'),
                  timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:true}]};eventFeedError='';renderLiveEvents()}""")
                expect(page.locator("[data-event-community-timing=true]")).to_have_count(1)
                expect(page.locator("[data-event-community-timing=true]")).to_contain_text("Community hours, unconfirmed")
                expect(dates).not_to_contain_text("February Community Day")
                expect(dates).to_contain_text("Raid Day")
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert writes==[("PUT",origin+"/metadata")] and state(ctx)==saved and state(unrelated)==other_before
                print(f"PASS {engine_name} {who}: Shundo suggestions, one save, independent account, exact backup, February offline and provisional dates at 320px",flush=True)
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=15)
