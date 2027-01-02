"""Actual reviewed Community Day suggestions in the paired mobile account shell."""
from datetime import datetime
import json
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

port=os.getenv("PC_CD_HUNT_PORT","9002")
origin="http://127.0.0.1:"+port
server=subprocess.Popen(["node","account-staging/browser-server.mjs"],env={
    **os.environ,"PC_ACCOUNT_BETA_FIXTURE":"1","PC_PAIRED_RELEASE_FIXTURE":"1","PC_BROWSER_FIXTURE_PORT":port})
try:
    for _ in range(200):
        try:
            urlopen(origin+"/",timeout=.4)
        except HTTPError as err:
            assert err.code==403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError("Fixture did not start")
    with sync_playwright() as pw:
        engine=os.getenv("PC_TEST_ENGINE","webkit" if os.getenv("PC_CARD_WEBKIT")=="1" else "chromium")
        assert engine in ("chromium","webkit")
        binary=os.getenv("PC_BROWSER_BINARY") or os.getenv("PC_WEBKIT" if engine=="webkit" else "PC_CHROMIUM")
        browser=getattr(pw,engine).launch(executable_path=binary)
        def context(who,day):
            ctx=browser.new_context(viewport={"width":320,"height":800},is_mobile=True,has_touch=True,timezone_id="Australia/Brisbane")
            ctx.add_cookies([{"name":"fixture","value":who,"url":origin}])
            # Simulate a user who already opted out of the weekend pop-up on
            # this day, so this test can exercise the actual Hunts UI.
            ctx.add_init_script("window.localStorage.setItem('pokecommand:hide-weekend-popups-today:v1:app',"+json.dumps(day)+")")
            ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith(origin+"/") else r.abort())
            return ctx
        def state(ctx):
            r=ctx.request.get(origin+"/?collection=1")
            assert r.status==200
            m=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',r.text(),re.S)
            assert m
            boot=json.loads(m.group(1))
            return {"revision":boot["revision"],"snapshot":boot["snapshot"]}
        for who,other,day,name,goal in (("A","B","2027-01-02","Treecko","Shiny"),("B","A","2027-01-16","Charcadet","Hundo")):
            with context(who,day) as ctx,context(other,day) as peer:
                page=ctx.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat(day+"T14:20:00+10:00"))
                page.bring_to_front()
                assert page.goto(origin+"/?collection=1").status==200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                before,peer_before=state(ctx),state(peer)
                writes=[]
                page.on("request", lambda req:writes.append(req.method) if req.method not in ("GET","HEAD") and req.url.startswith(origin+"/") else None)
                page.get_by_role("button",name="Hunts",exact=True).tap(timeout=45000)
                box=page.locator("#huntSuggestions")
                box.get_by_role("button",name="Running now",exact=True).tap(timeout=45000)
                card=box.locator("article").filter(has=page.get_by_role("heading",name=name,exact=True)).filter(has_text=" · wild")
                expect(card).to_contain_text("~1 in 25 historical estimate")
                expect(card).to_contain_text("Current window")
                card.locator("summary").tap(timeout=45000)
                expect(card).to_contain_text("not a measured rate")
                expect(card.get_by_role("link",name="Odds reference")).to_have_attribute("href","https://pokemongohub.net/post/guide/go-hub-guide-to-community-days/")
                box.get_by_role("button",name="Hundo",exact=True).tap(timeout=45000)
                expect(card).to_contain_text("1 in 4,096 if not weather boosted")
                assert state(ctx)==before and state(peer)==peer_before and not writes
                if goal=="Shiny":
                    box.get_by_role("button",name="Shiny",exact=True).tap(timeout=45000)
                button=box.get_by_role("button",name=f"Start {name} {goal} hunt",exact=True)
                button.tap(timeout=45000)
                expect(page.locator("#activeHuntRows").get_by_role("heading",name=name,exact=True)).to_be_visible()
                expect(button).to_have_count(0)
                page.wait_for_function("(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving",arg=before["revision"]+1,timeout=30000)
                saved=state(ctx)
                assert state(peer)==peer_before
                saved_hunts=saved["snapshot"]["collection"]["hunts"]
                assert len(saved_hunts)==1 and saved_hunts[0]["name"]==name and saved_hunts[0]["goal"]==goal.lower()
                assert saved_hunts[0]["originalSuggestion"]["kind"].endswith("wild")
                assert saved_hunts[0]["originalSuggestion"]["end"]-saved_hunts[0]["originalSuggestion"]["start"]==3*3600000
                assert saved["snapshot"]["collection"]["pokemon"]==[]
                expect(page.locator("#stage-panel")).to_be_hidden()
                other_goal="Hundo" if goal=="Shiny" else "Shiny"
                box.get_by_role("button",name=other_goal,exact=True).tap(timeout=45000)
                expect(box.get_by_role("button",name=f"Start {name} {other_goal} hunt",exact=True)).to_be_visible()
                assert state(ctx)==saved and state(peer)==peer_before
                print(f"PASS {who}: {name} main-window {goal} suggestion saves once, other goal distinct, peer untouched.",flush=True)
        browser.close()
finally:
    server.terminate()
    try: server.wait(timeout=5)
    except subprocess.TimeoutExpired: server.kill()
