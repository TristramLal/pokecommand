"""Three synthetic signed-in devices, no network traffic outside the fixture."""
import os
import time
from subprocess import Popen
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect

BASE='http://127.0.0.1:8794'
server=Popen(['node','account-staging/browser-server.mjs'],env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_FRIENDS_FIXTURE':'1'})
try:
 for _ in range(70):
    try: urlopen(BASE+'/friends/',timeout=.6)
    except HTTPError as result:
       assert result.code==403
       break
    except OSError: time.sleep(.08)
 else: raise AssertionError('Loopback fixture did not start')
 with sync_playwright() as w:
    browser=w.chromium.launch()
    def device(account):
       c=browser.new_context(viewport={'width':320,'height':680},is_mobile=True,has_touch=True)
       c.route('**/*',lambda route:route.continue_() if route.request.url.startswith(BASE+'/') else route.abort())
       c.add_cookies([{'name':'fixture','value':account,'url':BASE}])
       return c,c.new_page()
    def section(page,name):
       return page.locator('.card').filter(has=page.get_by_role('heading',name=name,exact=True))
    def code(page):
       return page.locator('code').inner_text().replace('-','')
    def open_friends(page):
       page.goto(BASE+'/friends/')
       expect(page.get_by_role('heading',name='Friends',exact=True)).to_be_visible()
    def opt_in(page,name):
       page.get_by_label('Friends display name').fill(name)
       page.get_by_role('button',name='Create friend code').click()
       expect(page.locator('code')).to_be_visible()
    def invite(page,friend):
       page.get_by_label('Their PokéCommand friend code').fill(friend)
       page.get_by_role('button',name='Send request').click()
       expect(page.get_by_role('status')).to_contain_text('Request checked')
    c1,a=device('A'); c2,b=device('B'); c3,c=device('C'); no,d=device('D')
    assert d.goto(BASE+'/friends/').status==403
    assert no.request.get(BASE+'/friends/state').status==403
    no.close()
    a.goto(BASE+'/?collection=1')
    a.get_by_role('button',name='Account',exact=True).click()
    assert a.evaluate('stageDraft')==0
    count=len(c1.pages)
    a.get_by_role('button',name='Friends',exact=True).click()
    expect(a.get_by_role('heading',name='Friends',exact=True)).to_be_visible()
    assert len(c1.pages)==count
    assert a.url==BASE+'/?collection=1'
    expect(a.locator('#view')).to_be_hidden()
    a.get_by_role('button',name='Back to PokéCommand',exact=True).click()
    expect(a.locator('#view')).to_be_visible()
    a.get_by_role('button',name='Friends',exact=True).click()
    assert a.evaluate('stageDraft')==0
    fa=a
    opt_in(fa,'Fixture Aurora')
    open_friends(b);opt_in(b,'Fixture Birch');bc=code(b)
    fa.bring_to_front()
    invite(fa,bc)
    expect(section(fa,'Sent requests')).to_contain_text('Fixture Birch')
    expect(section(fa,'Your friends')).not_to_contain_text('Fixture Birch')
    open_friends(c);opt_in(c,'Fixture Cedar');cc=code(c)
    expect(c.locator('main')).not_to_contain_text('Fixture Aurora')
    expect(c.locator('main')).not_to_contain_text('Fixture Birch')
    b.bring_to_front()
    b.get_by_role('button',name='Refresh Friends').click()
    inc=section(b,'Incoming requests')
    expect(inc).to_contain_text('Fixture Aurora')
    inc.get_by_role('button',name='Accept',exact=True).click()
    expect(section(b,'Your friends')).to_contain_text('Fixture Aurora')
    fa.bring_to_front()
    fa.get_by_role('button',name='Refresh Friends').click()
    expect(section(fa,'Your friends')).to_contain_text('Fixture Birch')
    expect(section(fa,'Sent requests')).not_to_contain_text('Fixture Birch')
    assert fa.evaluate('document.documentElement.scrollWidth<=innerWidth')
    expect(fa.get_by_role('button',name='Refresh Friends')).to_be_visible()
    b.bring_to_front()
    b.once('dialog',lambda dlg:dlg.accept())
    section(b,'Your friends').get_by_role('button',name='Block',exact=True).click()
    expect(section(b,'Blocked trainers')).to_contain_text('Fixture Aurora')
    fa.bring_to_front()
    fa.get_by_role('button',name='Refresh Friends').click()
    expect(section(fa,'Your friends')).not_to_contain_text('Fixture Birch')
    fa.get_by_label('Their PokéCommand friend code').fill(bc)
    fa.get_by_role('button',name='Send request').click()
    expect(fa.get_by_role('status')).to_contain_text('Could not send a request')
    # An old page must not write to a different signed-in account.
    c1.add_cookies([{'name':'fixture','value':'C','url':BASE}])
    fa.once('dialog',lambda dlg:dlg.accept())
    fa.get_by_role('button',name='Reset code',exact=True).click()
    expect(fa.get_by_role('status')).to_contain_text('Sign-in changed')
    expect(fa.locator('code')).to_have_count(0)
    fa.get_by_role('button',name='Refresh Friends').click()
    expect(fa.locator('code')).to_have_text('-'.join(cc[i:i+5] for i in range(0,len(cc),5)))
    b.bring_to_front()
    expect(section(b,'Blocked trainers')).to_contain_text('Fixture Aurora')
    b.once('dialog',lambda dlg:dlg.accept())
    b.get_by_role('button',name='Turn off Friends',exact=True).click()
    expect(b.get_by_role('heading',name='Create your Friends profile')).to_be_visible()
    expect(b.locator('code')).to_have_count(0)
    opt_in(b,'Fixture Birch')
    assert code(b)!=bc
    expect(section(b,'Blocked trainers')).to_contain_text('Fixture Aurora')
    c1.close();c2.close();c3.close();browser.close()
 print('PASS: mobile Friends keeps requests and codes private, verifies consent, and blocks new requests.')
finally:
 server.terminate()
 server.wait(timeout=10)
