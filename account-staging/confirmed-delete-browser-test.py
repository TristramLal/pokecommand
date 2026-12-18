"""Delete a photo-linked Pokémon using fictional data on loopback only."""
import hashlib, os, struct, subprocess, time, zlib
from urllib.error import HTTPError
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

origin='http://127.0.0.1:8794'
def chunk(tag,payload):
    return struct.pack('>I',len(payload))+tag+payload+struct.pack('>I',zlib.crc32(tag+payload))
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',1,1,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b'\0\xff\0\0'))+chunk(b'IEND',b'')
p=subprocess.Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1','PC_INCUMBENT_STORAGE_FIXTURE':'1'})
try:
 for _ in range(60):
    try: urlopen(origin+'/',timeout=.3)
    except HTTPError as e:
       assert e.code==403
       break
    except OSError: time.sleep(.1)
 else: raise RuntimeError('Fixture did not start')
 with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('PC_CHROMIUM'))
    def trainer(who):
       c=b.new_context(viewport={'width':320,'height':780},has_touch=True,is_mobile=True)
       c.add_cookies([{'name':'fixture','value':who,'url':origin}])
       c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
       return c,c.new_page()
    ctx,page=trainer('A')
    page.goto(origin+'/?collection=1')
    page.get_by_role('button',name='Pokémon',exact=True).click()
    for name in ('Eevee','Pikachu'):
       page.get_by_role('button',name='+ Add Pokémon').click()
       form=page.locator('#editform')
       form.locator('[name=name]').fill(name)
       form.locator('[name=stageAppraisal]').set_input_files({'name':'fixture.png','mimeType':'image/png','buffer':png})
       form.get_by_role('button',name='Save',exact=True).click()
    page.wait_for_function('stagePhotos.size===2')
    page.get_by_role('button',name='Save to account').click()
    expect(page.locator('#stage-status')).to_have_text('Account collection saved.')
    eve=page.evaluate("data.pokemon.find(p=>p.name==='Eevee').id")
    pika=page.evaluate("data.pokemon.find(p=>p.name==='Pikachu').id")
    tag=page.evaluate('stageAccount')
    rev=page.evaluate('stageRevision')
    _,stale=trainer('A')
    stale.goto(origin+'/?collection=1')
    other,_=trainer('B')
    def delete(target,name):
       target.get_by_role('button',name='Pokémon',exact=True).click()
       target.get_by_role('heading',name=name,exact=True).click()
       prompts=[]
       def approve(d):
          prompts.append(d.message)
          d.accept()
       target.once('dialog',approve)
       target.get_by_role('dialog').get_by_role('button',name='Delete',exact=True).click()
       assert prompts and 'saved appraisal photo' in prompts[0]
    delete(page,'Eevee')
    status=page.locator('#stage-status')
    wanted=page.evaluate("({revision:stageRevision,snapshot:{collection:data,profile:null,teams:[],photos:[]}})")
    encoded=page.evaluate('id=>encodeURIComponent(JSON.stringify([id]))',eve)
    h={'origin':origin,'x-stage-account':tag}
    denied=ctx.request.put(origin+'/metadata',headers=h,data=wanted)
    assert denied.status==400 and 'detach' in denied.json()['error']
    assert other.request.put(origin+'/metadata',headers={**h,'x-pc-confirmed-delete':encoded},data=wanted).status==409
    assert ctx.request.put(origin+'/metadata',headers={**h,'origin':'https://example.test','x-pc-confirmed-delete':encoded},data=wanted).status==403
    assert ctx.request.put(origin+'/confirmed-delete',headers={**h,'x-pc-confirmed-delete':encoded},data=wanted).status==404
    with page.expect_response(lambda r:r.url.endswith('/metadata') and r.request.method=='PUT') as saved:
       page.get_by_role('button',name='Save to account').click()
    assert saved.value.ok
    expect(status).to_have_text('Account collection saved.')
    assert page.evaluate('stageRevision')==rev+1
    delete(stale,'Pikachu')
    stale.get_by_role('button',name='Save to account').click()
    expect(stale.locator('#stage-status')).to_contain_text('newer data')
    page.reload()
    page.get_by_role('button',name='Pokémon',exact=True).click()
    expect(page.get_by_role('heading',name='Eevee',exact=True)).to_have_count(0)
    expect(page.get_by_role('heading',name='Pikachu',exact=True)).to_be_visible()
    assert page.evaluate('id=>!stageRemoteIds.has(id)',eve)
    r=ctx.request.get(origin+'/photo',params={'id':pika,'revision':rev+1},headers={'x-stage-account':tag})
    assert r.ok and hashlib.sha256(r.body()).digest()==hashlib.sha256(png).digest()
    assert ctx.request.get(origin+'/photo',params={'id':eve,'revision':rev+1},headers={'x-stage-account':tag}).status==404
    b.close()
finally: p.terminate();p.wait(timeout=5)
print('PASS: confirmed delete sync, preserved other photo, stale/device isolation and denied unconfirmed write.')
