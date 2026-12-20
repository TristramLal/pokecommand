"""Read-only mobile rehearsal with fixture dates and no network requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
import os, threading

TITLE='Gigantamax Inteleon Special Max Battle Event'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin='http://127.0.0.1:'+str(server.server_port)
    with sync_playwright() as pw:
        webkit=os.environ.get('FIXTURE_WEBKIT')
        browser=(pw.webkit if webkit else pw.chromium).launch(executable_path=webkit or os.environ.get('FIXTURE_CHROME'))
        for path in ['/']:
            for zone,stamp,in_region in [('Australia/Brisbane','2027-01-17T03:00:00Z',True),('Pacific/Kiritimati','2027-01-16T23:00:00Z',True),('America/Los_Angeles','2027-01-17T21:00:00Z',False)]:
                with browser.new_context(viewport={'width':320,'height':780},is_mobile=True,has_touch=True,timezone_id=zone,service_workers='block') as ctx:
                    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
                    p=ctx.new_page()
                    p.clock.set_fixed_time(stamp)
                    p.goto(origin+path)
                    popup=p.locator('#weekendEventPopup')
                    cards=p.locator('article.event-tile').filter(has=p.get_by_role('heading',name=TITLE,exact=True))
                    if in_region:
                        expect(popup.get_by_role('heading',name=TITLE,exact=True)).to_be_visible()
                        expect(popup.locator('time').first).to_contain_text('2:00 pm')
                        expect(popup.locator('time').last).to_contain_text('5:00 pm')
                        popup.get_by_role('button',name='See event details').click()
                        expect(cards).to_have_count(1)
                        expect(cards).to_contain_text('UTC+8 to UTC+14 only')
                        expect(cards).to_contain_text('Collect all available Max Particles in Nearby first')
                        p.evaluate('''() => {
                          eventFeed = { checked: Date.now(), events: [
                            { title: 'Inteleon returns', category: 'Max Battle event',
                              url: 'https://www.pokemongo.com/news/gmax-inteleon-returns',
                              start: Date.parse('2027-01-17T04:00:00Z'), end: Date.parse('2027-01-17T07:00:00Z') },
                            { title: 'Max Battle Day', category: 'Max Battle Day',
                              url: 'https://pokemongo.com/events/max-battle-day',
                              start: Date.parse('2027-01-23T04:00:00Z'), end: Date.parse('2027-01-23T07:00:00Z') }
                          ] };
                          newsEventQuery = ''; newsEventGroup = 'all'; newsEventWindow = 'all';
                          renderLiveEvents();
                        }''')
                        expect(cards).to_have_count(1)
                        expect(p.get_by_role('heading',name='Inteleon returns',exact=True)).to_have_count(0)
                        expect(p.get_by_role('heading',name='Max Battle Day',exact=True)).to_have_count(1)
                        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                        p.evaluate('reopenWeekendVisit()')
                        expect(popup.get_by_role('heading',name=TITLE,exact=True)).to_be_visible()
                        popup.get_by_role('button',name='Hide pop-ups for today').click()
                        p.reload()
                        expect(popup).not_to_be_visible()
                        p.clock.set_fixed_time('2027-01-17T07:00:00Z')
                        p.evaluate('renderLiveEvents()')
                        expect(cards).to_have_count(0)
                    else:
                        expect(popup).not_to_be_visible()
                        p.get_by_role('button',name='News',exact=True).click()
                        expect(cards).to_have_count(0)
        browser.close()
print('PASS: mobile app source shows the local Inteleon window, details and daily hide only in eligible time zones.')
