const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),ctx=vm.createContext({Date,URL,eventSafeDetail:x=>x,newsEventNorm:x=>String(x??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
vm.runInContext(src.slice(src.indexOf(' const chinglingEventId='),src.indexOf(' function openVerifiedHatchPlan(')),ctx);
vm.runInContext(src.slice(src.indexOf(' function eventCalendarRecord('),src.indexOf(' function eventCalendarButton(')),ctx);
const at=t=>Date.parse(t+'+10:00');
test('Deluxe item expiry reminders appear only after claiming closes and vanish exactly at item expiry',()=>{
 for(const [id,claim,expiry,title] of [
  ['go-pass-december-2026','2027-01-07T10:00:00','2027-01-12T10:00:00','Timed Incubator'],
  ['go-pass-january-2027','2027-02-04T10:00:00','2027-02-07T23:59:00','Lucky Trinket']]){
  const start=at(claim),end=at(expiry),rows=now=>ctx.verifiedRewardItemRows(now).filter(r=>r.id===id);
  assert.equal(rows(start-1).length,0);assert.equal(ctx.verifiedRewardClaimRows(start-1).filter(r=>r.id===id).length,1);
  const [r]=rows(start);
  assert.equal(r.start,start);assert.equal(r.end,end);assert.match(r.title,new RegExp(title));assert.match(r.note,/Only if you already claimed/);
  assert.equal(r.itemExpiryOnly,true);assert.equal(r.newsOnly,true);assert.equal(r.infoOnly,true);assert.equal(r.weekendFeature,false);assert.equal(r.pokemon.length,0);
  assert.equal(ctx.verifiedRewardClaimRows(start).filter(r=>r.id===id).length,0);assert.equal(ctx.verifiedPlayEvents(null,start).filter(r=>r.id===id).length,0);
  assert.equal(ctx.eventCalendarRecord(r,start),null);assert.equal(rows(end-1).length,1);assert.equal(rows(end).length,0);
 }
 const trinket=ctx.verifiedRewardItemRows(at('2027-02-05T00:00:00'))[0];
 assert.match(trinket.note,/Great Friend or higher.*not already a Lucky Friend.*does not increase trade distance/);
 const incubator=ctx.verifiedRewardItemRows(at('2027-01-08T00:00:00'))[0];
 assert.match(incubator.note,/Egg already inside will finish in a temporary single-use Incubator/);
});
