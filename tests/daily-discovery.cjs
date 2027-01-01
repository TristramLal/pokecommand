const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({isDashboardEvent:e=>e.visible===true,esc:value=>String(value).replace(/[&<">]/g,'')});
vm.runInContext(html.slice(html.indexOf('function dailyDiscoveryToday('),html.indexOf('function renderLiveEvents(')),ctx);
const at=s=>Date.parse(s+'+10:00');
test('community discovery notes are January-only, Queensland-day bounded, deduplicated and not events',()=>{
 let count=0;
 for(let day=1;day<=31;day++){
  const str='2027-01-'+String(day).padStart(2,'0'),now=at(str+'T00:00:00'),weekday=new Date(now+36000000).getUTCDay();
  const row=ctx.dailyDiscoveryToday(now,null);
  assert.equal(!!row,weekday===5||weekday===0,str);
  if(row){
   count++;assert.equal(row.title,weekday===5?'Friendship Friday':'Scenic Sunday');
   const markup=ctx.dailyDiscoveryTodayMarkup(now,null);
   assert.match(markup,/Community-reported · Queensland today/);
   assert.match(markup,/Bonuses may change/);
   assert.doesNotMatch(markup,/calendar|pop-up|data-event-card-key|event-plan-key|Official details/);
   assert.equal(ctx.dailyDiscoveryToday(now,{events:[{title:row.title,start:now,end:now+86400000,visible:true}]}),null);
   assert.equal(ctx.dailyDiscoveryToday(now,{events:[{title:row.title,start:now-86400000,end:now}]}).title,row.title);
   assert.equal(ctx.dailyDiscoveryToday(now,{events:[{title:row.title,start:now,end:now+86400000,visible:false}]}).title,row.title);
   assert.equal(ctx.dailyDiscoveryToday(now,{events:[{title:row.title,start:now,end:now+86400000,visible:true,newsOnly:true}]}).title,row.title);
   assert.equal(ctx.dailyDiscoveryToday(now+86399999,null).title,row.title);
  }
 }
 assert.equal(count,10);
 assert.equal(ctx.dailyDiscoveryToday(at('2026-12-27T12:00:00'),null),null);
 assert.equal(ctx.dailyDiscoveryToday(at('2027-02-05T12:00:00'),null),null);
 assert.equal(ctx.dailyDiscoveryToday(NaN,null),null);
 assert.match(html,/\+dailyDiscoveryTodayMarkup\(now,eventFeed\)\+error\+notice/);
});
