"""Real mobile fixture: stale close prompts never hold or discard a replaced/saved scan."""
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
from playwright.sync_api import expect, sync_playwright

origin = "http://127.0.0.1:" + os.getenv("PC_BULK_CLOSE_CLEANUP_PORT", "8999")
port = origin.rsplit(":", 1)[1]
server = subprocess.Popen(
    ["node", "account-staging/browser-server.mjs"],
    env={**os.environ, "PC_ACCOUNT_BETA_FIXTURE": "1",
         "PC_PAIRED_RELEASE_FIXTURE": "1", "PC_BROWSER_FIXTURE_PORT": port},
)
def jpg(color):
    stream = BytesIO()
    Image.new("RGB", (160, 320), color).save(stream, format="JPEG")
    return stream.getvalue()

original, replacement = jpg("#d18a72"), jpg("#9bc7aa")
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
        engine = os.getenv("PC_TEST_ENGINE", "webkit" if os.getenv("PC_CARD_WEBKIT") == "1" else "chromium")
        assert engine in ("chromium","webkit")
        binary=os.getenv("PC_BROWSER_BINARY") or os.getenv("PC_WEBKIT" if engine=="webkit" else "PC_CHROMIUM")
        browser=getattr(pw,engine).launch(executable_path=binary)
        def context(who):
            ctx=browser.new_context(viewport={"width":320,"height":800},is_mobile=True,has_touch=True,timezone_id="Australia/Brisbane")
            ctx.add_cookies([{"name":"fixture","value":who,"url":origin}])
            ctx.route("**/*",lambda route:route.continue_() if route.request.url.startswith((origin+"/","blob:"+origin+"/")) else route.abort())
            return ctx
        def state(ctx):
            resp=ctx.request.get(origin+"/?collection=1")
            assert resp.status==200
            match=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',resp.text(),re.S)
            assert match
            data=json.loads(match.group(1))
            return {"account":data["account"],"revision":data["revision"],"snapshot":data["snapshot"]}
        for who,other in (("A","B"),("B","A")):
            with context(who) as ctx,context(other) as peer:
                page=ctx.new_page()
                page.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T22:12:00+10:00"))
                page.bring_to_front()
                assert page.goto(origin+"/?collection=1").status==200
                page.locator("html[data-stage-open]").wait_for(state="attached")
                before,other_before=state(ctx),state(peer)
                writes=[]
                page.on("request",lambda req:writes.append((req.method,req.url)) if req.method not in ("GET","HEAD") and req.url.startswith(origin+"/") else None)
                page.get_by_role("button",name="Pokémon",exact=True).tap()
                page.evaluate("()=>bulkGuide()")
                modal=page.locator("#modal")
                picker=modal.locator("#bulkImageFiles")
                prompt=modal.get_by_role("group",name="Discard scan review?")
                replace=modal.get_by_role("group",name="Replace scan review?")
                import_prompt=modal.get_by_role("group",name="Confirm Pokémon import")
                cp=modal.locator('[data-bulk-row="0"][data-bulk-field="cp"]')
                included=modal.locator('[data-bulk-include="0"]')
                def choose(name,data):
                    picker.set_input_files({"name":name,"mimeType":"image/jpeg","buffer":data})
                def seed():
                    page.evaluate("""()=>{bulkState.cancel=false;bulkState.rows=[{name:'Eevee',cp:'400',time:1,atk:15,def:15,hp:15,blob:bulkState.imageFiles[0],include:true}];bulkReview()}""")
                    cp.fill("452");included.check()
                def close_question():
                    modal.locator("#bulkCancel").tap()
                    expect(prompt).to_be_visible()
                    page.evaluate("""()=>{const panel=document.querySelector('[data-bulk-close-review]');window.oldDiscard=Array.from(panel.querySelectorAll('button')).find(b=>b.textContent==='Discard review').onclick}""")
                def inert_callback():
                    page.evaluate("()=>{window.oldDiscard();delete window.oldDiscard}")
                    expect(modal).to_be_visible()
                choose("original.jpg",original)
                seed()
                close_question()
                prompt.get_by_role("button",name="Keep reviewing",exact=True).tap()
                expect(prompt).to_have_count(0)
                expect(cp).to_have_value("452")
                inert_callback()
                close_question()
                choose("replacement.jpg",replacement)
                expect(replace).to_be_visible()
                expect(cp).to_have_value("452")
                replace.get_by_role("button",name="Replace review",exact=True).tap()
                expect(prompt).to_have_count(0)
                expect(replace).to_have_count(0)
                assert page.evaluate("()=>!bulkState.rows.length&&bulkState.imageFiles[0].name==='replacement.jpg'")
                seed()
                inert_callback()
                expect(cp).to_have_value("452")
                close_question()
                # Exercise actual same-source confirmation logic in the real
                # page, without launching an unrelated OCR decoder.
                assert page.evaluate("""()=>bulkAllowRescan('images',{root:document.querySelector('#bulkResults'),source:bulkState.imageFiles,rows:bulkState.rows})""")
                expect(prompt).to_have_count(0)
                page.evaluate("()=>{bulkState.rows=[]}")
                seed()
                inert_callback()
                expect(cp).to_have_value("452")
                close_question()
                modal.get_by_role("button",name="Import selected Pokémon",exact=True).tap()
                expect(prompt).to_have_count(0)
                expect(import_prompt).to_be_visible()
                inert_callback()
                expect(import_prompt).to_be_visible()
                import_prompt.get_by_role("button",name="Back to review",exact=True).tap()
                expect(cp).to_have_value("452")
                assert state(ctx)==before and state(peer)==other_before and not writes
                close_question()
                modal.get_by_role("button",name="Import selected Pokémon",exact=True).tap()
                import_prompt.get_by_role("button",name="Add to collection",exact=True).tap()
                expect(modal).to_be_hidden(timeout=20000)
                assert page.evaluate("()=>!bulkState.file&&!bulkState.rows.length&&!bulkState.imageFiles.length&&document.querySelectorAll('[data-bulk-close-review]').length===0")
                page.evaluate("()=>{window.oldDiscard();delete window.oldDiscard}")
                expect(modal).to_be_hidden()
                page.wait_for_function("(rev)=>stageRevision===rev&&stageSaved===stageDraft&&!stageSaving",arg=before["revision"]+1,timeout=30000)
                saved=state(ctx)
                assert state(peer)==other_before
                pokemon=saved["snapshot"]["collection"]["pokemon"]
                assert len(pokemon)==1 and pokemon[0]["name"]=="Eevee" and str(pokemon[0]["cp"])=="452"
                assert len(saved["snapshot"]["photos"])==1
                photo=ctx.request.get(origin+"/photo",params={"id":pokemon[0]["id"],"revision":saved["revision"]},headers={"x-stage-account":saved["account"]})
                assert photo.status==200 and photo.body()==replacement
                expect(page.locator("#stage-panel")).to_be_hidden()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                print(f"PASS {who}: old scanner prompts inert; replacement, rescan and import release review references; exact original saved bytes, peer account unchanged.",flush=True)
        browser.close()
finally:
    server.terminate()
    try:
        server.wait(timeout=5)
    except subprocess.TimeoutExpired:
        server.kill()
