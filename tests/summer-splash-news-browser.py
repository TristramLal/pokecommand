"""Exercise the Queensland-facing News card and guard its placement/expiry."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import threading

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('FIXTURE_CHROME'))
        for with_feed in (False, True):
            with browser.new_context(viewport={'width': 320, 'height': 800}, is_mobile=True,
                                     has_touch=True, timezone_id='Australia/Brisbane',
                                     service_workers='block') as ctx:
                def handle(route):
                    url = route.request.url
                    if url.startswith(origin + '/'):
                        return route.continue_()
                    if with_feed and url.startswith('https://pokelitee.github.io/leak-duck/events.json'):
                        return route.fulfill(json={'Timed Research': [{
                            'title': 'Summer Splash',
                            'start_time': '2026-12-07T10:00:00+10:00',
                            'end_time': '2027-02-01T20:00:00+10:00',
                            'is_local_time': True,
                            'article_url': 'https://leekduck.com/events/summer-splash-2026/',
                        }]})
                    return route.abort()

                ctx.route('**/*', handle)
                page = ctx.new_page()

                def clock(time):
                    page.clock.set_fixed_time(datetime.fromisoformat(time))
                    if page.url != 'about:blank':
                        page.evaluate('renderLiveEvents()')

                clock('2026-12-21T09:59:00+10:00')
                page.goto(origin + os.getenv('APP_TEST_PATH', '/beta/'))
                if with_feed:
                    page.wait_for_function("eventFeed?.events.some(e => e.title === 'Summer Splash')")
                card = page.locator('article.event-tile').filter(
                    has=page.get_by_role('heading', name=re.compile('^Summer Splash')))
                expect(card).to_have_count(0)
                page.get_by_role('button', name='News', exact=True).click()
                page.locator('#newsEventSearch').fill('summer splash')
                expect(card).to_have_count(1)
                for text in ('including Queensland', 'Mon 21 Dec', 'Mon 4 Jan', 'Mon 18 Jan',
                             '10:00 am AEST', 'finish the previous research',
                             '8:00 pm AEST on Sun 31 Jan', 'Melbourne'):
                    expect(card).to_contain_text(text)
                expect(card.get_by_role('button', name='Plan this event')).to_have_count(0)
                expect(card.get_by_role('link', name='Details: Summer Splash Timed Research')).to_have_attribute(
                    'href', 'https://pokemongo.com/en/news/pokemon-go-summer-splash-2026')
                expect(page.locator('#weekendEventPopup article').get_by_text('Summer Splash', exact=False)).to_have_count(0)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                for time in ('2026-12-21T10:00:00+10:00', '2027-01-31T19:59:00+10:00'):
                    clock(time)
                    expect(card).to_have_count(1)
                clock('2027-01-31T20:00:00+10:00')
                expect(card).to_have_count(0)
        browser.close()
print('PASS: Summer Splash News placement, Queensland copy, live feed dedupe and expiry.')
