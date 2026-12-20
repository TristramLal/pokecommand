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
},{
    'category':'Raid Battles','title':'Ho-Oh in 5-star Raid Battles',
    'start_time':'2026-12-16T06:00:00+10:00','end_time':'2026-12-22T22:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/ho-oh-in-5-star-raid-battles-december-2026/',
    'details':{'raids':[{'name':'Ho-Oh','shiny_available':True}],'shiny':[{'name':'Ho-Oh'}]},
}], 'Raid Hour':[{
    'category':'Raid Hour','title':'Lugia Raid Hour',
    'start_time':'2026-12-23T18:00:00+10:00','end_time':'2026-12-23T19:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/raidhour20261223/'
}], 'Timed Research':[{
    'category':'Timed Research','title':'Holiday Gift Timed Research',
    'start_time':'2026-12-25T00:00:00','end_time':'2026-12-28T20:00:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/holiday-gift-timed-research/',
    'details':{},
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
        art_dir=os.getenv('PC_CARD_ART_DIR')
        art_loaded=[]
        def handle(route):
            url=route.request.url
            if url.startswith(origin+'/'):
                return route.continue_()
            if url.startswith('https://pokelitee.github.io/leak-duck/events.json'):
                return route.fulfill(json=w)
            if art_dir and url.startswith('https://raw.githubusercontent.com/PokeAPI/sprites/'):
                path=Path(art_dir)/'-'.join(url.split('/')[-2:])
                if path.is_file():
                    art_loaded.append(path.name)
                    return route.fulfill(path=path,content_type='image/png',headers={'Access-Control-Allow-Origin':'*'})
            return route.abort()
        ctx.route('**/*',handle)
        if os.getenv('PC_TEST_SHARE')=='1':
            ctx.add_init_script("""window.sharedGraphics=[];
            window.shareMode='success';
            Object.defineProperty(navigator,'canShare',{value:data=>
                window.shareMode!=='unsupported' && Object.keys(data).join()==='files'
                && data.files.length===1 && data.files[0] instanceof File
                && data.files[0].type==='image/png'});
            Object.defineProperty(navigator,'share',{value:async data=>{
                if (!navigator.userActivation.isActive) throw new Error('No active tap');
                if (window.shareMode==='cancel') throw new DOMException('Cancelled','AbortError');
                if (window.shareMode==='reject') throw new DOMException('Rejected','NotAllowedError');
                const file=data.files[0];
                const signature=Array.from(new Uint8Array(await file.slice(0,8).arrayBuffer()));
                window.sharedGraphics.push({name:file.name,signature});
            }});""")
        ctx.add_init_script("""window.posterText=[];window.posterArtwork=[];
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(source,...rest){
          if(this.canvas.width===1080 && source instanceof HTMLImageElement)
            posterArtwork.push(new URL(source.currentSrc||source.src).pathname.split('/').pop());
          return draw.call(this,source,...rest);
        };
        const paint=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...rest){
          if(this.canvas.width===1080)posterText.push(String(text));
          return paint.call(this,text,...rest);
        };""")
        page=ctx.new_page()
        downloads=[]
        page.on('download',lambda item: downloads.append(item.suggested_filename))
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
            return item

        def verify_share(title,filename):
            button=page.get_by_role('button',name='Share infographic: '+title,exact=True)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            before=page.evaluate('sharedGraphics.length')
            count=len(downloads)
            button.click()
            page.wait_for_function('len=>sharedGraphics.length===len',arg=before+1)
            assert page.evaluate('sharedGraphics.at(-1)')=={
                'name':filename,'signature':[137,80,78,71,13,10,26,10]}
            status=button.locator('..').get_by_role('status',include_hidden=True)
            for mode,expected in [
                ('unsupported','Image sharing is unavailable here. Use Download infographic.'),
                ('reject','Could not open sharing. Use Download infographic.'),
                ('cancel','')]:
                page.evaluate('mode=>window.shareMode=mode',mode)
                button.click()
                expect(status).to_have_text(expected)
                assert page.evaluate('sharedGraphics.length')==before+1
                assert len(downloads)==count
            page.evaluate("window.shareMode='success'")

        page.get_by_role('button',name='News',exact=True).click()
        if os.getenv('PC_TEST_SHARE')=='1':
            verify_share('Summer Splash Timed Research','pokecommand-event-summer-splash-timed-research.png')
        page.evaluate('window.posterArtwork=[];window.posterText=[]')
        verify_download(page.get_by_role('button',name='Download infographic: Summer Splash Timed Research',exact=True),
                        {'kind':'event'},'pokecommand-event-summer-splash-timed-research.png')
        if art_dir:
            assert page.evaluate('posterArtwork')==['54.png','183.png','7.png'], page.evaluate('posterArtwork')
            assert {'Psyduck','Marill','Squirtle'}.issubset(page.evaluate('posterText'))
        verify_download(page.get_by_role('button',name='Download infographic: Sample Research Weekend',exact=True),
                        {'bonuses':['Double catch Candy']},'pokecommand-event-sample-research-weekend.png')
        verify_download(page.get_by_role('button',name='Download infographic: Max Battle Day',exact=True),
                        {'dateOnly':True},'pokecommand-event-max-battle-day.png')
        hour=verify_download(page.get_by_role('button',name='Download infographic: Lugia Raid Hour',exact=True),
                            {'kind':'event','title':'Lugia Raid Hour'},'pokecommand-event-lugia-raid-hour.png')
        if art_dir:
            with Image.open(hour.path()) as png:
                assert png.height>860, png.height
            assert 'official-artwork-249.png' in art_loaded, art_loaded
            assert 'Lugia' in page.evaluate('posterText')

        page.evaluate('window.posterArtwork=[];window.posterText=[]')
        winter=page.get_by_role('button',name='Download infographic: Winter Holiday',exact=True)
        verify_download(winter,{'kind':'event','title':'Winter Holiday'},'pokecommand-event-winter-holiday.png')
        if os.getenv('PC_EXPECT_WINTER_ART')=='1':
            assert art_dir and all((Path(art_dir)/asset).exists() for asset in
                                   ('shiny-837.png','official-artwork-10074.png','official-artwork-582.png','official-artwork-615.png'))
            assert page.evaluate('posterArtwork')==['837.png','10074.png','582.png','615.png'], page.evaluate('posterArtwork')
            assert 'shiny-837.png' in art_loaded, art_loaded
            assert {'Shiny Rolycoly','Mega Glalie','Vanillite','Cryogonal'}.issubset(page.evaluate('posterText'))

        if os.getenv('PC_EXPECT_HOLIDAY_GIFT')=='1':
            gift=page.get_by_role('button',name='Download infographic: Holiday Gift Timed Research',exact=True)
            gift_note='Log in on Friday 25 December to receive this research. Complete it and claim your rewards by 8:00 pm local time on Monday 28 December.'
            gift_article=page.locator('article').filter(has=gift)
            expect(gift_article.get_by_text(gift_note,exact=True)).to_be_visible()
            expect(gift_article.get_by_role('link',name='Details: Holiday Gift Timed Research')).to_have_attribute(
                'href','https://leekduck.com/events/holiday-gift-timed-research/')
            page.evaluate('window.posterArtwork=[];window.posterText=[]')
            verify_download(gift,{'kind':'event','note':gift_note},'pokecommand-event-holiday-gift-timed-research.png')
            assert 'Log in on Friday 25 December' in ' '.join(page.evaluate('posterText'))
            if art_dir:
                assert (Path(art_dir)/'official-artwork-837.png').is_file()
                assert page.evaluate('posterArtwork')==['837.png'], page.evaluate('posterArtwork')
            assert not page.evaluate('''()=>{
              const e=eventFeed.events.find(x=>x.title==='Holiday Gift Timed Research');
              return holidayGiftResearchCard({...e,end:e.end+3600000}).note||
                holidayGiftResearchCard({...e,url:'https://leekduck.com/events/other/'}).note;
            }''')
        page.get_by_role('button',name='Raids',exact=True).click()
        if os.getenv('PC_TEST_SHARE')=='1':
            verify_share('Lugia','pokecommand-raid-lugia.png')
        verify_download(page.get_by_role('button',name='Download infographic: Ho-Oh',exact=True),
                        {'kind':'raid','kindName':'Standard','tier':'5','shiny':True},
                        'pokecommand-raid-ho-oh.png')
        lugia_button=page.get_by_role('button',name='Download infographic: Lugia',exact=True)
        lugia=verify_download(lugia_button,
                        {'kind':'raid','kindName':'Standard','tier':'5','shiny':True},
                        'pokecommand-raid-lugia.png')
        if art_dir:
            assert {'official-artwork-54.png','official-artwork-249.png','shiny-249.png'}<=set(art_loaded), art_loaded
            with Image.open(lugia.path()) as illustrated:
                assert illustrated.height>=1300
                # The same card without asset access still exports and uses its shorter fallback header.
                fallback=browser.new_context(viewport={'width':320,'height':800},has_touch=True,
                    accept_downloads=True,timezone_id='Australia/Brisbane')
                # WebKit sometimes reuses a decoded image between contexts, so force a
                # local decode failure instead of relying on the fresh network request.
                fallback.add_init_script("""const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
                Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(value){
                  descriptor.set.call(this,String(value).startsWith('https://raw.githubusercontent.com/PokeAPI/sprites/')
                    ? 'data:image/png;base64,invalid' : value);
                }});""")
                fallback.route('https://raw.githubusercontent.com/**',lambda route:route.abort())
                fallback.route('https://pokelitee.github.io/leak-duck/events.json**',lambda route:route.fulfill(json=w))
                fb=fallback.new_page()
                fb.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T11:00:00+10:00'))
                fb.goto(origin+os.getenv('APP_TEST_PATH','/beta/'))
                fb.get_by_role('button',name='Raids',exact=True).click()
                with fb.expect_download() as compact:
                    fb.get_by_role('button',name='Download infographic: Lugia',exact=True).click()
                with Image.open(compact.value.path()) as without:
                    assert illustrated.height-without.height>=160, (illustrated.height,without.height)
                fallback.close()
        content=page.evaluate('posterText')
        assert '2,207' in content and '2,759' in content and 'Historical community estimate · ~5%' in content
        assert not any('SOURCE REFERENCES' in line or 'pokebattler.com' in line or 'reddit.com' in line for line in content)
        expect(page.get_by_role('button',name='Plan battle',exact=True).first).to_be_visible()
        expect(page.get_by_role('button',name='Download infographic: Lugia',exact=True)).to_be_focused()
        ctx.close()
        browser.close()
print('PASS: mobile News event, community bonus, date-only and raid buttons download real PNGs.')
