import os,time
from pathlib import Path
from subprocess import Popen
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
app='http://127.0.0.1:8695'
idp='http://127.0.0.1:8696'
gateway='http://127.0.0.1:8697'
server=Popen(['node',str(Path(__file__).with_name('browser-server.mjs')),os.environ['FIXTURE_APP_ROOT']])
try:
 for _ in range(60):
  try:
   with urlopen(app,timeout=.5) as r:
    if r.status==200:break
  except OSError:time.sleep(.05)
 else:raise RuntimeError('Loopback did not start')
 with sync_playwright() as p:
  opts={'args':['--no-sandbox']} if os.environ.get('FIXTURE_CHROME') else {}
  if opts:opts['executable_path']=os.environ['FIXTURE_CHROME']
  browser=p.chromium.launch(**opts)
  def setup(name):
   ctx=browser.new_context(viewport={'width':390,'height':800},is_mobile=True,has_touch=True,service_workers='block')
   seen=[]
   def route(r):
    q=r.request
    if any(q.url.startswith(o+'/') for o in [app,idp,gateway]):
     if q.url.startswith(gateway+'/'):
      seen.append({k:v for k,v in q.headers.items() if k in ['cookie','origin']})
     r.continue_()
    else:r.abort()
   ctx.route('**/*',route)
   tab=ctx.new_page();tab.goto(app)
   tab.evaluate("""name=>localStorage.setItem('pokecommand:data:v1',JSON.stringify({version:1,trainer:'Sample trainer',pokemon:[{id:'sample',name,nickname:'Preserve me'}],hunts:[],community:[]}))""",name)
   tab.reload()
   return ctx,tab,seen
  def begin(tab,trainer):
   tab.get_by_role('button',name='Sign in to test Friends').click()
   expect(tab.get_by_role('heading',name='Fictional sign-in')).to_be_visible()
   tab.get_by_role('link',name='Fictional Trainer '+trainer).click()
  def verify(tab,local,expected,absent):
   expect(tab.locator('#round-status')).to_have_text('Connected to test Friends')
   expect(tab).to_have_url(app+'/pokecommand/')
   tab.get_by_role('button',name='List test Friends').click()
   expect(tab.get_by_text(expected,exact=True)).to_be_visible()
   expect(tab.get_by_text(absent,exact=True)).to_have_count(0)
   tab.get_by_role('button',name='Pokémon',exact=True).click()
   expect(tab.get_by_role('heading',name=local+' · Preserve me')).to_be_visible()
   assert tab.evaluate('sessionStorage.getItem("pc-test-pending")') is None
  a,ta,seenA=setup('Eevee');b,tb,seenB=setup('Pikachu')
  begin(ta,'A');verify(ta,'Eevee','Pidgey Friend','Bulbasaur Friend')
  begin(tb,'B');verify(tb,'Pikachu','Bulbasaur Friend','Pidgey Friend')
  assert len(a.pages)==len(b.pages)==1
  assert seenA and seenB
  assert all('cookie' not in q for q in seenA+seenB)
  # Explicitly drive the restored-page event as well as a hard reload; browsers
  # may disable actual back-forward cache under automation.
  tb.evaluate("dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))")
  expect(tb.get_by_role('button',name='List test Friends')).to_be_hidden()
  expect(tb.get_by_text('Bulbasaur Friend',exact=True)).to_have_count(0)
  begin(tb,'B');verify(tb,'Pikachu','Bulbasaur Friend','Pidgey Friend')
  ta.reload()
  expect(ta.locator('#round-status')).to_have_text('Not connected')
  expect(ta.get_by_role('button',name='List test Friends')).to_be_hidden()
  ta.get_by_role('button',name='Pokémon',exact=True).click()
  expect(ta.get_by_role('heading',name='Eevee · Preserve me')).to_be_visible()
  tb.get_by_role('button',name='Sign out of test Friends').click()
  expect(tb.locator('#round-status')).to_have_text('Not connected')
  expect(tb.get_by_text('Bulbasaur Friend',exact=True)).to_have_count(0)
  a.route(gateway+'/v1/redeem',lambda r:r.abort())
  begin(ta,'A')
  expect(ta.locator('#round-status')).to_have_text('Could not verify sign-in. Start again when online.')
  expect(ta.get_by_role('button',name='List test Friends')).to_be_hidden()
  ta.get_by_role('button',name='Pokémon',exact=True).click()
  expect(ta.get_by_role('heading',name='Eevee · Preserve me')).to_be_visible()
  a.unroute(gateway+'/v1/redeem')
  begin(ta,'A');verify(ta,'Eevee','Pidgey Friend','Bulbasaur Friend')
  print('PASS: cross-origin fictional verified exchange shows isolated inline Friends; reload, sign-out and offline exchange retain local collection')
  a.close();b.close();browser.close()
finally:
 server.terminate();server.wait(timeout=10)
