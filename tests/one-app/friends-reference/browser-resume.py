"""Synthetic UX proof only: separate browser sites, explicit same-tab resume.
No provider exchange, live data or browser credentials. A server-side fixture
returns a short-lived opaque value representing a different test account."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json, secrets, threading, time, os, mimetypes
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT=Path(os.environ['POKECOMMAND_CHECKOUT']).resolve()
APP='http://127.0.0.1:8781'
BROKER='http://localhost:8782'
sessions={}
tickets={}
lock=threading.Lock()
APP_HTML='''<section aria-label="Friends test controls">
<button id="fixture-begin">Connect Friends</button><button id="fixture-resume">Resume Friends</button>
<form method="post" action="__BROKER__/disconnect"><button id="fixture-logout">Disconnect</button></form><p id="fixture-status">Not connected</p>
</section><script type="module">
const broker='__BROKER__', stateKey='pc-resume-state';
const status=document.querySelector('#fixture-status');
const challenge=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)), b=>b.toString(16).padStart(2,'0')).join('');
const hash=async(v)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
let attempt=0;
async function start(path){
 const current=++attempt;
 const controller=new AbortController();
 const limit=setTimeout(()=>controller.abort(),1800);
 try{
  if(!navigator.onLine)throw Error('Offline');
  const check=await fetch(broker+'/health',{credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
  if(check.status!==204)throw Error('Unavailable');
  if(current!==attempt||document.visibilityState==='hidden')return;
  const state=challenge(),verifier=challenge(),proof=await hash(verifier);
  if(current!==attempt||document.visibilityState==='hidden')return;
  sessionStorage.setItem(stateKey,JSON.stringify({state,verifier,expires:Date.now()+90000}));
  location.assign(broker+'/'+path+'?state='+state+'&challenge='+proof);
 }catch{
  if(current===attempt)status.textContent='Friends unavailable offline';
 }finally{clearTimeout(limit);}
}
document.querySelector('#fixture-begin').onclick=()=>start('connect');
document.querySelector('#fixture-resume').onclick=()=>start('resume');
const prefix='#pc-friends:';
let generation=0;
function clearRecovery(){++generation;sessionStorage.removeItem(stateKey);status.textContent='Not connected';}
if(location.hash.startsWith(prefix)){
 const requestGeneration=++generation;
 const params=new URLSearchParams(location.hash.slice(prefix.length));history.replaceState(history.state,'',location.pathname+location.search);
 const saved=JSON.parse(sessionStorage.getItem(stateKey)||'null');sessionStorage.removeItem(stateKey);
 if(params.get('outcome')==='expired')status.textContent='Sign in again to connect Friends';
 else if(saved&&Date.now()<saved.expires&&params.get('state')===saved.state&&params.get('ticket')){
  fetch(broker+'/redeem',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',cache:'no-store',
    body:JSON.stringify({ticket:params.get('ticket'),verifier:saved.verifier})})
  .then(r=>r.ok?r.json():Promise.reject()).then(r=>{if(requestGeneration===generation)status.textContent=r.friend;}).catch(()=>{if(requestGeneration===generation)status.textContent='Could not reconnect. Try Resume Friends again.';});
 }else status.textContent='Sign-in attempt ended. Try again.';
}else sessionStorage.removeItem(stateKey);
addEventListener('pagehide',()=>{++attempt;++generation;status.textContent='Not connected';});
addEventListener('pageshow',event=>{if(event.persisted)clearRecovery();});
</script>'''.replace('__BROKER__',BROKER)
class Common(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def send(self,status,body='',**headers):
  self.send_response(status)
  self.send_header('Cache-Control','no-store')
  self.send_header('Referrer-Policy','strict-origin' if isinstance(self,App) else 'no-referrer')
  for k,v in headers.items():self.send_header(k.replace('_','-'),v)
  self.end_headers()
  self.wfile.write(body.encode())
class App(Common):
 def do_GET(self):
  u=urlparse(self.path)
  if not u.path.startswith('/pokecommand/'):return self.send(404)
  file=(ROOT/(u.path.removeprefix('/pokecommand/') or 'index.html')).resolve()
  if file.parent!=ROOT or not file.is_file():return self.send(404)
  if file.name=='index.html':
   base=file.read_text()
   assert '<main id="view"></main>' in base
   return self.send(200,base.replace('<main id="view"></main>',APP_HTML+'<main id="view"></main>',1),Content_Type='text/html; charset=utf-8')
  data=file.read_bytes()
  self.send_response(200)
  self.send_header('Content-Type',mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
  self.end_headers()
  self.wfile.write(data)

class Broker(Common):
 def get_session(self):
  pairs={s.partition('=')[0].strip():s.partition('=')[2] for s in self.headers.get('Cookie','').split(';')}
  return pairs.get('pc-fixture')
 def do_OPTIONS(self):
  if self.path!='/redeem' or self.headers.get('Origin')!=APP:return self.send(403)
  self.send(204,Access_Control_Allow_Origin=APP,Access_Control_Allow_Methods='POST',Access_Control_Allow_Headers='Content-Type')
 def do_POST(self):
  if self.headers.get('Origin')!=APP:return self.send(403)
  if self.path=='/disconnect':
   with lock:sessions.pop(self.get_session(),None)
   return self.send(303,Location=APP+'/pokecommand/',Set_Cookie='pc-fixture=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
  if self.path!='/redeem' or self.headers.get('Cookie') or self.headers.get('Sec-Fetch-Site')!='cross-site':return self.send(403)
  import hashlib
  size=int(self.headers.get('Content-Length','0'))
  if not 0<size<=2048:return self.send(400)
  data=json.loads(self.rfile.read(size))
  with lock:
   ticket=tickets.get(data.get('ticket'))
   live=sessions.get(ticket['session']) if ticket else None
   if not ticket or ticket['expires']<=time.monotonic() or not live or live[1]<=time.monotonic() or hashlib.sha256(data['verifier'].encode()).hexdigest()!=ticket['challenge']:
    return self.send(401,Access_Control_Allow_Origin=APP)
   del tickets[data['ticket']]
  self.send(200,json.dumps({'friend':live[0]}),Access_Control_Allow_Origin=APP,Content_Type='application/json')
 def do_GET(self):
  import re
  u=urlparse(self.path); q=parse_qs(u.query)
  if u.path=='/disconnect':return self.send(405)
  if u.path=='/health':
   if self.headers.get('Origin')!=APP or self.headers.get('Cookie'):return self.send(403)
   return self.send(204,Access_Control_Allow_Origin=APP,Vary='Origin')
  state=q.get('state',[''])[0]; challenge=q.get('challenge',[''])[0]
  if not re.fullmatch('[a-f0-9]{48}',state) or not re.fullmatch('[a-f0-9]{64}',challenge):return self.send(400)
  if u.path=='/connect':
   return self.send(200,'<h1>Fictional sign-in</h1><a href="/select?state='+state+'&challenge='+challenge+'&trainer=A">Fictional Trainer A</a><a href="/select?state='+state+'&challenge='+challenge+'&trainer=B">Fictional Trainer B</a>',Content_Type='text/html')
  cookie={}
  with lock:
   session=self.get_session()
   if u.path=='/select' and q.get('trainer') in (['A'],['B']):
    sessions.pop(session,None)
    session=secrets.token_hex(24)
    sessions[session]=(q['trainer'][0]+' sample Friend',time.monotonic()+180)
    cookie['Set_Cookie']='pc-fixture='+session+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=180'
   elif u.path!='/resume':
    return self.send(404)
   active=sessions.get(session)
   if not active or active[1]<=time.monotonic():return self.send(303,Location=APP+'/pokecommand/#pc-friends:outcome=expired')
   ticket=secrets.token_hex(24)
   tickets[ticket]={'session':session,'challenge':challenge,'expires':time.monotonic()+30}
  self.send(303,Location=APP+'/pokecommand/#pc-friends:state='+state+'&ticket='+ticket,**cookie)
servers=[ThreadingHTTPServer(('127.0.0.1',8781),App),ThreadingHTTPServer(('127.0.0.1',8782),Broker)]
for server in servers:threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with sync_playwright() as p:
  options={'executable_path':os.environ['FIXTURE_CHROME']} if os.environ.get('FIXTURE_CHROME') else {}
  browser=p.chromium.launch(**options,args=['--no-sandbox','--test-third-party-cookie-phaseout'])
  fixtures={}
  read="""async()=>{const db=await photoDatabase();const photo=await new Promise((ok,no)=>{const r=db.transaction('photos').objectStore('photos').get('reconnect-sample');r.onsuccess=()=>ok(r.result);r.onerror=no;});db.close();return [localStorage.getItem('pokecommand:data:v1'), [...new Uint8Array(await crypto.subtle.digest('SHA-256',await photo.arrayBuffer()))]];}"""
  def context(local):
   ctx=browser.new_context(viewport={'width':390,'height':800},is_mobile=True,has_touch=True)
   ctx.route('**/*',lambda route: route.continue_() if any(route.request.url.startswith(origin+'/') for origin in [APP,BROKER]) else route.abort())
   tab=ctx.new_page()
   tab.goto(APP+'/pokecommand/')
   tab.wait_for_function('!!navigator.serviceWorker.controller',timeout=15000)
   tab.evaluate("""async name=>{localStorage.setItem('pokecommand:data:v1',JSON.stringify({version:1,trainer:'Fixture trainer',pokemon:[{id:'reconnect-sample',name,nickname:'Offline fixture'}],hunts:[],community:[]}));const photo=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jHf0AAAAASUVORK5CYII='),c=>c.charCodeAt(0));await savePokemonPhoto('reconnect-sample',new Blob([photo],{type:'image/png'}));}""",local)
   fixtures[local]=tab.evaluate(read)
   tab.reload()
   return ctx,tab
  def check(tab,local,friend):
   expect(tab.locator('#fixture-status')).to_have_text(friend)
   expect(tab).to_have_url(APP+'/pokecommand/')
   tab.get_by_role('button',name='Pokémon',exact=True).click()
   expect(tab.get_by_role('heading',name=local+' · Offline fixture')).to_be_visible()
   assert tab.evaluate(read)==fixtures[local]
   assert not tab.evaluate("sessionStorage.getItem('pc-resume-state')")
   assert not tab.evaluate("""async()=> (await Promise.all((await caches.keys()).map(async n=>(await (await caches.open(n)).keys()).map(r=>r.url)))).flat().some(u=>u.includes('redeem') || u.includes('ticket') || u.includes('8782'))""")
  ctx,tab=context('Eevee')
  ctxb,tb=context('Pikachu')
  for pg,name,local in [(tab,'A','Eevee'),(tb,'B','Pikachu')]:
   pg.get_by_role('button',name='Connect Friends').click()
   expect(pg.get_by_role('heading',name='Fictional sign-in')).to_be_visible()
   pg.get_by_role('link',name='Fictional Trainer '+name).click()
   check(pg,local,name+' sample Friend')
   pg.reload()
   check(pg,local,'Not connected')
   pg.get_by_role('button',name='Resume Friends').click()
   check(pg,local,name+' sample Friend')
  assert len(ctx.pages)==len(ctxb.pages)==1
  ctx.set_offline(True)
  response=tab.reload()
  assert response and response.from_service_worker
  check(tab,'Eevee','Not connected')
  # Deliberately make the advisory flag stale to reproduce the CI race.
  tab.evaluate("Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true})")
  tab.get_by_role('button',name='Resume Friends').click()
  check(tab,'Eevee','Friends unavailable offline')
  ctx.set_offline(False)
  # A reachable app does not prove the separate session broker is reachable.
  # The browser still reports online; a failed preflight must not leave the app.
  tab.reload()
  expect(tab.locator('#fixture-status')).to_have_text('Not connected')
  assert tab.evaluate('navigator.onLine')
  ctx.route(BROKER+'/health',lambda route:route.abort())
  tab.get_by_role('button',name='Resume Friends').click()
  check(tab,'Eevee','Friends unavailable offline')
  ctx.unroute(BROKER+'/health')
  # A 204 response is a network signal only. It must not render any Friends.
  tab.reload()
  expect(tab.locator('#fixture-status')).to_have_text('Not connected')
  assert tab.evaluate(f"fetch('{BROKER}/health',{{credentials:'omit'}}).then(r=>r.status)")==204
  check(tab,'Eevee','Not connected')
  tab.get_by_role('button',name='Disconnect').click()
  check(tab,'Eevee','Not connected')
  tab.get_by_role('button',name='Resume Friends').click()
  check(tab,'Eevee','Sign in again to connect Friends')
  tb.get_by_role('button',name='Resume Friends').click()
  check(tb,'Pikachu','B sample Friend')
  # Expire just A at the broker without touching B or using real time.
  def active_session(page_context):
   return next(c['value'] for c in page_context.cookies() if c['name']=='pc-fixture')
  tab.get_by_role('button',name='Connect Friends').click()
  tab.get_by_role('link',name='Fictional Trainer A').click()
  check(tab,'Eevee','A sample Friend')
  with lock:
   v=active_session(ctx)
   sessions[v]=('A sample Friend',time.monotonic()-1)
  tab.get_by_role('button',name='Resume Friends').click()
  check(tab,'Eevee','Sign in again to connect Friends')
  tab.get_by_role('button',name='Connect Friends').click()
  expect(tab.get_by_role('heading',name='Fictional sign-in')).to_be_visible()
  tab.go_back()
  check(tab,'Eevee','Not connected')
  ctx.route(BROKER+'/redeem',lambda route:route.abort())
  tab.get_by_role('button',name='Connect Friends').click()
  tab.get_by_role('link',name='Fictional Trainer A').click()
  check(tab,'Eevee','Could not reconnect. Try Resume Friends again.')
  ctx.unroute(BROKER+'/redeem')
  tab.get_by_role('button',name='Resume Friends').click()
  check(tab,'Eevee','A sample Friend')
  tab.goto(APP+'/pokecommand/#ordinary-app-link')
  expect(tab).to_have_url(APP+'/pokecommand/#ordinary-app-link')
  assert tab.evaluate(read)==fixtures['Eevee']
  print('PASS: expired broker session, cancelled navigation, interrupted exchange and retry; app hashes and collection preserved')
  print('PASS: real PokéCommand shell and service worker; cross-site same-tab resume; two samples isolated; offline boot; exact collection and photo bytes; no private cache')
finally:
 for server in servers:server.shutdown()
