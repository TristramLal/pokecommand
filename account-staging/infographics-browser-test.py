"""Download News and raid PNGs inside the protected signed-in shell (synthetic only)."""
from datetime import datetime
import json
import os
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import urlopen
from pathlib import Path
from PIL import Image
from playwright.sync_api import expect, sync_playwright

w = {'Raid Battles': [{
    'category':'Raid Battles','title':'Lugia in 5-star Raid Battles',
    'start_time':'2026-12-21T06:00:00+10:00','end_time':'2026-12-28T20:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/lugia-in-5-star-raids/',
    'details':{'raids':[{'name':'Lugia','shiny_available':True}],'shiny':[{'name':'Lugia'}]},
}], 'Raid Hour':[{
    'category':'Raid Hour','title':'Lugia Raid Hour',
    'start_time':'2026-12-23T18:00:00+10:00','end_time':'2026-12-23T19:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/raidhour20261223/'
}], 'Timed Research':[{
    'category':'Timed Research','title':'Holiday Gift Timed Research',
    'start_time':'2026-12-25T00:00:00','end_time':'2026-12-28T20:00:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/holiday-gift-timed-research/',
}], 'Christmas adjacent research':[{
    'category':'Timed Research','title':'Summer Splash',
    'start_time':'2026-12-07T10:00:00+10:00','end_time':'2027-01-31T20:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/summer-splash-2026/',
}], 'Event':[{
    'category':'Event','title':'Sample Research Weekend',
    'start_time':'2026-12-21T10:00:00+10:00','end_time':'2026-12-22T20:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/sample-research-weekend/',
    'details':{'bonuses':[{'text':'Double catch Candy'}],'spawns':[{'name':'Treecko'}]},
},{
    'category':'Event','title':'Gone Fishing',
    'start_time':'2027-01-19T00:00:00+10:00','end_time':'2027-01-26T00:00:00+10:00',
    'is_local_time':True,'article_url':'https://leekduck.com/events/gone-fishing-2027/'
}]}

origin='http://127.0.0.1:8813'
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],
 env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1','PC_BROWSER_FIXTURE_PORT':'8813'})
