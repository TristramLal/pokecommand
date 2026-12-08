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
            if width==320:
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
            assert page.evaluate("stagePhotos.get('same-id').type==='image/jpeg' && stagePhotos.get('same-id').size<393216")
            assert page.evaluate("window.localStorage.length===0 && window.sessionStorage.length===0")
            assert not page.evaluate("navigator.serviceWorker.controller!==null")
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
            assert not errors,errors
            print(f"{width}px: authenticated two-way isolation, profile, hunts, team, decoded image, stale image write and offline Back passed.")
            stage.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
