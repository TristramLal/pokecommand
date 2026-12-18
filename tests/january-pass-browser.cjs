const {chromium,devices}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const origin='http://127.0.0.1:48329';
const srv=spawn('python',['-m','http.server','48329','--bind','127.0.0.1'],{stdio:'ignore'});
(async()=>{
 let b;
 try{
  for(let i=0;i<30;i++){if(await fetch(origin).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100));}
  b=await chromium.launch({executablePath:process.env.FIXTURE_CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
  const ctx=await b.newContext({...devices['iPhone 13 Mini'],timezoneId:'Australia/Brisbane',serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const p=await ctx.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-21T08:00:00+10:00'));
  await p.goto(origin+(process.argv[2]||'/beta/'));
  await p.getByRole('button',{name:'News',exact:true}).click();
  const card=title=>p.locator('article.event-tile').filter({has:p.getByRole('heading',{name:title,exact:true})});
  const fish=card('Gone Fishing'),month=card('GO Pass: January');
  await fish.waitFor();await month.waitFor();assert.equal(await fish.count(),1);assert.equal(await month.count(),1);
  assert.match(await fish.innerText(),/Party Play encounters.*Stretchy Form Tatsugiri.*27 Jan at 8:00 pm AEST/);
  assert.match(await month.innerText(),/Reshiram.*4 Feb at 10:00 am AEST.*7 Feb at 11:59 pm AEST/);
  assert.equal(await p.locator('article').getByText('Max Battle Day',{exact:true}).count(),0);
  assert.match(await p.getByRole('heading',{name:'January dates announced'}).locator('..').innerText(),/Max Battle Day.*23 January/s);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const search=p.locator('#newsEventSearch'); await search.fill('Stretchy Tatsugiri');
  assert.equal(await fish.count(),1);assert.equal(await month.count(),0);
  await search.fill('');assert.equal(await month.count(),1);
  await p.clock.setFixedTime(new Date('2027-01-25T20:00:00+10:00'));
  await p.evaluate('renderLiveEvents()');assert.equal(await fish.count(),0);assert.equal(await month.count(),1);
  await p.clock.setFixedTime(new Date('2027-02-02T10:00:00+10:00'));
  await p.evaluate('renderLiveEvents()');assert.equal(await month.count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile News cards offline fallback, no duplicate placeholder, search, layout and end boundaries.');
 } finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