try:
    for _ in range(80):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('Signed-in fixture did not start')
    with sync_playwright() as pw:
        webkit=os.environ.get('PC_CARD_WEBKIT')=='1'
        browser=(pw.webkit.launch(executable_path=os.getenv('PC_WEBKIT')) if webkit else
                 pw.chromium.launch(executable_path=os.getenv('PC_CHROMIUM')))
        app=browser.new_context(viewport={'width':320,'height':800},is_mobile=True,has_touch=True,
                                accept_downloads=True,timezone_id='Australia/Brisbane')
        app.add_cookies([{'name':'fixture','value':os.getenv('PC_POSTER_FIXTURE_ID','A'),'url':origin}])
        art_dir=os.getenv('PC_CARD_ART_DIR')
        art_loaded=[]
        fixture_art={f.name:f.read_bytes() for f in Path(art_dir).glob('*.png')} if art_dir else {}
        def route_fixture(route):
            u=route.request.url
            if u.startswith(origin+'/'):return route.continue_()
            if u.startswith('https://pokelitee.github.io/leak-duck/events.json'):return route.fulfill(json=w)
            if art_dir and u.startswith('https://raw.githubusercontent.com/PokeAPI/sprites/'):
                f=Path(art_dir)/'-'.join(u.split('/')[-2:])
                if f.name in fixture_art:
                    art_loaded.append(f.name)
                    return route.fulfill(body=fixture_art[f.name],content_type='image/png',headers={'Access-Control-Allow-Origin':'*'})
            return route.abort()
        app.route('**/*',route_fixture)
        app.add_init_script("""window.sharedGraphics=[];window.posterArtwork=[];
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(source,...rest){
            if(this.canvas.width===1080 && source instanceof HTMLImageElement)
                posterArtwork.push(new URL(source.currentSrc||source.src).pathname.split('/').pop());
            return draw.call(this,source,...rest);
        };
        Object.defineProperty(navigator,'canShare',{value:({files})=>files.length===1&&files[0].type==='image/png'});
        Object.defineProperty(navigator,'share',{value:async ({files})=>{
            if (!navigator.userActivation.isActive) throw Error('No active tap');
            if(window.shareCase==='blur'||window.shareCase==='cancel'||window.shareCase==='hidden'){
                if(window.shareCase==='hidden'){
                    Object.defineProperty(document,'hidden',{configurable:true,value:true});
                    document.dispatchEvent(new Event('visibilitychange'));
                }else dispatchEvent(new Event('blur'));
                await new Promise(resolve=>window.closeShareSheet=resolve);
                if(window.shareCase==='cancel')throw new DOMException('Cancelled','AbortError');
            }
            const file=files[0];
            const signature=Array.from(new Uint8Array(await file.slice(0,8).arrayBuffer()));
            window.sharedGraphics.push({name:file.name,signature});
        }});""")
        page=app.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat('2026-12-21T11:00:00+10:00'))
        page.goto(origin+'/?collection=1')
        page.locator('html[data-stage-open]').wait_for(state='attached')
        assert page.evaluate('stageRevision')==0
        requests=[]
        page.on('request',lambda r:requests.append((r.method,r.url)))
        if os.environ.get('PC_TEST_SHARE_GESTURE_RETRY')=='1':
            page.get_by_role('button',name='News',exact=True).click()
            value='Winter Holiday'
            share=page.get_by_role('button',name='Share infographic: '+value,exact=True)
            status=share.locator('..').locator('[data-pc-infographic-status]')
            page.evaluate('''() => {
              const encode=HTMLCanvasElement.prototype.toDataURL;
              window.gestureExpired=false;
              window.posterEncodes=0;
              Object.defineProperty(navigator,'userActivation',{
                value:{get isActive(){return !gestureExpired;}}
              });
              HTMLCanvasElement.prototype.toDataURL=function(...args){
                const result=encode.apply(this,args);
                if(this.width===1080){posterEncodes++;gestureExpired=true;}
                return result;
              };
            }''')
            share.click()
            expect(status).to_have_text('Infographic ready. Tap Share infographic again.')
            assert page.evaluate('sharedGraphics.length===0 && posterEncodes===1')
            # A second deliberate tap supplies a new gesture. The prepared PNG
            # must be reused without calling the expensive encoder again.
            page.evaluate('gestureExpired=false')
            share.click()
            page.wait_for_function('()=>sharedGraphics.length===1')
            assert page.evaluate('posterEncodes')==1
            png=page.evaluate('sharedGraphics[0]')
            assert png['name']=='pokecommand-event-winter-holiday.png'
            assert png['signature']==[137,80,78,71,13,10,26,10]
            if art_dir:
                assert page.evaluate('posterArtwork')==['837.png','10074.png','582.png','615.png']
            assert all(method in ('GET','HEAD') for method,_ in requests),requests
            browser.close()
            print('PASS: one PNG encode, no automatic share, second tap succeeds.',flush=True)
            raise SystemExit(0)
        for section,title,kind in [('News','Lugia Raid Hour','event'),('News','Sample Research Weekend','event'),('News','Summer Splash Timed Research','event'),('News','Winter Holiday','event'),('News','Holiday Gift Timed Research','event'),('News','Gone Fishing','event'),('Raids','Lugia','raid')]:
            page.get_by_role('button',name=section,exact=True).click()
            before=page.evaluate('sharedGraphics.length')
            share_label='Share infographic: '+title
            share_button=page.get_by_role('button',name=share_label,exact=True)
            share_button.click()
            progress=page.wait_for_function('''([count,label])=>{
                if(sharedGraphics.length===count)return 'shared';
                const button=[...document.querySelectorAll('[data-pc-infographic-action="share"]')]
                  .find(b=>b.getAttribute('aria-label')===label);
                const hint=button?.parentElement?.querySelector('[data-pc-infographic-status]')?.textContent;
                return hint==='Infographic ready. Tap Share infographic again.'?'retry':false;
            }''',arg=[before+1,share_label]).json_value()
            if progress=='retry':
                share_button.click()
                page.wait_for_function('count=>sharedGraphics.length===count',arg=before+1)
            shared=page.evaluate('sharedGraphics.at(-1)')
            assert shared['name'].startswith('pokecommand-'+kind)
            assert shared['signature']==[137,80,78,71,13,10,26,10]
            button=page.get_by_role('button',name='Download infographic: '+title,exact=True)
            assert json.loads(button.get_attribute('data-pc-infographic'))['kind']==kind
            page.evaluate('window.posterArtwork=[]')
            with page.expect_download() as downloaded:
                button.click()
            file=downloaded.value
            assert file.suggested_filename.startswith('pokecommand-'+kind)
            with Image.open(file.path()) as png:
                assert png.format=='PNG' and png.width==1080 and png.height>650
                if art_dir: assert png.height>(840 if kind=='event' else 1250), (title,png.height)
            if art_dir and title=='Lugia Raid Hour': assert 'official-artwork-249.png' in art_loaded
            if art_dir and title=='Summer Splash Timed Research':
                assert page.evaluate('posterArtwork')==['54.png','183.png','7.png'], art_loaded
                expect(page.get_by_role('heading',name='Summer Splash Timed Research',exact=True)).to_have_count(1)
                expect(page.get_by_role('heading',name='Summer Splash',exact=True)).to_have_count(0)
            if art_dir and title=='Winter Holiday':
                assert page.evaluate('posterArtwork')==['837.png','10074.png','582.png','615.png'], (page.evaluate('posterArtwork'), art_loaded)
                assert 'shiny-837.png' in art_loaded
            if title=='Gone Fishing':
                expect(page.get_by_role('heading',name='Gone Fishing',exact=True)).to_have_count(1)
                poster=json.loads(button.get_attribute('data-pc-infographic'))
                assert '19 Jan 2027' in poster['when'] and '10:00 am AEST' in poster['when'],poster
                assert '25 Jan 2027' in poster['when'] and '8:00 pm AEST' in poster['when'],poster
                assert 'Party Play' in poster['note'] and 'Stretchy Form Tatsugiri' in poster['note'],poster
                if art_dir: assert '10259.png' in page.evaluate('posterArtwork') and '978.png' not in page.evaluate('posterArtwork')
            if title=='Holiday Gift Timed Research':
                note='Log in on Friday 25 December to receive this research. Complete it and claim your rewards by 8:00 pm local time on Monday 28 December.'
                assert json.loads(button.get_attribute('data-pc-infographic'))['note']==note
                expect(page.get_by_text(note,exact=True)).to_be_visible()
                if art_dir:
                    assert page.evaluate('posterArtwork')==['837.png'], art_loaded
        share=page.get_by_role('button',name='Share infographic: Lugia',exact=True)
        cover=page.locator('#stage-gate')
        # System Save Image can settle the share without a window focus event.
        for mode in ['blur','cancel','hidden']:
            page.evaluate('mode=>{window.shareCase=mode;window.closeShareSheet=null}',mode)
            share.click()
            page.wait_for_function('()=>typeof window.closeShareSheet==="function"')
            expect(cover).to_be_visible()
            expect(share).to_be_hidden()
            with page.expect_response(lambda response:response.url==origin+'/session' and response.ok) if mode!='hidden' else page.expect_event('console',predicate=lambda m:m.text=='fixture is still hidden') as event:
                page.evaluate('()=>{window.closeShareSheet();if(document.hidden)console.log("fixture is still hidden");}')
            if mode=='hidden':
                expect(cover).to_be_visible()
                page.evaluate('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))')
            expect(cover).to_be_hidden(timeout=4000)
            expect(share).to_be_visible(timeout=4000)
            assert page.evaluate('stageRevision===0 && stageDraft===stageSaved')
        page.evaluate('window.shareCase="normal"')
        share.click()
        page.wait_for_function('()=>performance.now()-stageInfographicReturnedAt<600')
        with page.expect_response(lambda response:response.url==origin+'/session' and response.ok):
            page.evaluate('dispatchEvent(new Event("blur"))')
        expect(share).to_be_visible(timeout=4000)
        # Ordinary focus loss still locks until visible account revalidation.
        page.evaluate('window.dispatchEvent(new Event("blur"))')
        expect(cover).to_be_visible(timeout=3000)
        page.evaluate('window.dispatchEvent(new Event("focus"))')
        expect(share).to_be_visible(timeout=4000)
        if art_dir:
            assert {'official-artwork-252.png','official-artwork-249.png','shiny-249.png'}<=set(art_loaded), art_loaded
        assert page.evaluate('stageRevision===0 && stageDraft===stageSaved')
        # The end of play is not the end of the GO Pass claim window.
        page.get_by_role('button', name='News', exact=True).click()
        holiday = page.locator('article.event-tile').filter(
            has=page.get_by_role('heading', name='Winter Holiday', exact=True))
        for instant, claim in [('2026-12-28T19:59:59+10:00', False),
                               ('2026-12-28T20:00:00+10:00', True),
                               ('2026-12-30T19:59:59+10:00', True)]:
            page.clock.set_fixed_time(datetime.fromisoformat(instant))
            page.evaluate('renderLiveEvents()')
            expect(holiday).to_have_count(1)
            if claim:
                expect(holiday).to_contain_text('Claim rewards before')
                expect(holiday).to_contain_text('30 Dec')
                expect(holiday).to_contain_text('8:00 pm AEST')
                expect(holiday).not_to_contain_text('Shiny Rolycoly debuts')
                expect(holiday.get_by_role('button', name='Plan this event')).to_have_count(0)
                config = json.loads(holiday.get_by_role('button', name='Download infographic: Winter Holiday')
                                    .get_attribute('data-pc-infographic'))
                assert config['claimOnly'] is True and config['pokemon'] == []
                page.get_by_role('button', name='Today', exact=True).click()
                expect(holiday).to_have_count(0)
                page.get_by_role('button', name='News', exact=True).click()
            else:
                expect(holiday).to_contain_text('Shiny Rolycoly debuts')
                expect(holiday).not_to_contain_text('Claim rewards before')
        page.clock.set_fixed_time(datetime.fromisoformat('2026-12-30T20:00:00+10:00'))
        page.evaluate('renderLiveEvents()')
        expect(holiday).to_have_count(0)
        fishing = page.locator('article.event-tile').filter(
            has=page.get_by_role('heading', name='Gone Fishing', exact=True))
        for instant, claim in [('2027-01-25T19:59:59+10:00',False),('2027-01-25T20:00:00+10:00',True),
                               ('2027-01-27T19:59:59+10:00',True),('2027-01-27T20:00:00+10:00',None)]:
            page.clock.set_fixed_time(datetime.fromisoformat(instant))
            page.evaluate('renderLiveEvents()')
            expect(fishing).to_have_count(0 if claim is None else 1)
            if claim:
                expect(fishing).to_contain_text('Claim rewards before')
                expect(fishing).to_contain_text('27 Jan')
                expect(fishing).not_to_contain_text('Wishiwashi debuts')
            elif claim is False:
                expect(fishing).to_contain_text('Wishiwashi debuts')
                expect(fishing).not_to_contain_text('Claim rewards before')
        assert page.evaluate('stageRevision===0 && stageDraft===stageSaved')
        assert not any(method in ('POST','PUT','DELETE','PATCH') for method,_ in requests),requests
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: event and raid PNGs download in the signed-in owner layout without account or collection writes.')
