from datetime import datetime
from pathlib import Path
import os,subprocess,time
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright
origin='http://127.0.0.1:8794'
for name,expected in [('','The text reader started. No files were used.'),('engine','loading the scanner engine'),('language','loading the English model')]:
 server=subprocess.Popen(['node',str(Path(__file__).with_name('browser-server.mjs'))],
  env={**os.environ,'PC_ACCOUNT_BETA_FIXTURE':'1','PC_OWNER_PANEL_FIXTURE':'1','PC_OCR_FIXTURE_FAIL_PHASE':name})
 try:
  for _ in range(80):
   try: urlopen(origin+'/',timeout=.3)
   except HTTPError as e:
    assert e.code==403
    break
   except OSError: time.sleep(.1)
  else:raise RuntimeError('loopback fixture did not start')
  with sync_playwright() as pw:
   webkit=os.environ.get('PC_BROWSER_ENGINE')=='webkit'
   browser=pw.webkit.launch() if webkit else pw.chromium.launch(executable_path=os.environ['PC_CHROMIUM'])
   ctx=browser.new_context(**pw.devices['iPhone 13'])
   ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
   ctx.add_cookies([{'name':'fixture','value':'A','url':origin}])
   page=ctx.new_page();page.clock.set_fixed_time(datetime.fromisoformat('2026-12-16T10:00:00+10:00'))
   statuses=[];requests=[];workers=[]
   page.on('response',lambda r:statuses.append((r.url.rsplit('/',1)[-1],r.status)) if '/account-ocr/' in r.url else None)
   page.on('request',lambda r:requests.append(r.method))
   page.on('worker',lambda w:workers.append(w.url))
   assert page.goto(origin+'/?collection=1').ok
   page.locator("html[data-stage-open]").wait_for(state="attached")
   page.evaluate('bulkGuide()')
   page.get_by_text('Scanner check',exact=True).click()
   page.get_by_role('button',name='Check text reader',exact=True).click()
   from playwright.sync_api import expect
   status=page.locator('#modal details').filter(has_text='Scanner check').get_by_role('status')
   expect(status).to_contain_text(expected,timeout=35000)
   out=status.inner_text()
   assert not page.locator('#bulkVideoFile').input_value()
   assert not page.locator('#bulkImageFiles').input_value()
   if name: assert any(code==503 for _,code in statuses),statuses
   else: assert all(code==200 for _,code in statuses),statuses
   assert sum(w.endswith('/account-ocr/worker.min.js') for w in workers)==1,workers
   assert page.locator('html').count()==1 and all(m=='GET' for m in requests),requests
   print(('WebKit' if webkit else 'Chromium'), name, out, statuses)
   browser.close()
 finally:server.terminate();server.wait(timeout=5)
