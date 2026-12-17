"""Local Beta January cards: no feed or official site network is needed."""
import os, threading
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path(__file__).resolve().parents[1])) as s:
    threading.Thread(target=s.serve_forever,daemon=True).start()
    url='http://127.0.0.1:'+str(s.server_port)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('FIXTURE_CHROME') or None)
        c=b.new_context(viewport={'width':390,'height':830},is_mobile=True,has_touch=True,timezone_id='Australia/Brisbane')
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page=c.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat('2026-12-16T21:00:00+10:00'))
        page.goto(url+'/beta/',wait_until='domcontentloaded')
        page.get_by_role('button',name='News',exact=True).click()
        for title,move,url_key in [('Treecko Community Day Classic','Frenzy Plant','communitydayclassic-treecko-jan-2027'),('Charcadet Community Day','Bitter Blade','communityday-january-2027-charcadet')]:
            card=page.locator('#view article.event-tile').filter(has=page.get_by_text(title,exact=True))
            expect(card).to_have_count(1)
            expect(card).to_contain_text(move)
            expect(card).to_contain_text('9:00 pm AEST')
            expect(card.get_by_role('link',name='Details: '+title)).to_have_attribute('href','https://www.pokemongo.com/news/'+url_key)
        froslass=page.locator('#view article.event-tile').filter(has=page.get_by_text('Froslass Super Mega Raid Day',exact=True))
        expect(froslass).to_have_count(1)
        expect(froslass).to_contain_text('Remote Raid limit: 20')
        expect(froslass.get_by_role('link',name='Details: Froslass Super Mega Raid Day')).to_have_attribute('href','https://pokemongo.com/news/froslass-super-mega-raid-day-2027')
        assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth')
        for day,title in [(2,'Treecko Community Day Classic'),(9,'Froslass Super Mega Raid Day'),(16,'Charcadet Community Day')]:
            prefix=f'2027-01-{day:02}'
            page.clock.set_fixed_time(datetime.fromisoformat(prefix+'T12:30:00+10:00'))
            page.reload(wait_until='domcontentloaded')
            dialog=page.locator('#weekendEventPopup')
            expect(dialog.get_by_role('heading',name=title)).to_be_visible()
            expect(dialog).to_contain_text('later today')
            dialog.get_by_role('button',name='See event details').click()
            expect(page.locator('#view article.event-tile').filter(has=page.get_by_text(title,exact=True))).to_have_count(1)
            if day==9:
                page.clock.set_fixed_time(datetime.fromisoformat(prefix+'T14:00:00+10:00'))
                page.reload(wait_until='domcontentloaded')
                expect(dialog.get_by_role('heading',name=title)).to_be_visible()
                expect(dialog).not_to_contain_text('later today')
            page.reload(wait_until='domcontentloaded')
            dialog.get_by_role('button',name='Hide pop-ups for today').click()
            page.clock.set_fixed_time(datetime.fromisoformat(prefix+'T14:01:00+10:00'))
            page.reload(wait_until='domcontentloaded')
            expect(dialog).not_to_be_visible()
            page.clock.set_fixed_time(datetime.fromisoformat(f'2027-01-{day+1:02}T00:01:00+10:00'))
            page.reload(wait_until='domcontentloaded')
            expect(dialog).not_to_be_visible()
            page.get_by_role('button',name='News',exact=True).click()
            expect(page.locator('#view article.event-tile').filter(has=page.get_by_text(title,exact=True))).to_have_count(0)
        print('PASS: all three official cards and weekend popups, direct details, daily hide, and no post-event carryover')
        c.close();b.close()
    s.shutdown()
