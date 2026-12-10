from pathlib import Path
import hashlib, os, shlex, subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parent
site="http://127.0.0.1:8794"; page_url=site+"/import-lab/"
proc=subprocess.Popen(shlex.split(os.environ["PC_FIXTURE_COMMAND"]) if "PC_FIXTURE_COMMAND" in os.environ else ["node",str(root/"browser-server.mjs")])
try:
    for _ in range(60):
        try:
            urlopen(site+"/import-lab/",timeout=.3).close()
            break
        except HTTPError as result:
            assert result.code==403;break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("loopback fixture server did not start")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path="/tmp/chromium",args=["--no-sandbox","--disable-dev-shm-usage","--no-zygote"])
        for width in (320,1000):
            context=browser.new_context(viewport={"width":width,"height":800},is_mobile=width==320,has_touch=width==320)
            context.add_cookies([{"name":"fixture","value":"A","url":site}])
            page=context.new_page()
            page.goto(site)
            expect(page.get_by_role("link",name="Large backup import lab")).to_be_visible()
            old_stage=page.evaluate("""async () => {
                const {account}=await (await fetch('/session')).json();
                const headers={'x-stage-account':account,'content-type':'application/json'};
                const snapshot={profile:null,teams:[],photos:[],collection:{version:1,
                   pokemon:[{id:'existing-fixture',name:'Pikachu',cp:250}],hunts:[],community:[]}};
                const saved=await fetch('/state',{method:'PUT',headers,body:JSON.stringify({revision:0,snapshot})});
                if(!saved.ok)throw Error('Could not establish separate staging fixture');
                return (await (await fetch('/state',{headers})).json());
            }""")
            assert old_stage["revision"]==1
            page.get_by_role("link",name="Large backup import lab").click()
            expect(page.get_by_text("Saved revision 0 · 0 sample photos")).to_be_visible()
            # Even in the same authenticated browser, the two storage surfaces require different tags.
            assert page.evaluate("""async () => {
               const [normal,rehearsal]=await Promise.all([fetch('/session').then(r=>r.json()),fetch('/import-lab/session').then(r=>r.json())]);
               const a=await fetch('/import-lab/state',{headers:{'x-stage-account':normal.account}});
               const b=await fetch('/state',{headers:{'x-stage-account':rehearsal.tag}});
               return normal.account!==rehearsal.tag && a.status===409 && b.status===409;
            }""")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            # Hold the second fixture piece so one completed part survives a tab reload.
            first=[True]
            def hold(route):
                if first[0]:
                    first[0]=False
                    page.evaluate("document.getElementById('pause').click()")
                try: route.continue_()
                except Exception: pass
            page.route("**/import-lab/fixture?i=1&seq=0",hold)
            page.get_by_role("button",name="Start sample transfer").click()
            expect(page.get_by_text("Transfer paused.",exact=False)).to_be_visible()
            expect(page.get_by_text("Saved revision 0 · 0 sample photos")).to_be_visible()
            expect(page.get_by_role("button",name="Publish verified sample")).to_be_hidden()
            expect(page.get_by_text("1 of 45 parts verified")).to_be_visible()
            page.reload()
            expect(page.get_by_text("Unfinished sample found.",exact=False)).to_be_visible()
            expect(page.get_by_text("1 of 45 parts verified")).to_be_visible()
            page.get_by_role("button",name="Resume transfer").click()
            expect(page.get_by_text("45 of 45 parts verified")).to_be_visible(timeout=20000)
            expect(page.get_by_text("Saved revision 0 · 0 sample photos")).to_be_visible()
            page.get_by_role("button",name="Publish verified sample").click()
            expect(page.get_by_text("Saved revision 1 · 44 sample photos")).to_be_visible(timeout=10000)
            tag=page.evaluate("tag")
            headers={"x-stage-account":tag,"origin":site}
            state=context.request.get(site+"/import-lab/state",headers=headers).json()
            assert [len(state["metadata"][k]) for k in ("pokemon","hunts","teams")]==[47,1,1]
            assert context.request.post(site+"/import-lab/rename-sample-hunt?revision=1",headers=headers,data={"name":"User input"}).status==400
            assert context.request.post(site+"/import-lab/rename-sample-hunt?revision=0",headers=headers).status==409
            dropped=[]
            def lose_response(route):
                if dropped:
                    route.continue_()
                    return
                response=route.fetch()
                dropped.append(response.json())
                route.abort()
            page.route("**/import-lab/rename-sample-hunt?revision=1",lose_response)
            edit=page.get_by_role("button",name="Rename sample hunt")
            edit.click()
            expect(page.get_by_text("No confirmed edit yet.",exact=False)).to_be_visible()
            assert dropped==[{"revision":2}]
            edit.click()
            expect(page.get_by_text("Sample edit saved.",exact=False)).to_be_visible()
            updated=context.request.get(site+"/import-lab/state",headers=headers).json()
            assert updated["revision"]==2 and updated["photos"]==state["photos"]
            assert updated["metadata"]["pokemon"]==state["metadata"]["pokemon"]
            assert updated["metadata"]["teams"]==state["metadata"]["teams"]
            assert updated["metadata"]["hunts"]==[{**state["metadata"]["hunts"][0],"name":"Renamed sample hunt"}]
            if width==320:
                for photo in updated["photos"]:
                    img=context.request.get(site+"/import-lab/photo",params={"id":photo["key"],"revision":2},headers=headers)
                    assert img.ok and img.headers["content-type"]=="image/heic"
                    assert hashlib.sha256(img.body()).hexdigest()==photo["sha"] and len(img.body())==photo["size"]
            page.reload()
            expect(page.get_by_text("Completed hunt: Renamed sample hunt",exact=False)).to_be_visible()
            expect(page.get_by_text("The sample is already present.")).to_be_visible()
            original=page.evaluate("""async () => {
                const {account}=await (await fetch('/session')).json();
                return (await (await fetch('/state',{headers:{'x-stage-account':account}})).json());
            }""")
            assert original==old_stage
            expect(page.get_by_role("button",name="Start sample transfer")).to_be_disabled()
            context.add_cookies([{"name":"fixture","value":"B","url":site}])
            page.evaluate("verify()")
            expect(page.get_by_text("Fixture sign-in changed.",exact=False)).to_be_visible()
            expect(page.get_by_text("Saved revision 2 · 44 sample photos")).to_have_count(0)
            page.reload()
            expect(page.get_by_text("Saved revision 0 · 0 sample photos")).to_be_visible()
            context.close()
            # Each run needs a fresh A account database.
            proc.terminate();proc.wait(timeout=5)
            proc=subprocess.Popen(shlex.split(os.environ["PC_FIXTURE_COMMAND"]) if "PC_FIXTURE_COMMAND" in os.environ else ["node",str(root/"browser-server.mjs")])
            for _ in range(60):
                try: urlopen(site+"/import-lab/",timeout=.3).close();break
                except HTTPError as result: assert result.code==403;break
                except OSError: time.sleep(.05)
            print(f"{width}px: import lab pause/resume, atomic publication, lost edit response/retry, reload and trainer switch passed.")
        browser.close()
finally:
    proc.terminate()
    proc.wait(timeout=5)
