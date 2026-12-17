"""Local fake signed-in A/B identities only. The actual buyer never uploads a file."""
from subprocess import Popen
from time import sleep
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect
import os, json

base='http://127.0.0.1:8794'
pokemon=[{'id':'shared','name':'Eevee','cp':100,'atk':0,'def':15,'hp':15},
         {'id':'made-up-source','name':'Eevee','cp':100,'atk':0,'def':15,'hp':15}]
source={'format':'pokecommand-backup','version':2,'records':{'version':1,'pokemon':pokemon,'hunts':[],'community':[]},'photos':[],'teams':[]}
blob={'name':'fixture.json','mimeType':'application/json','buffer':json.dumps(source).encode()}
with Popen(['node','account-staging/browser-server.mjs']) as server:
    try:
        for _ in range(90):
            try: urlopen(base+'/compare/',timeout=.3)
            except HTTPError as e:
                assert e.code==403
                break
            except OSError: sleep(.05)
        else: raise AssertionError('Fixture not ready')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
            for user,width,wanted in [('A',320,'1 Pokémon'),('B',1050,'2 Pokémon')]:
                ctx=browser.new_context(viewport={'width':width,'height':780},has_touch=width<500,is_mobile=width<500)
                ctx.add_cookies([{'name':'fixture','value':user,'url':base}])
                account=ctx.request.get(base+'/session').json()['account']
                if user=='A':
                    state={'revision':0,'snapshot':{'collection':{'version':1,'pokemon':[pokemon[0]],'hunts':[],'community':[{'id':'fixture-meet','name':'NOT_FOR_HTML','date':'2026-12-24T10:00','place':'Fixture','notes':''}]},'profile':{'version':1,'name':'SECRET_PROFILE','level':40},'photos':[],'teams':[]}}
                    wr=ctx.request.put(base+('/metadata' if os.environ.get('PC_ACCOUNT_BETA_FIXTURE')=='1' else '/state'),data=state,headers={'Origin':base,'x-stage-account':account})
                    assert wr.ok,wr.text()
                assert ctx.request.post(base+'/compare/',data={'would':'send'}).status==405
                page=ctx.new_page(); errors=[]; requests=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.on('request',lambda req:requests.append((req.method,req.url)))
                page.clock.install()
                response=page.goto(base+'/compare/')
                assert response.ok
                html=response.text()
                assert not any(s in html for s in ['NOT_FOR_HTML','SECRET_PROFILE', '"name":"Eevee"',account])
                assert "connect-src 'none'" in response.headers['content-security-policy']
                assert "form-action 'none'" in response.headers['content-security-policy']
                assert len(requests)==1,requests
                ctx.set_offline(True)
                page.locator('#source').set_input_files(blob)
                expect(page.locator('#adds')).to_contain_text(wanted)
                expect(page.locator('#matches')).to_have_text(('1' if user=='A' else '0')+' possible repeat scan(s), still counted as additions.')
                assert len(requests)==1,requests
                page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))")
                expect(page.locator('#results')).to_be_hidden()
                expect(page.locator('#adds')).to_have_text('')
                expect(page.get_by_role('status')).to_contain_text('Comparison cleared')
                page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
                expect(page.locator('#source')).to_be_enabled()
                page.locator('#source').set_input_files(blob)
                expect(page.locator('#adds')).to_contain_text(wanted)
                assert len(requests)==1,requests
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                # Pause a real local file read, hide the app, then release the stale work.
                page.locator('#clear').click()
                page.evaluate('''() => {
                    const original=File.prototype.text;
                    File.prototype.text=function(){
                      return new Promise(resolve=>{document.documentElement.setAttribute('data-fixture-read-paused','yes');window.fixtureFinishBackup=async()=>{
                        File.prototype.text=original;
                        document.documentElement.removeAttribute('data-fixture-read-paused');
                        resolve(await original.call(this));
                      };});
                    };
                }''')
                page.locator('#source').set_input_files(blob)
                expect(page.locator('html')).to_have_attribute('data-fixture-read-paused','yes')
                page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))")
                expect(page.get_by_role('status')).to_contain_text('Comparison cleared')
                page.evaluate("window.fixtureFinishBackup()")
                page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
                expect(page.locator('#results')).to_be_hidden()
                expect(page.locator('#adds')).to_have_text('')
                page.locator('#source').set_input_files(blob)
                expect(page.locator('#adds')).to_contain_text(wanted)
                page.locator('#clear').click()
                expect(page.locator('#results')).to_be_hidden()
                page.get_by_label('Also compare trainer profile and meetups').check()
                enriched={**source,'stagingProfile':{'version':1,'name':'Incoming Sample','level':41},
                          'records':{**source['records'],'community':[{'id':'fixture-meet','name':'Changed','date':'2026-12-24T10:00','place':'Fixture','notes':''}]}}
                page.locator('#source').set_input_files({**blob,'buffer':json.dumps(enriched).encode()})
                field='#conflicts' if user=='A' else '#adds'
                expect(page.locator(field)).to_contain_text('1 trainer profile, 1 meetup')
                assert len(requests)==1,requests
                page.get_by_label('Also compare trainer profile and meetups').uncheck()
                expect(page.locator('#results')).to_be_hidden()
                page.locator('#source').set_input_files(blob)
                expect(page.locator('#results')).to_be_visible()
                page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
                page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
                expect(page.locator('#results')).to_be_hidden()
                expect(page.locator('#source')).to_be_disabled()
                assert len(requests)==1 and not errors,(requests,errors)
                for index in range(2):
                    ctx.set_offline(False)
                    timer_page=ctx.new_page()
                    timer_page.clock.install()
                    timer_page.on('pageerror',lambda e:errors.append(str(e)))
                    timer_page.on('request',lambda req:requests.append((req.method,req.url)))
                    timer_page.goto(base+'/compare/')
                    ctx.set_offline(True)
                    timer_page.locator('#source').set_input_files(blob)
                    expect(timer_page.locator('#results')).to_be_visible()
                    count=len(requests)
                    timer_page.evaluate("dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))")
                    expect(timer_page.locator('#results')).to_be_visible()
                    if index==0:
                        timer_page.clock.fast_forward(16*60*1000)
                    else:
                        timer_page.clock.set_system_time(int(timer_page.evaluate('Date.now()'))+16*60*1000)
                        timer_page.evaluate("document.dispatchEvent(new Event('visibilitychange'));dispatchEvent(new Event('focus'))")
                    expect(timer_page.locator('#results')).to_be_hidden()
                    expect(timer_page.locator('#source')).to_be_disabled()
                    expect(timer_page.get_by_role('status')).to_contain_text('Refresh the destination snapshot')
                    assert len(requests)==count and not errors,(requests,errors)
                    timer_page.close()
                ctx.set_offline(False)
                latest=ctx.request.get(base+'/state',headers={'x-stage-account':account}).json()
                assert latest['revision']==(1 if user=='A' else 0)
                ctx.close()
            browser.close()
        print('PASS: private A/B comparison, 320/1050px, offline file selection, no source HTTP requests, unchanged state and Back clears result.')
    finally: server.terminate()
