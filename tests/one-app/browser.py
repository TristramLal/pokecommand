"""Mobile loopback proof: the real public app keeps its existing local data through mock sign-in."""
from subprocess import Popen
from urllib.request import urlopen
import time
from playwright.sync_api import sync_playwright,expect

LIVE='http://127.0.0.1:8692'
IDENTITY='http://127.0.0.1:8693'
server=Popen(['node','tests/one-app/server.mjs'])
try:
 for _ in range(70):
    try:
       with urlopen(LIVE,timeout=.5) as response:
          if response.status==200: break
    except OSError: time.sleep(.07)
 else: raise AssertionError('Local app did not start')
 with sync_playwright() as p:
    browser=p.chromium.launch()
    ctx=browser.new_context(viewport={'width':320,'height':700},is_mobile=True,has_touch=True,service_workers='block')
    seen=[]
    def limit(route):
       req=route.request
       if req.url.startswith((LIVE+'/',IDENTITY+'/')):
          seen.append((req.method,req.url))
          route.continue_()
       else: route.abort()
    ctx.route('**/*',limit)
    app=ctx.new_page()
    app.goto(LIVE)
    app.evaluate("""async()=> {
      localStorage.setItem('pokecommand:data:v1',JSON.stringify({version:1,trainer:'Trainer fixture',pokemon:[{id:'local-eevee',name:'Eevee',nickname:'Device-only fixture'}],hunts:[{id:'local-hunt',name:'Fixture hunt',normal:1,shiny:0,history:[]}],community:[]}));
      localStorage.setItem('pokecommand:trainer-profile:v1',JSON.stringify({name:'Trainer fixture',level:41}));
      const photo='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jHf0AAAAASUVORK5CYII=';
      const db=await photoDatabase();
      await new Promise((done,fail)=>{const t=db.transaction('photos','readwrite');t.oncomplete=done;t.onerror=fail;t.objectStore('photos').put(new Blob([Uint8Array.from(atob(photo),c=>c.charCodeAt(0))],{type:'image/png'}),'local-eevee');});db.close();
    }""")
    app.reload()
    app.get_by_role('button',name='Pokémon',exact=True).click()
    expect(app.get_by_role('heading',name='Eevee · Device-only fixture')).to_be_visible()
    snapshot="""async()=> {
      const db=await photoDatabase();
      const photo=await new Promise((ok,fail)=>{const r=db.transaction('photos').objectStore('photos').get('local-eevee');r.onsuccess=()=>ok(r.result);r.onerror=fail;});
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await photo.arrayBuffer())));
      db.close();
      return [localStorage.getItem('pokecommand:data:v1'),localStorage.getItem('pokecommand:trainer-profile:v1'),hash];
    }"""
    before=app.evaluate(snapshot)
    def enter(answer):
       app.get_by_role('button',name='Sign in (test)',exact=True).click()
       expect(app.get_by_role('heading',name='Fixture sign-in (no real login)')).to_be_visible()
       assert app.url.startswith(IDENTITY)
       app.get_by_role('link',name=answer,exact=True).click()
       expect(app.get_by_role('heading',name='PokéCommand',exact=True)).to_be_visible()
       want_invited=answer!='Cancel'
       want_status='Signed in for Friends. This device’s collection stays open.' if want_invited else 'Using this device’s collection.'
       expect(app.locator('#fixture-status')).to_have_text(want_status)
       expect(app).to_have_url(LIVE+'/')
       assert len(ctx.pages)==1
       assert app.evaluate(snapshot)==before
    enter('Cancel')
    expect(app.get_by_role('button',name='Friends (test)',exact=True)).to_be_hidden()
    enter('Continue as invited test trainer')
    app.get_by_role('button',name='Friends (test)',exact=True).click()
    expect(app.get_by_role('heading',name='Friends test',exact=True)).to_be_visible()
    app.get_by_role('button',name='Pokémon',exact=True).click()
    expect(app.get_by_role('heading',name='Eevee · Device-only fixture')).to_be_visible()
    app.get_by_role('button',name='Sign out (test)',exact=True).click()
    expect(app.get_by_role('button',name='Friends (test)',exact=True)).to_be_hidden()
    assert app.evaluate(snapshot)==before
    app.goto(LIVE+'/?case=invalid-return#fixture_state=bad&fixture_result=invited')
    expect(app.locator('#fixture-status')).to_have_text('Using this device’s collection.')
    expect(app).to_have_url(LIVE+'/?case=invalid-return')
    expect(app.get_by_role('button',name='Friends (test)',exact=True)).to_be_hidden()
    assert app.evaluate(snapshot)==before and app.evaluate('location.hash')==''
    assert all(method=='GET' for method,url in seen)
    ctx.close();browser.close()
 print('PASS: no extra tab, no upload, local collection and original photo unchanged across fixture sign-in and sign-out')
finally:
 server.terminate();server.wait(timeout=10)
