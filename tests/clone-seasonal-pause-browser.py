"""Clone Raid Day only hides affected listings, not manual planning or Max."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
import os,threading

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 origin='http://127.0.0.1:'+str(server.server_port)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME'))
  for path in ['/','/beta/']:
   with browser.new_context(viewport={'width':320,'height':780},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane') as ctx:
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page=ctx.new_page()
    page.goto(origin+path)
    page.wait_for_function("() => typeof RaidSchedule==='object'")
    def at(stamp):
     page.clock.set_fixed_time(stamp)
     page.evaluate('''()=>{
       const start=Date.parse('2026-12-18T00:00:00+10:00'),end=Date.parse('2026-12-21T00:00:00+10:00');
       const row=(name,kind,tier)=>({id:name,name,kind,tier,start,end,url:'https://leekduck.com/events/test-fixture/',shiny:false});
       raidScheduleCache={checked:Date.now(),rows:[row('Mega Fixture','Mega',''),row('Shadow Fixture','Shadow','5'),
        row('Standard Fixture','Standard','5'),row('Three-Star Fixture','Standard','3'),row('Dynamax Fixture','Max',''),
        {...row('Future Fixture','Standard','5'),start:Date.parse('2026-12-20T12:00:00+10:00')}]};
       renderRaidSchedule();
     }''')
    page.get_by_role('button',name='Raids',exact=True).click()
    schedule=page.locator('#raidSchedule')
    at('2026-12-18T23:59:00+10:00')
    for name in ['Mega Fixture','Shadow Fixture','Standard Fixture','Three-Star Fixture','Dynamax Fixture']:
     expect(schedule.get_by_role('heading',name=name,exact=True)).to_be_visible()
    at('2026-12-19T15:00:00+10:00')
    expect(schedule.get_by_text('Seasonal Mega, five-star and Shadow raids are paused',exact=False)).to_be_visible()
    expect(schedule.get_by_role('heading',name='Armored Mewtwo',exact=True)).to_be_visible()
    for name in ['Mega Fixture','Shadow Fixture','Standard Fixture']:
     expect(schedule.get_by_role('heading',name=name,exact=True)).to_have_count(0)
    for name in ['Three-Star Fixture','Dynamax Fixture','Future Fixture']:
     expect(schedule.get_by_role('heading',name=name,exact=True)).to_be_visible()
    assert page.evaluate("RaidSchedule.plannerChoices(raidScheduleCache,Date.now()).some(g=>g.raids.some(r=>r.name==='Mega Fixture'))")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    at('2026-12-20T00:00:00+10:00')
    expect(schedule.get_by_text('Seasonal Mega, five-star and Shadow raids are paused',exact=False)).to_have_count(0)
    expect(schedule.get_by_role('heading',name='Standard Fixture',exact=True)).to_be_visible()
  browser.close()
print('PASS: Brisbane event-day raid pause only, manual planner unaffected, stable and Beta.')
