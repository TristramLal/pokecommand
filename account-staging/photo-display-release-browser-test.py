"""Paired signed-in mobile fixture: detached display URLs release, originals remain."""
from datetime import datetime
from io import BytesIO
import json
import os
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from PIL import Image
from playwright.sync_api import sync_playwright, expect

port = os.getenv("PC_PHOTO_DISPLAY_PORT", "9001")
origin = "http://127.0.0.1:" + port
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
    **os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_PAIRED_RELEASE_FIXTURE": "1",
    "PC_BROWSER_FIXTURE_PORT": port})
def fixture_photo(colour):
    buf = BytesIO()
    Image.new("RGB", (160, 320), colour).save(buf, format="JPEG")
    return buf.getvalue()
try:
    for _ in range(200):
        try:
            urlopen(origin+"/", timeout=.4)
        except HTTPError as err:
            assert err.code == 403
            break
        except OSError:
            time.sleep(.1)
    else:
        raise AssertionError("Isolated fixture did not start")
    with sync_playwright() as pw:
        engine = os.getenv("PC_TEST_ENGINE", "webkit" if os.getenv("PC_CARD_WEBKIT")=="1" else "chromium")
        assert engine in ("chromium", "webkit")
        binary = os.getenv("PC_BROWSER_BINARY") or os.getenv("PC_WEBKIT" if engine=="webkit" else "PC_CHROMIUM")
        browser = getattr(pw, engine).launch(executable_path=binary)
        def context(who):
            ctx = browser.new_context(viewport={"width":320,"height":800},is_mobile=True,has_touch=True,timezone_id="Australia/Brisbane")
            ctx.add_cookies([{"name":"fixture","value":who,"url":origin}])
            ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith((origin+"/","blob:"+origin+"/")) else route.abort())
            return ctx
        def state(ctx):
            resp = ctx.request.get(origin+"/?collection=1")
            assert resp.status == 200
            match = re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',resp.text(),re.S)
            assert match
            boot = json.loads(match.group(1))
            return {"account":boot["account"],"revision":boot["revision"],"snapshot":boot["snapshot"]}
        for who,peer_name,name,colour in (("A","B","Wooloo","#d4adfe"),("B","A","Eevee","#86ceb9")):
            with context(who) as ctx, context(peer_name) as peer:
                page = ctx.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T22:12:00+10:00"))
                page.bring_to_front()
                assert page.goto(origin+"/?collection=1").status==200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                before,peer_before=state(ctx),state(peer)
                page.get_by_role("button",name="Pokémon",exact=True).tap()
                page.evaluate("()=>bulkGuide()")
                modal=page.locator("#modal")
                photo=fixture_photo(colour)
                modal.locator("#bulkImageFiles").set_input_files({"name":"sample.jpg","mimeType":"image/jpeg","buffer":photo})
                page.evaluate("""name=>{bulkState.cancel=false;bulkState.rows=[{name,cp:'386',time:1,atk:9,def:11,hp:12,blob:bulkState.imageFiles[0],include:true}];bulkReview()}""",name)
                modal.locator('[data-bulk-include="0"]').check()
                modal.get_by_role("button",name="Import selected Pokémon",exact=True).tap()
                modal.get_by_role("group",name="Confirm Pokémon import").get_by_role("button",name="Add to collection",exact=True).tap()
                expect(modal).to_be_hidden(timeout=20000)
                page.wait_for_function("(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving",arg=before["revision"]+1,timeout=30000)
                saved=state(ctx)
                assert state(peer)==peer_before
                records=saved["snapshot"]["collection"]["pokemon"]
                assert len(records)==1 and records[0]["name"]==name
                assert len(saved["snapshot"]["photos"])==1
                def original():
                    resp=ctx.request.get(origin+"/photo",params={"id":records[0]["id"],"revision":saved["revision"]},headers={"x-stage-account":saved["account"]})
                    assert resp.status==200 and resp.body()==photo
                original()
                page.reload()
                page.locator("html[data-stage-open]").wait_for(state="attached")
                page.get_by_role("button",name="Pokémon",exact=True).tap()
                tile=page.get_by_role("button",name=f"View {name} details",exact=True)
                image=tile.locator('img[data-saved-poke-photo]')
                def displayed():
                    expect(image).to_be_visible()
                    page.wait_for_function('()=>document.querySelector("#pokeList img[data-saved-poke-photo]")?.naturalWidth>0')
                    url=image.get_attribute("src")
                    assert url.startswith("blob:")
                    return url
                initial_url=displayed()
                view_before=page.evaluate("()=>JSON.stringify({data,revision:stageRevision,draft:stageDraft,saved:stageSaved})")
                writes=[]
                page.on("request",lambda req:writes.append((req.method,req.url)) if req.method not in ("GET","HEAD") and req.url.startswith(origin+"/") else None)
                # Switching to a section with no photo placeholders is precisely
                # the previously missed sweep. Re-entering restores the image.
                page.get_by_role("button",name="Hunts",exact=True).tap()
                page.wait_for_function("()=>photoUrls.size===0")
                page.get_by_role("button",name="Pokémon",exact=True).tap()
                reopened_url=displayed()
                assert reopened_url!=initial_url
                page.locator("#search").fill("nosuchpokemon")
                expect(page.locator("#pokeList")).to_contain_text("No Pokémon match")
                page.wait_for_function("()=>photoUrls.size===0")
                page.locator("#search").fill("")
                assert displayed()!=reopened_url
                original()
                assert state(ctx)==saved and state(peer)==peer_before
                assert page.evaluate("()=>JSON.stringify({data,revision:stageRevision,draft:stageDraft,saved:stageSaved})")==view_before
                assert not writes
                expect(page.locator("#stage-panel")).to_be_hidden()
                print(f"PASS {who}: navigation and filter release detached display URLs; original photo, account revision and peer unchanged.",flush=True)
        browser.close()
finally:
    server.terminate()
    try: server.wait(timeout=5)
    except subprocess.TimeoutExpired: server.kill()
