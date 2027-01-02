"""Synthetic signed-in exact method shortcut and independent account checks."""
from datetime import datetime
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
port=os.environ.get('PC_BROWSER_FIXTURE_PORT','9200');origin='http://127.0.0.1:'+port
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':port})
try:
 for _ in range(200):
  try:urlopen(origin+'/',timeout=.4)
  except HTTPError as e:assert e.code==403;break
  except OSError:time.sleep(.1)
 else:raise AssertionError('fixture not ready')
 with sync_playwright() as pw:
  engine=os.getenv('PC_TEST_ENGINE','chromium');binary=os.getenv('PC_BROWSER_BINARY') or os.getenv('PC_WEBKIT' if engine=='webkit' else 'PC_CHROMIUM')
  browser=getattr(pw,engine).launch(executable_path=binary)
  for who in ('A','B'):
   with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as c:
    c.add_cookies([{'name':'fixture','value':who,'url':origin}]);c.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
    p=c.new_page();p.clock.set_fixed_time(datetime.fromisoformat('2027-01-01T21:32:00+10:00'))
    assert p.goto(origin+'/?collection=1').status==200;p.locator('html[data-stage-open]').wait_for(state='attached')
    assert p.evaluate('data.hunts.length===0')
    p.get_by_role('button',name='Hunts',exact=True).tap()
    if who=='A':
     root=p.locator('#huntSuggestions');root.get_by_role('button',name='Shundo',exact=True).tap()
     root.get_by_role('button',name='Start Landorus (Therian) Shundo hunt',exact=True).tap()
    else:
     p.get_by_role('button',name='+ New hunt',exact=True).tap()
     form=p.locator('#editform');form.locator('[name="name"]').fill('Landorus (Therian)');form.locator('[name="goal"]').select_option('shundo')
     form.get_by_role('button',name='Save',exact=True).tap()
    p.wait_for_function('()=>data.hunts.length===1&&stageRevision===1&&stageDraft===stageSaved&&!stageSaving')
    before=p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')
    writes=[];p.on('request',lambda r:writes.append(r.method) if r.method not in ('GET','HEAD') else None)
    p.get_by_role('button',name='Raids',exact=True).tap()
    look=p.locator('#raidLookahead');look.get_by_role('button',name='Shundo',exact=True).tap()
    card=look.locator('article[data-look-row-key]').filter(has=p.get_by_role('heading',name='Landorus (Therian)',exact=True))
    shortcut=card.get_by_role('button',name='View active hunt',exact=True)
    if who=='A':
     expect(shortcut).to_be_visible();assert look.locator('[data-look-hunt]').count()==1
     look.get_by_role('button',name='Shiny',exact=True).tap();expect(look.locator('[data-look-hunt]')).to_have_count(0)
     look.get_by_role('button',name='Shundo',exact=True).tap();expect(shortcut).to_be_visible()
     shortcut.tap()
     heading=p.locator('#activeHuntRows').get_by_role('heading',name='Landorus (Therian)',exact=True)
     expect(heading).to_be_visible();expect(heading).to_be_focused()
    else:expect(shortcut).to_have_count(0)
    assert p.evaluate('JSON.stringify([data,stageDraft,stageSaved,stageRevision,stagePhotos.size])')==before
    assert not writes;assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(f'PASS {engine} {who}: exact saved-method shortcut only; navigation did not write or change account data.',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
