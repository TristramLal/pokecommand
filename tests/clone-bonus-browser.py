"""After-hours official bonus remains in News, even without the external feed."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
import os,threading

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url='http://127.0.0.1:'+str(server.server_port)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME'))
  for with_feed in (False,True):
   with browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as ctx:
    def events(route):
     if route.request.url.startswith(url+'/'):return route.continue_()
     if with_feed and route.request.url.startswith('https://pokelitee.github.io/leak-duck/events.json'):
      base={'start_time':'2026-12-19T00:00:00+10:00','end_time':'2026-12-20T00:00:00+10:00','is_local_time':True,'article_url':'https://leekduck.com/events/clone-special-raid-day/'}
      return route.fulfill(json={'Raid Day':[{**base,'title':title} for title in ['Clone Special Raid Day','Clone Raid Day bonuses']]})
     return route.abort()
    ctx.route('**/*',events)
    page=ctx.new_page()
    page.clock.set_fixed_time(datetime.fromisoformat('2026-12-19T21:00:00+10:00'))
    page.goto(url+'/')
    expect(page.locator('#weekendEventPopup')).not_to_be_visible()
    expect(page.get_by_role('heading',name='Clone Raid Day bonuses',exact=True)).to_have_count(0)
    page.get_by_role('button',name='News',exact=True).click()
    bonus=page.locator('article.event-tile').filter(has=page.get_by_role('heading',name='Clone Raid Day bonuses',exact=True))
    expect(bonus).to_have_count(1)
    expect(bonus).to_contain_text('six free passes total for the day')
    expect(bonus).to_contain_text('11:59 pm')
    expect(bonus.get_by_role('button',name='Plan this event')).to_have_count(0)
    expect(page.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_have_count(0)
    if with_feed: expect(page.get_by_text('Local times',exact=False)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.clock.set_fixed_time(datetime.fromisoformat('2026-12-19T23:59:00+10:00'))
    page.evaluate('renderLiveEvents()')
    expect(bonus).to_have_count(1)
    page.clock.set_fixed_time(datetime.fromisoformat('2026-12-20T00:00:00+10:00'))
    page.evaluate('renderLiveEvents()')
    expect(bonus).to_have_count(0)
  browser.close()
print('PASS: Saturday pass bonus only in News, with/without feed, expires at Brisbane midnight.')
