"""The unlocked Winter Holiday rewards window is informational and News-only."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
import os
import threading

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=Path(__file__).resolve().parents[1])) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME'))
        for with_feed in (False, True):
            with browser.new_context(viewport={'width': 320, 'height': 800}, is_mobile=True, has_touch=True,
                                     timezone_id='Australia/Brisbane', service_workers='block') as ctx:
                def route_event_feed(route):
                    request_url = route.request.url
                    if request_url.startswith(url + '/'):
                        return route.continue_()
                    if with_feed and request_url.startswith('https://pokelitee.github.io/leak-duck/events.json'):
                        return route.fulfill(json={'Event': [{
                            'title': 'Winter Holiday', 'start_time': '2026-12-22T10:00:00+10:00',
                            'end_time': '2026-12-31T20:00:00+10:00', 'is_local_time': True,
                            'article_url': 'https://leekduck.com/events/winter-holiday-2026/',
                        }]})
                    return route.abort()
                ctx.route('**/*', route_event_feed)
                page = ctx.new_page()
                # Before play ends, there is one normal Winter Holiday card.
                def move_clock(time):
                    page.clock.set_fixed_time(datetime.fromisoformat(time))
                    page.evaluate("renderLiveEvents()")
                page.clock.set_fixed_time(datetime.fromisoformat('2026-12-28T19:59:00+10:00'))
                page.goto(url + os.environ.get('APP_TEST_PATH', '/beta/'))
                page.get_by_role('button', name='News', exact=True).click()
                holiday = page.locator('article.event-tile').filter(
                    has=page.get_by_role('heading', name='Winter Holiday', exact=True))
                expect(holiday).to_have_count(1)
                expect(holiday).to_contain_text('Shiny Rolycoly debuts')
                for time in ('2026-12-28T20:00:00+10:00', '2026-12-30T19:59:00+10:00'):
                    move_clock(time)
                    expect(holiday).to_have_count(1)
                    expect(holiday).to_contain_text('Claim rewards before')
                    expect(holiday).to_contain_text('30 Dec')
                    expect(holiday).to_contain_text('8:00 pm AEST')
                    expect(holiday).not_to_contain_text('Shiny Rolycoly debuts')
                    expect(holiday.get_by_role('button', name='Plan this event')).to_have_count(0)
                    expect(holiday.get_by_role('link', name='Details: Winter Holiday')).to_have_attribute(
                        'href', 'https://www.pokemongo.com/news/winter-holiday-2026')
                    expect(page.locator('#weekendEventPopup')).not_to_be_visible()
                    page.get_by_role('button', name='Today', exact=True).click()
                    expect(holiday).to_have_count(0)
                    page.get_by_role('button', name='News', exact=True).click()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                move_clock('2026-12-30T20:00:00+10:00')
                expect(holiday).to_have_count(0)
        browser.close()
print('PASS: Winter Holiday reward phase boundaries on mobile with and without a duplicate feed entry.')
