"""Owner screen layout only, with synthetic accounts and no public network."""
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
import os,time,subprocess
origin='http://127.0.0.1:8794'
server=subprocess.Popen(['node',str(Path(__file__).with_name('browser-server.mjs'))],
 env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1','PC_FRIENDS_FIXTURE':'1'})
try:
 for _ in range(50):
  try:
   with urlopen(origin+'/'):raise AssertionError('anonymous account admitted')
  except HTTPError as error:
   assert error.code==403
   break
  except OSError:time.sleep(.1)
 else:raise RuntimeError('fixture did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
  for width in (320,390):
   with browser.new_context(viewport={'width':width,'height':800},is_mobile=True,has_touch=True) as context:
    context.add_cookies([{'name':'fixture','value':'A','url':origin}])
    context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page=context.new_page()
    seen=[]
    page.on('request',lambda r:seen.append((r.method,r.url)))
    page.goto(origin+'/?collection=1')
    toggle=page.get_by_role('button',name='Account',exact=True)
    panel=page.locator('#stage-panel')
    expect(panel).to_be_hidden()
    toggle.click()
    expect(panel.get_by_role('heading',name='Account',exact=True)).to_be_visible()
    expect(panel.get_by_role('button',name='Save to account')).to_be_visible()
    expect(panel.get_by_role('button',name='Friends')).to_be_visible()
    expect(panel.get_by_role('button',name='Check for updates from other devices')).to_be_visible()
    expect(panel.get_by_role('link',name='Sign out')).to_be_hidden()
    expect(panel.get_by_text('Invite-only account beta')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert panel.get_by_role('button',name='Save to account').evaluate('e=>e.getBoundingClientRect().height>=44')
    with page.expect_response(lambda r:r.url.endswith('/saved-revision')):
     panel.get_by_role('button',name='Check for updates from other devices').click()
    status=panel.locator('#stage-status')
    expect(status).to_have_text('You have the latest saved account collection.')
    revision_url=origin+'/saved-revision'
    page.route(revision_url,lambda r:r.fulfill(status=503))
    panel.get_by_role('button',name='Check for updates from other devices').click()
    expect(status).to_have_text('Couldn’t check for saves from your other devices. Nothing changed. Try again.')
    page.unroute(revision_url)
    page.route(revision_url,lambda r:r.fulfill(json={'revision':None}))
    panel.get_by_role('button',name='Check for updates from other devices').click()
    expect(status).to_have_text('Couldn’t verify the latest account save. Nothing changed. Try again.')
    assert page.url==origin+'/?collection=1'
    page.unroute(revision_url)
    panel.get_by_text('More account options').click()
    expect(panel.get_by_role('link',name='Sign out')).to_be_visible()
    expect(panel.locator('#stage-export')).to_have_count(1)
    panel.get_by_text('More account options').click()
    expect(panel.get_by_role('link',name='Sign out')).to_be_hidden()
    panel.get_by_role('button',name='Friends').click()
    expect(page.get_by_role('heading',name='Friends',exact=True)).to_be_visible()
    page.get_by_role('button',name='Back to PokéCommand').click()
    expect(page.locator('#view')).to_be_visible()
    # A temporarily covered app may still have local changes. Reopening must
    # stay in the signed-in route, but must not discard that draft.
    page.evaluate('stageDraft=stageSaved+1; stageCover()')
    reopen=page.get_by_role('link',name='Reopen PokéCommand',exact=True)
    expect(reopen).to_have_attribute('href','/?collection=1')
    reopen.click()
    expect(page.locator('#stage-gate-text')).to_contain_text('Tap Try again to reconnect')
    assert page.evaluate('stageDraft===stageSaved+1')
    page.evaluate('stageDraft=stageSaved; stageCover()')
    with page.expect_navigation(wait_until='domcontentloaded') as reloaded:
     reopen.click()
    assert reloaded.value.ok and page.url==origin+'/?collection=1'
    expect(page.get_by_role('button',name='Account',exact=True)).to_be_visible()
    page.get_by_role('button',name='Pokémon',exact=True).click()
    expect(page.locator('#myPokemonSyncStatus')).to_have_text('No account save yet')
    expect(page.get_by_role('button',name='Account sync',exact=True)).to_have_count(0)
    assert page.locator('#stage-save').count()==1
    page.get_by_role('button',name='Account',exact=True).click()
    expect(panel.get_by_role('button',name='Save to account',exact=True)).to_be_visible()
    expect(panel.get_by_role('button',name='Check for updates from other devices',exact=True)).to_be_visible()
    assert all(method in ['GET','HEAD'] for method,_ in seen),seen
  browser.close()
finally:server.terminate();server.wait(timeout=5)
print('PASS: tidy Account panel on 320px and 390px; backup and sign-out collapse, real state unchanged.')
