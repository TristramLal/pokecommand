"""Real mobile infographic buttons download safe, readable PNGs from News and Raids."""
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import threading

from PIL import Image
from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


w = {'Raid Battles': [{
    'category':'Raid Battles','title':'Lugia in 5-star Raid Battles',
    'start_time':'2026-12-21T06:00:00+10:00','end_time':'2026-12-28T20:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/lugia-in-5-star-raids/',
    'details':{'raids':[{'name':'Lugia','shiny_available':True}],'shiny':[{'name':'Lugia'}]},
}], 'Event':[{
    'category':'Event','title':'Sample Research Weekend',
    'start_time':'2026-12-21T10:00:00+10:00','end_time':'2026-12-22T20:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/sample-research-weekend/',
    'details':{'bonuses':[{'text':'Double catch Candy'}]},
}]}
root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root)) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
        browser = (pw.webkit.launch(executable_path=os.getenv('PC_WEBKIT')) if webkit else
                   pw.chromium.launch(executable_path=os.getenv('FIXTURE_CHROME')))
        ctx = browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,
                                  accept_downloads=True,timezone_id='Australia/Brisbane',service_workers='block')
        def handle(route):
            url=route.request.url
            if url.startswith(origin+'/'):
                return route.continue_()
            if url.startswith('https://pokelitee.github.io/leak-duck/events.json'):
                return route.fulfill(json=w)
            return route.abort()
        ctx.route('**/*',handle)
        page=ctx.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T11:00:00+10:00'))
        page.goto(origin+os.getenv('APP_TEST_PATH','/beta/'))

        def verify_download(button,expected,prefix):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            payload=json.loads(button.get_attribute('data-pc-infographic'))
            for key,value in expected.items():
                assert payload[key]==value,payload
            with page.expect_download() as info:
                button.click()
            item=info.value
            assert item.suggested_filename==prefix
            with Image.open(item.path()) as im:
                assert im.format=='PNG' and im.width==1080 and 600<im.height<5700
                assert len(im.getcolors(1080*im.height))>20
            sample=os.getenv('PC_CARD_SAMPLE_DIR')
            if sample:
                item.save_as(str(Path(sample)/prefix))

        page.get_by_role('button',name='News',exact=True).click()
        verify_download(page.get_by_role('button',name='Download infographic: Summer Splash Timed Research',exact=True),
                        {'kind':'event'},'pokecommand-event-summer-splash-timed-research.png')
        verify_download(page.get_by_role('button',name='Download infographic: Sample Research Weekend',exact=True),
                        {'bonuses':['Double catch Candy']},'pokecommand-event-sample-research-weekend.png')
        verify_download(page.get_by_role('button',name='Download infographic: Max Battle Day',exact=True),
                        {'dateOnly':True},'pokecommand-event-max-battle-day.png')
        page.get_by_role('button',name='Raids',exact=True).click()
        verify_download(page.get_by_role('button',name='Download infographic: Lugia',exact=True),
                        {'kind':'raid','kindName':'Standard','tier':'5','shiny':True},
                        'pokecommand-raid-lugia.png')
        expect(page.get_by_role('button',name='Plan battle',exact=True).first).to_be_visible()
        expect(page.get_by_role('button',name='Download infographic: Lugia',exact=True)).to_be_focused()
        ctx.close()
        browser.close()
print('PASS: mobile News event, community bonus, date-only and raid buttons download real PNGs.')
