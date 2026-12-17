"""Exercise the beta's date-only News entries without contacting any feed."""
import os, threading
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url='http://127.0.0.1:'+str(server.server_port)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ['FIXTURE_CHROME'])
  for width in (320,390):
   c=b.new_context(viewport={'width':width,'height':760},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
   c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
   page=c.new_page()
   page.clock.set_fixed_time(datetime.fromisoformat('2026-12-17T12:02:00+10:00'))
   page.goto(url+'/beta/')
   region=page.locator('section.event-section').filter(has=page.get_by_role('heading',name='January dates announced'))
   expect(region).to_have_count(0)
   page.get_by_role('button',name='News',exact=True).click()
   expect(region).to_be_visible()
   expect(region.locator('li')).to_have_count(4)
   expect(region).to_contain_text('Dates only')
   expect(region.get_by_role('link',name='Official January update')).to_have_attribute('href','https://www.pokemongo.com/news/monthly-content-update-jan2027')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   search=page.get_by_role('searchbox',name='Search events or Pokémon')
   search.fill('Gone Fishing')
   expect(region.locator('li')).to_have_count(1)
   expect(region.locator('li')).to_contain_text('19–25 January')
   page.get_by_role('combobox',name='Event timing').select_option('active')
   expect(region).to_have_count(0)
   assert page.locator('#weekendEventPopup').count()==0 or not page.locator('#weekendEventPopup').is_visible()
   c.close()
  print('PASS: 320/390 px; official dates persist without a feed, filter under News only, no overflow')
  b.close()
 server.shutdown()
