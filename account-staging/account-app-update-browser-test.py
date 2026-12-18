"""Exercise Settings on the local owner-only fixture, with no real accounts or network."""
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
import os,time,subprocess
base='http://127.0.0.1:8794'
server=subprocess.Popen(['node',str(Path(__file__).with_name('browser-server.mjs'))],
 env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1'})
try:
 for _ in range(60):
  try:
   with urlopen(base+'/account-app-build'):raise AssertionError('anonymous build request admitted')
  except HTTPError as error:
   assert error.code==403
   break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('fixture server did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
  with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True) as ctx:
   ctx.add_cookies([{'name':'fixture','value':'A','url':base}])
   ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
   page=ctx.new_page()
   opened=page.goto(base+'/?collection=1')
   assert opened.status==200
   touch=page.locator('link[rel=apple-touch-icon]')
   original='https://raw.githubusercontent.com/TristramLal/pokecommand/b143429a2b4419ce26977ec422f525e1b31a0619/'
   assert touch.count()==1 and touch.get_attribute('sizes')=='180x180'
   assert touch.get_attribute('href')==original+'icon-180.png'
   assert 'https://raw.githubusercontent.com' in opened.headers['content-security-policy']
   manifest=ctx.request.get(base+'/account.webmanifest').json()
   assert manifest['id']=='/signed-in-pokecommand' and manifest['start_url']=='/?collection=1'
   assert [(i['src'],i['sizes']) for i in manifest['icons']]==[
    (original+'icon-192.png','192x192'),(original+'icon-512.png','512x512')]
   anonymous=browser.new_context()
   assert anonymous.request.get(base+'/account.webmanifest').status==403
   anonymous.close()
   marked=page.locator('meta[name=pc-account-build-id]').get_attribute('content')
   endpoint=ctx.request.get(base+'/account-app-build')
   assert endpoint.json()=={'build':marked} and endpoint.headers['cache-control']=='private, no-store'
   seen=[]
   page.on('request',lambda r:seen.append(r.method))
   page.get_by_role('button',name='Settings',exact=False).click()
   section=page.get_by_role('region',name='App updates',exact=True)
   running=section.locator('#pc-running-account-build')
   expect(running).to_have_text('Account build '+marked[:8])
   command=section.get_by_role('button',name='Check for app updates',exact=True)
   apply=section.get_by_role('button',name='Update app',exact=True)
   command.click()
   expect(section.get_by_role('status')).to_have_text('PokéCommand is up to date.')
   expect(apply).to_be_hidden()
   page.route(base+'/account-app-build',lambda r:r.fulfill(json={'build':'d'*32}))
   command.click()
   expect(apply).to_be_visible()
   expect(section.get_by_role('status')).to_have_text('An app update is available.')
   expect(running).to_have_text('Account build '+marked[:8])
   # Exercise the offline recheck without firing the account lock event.
   page.evaluate("Object.defineProperty(navigator,'onLine',{value:false,configurable:true})")
   command.click()
   expect(section.get_by_role('status')).to_have_text('You’re offline. Reconnect to check for app updates.')
   expect(apply).to_be_hidden()
   expect(running).to_have_text('Account build '+marked[:8])
   page.evaluate("delete navigator.onLine")
   command.click()
   expect(apply).to_be_visible()
   # A sign-in redirect or bad build response must clear a previously offered update.
   # Simulate the response in the fixture only; do not contact the real sign-in page.
   update_url=base+'/account-app-build'
   page.unroute(update_url)
   page.route(update_url,lambda r:r.fulfill(status=302,headers={'location':base+'/'}))
   command.click()
   expect(section.get_by_role('status')).to_contain_text('Try again when signed in and online')
   expect(apply).to_be_hidden()
   assert page.url==base+'/?collection=1'
   page.unroute(update_url)
   page.route(update_url,lambda r:r.fulfill(json={'build':'not-a-build'}))
   command.click()
   expect(section.get_by_role('status')).to_contain_text('Try again when signed in and online')
   expect(apply).to_be_hidden()
   page.unroute(update_url)
   page.route(update_url,lambda r:r.fulfill(json={'build':'d'*32}))
   command.click()
   expect(apply).to_be_visible()
   assert section.get_by_role('button',name='Check for updates from other devices').count()==0
   page.evaluate('stageDraft=1')
   apply.click()
   expect(section.get_by_role('status')).to_contain_text('Save any changes')
   assert page.evaluate('stageDraft')==1
   assert page.url==base+'/?collection=1'
   page.evaluate('stageDraft=stageSaved;stageSaveUnconfirmed=true')
   apply.click()
   expect(section.get_by_role('status')).to_contain_text('Save any changes')
   page.evaluate('stageSaveUnconfirmed=false')
   with page.expect_navigation(wait_until='domcontentloaded') as refresh:
    apply.click()
   assert refresh.value.ok and page.url==base+'/?collection=1'
   expect(page.get_by_role('button',name='Account',exact=True)).to_be_visible()
   assert all(method=='GET' for method in seen),seen
  browser.close()
finally:server.terminate();server.wait(timeout=5)
print('PASS: Original install artwork, private manifest, explicit update, save protection, no account writes.')
