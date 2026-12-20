"""The same appraisal spans an unreadable wide OCR pass without splitting."""
import os, subprocess, time
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

port=os.getenv('PC_BROWSER_FIXTURE_PORT','8848')
origin='http://127.0.0.1:'+port
webkit=os.getenv('PC_CARD_WEBKIT')=='1'
legacy=os.getenv('PC_VIDEO_HP_LEGACY')=='1'
server=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={
    **os.environ,'PC_BROWSER_FIXTURE_PORT':port,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_PAIRED_RELEASE_FIXTURE':'1'})
try:
    for _ in range(100):
        try: urlopen(origin+'/',timeout=.4)
        except HTTPError as error:
            assert error.code==403
            break
        except OSError: time.sleep(.1)
    else: raise AssertionError('fixture did not start')
    with sync_playwright() as pw:
        browser=(pw.webkit.launch(executable_path=os.getenv('PC_WEBKIT')) if webkit
                 else pw.chromium.launch(executable_path=os.getenv('PC_CHROMIUM')))
        for identity in ('A','B'):
            ctx=browser.new_context(viewport={'width':390,'height':845},is_mobile=True,has_touch=True)
            ctx.add_cookies([{'name':'fixture','value':identity,'url':origin}])
            ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((origin+'/','blob:'+origin+'/')) else r.abort())
            page=ctx.new_page()
            page.goto(origin+'/?collection=1')
            page.locator('html[data-stage-open]').wait_for(state='attached')
            report=page.evaluate("""async()=>{
             await bulkLoadOCR();
             const c=document.createElement('canvas');c.width=886;c.height=1920;
             const cx=c.getContext('2d');cx.fillStyle='#e3edf3';cx.fillRect(0,0,c.width,c.height);
             function drawHP(line){
              cx.fillStyle='#e3edf3';cx.fillRect(0,849,886,98);
              cx.fillStyle='#274b50';cx.font='500 27px Arial';cx.textAlign='center';cx.fillText(line,443,910);
             }
             const bars={atk:14,def:14,hp:12};const caught='This Zacian was caught.\\n';
             const originalCP=bulkReadCPHeader;
             bulkReadCPHeader=async()=>'';
             const rows=[];
             async function append(raw,t){
              const p={...(await bulkResolveFields(c,caught+raw,bars,{video:true})),...bars,time:t};
              if(!bulkMergeFrame(rows.at(-1),p,t))rows.push({...p,lastSeen:t,observations:1});
              return p;
             }
             try{
              drawHP('157 / 157 HP');
              await append('157 / 157 HP',13);
              const missed=await append('',13.9);
              await append('157 / 157 HP',14.7);
              const run=rows.map(row=>[row.maxHP,row.observations]);
              drawHP('158 / 158 HP');
              await append('',15.5); // second, distinct Pokémon with the same IVs
              drawHP('157 / 157 HP');
              const ambiguous=await append('157 / 157 HP\\n159 / 159 HP',16.3);
              drawHP('100 / 50 HP');
              const invalid=await append('',17);
              return {missed:missed.maxHP,run,combined:rows.map(row=>row.maxHP),
                       ambiguous:ambiguous.maxHP,invalid:invalid.maxHP,
                       writes:stageRevision,items:data.pokemon.length};
             }finally{bulkReadCPHeader=originalCP;c.width=0;c.height=0;}
            }""")
            if legacy:
                assert report['run']==[['157',1],['',1],['157',1]],report
            else:
                assert report=={'missed':'157','run':[['157',3]],
                                'combined':['157','158','',''],'ambiguous':'','invalid':'',
                                'writes':0,'items':0},report
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
print('PASS: '+('baseline splits the same appraisal into three' if legacy else 'both invited views keep three observations together and preserve different or uncertain HP'))
