const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
let tested=0;
for(const file of ['index.html','beta/index.html']){
 const page=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 if(!page.includes('const winterHolidayEventId='))continue;
 tested++;
 const start=page.indexOf('const chinglingEventId='),end=page.indexOf(' function openVerifiedHatchPlan(',start);
 const ctx=vm.createContext({URL,newsEventNorm:s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),eventSafeDetail:s=>s});
 vm.runInContext(page.slice(start,end),ctx);
 const read=(id,now,feed=null)=>ctx.verifiedPlayEvents(feed,Date.parse(now)).find(e=>e.id===id);
 const holiday=read('winter-holiday-2026','2026-12-17T20:00:00+10:00'),newYear=read('new-years-2027','2026-12-17T20:00:00+10:00');
 assert.equal(holiday.start,Date.parse('2026-12-22T00:00Z'));
 assert.equal(holiday.end,Date.parse('2026-12-28T10:00Z'));
 assert.match(holiday.note,/Rank 1.*Rank 20.*8:00 pm AEST on 30 Dec/);
 if(ctx.verifiedRewardClaimRows){
  const expiry=Date.parse('2026-12-30T10:00Z');
  assert.equal(ctx.verifiedRewardClaimRows(holiday.end-1).length,0);
  for(const now of [holiday.end,expiry-1]){
   const rows=ctx.verifiedRewardClaimRows(now);
   assert.equal(rows.length,1);
   assert.equal(rows[0].id,holiday.id);
   assert.equal(rows[0].url,holiday.url);
   assert.equal(rows[0].end,expiry);
   assert.equal(rows[0].newsOnly,true);
   assert.equal(rows[0].infoOnly,true);
   assert.equal(rows[0].claimOnly,true);
   assert.equal(read(holiday.id,new Date(now).toISOString()),undefined);
  }
  assert.equal(ctx.verifiedRewardClaimRows(expiry).length,0);
 }
 assert.equal(newYear.start,Date.parse('2026-12-29T00:00Z'));
 assert.equal(newYear.end,Date.parse('2027-01-04T10:00Z'));
 assert.match(newYear.note,/Research.*8:00 pm AEST on 4 Jan.*4:00 am AEST on 30 Dec/);
 for(const e of [holiday,newYear]){
  assert.equal(e.timeZone,'Australia/Brisbane');
  assert.equal(e.weekendFeature,false);
  assert.equal(read(e.id,new Date(e.end).toISOString()),undefined);
 }
 const labels=[['Winter Holiday',holiday,'winter-holiday'],['New Year’s 2027',newYear,'new-year'],["New Years 2027",newYear,'new-year']];
 for(const [title,ours,kind] of labels){
  assert.equal(ctx.verifiedPlayFeedKind({title,start:ours.start}),kind);
  assert.equal(ctx.verifiedPlayFeedKind({title,start:ours.start+370*86400000}),'');
 }
 assert.equal(ctx.verifiedPlayFeedKind({title:'Winter Holiday: Bonus Pass',start:holiday.start}),'');
 console.log('Verified mobile News holiday windows and exact feed de-duplication: '+file);
}
assert(tested>0);
