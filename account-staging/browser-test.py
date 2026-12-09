"""Synthetic browser integration, with a local-only fixture Access identity."""
import os, subprocess, time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect
from pathlib import Path

root = Path(__file__).resolve().parent
origin = "http://127.0.0.1:8794"
server = subprocess.Popen(["node", str(root / "browser-server.mjs")])
try:
    for _ in range(60):
        try:
            urlopen(origin, timeout=.25)
        except HTTPError as result:
            assert result.code == 403
            break
        except OSError:
            time.sleep(.05)
    else:
        raise AssertionError("Local staging fixture did not start")
    with sync_playwright() as pw:
        options = dict(args=["--no-sandbox", "--disable-dev-shm-usage", "--no-zygote"])
        if os.getenv("CHROMIUM"): options["executable_path"] = os.environ["CHROMIUM"]
        browser = pw.chromium.launch(**options)
        for width in (320,1000):
            stage = browser.new_context(viewport={"width":width,"height":820}, is_mobile=(width==320), has_touch=(width==320))
            stage.route("https://**/*", lambda route: route.abort())
            def as_trainer(name):
                stage.add_cookies([dict(name="fixture",value=name,url=origin)])
            page = stage.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            assert page.goto(origin).status == 403
            as_trainer("A")
            page.goto(origin)
            expect(page.get_by_text("Private staging · synthetic data only")).to_be_visible()
            expect(page.get_by_role("button",name="Trainer profile")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            recovery = page.locator("#modal")
            page.get_by_role("button", name="Settings").click()
            for heading in ("Settings & backups", "Backup & recovery"):
                expect(recovery.get_by_role("heading", name=heading, exact=True)).to_be_visible()
                expect(recovery.get_by_role("heading", name="Generated backups only")).to_be_visible()
                expect(recovery.get_by_text("Do not use your real PokéCommand backup here.", exact=False)).to_be_visible()
                expect(recovery.locator('input[type="file"], [download], [data-backup-prepare], #photoBackupDownload, #combineDownload, #pokemonRecoveryAdd')).to_have_count(0)
                expect(recovery.get_by_role("link", name="Open large backup rehearsal")).to_have_attribute("href", "/rehearsal/")
                recovery.get_by_role("button", name="Go to sample backups").click()
                expect(recovery).not_to_be_visible()
                expect(page.get_by_role("button", name="Preview sample backup")).to_be_focused()
                if heading == "Settings & backups":
                    page.get_by_role("button", name="Pokémon", exact=True).click()
                    page.get_by_role("button", name="Backup & recovery").click()
            if width==320:
                page.get_by_role("button", name="Today", exact=True).click()
                page.get_by_role("button", name="Trainer profile").click()
                page.locator("#trainerProfileForm input").nth(0).fill("Ash Stage")
                page.locator("#trainerProfileForm input").nth(1).fill("41")
                page.get_by_role("button",name="Save profile").click()
                page.evaluate("""async () => {
                    const specimen={id:'same-id',name:'Pikachu',cp:100,atk:1,def:2,hp:3};
                    data.pokemon.push(specimen);
                    data.hunts.push({id:'hunt-a',name:'Pikachu test',normal:3,shiny:1,history:[],completed:true});
                    RaidParties.save(localStorage,PARTIES_KEY,{name:'Test boss',kind:'Standard'},['same-id'],data.pokemon,'Synthetic party');
                    if(!save()) throw Error('fixture record draft not saved');
                    const testCanvas=document.createElement('canvas');testCanvas.width=1024;testCanvas.height=1024;
                    const ctx=testCanvas.getContext('2d'), pixels=ctx.createImageData(1024,1024);
                    let seed=1729;
                    for(let i=0;i<pixels.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;
                      pixels.data[i]=(seed>>>16)&255;pixels.data[i+1]=(seed>>>8)&255;pixels.data[i+2]=seed&255;pixels.data[i+3]=255;
                    }
                    ctx.putImageData(pixels,0,0);
                    const large=await new Promise(resolve=>testCanvas.toBlob(resolve,'image/png'));
                    if(large.size<=512*1024)throw Error('fixture must exceed old size limit');
                    await savePokemonPhoto('same-id',large);
                }""")
                page.get_by_role("button",name="Save test snapshot").click()
                expect(page.get_by_text("Test snapshot saved. Large test photos were resized.",exact=True)).to_be_visible()
            page.reload()
            expect(page.get_by_text("Private staging · synthetic data only")).to_be_visible()
            assert page.evaluate("data.pokemon.some(p=>p.name==='Pikachu') && readTrainerProfile().name==='Ash Stage' && data.hunts.length===1 && RaidParties.list(localStorage,PARTIES_KEY).length===1")
            page.get_by_role("button",name="Pokémon",exact=True).click()
            photo=page.locator('img[data-saved-poke-photo="same-id"]')
            expect(photo).to_be_visible()
            photo.evaluate("(image)=>image.decode()")
            assert page.evaluate("async () => (await stageLoadPhoto('same-id')).type==='image/jpeg'")
            assert page.evaluate("window.localStorage.length===0 && window.sessionStorage.length===0")
            assert not page.evaluate("navigator.serviceWorker.controller!==null")
            # Let the old tab start a photo read, but postpone the bytes until trainer B has signed in.
            page.evaluate("""async () => {
                const original=window.fetch;
                const bytes=await stageLoadPhoto('same-id');
                stageRemoteCache.delete('same-id');
                window.fetch=(url,init)=>String(url).startsWith('/photo?')
                  ? new Promise(resolve=>{window.finishLateRead=()=>resolve(new Response(bytes))})
                  : original(url,init);
                window.delayedPhoto=stageLoadPhoto('same-id');
            }""")
            # Hold an image write in the initial document until the same-browser account has changed.
            page.evaluate("""() => {
                window.photoCompleted=new Promise(resolve=>{
                    window.finishLatePhoto=()=>{
                        const bytes=new Blob(['test'],{type:'image/png'});
                        savePokemonPhoto('same-id',bytes).then(()=>resolve('written'),()=>resolve('blocked'));
                    };
                });
            }""")
            second=stage.new_page()
            as_trainer("B")
            second.goto(origin)
            expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
            assert second.evaluate("data.pokemon.every(p=>p.name!=='Pikachu') && readTrainerProfile().name!=='Ash Stage' && data.hunts.length===0 && stagePhotos.size===0 && RaidParties.list(localStorage,PARTIES_KEY).length===0")
            page.bring_to_front()
            page.evaluate("stageRecheck()")
            expect(page.get_by_text("This staging session ended.",exact=False)).to_be_visible()
            assert page.evaluate("finishLatePhoto();photoCompleted")=="blocked"
            assert page.evaluate("async () => {finishLateRead();return (await delayedPhoto)===undefined && stageRemoteCache.size===0;}")
            expect(photo).to_have_count(0)
            second.bring_to_front()
            second.evaluate("stageRecheck()")
            if width==320:
                second.evaluate("""() => {data.pokemon.push({id:'same-id',name:'Bulbasaur',cp:200});if(!save())throw Error('fixture B draft not saved');}""")
                second.get_by_role("button",name="Save test snapshot").click()
                expect(second.get_by_text("Test snapshot saved.",exact=True)).to_be_visible()
            second.reload()
            expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
            assert second.evaluate("data.pokemon.some(p=>p.name==='Bulbasaur') && stagePhotos.size===0")
            second.get_by_role("link",name="Sign out").click()
            expect(second.get_by_text("Signed out of the fixture.")).to_be_visible()
            # Browsing Back while offline cannot expose the previous document.
            stage.set_offline(True)
            try:
                second.go_back(wait_until="domcontentloaded",timeout=3000)
            except Exception:
                pass
            assert not second.get_by_text("Private staging · synthetic data only").is_visible()
            stage.set_offline(False)
            as_trainer("A")
            second.goto(origin)
            expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
            assert second.evaluate("data.pokemon.some(p=>p.name==='Pikachu') && data.pokemon.every(p=>p.name!=='Bulbasaur')")
            if width==1000:
                photo_hash="async () => {const image=await stageLoadPhoto('same-id');return [image.type,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await image.arrayBuffer())))];}"
                near_limit_photo=second.evaluate(photo_hash)
                revision=second.evaluate("stageRevision")
                second.get_by_role("button",name="Preview 42-photo sample").click()
                expect(second.get_by_text("This sample would exceed the staging size limit.",exact=False)).to_be_visible()
                expect(second.get_by_role("button",name="Add sample items")).to_have_count(0)
                second.reload()
                expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
                assert second.evaluate("stageRevision")==revision and second.evaluate(photo_hash)==near_limit_photo
                print("Over-budget sample rejected; original image bytes and revision survived reload.")
                as_trainer("B")
                second.goto(origin)
                expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
                second.evaluate("""async () => {
                    const small=document.createElement('canvas');small.width=8;small.height=8;
                    const context=small.getContext('2d');context.fillStyle='#47a';context.fillRect(0,0,8,8);
                    await savePokemonPhoto('same-id',await new Promise(resolve=>small.toBlob(resolve,'image/png')));
                }""")
                second.get_by_role("button",name="Save test snapshot").click()
                expect(second.get_by_text("Test snapshot saved.",exact=True)).to_be_visible()
                before_photo=second.evaluate(photo_hash)
                revision=second.evaluate("stageRevision")
                before=second.evaluate("""() => ({pokemon:data.pokemon.length,hunts:data.hunts.length,teams:RaidParties.list(localStorage,PARTIES_KEY).length,photos:stageRemoteIds.size})""")
                second.get_by_role("button",name="Preview sample backup").click()
                expect(second.get_by_text("Will add: 1 Pokémon, 1 photo(s), 1 hunt(s), 1 raid team(s).",exact=False)).to_be_visible()
                assert second.evaluate("stageRevision")==revision
                assert second.evaluate("data.pokemon.every(p=>p.id!=='staging-generated-eevee-v1')")
                second.get_by_role("button",name="Add sample items").click()
                expect(second.get_by_text("Sample added. Reload staging",exact=False)).to_be_visible()
                second.get_by_role("button",name="Reload staging").click()
                expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
                assert second.evaluate("stageRevision")==revision+1
                after=second.evaluate("""() => ({pokemon:data.pokemon.length,hunts:data.hunts.length,teams:RaidParties.list(localStorage,PARTIES_KEY).length,photos:stageRemoteIds.size})""")
                assert after=={k:v+1 for k,v in before.items()}
                assert second.evaluate(photo_hash)==before_photo
                assert second.evaluate("data.pokemon.some(p=>p.name==='Bulbasaur') && data.hunts.some(h=>h.id==='staging-generated-hunt-v1' && h.normal===8 && huntCompleted(h)) && RaidParties.list(localStorage,PARTIES_KEY).some(t=>t.lineupName==='Sample backup team' && t.members[0].id==='staging-generated-eevee-v1')")
                second.get_by_role("button",name="Pokémon",exact=True).click()
                fixture_photo=second.locator('img[data-saved-poke-photo="staging-generated-eevee-v1"]')
                expect(fixture_photo).to_be_visible()
                fixture_photo.evaluate("(image)=>image.decode()")
                second.set_viewport_size({"width":320,"height":820})
                second.get_by_role("button",name="Preview sample backup").click()
                expect(second.get_by_text("Nothing new to add:",exact=False)).to_be_visible()
                expect(second.get_by_role("button",name="Add sample items")).to_have_count(0)
                assert second.evaluate("stageRevision")==revision+1
                second.get_by_role("button",name="Close",exact=True).click()
                second.get_by_role("button",name="Preview 42-photo sample").click()
                expect(second.get_by_text("Will add: 42 Pokémon, 42 photo(s), 1 hunt(s), 1 raid team(s).",exact=False)).to_be_visible()
                with second.expect_request(lambda r: r.method=="PUT" and r.url==origin+"/state") as request:
                    second.get_by_role("button",name="Add sample items").click()
                import base64, hashlib
                posted=request.value.post_data_json
                fixture=[p for p in posted["snapshot"]["photos"] if p["id"].startswith("staging-scan-sample-")]
                assert len(fixture)==42
                assert sum(len(p["data"]) for p in fixture)>512*1024
                expected=[[p["id"],p["type"],hashlib.sha256(base64.b64decode(p["data"])).hexdigest()] for p in fixture]
                assert len({record[2] for record in expected})==42
                expect(second.get_by_text("Sample added. Reload staging",exact=False)).to_be_visible()
                second.get_by_role("button",name="Reload staging").click()
                expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
                assert second.evaluate("stageRemoteIds.size===44 && stageRemoteCache.size===0")
                observed=second.evaluate("""async ids=>Promise.all(ids.map(async id=>{
                    const photo=await stageLoadPhoto(id);
                    const digest=await crypto.subtle.digest('SHA-256',await photo.arrayBuffer());
                    return [id,photo.type,Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('')];
                }))""", [p[0] for p in expected])
                assert observed==expected

                assert second.evaluate(photo_hash)==before_photo
                assert second.evaluate("data.hunts.some(h=>h.id==='staging-scan-sample-hunt-v1' && huntCompleted(h)) && RaidParties.list(localStorage,PARTIES_KEY).some(t=>t.lineupName==='Sample batch team' && t.members.length===6 && t.members.every(m=>data.pokemon.some(p=>p.id===m.id)))")
                second.get_by_role("button",name="Pokémon",exact=True).click()
                appraisals=second.locator('img[data-saved-poke-photo^="staging-scan-sample-"]')
                expect(appraisals).to_have_count(42,timeout=12000)
                appraisals.evaluate_all("(images)=>Promise.all(images.map(image=>image.decode()))")
                second.get_by_role("button",name="Preview 42-photo sample").click()
                expect(second.get_by_text("Nothing new to add:",exact=False)).to_be_visible()
                assert second.evaluate("stageRevision")==revision+2
                second.get_by_role("button",name="Close",exact=True).click()
                second.evaluate("StagePhotoFixtures[0].type='image/jpeg'")
                second.get_by_role("button",name="Preview mixed photo sample").click()
                expect(second.get_by_text("This sample contains 1 unsupported or mismatched photo(s).",exact=False)).to_be_visible()
                expect(second.get_by_role("button",name="Add sample items")).to_have_count(0)
                assert second.evaluate("stageRevision")==revision+2
                second.get_by_role("button",name="Close",exact=True).click()
                second.evaluate("StagePhotoFixtures[0].type=''")
                second.get_by_role("button",name="Preview mixed photo sample").click()
                expect(second.get_by_text("Will add: 5 Pokémon, 5 photo(s), 0 hunt(s), 0 raid team(s).",exact=False)).to_be_visible()
                second.get_by_role("button",name="Add sample items").click()
                expect(second.get_by_text("Sample added. Reload staging",exact=False)).to_be_visible()
                second.get_by_role("button",name="Reload staging").click()
                expect(second.get_by_text("Private staging · synthetic data only")).to_be_visible()
                assert second.evaluate("stageRevision")==revision+3
                second.get_by_role("button",name="Pokémon",exact=True).click()
                for n in (1,2,3,5):
                    im=second.locator(f'img[data-saved-poke-photo="staging-format-sample-{n}"]')
                    expect(im).to_be_visible()
                    im.evaluate("(image)=>image.decode()")
                # Chromium may not decode HEIC; verify its retained original independent of display.
                exact_mixed="""async () => {
                    const response=await fetch('/state',{headers:{'x-stage-account':stageAccount}});
                    const {revision,snapshot}=await response.json();
                    return revision===stageRevision && StagePhotoFixtures.every((p,i)=>{
                        const actual=snapshot.photos.find(r=>r.id==='staging-format-sample-'+(i+1));
                        return actual?.type===p.type && actual?.data===p.data;
                    });
                }"""
                assert second.evaluate(exact_mixed)
                assert second.evaluate("""async () => {
                    const originals=await readBackupPhotos(StagePhotoFixtures.map((_,i)=>'staging-format-sample-'+(i+1)));
                    return originals.every((p,i)=>p?.type===StagePhotoFixtures[i].type);
                }""")
                second.get_by_role("button",name="Save test snapshot").click()
                expect(second.get_by_text("Test snapshot saved.",exact=True)).to_be_visible()
                assert second.evaluate(exact_mixed)
                print("Mixed-format sample: original bytes and MIME survived reload/save; mismatched type blocked before write.")
                print("Generated sample imports: 42 distinct photo hashes and MIME preserved after reload, decoded images, scoped hunt/team and no duplicate write passed.")
            assert not errors,errors
            print(f"{width}px: authenticated two-way isolation, profile, hunts, team, decoded image, stale image write and offline Back passed.")
            stage.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
