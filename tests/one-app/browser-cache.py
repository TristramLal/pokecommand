"""Run against the exact public Pages checkout with its service worker enabled."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        # Playwright's string preflight uses eval. Allow it only in this loopback
        # test harness while still blocking third-party requests.
        self.send_header("Content-Security-Policy", "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; worker-src 'self'")
        return super().end_headers()
    def do_GET(self):
        if urlparse(self.path).query == "rehearsal=server-error":
            self.send_error(503)
            return
        if urlparse(self.path).path == "/fixture/friends":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"value":"fictional private output"}')
            return
        super().do_GET()
    def log_message(self,*args):
        pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:'+str(server.server_port)
try:
 with sync_playwright() as p:
    browser=p.chromium.launch()
    ctx=browser.new_context(viewport={'width':390,'height':800},is_mobile=True,has_touch=True)
    app=ctx.new_page()
    app.goto(base)
    app.wait_for_function('!!navigator.serviceWorker.controller', timeout=15000)
    app.evaluate("""async()=> {
      localStorage.setItem('pokecommand:data:v1',JSON.stringify({version:1,trainer:'Fixture trainer',pokemon:[{id:'cache-eevee',name:'Eevee',nickname:'Offline fixture'}],hunts:[],community:[]}));
      const photo=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jHf0AAAAASUVORK5CYII='),c=>c.charCodeAt(0));
      const db=await photoDatabase();
      await new Promise((ok,no)=>{const tx=db.transaction('photos','readwrite');tx.oncomplete=ok;tx.onerror=no;tx.objectStore('photos').put(new Blob([photo],{type:'image/png'}),'cache-eevee');});db.close();
    }""")
    app.reload()
    snapshot="""async()=> {
      const db=await photoDatabase();
      const photo=await new Promise((ok,no)=>{const r=db.transaction('photos').objectStore('photos').get('cache-eevee');r.onsuccess=()=>ok(r.result);r.onerror=no;});
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await photo.arrayBuffer())));
      db.close();return [localStorage.getItem('pokecommand:data:v1'),digest];
    }"""
    initial=app.evaluate(snapshot)
    def local():
       app.get_by_role('button',name='Pokémon',exact=True).click()
       expect(app.get_by_role('heading',name='Eevee · Offline fixture')).to_be_visible()
       assert app.evaluate(snapshot)==initial
    local()
    assert app.evaluate("fetch('/fixture/friends').then(r=>r.json()).then(x=>x.value)")=='fictional private output'
    response=app.goto(base+'/?rehearsal=server-error')
    assert response and response.status==200 and response.from_service_worker
    local()
    ctx.set_offline(True)
    response=app.goto(base+'/?rehearsal=offline-return')
    assert response and response.status==200 and response.from_service_worker
    local()
    assert app.evaluate("fetch('/fixture/friends').then(()=>false,()=>true)")
    assert not app.evaluate("""async()=> (await Promise.all((await caches.keys()).map(async n=>(await (await caches.open(n)).keys()).map(r=>r.url)))).flat().some(u=>['fixture/friends','account-return','rehearsal='].some(h=>u.includes(h)))""")
    ctx.set_offline(False)
    app.goto(base)
    local()
    print('PASS: installed service worker retained sample and original photo after 503/offline navigation and never cached private sample output')
    ctx.close();browser.close()
finally:
 server.shutdown()
