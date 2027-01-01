"""Real mobile browser test for scoped three-second automatic account saves.
Local synthetic paired-account fixture only; no production data or access.
"""
from datetime import datetime
from io import BytesIO
import json, re, os, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from PIL import Image
from playwright.sync_api import sync_playwright, expect
port = os.getenv("PC_AUTOSAVE_PORT", "8968")
origin = f"http://127.0.0.1:{port}"
server = subprocess.Popen(["node", "account-staging/browser-server.mjs"], env={
 **os.environ, "PC_BROWSER_FIXTURE_PORT": port, "PC_ACCOUNT_BETA_FIXTURE": "1", "PC_PAIRED_RELEASE_FIXTURE": "1"})
try:
 for _ in range(160):
  try: urlopen(origin + '/',timeout=.4)
  except HTTPError as err:
   assert err.code == 403
   break
  except OSError: time.sleep(.1)
 else: raise AssertionError("fixture not ready")
 with sync_playwright() as p:
  engine = getattr(p, os.getenv("PC_TEST_ENGINE","chromium"))
  browser = engine.launch(executable_path=os.getenv("PC_BROWSER_BINARY"))
  generated = BytesIO()
  Image.new("RGB", (96, 160), "#4b87d9").save(generated, format="PNG")
  photo = generated.getvalue()
  def device(identity):
   ctx=browser.new_context(viewport={"width":320,"height":800},is_mobile=True,has_touch=True,timezone_id="Australia/Brisbane")
   ctx.add_cookies([{"name":"fixture","value":identity,"url":origin}])
   ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith((origin+"/","blob:"+origin+"/")) else r.abort())
   page=ctx.new_page()
   page.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T10:00:00+10:00"))
   assert page.goto(origin+"/?collection=1").status==200
   page.locator("html[data-stage-open]").wait_for(state="attached")
   page.get_by_role("button",name="Pokémon",exact=True).tap()
   return ctx,page
  def state(ctx):
   # /state deliberately refuses chunked-original-photo snapshots (409).
   # Inspect the existing authenticated app boot summary instead; photo
   # bytes are separately verified through their revision-bound endpoint.
   response=ctx.request.get(origin+"/?collection=1")
   assert response.status==200
   match=re.search(r'<script id="stage-boot" type="application/json">(.*?)</script>',response.text(),re.S)
   assert match is not None
   boot=json.loads(match.group(1))
   return {"revision":boot["revision"],"snapshot":boot["snapshot"]}
  def add(page,name,with_photo=False):
   page.get_by_role("button",name="+ Add Pokémon",exact=True).tap()
   modal=page.locator("#modal")
   modal.locator('[name="name"]').fill(name)
   if with_photo:
    modal.locator('[name="stageAppraisal"]').set_input_files({"name":"synthetic.png","mimeType":"image/png","buffer":photo})
   modal.get_by_role("button",name="Save",exact=True).tap()
   if with_photo: page.wait_for_function("()=>stagePhotos.size===1 && !stageReadingPhoto")
  def saved(page,revision):
   page.wait_for_function("(rev)=>stageRevision===rev && stageDraft===stageSaved && !stageSaving",arg=revision,timeout=20000)
   expect(page.locator("#myPokemonSyncStatus")).to_contain_text("Saved to account")
  for identity,other_identity in (("A","B"),("B","A")):
   ctx,page=device(identity)
   other_ctx,other=device(other_identity)
   old=state(ctx); other_old=state(other_ctx); initial=old['revision']
   assert old['snapshot']['collection'] is None or len(old['snapshot']['collection']['pokemon'])==0
   writes=[]
   page.on("request",lambda request:writes.append(request.url) if request.method=="PUT" and request.url==origin+"/metadata" or request.method=="POST" and "/photo-save/" in request.url else None)
   add(page,"Eevee")
   expect(page.locator('#stage-panel')).to_be_hidden()
   expect(page.locator('#stage-sync-status')).to_contain_text('Saving automatically')
   assert page.evaluate("stageDraft!==stageSaved && stageAutoTimer!==null")
   assert state(ctx)['revision']==initial, "did not save immediately"
   expect(page.locator("#myPokemonSyncStatus")).to_contain_text("Automatic save pending")
   saved(page,initial+1)
   expect(page.locator('#stage-panel')).to_be_hidden()
   assert len(writes)==1
   assert state(other_ctx)==other_old
   peer_ctx,peer=device(identity)
   assert peer.evaluate("data.pokemon.map(p=>p.name)")==["Eevee"]
   peer_ctx.close()
   page.locator('[data-tile-id]').first.tap()
   page.locator("#detailEdit").tap()
   page.locator('#detail-cp').fill("502")
   page.locator("#detailSave").tap()
   page.locator("#detailClose").tap()
   assert state(ctx)['revision']==initial+1
   saved(page,initial+2)
   assert state(ctx)['snapshot']['collection']['pokemon'][0]['cp'] in ("502",502)
   assert len(writes)==2
   add(page,"Chansey",True)
   assert state(ctx)['revision']==initial+2
   saved(page,initial+3)
   result=state(ctx)
   assert [x['name'] for x in result['snapshot']['collection']['pokemon']]==["Eevee","Chansey"]
   assert len(result['snapshot']['photos'])==1
   # The photo bytes and their new record are committed together.
   photo_id=result['snapshot']['collection']['pokemon'][1]['id']
   account=ctx.request.get(origin+"/session").json()["account"]
   response=ctx.request.get(origin+"/photo",params={"id":photo_id,"revision":initial+3},headers={"x-stage-account":account})
   assert response.status==200 and response.body()==photo
   assert state(other_ctx)==other_old
   # Going offline before debounce must not discard the draft or send a
   # write. Reconnect and verify the same identity before sending.
   observer_ctx,observer=device(identity)
   page.bring_to_front();page.locator("html[data-stage-open]").wait_for(state="attached")
   add(page,"Pikachu")
   baseline=state(observer_ctx);n=len(writes)
   ctx.set_offline(True)
   page.locator("html[data-stage-open]").wait_for(state="detached")
   page.wait_for_timeout(3500)
   assert state(observer_ctx)==baseline and len(writes)==n
   ctx.set_offline(False)
   page.locator("html[data-stage-open]").wait_for(state="attached")
   saved(page,initial+4)
   assert [x['name'] for x in state(observer_ctx)['snapshot']['collection']['pokemon']]==["Eevee","Chansey","Pikachu"]
   observer_ctx.close()
   # A second device advances the revision behind the original tab. The
   # original tab's auto-save must stop after the stale rejection, retain
   # its local edit and leave the newer server snapshot untouched.
   remote_ctx,remote=device(identity)
   add(remote,"Bulbasaur");saved(remote,initial+5)
   remote_saved=state(remote_ctx)
   page.bring_to_front();page.locator("html[data-stage-open]").wait_for(state="attached")
   n=len(writes);add(page,"Squirtle")
   page.wait_for_function("()=>stageNewerSave && stageAutoFailed && !stageSaving",timeout=15000)
   expect(page.locator("#myPokemonSyncStatus")).to_contain_text("A newer account save exists")
   expect(page.locator('#stage-panel')).to_be_hidden()
   expect(page.locator('#stage-sync-status')).to_contain_text('Newer account save')
   assert page.evaluate("data.pokemon.some(p=>p.name==='Squirtle')")
   assert state(remote_ctx)==remote_saved
   page.wait_for_timeout(3500);assert len(writes)==n+1, "stale auto-save must not retry"
   assert state(other_ctx)==other_old
   remote_ctx.close()
   # Avoid triggering unload confirmation for the deliberately unsaved draft.
   page.evaluate("stageForget()")
   ctx.close(); other_ctx.close()
  browser.close()
 print("PASS: both mobile accounts auto-save additions, edits, exact original photo bytes; cross-device visibility, offline retry, stale-write protection and independent account state verified.")
finally:
 server.terminate();server.wait(timeout=10)
