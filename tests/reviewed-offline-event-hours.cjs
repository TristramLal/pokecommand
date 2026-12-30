const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8'),RaidSchedule=require('../raid-schedule.js');
class FixtureDate extends Date{static current=Date.parse('2027-01-06T17:30:00+10:00');static now(){return this.current}}
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const ctx=vm.createContext({URL,Date:FixtureDate,esc,RaidSchedule});
vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
const at=s=>Date.parse(s+'+10:00');
const raids=(now,feed=null)=>ctx.verifiedPlayEvents(feed,now).filter(e=>e.category==='Raid Hour');
test('publisher January Raid Hours remain available offline with precise Brisbane boundaries and exact shiny eligibility',()=>{
 const expected=[['06','Mega Latios Raid Hour',['Mega Latios'],'Mega'],['13','Mega Latias Raid Hour',['Mega Latias'],'Mega'],['20','Raikou, Entei, and Suicune Raid Hour',['Raikou','Entei','Suicune'],'5★'],['27','Reshiram Raid Hour',['Reshiram'],'5★']];
 for(const [day,title,mons,kind] of expected){
  const start=at('2027-01-'+day+'T18:00:00'),end=at('2027-01-'+day+'T19:00:00');
  const now=start-7*86400000,event=raids(now).find(e=>e.title===title);
  assert.ok(event,title);assert.equal(event.start,start);assert.equal(event.end,end);
  assert.deepEqual(Array.from(event.pokemon),mons);assert.equal(event.timeZone,'Australia/Brisbane');
  assert.equal(event.weekendFeature,false);assert.equal(ctx.isDashboardEvent(event),true);
  assert.equal(event.url,'https://www.pokemongo.com/news/monthly-content-update-jan2027');
  assert.match(event.infographicBonuses[0],new RegExp(kind.replace('★','★')));assert.match(event.infographicBonuses[1],/Shiny possible; exact event rate unconfirmed/);
  assert.ok(!raids(end).some(e=>e.id===event.id));
  const feed={title,category:'Raid Hour',start,end,url:'https://leekduck.com/events/raidhour202701'+day+'/'};
  assert.equal(ctx.verifiedPlayFeedKind(feed),event.feedKind);
  assert.equal(raids(now,{events:[feed,feed]}).filter(e=>e.id===event.id).length,1);
  for(const altered of [{...feed,start:start+60000},{...feed,end:end+60000},{...feed,title:'Other Raid Hour'},{...feed,url:'https://other.invalid/events/raidhour202701'+day+'/'}])assert.equal(ctx.verifiedPlayFeedKind(altered),'');
 }
 const near=raids(at('2026-12-30T19:30:00'));
 assert.deepEqual(Array.from(near,e=>e.title),['Mega Latios Raid Hour','Mega Latias Raid Hour']);
 assert.equal(raids(at('2026-12-01T00:00:00')).length,0);
});
test('offline Raid Hour Today card retains official source, countdown, art metadata and calendar action',()=>{
 const event=raids(FixtureDate.now()).find(e=>e.title==='Mega Latios Raid Hour');ctx.tab='Today';
 const html=ctx.renderEventTile(event,true);
 assert.match(html,/data-event-type="raid"/);assert.match(html,/Mega Latios<\/h3>/);
 assert.match(html,/data-event-countdown-start="\d+"/);assert.equal(ctx.eventSessionCountdown(event.start,event.end,FixtureDate.now()),'Starts in 30m');
 assert.match(html,/Official details/);assert.match(html,/Add to calendar: Mega Latios Raid Hour/);
 const payload=JSON.parse(html.match(/data-pc-infographic="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
 assert.deepEqual(payload.pokemon,['Mega Latios']);assert.match(payload.bonuses[1],/exact event rate unconfirmed/);
 const record=ctx.eventCalendarRecord(event,FixtureDate.now());assert.equal(record.end-record.start,3600000);
 assert.match(record.description,/Official event:/);
});
test('reviewed Max Monday cards appear without feed and do not duplicate exact existing cards',()=>{
 const now=at('2027-01-03T19:00:00');FixtureDate.current=now;const cards=ctx.offlineMaxMondayCards(null,now);
 assert.deepEqual(Array.from(cards,e=>e.title),['Dynamax Roggenrola during Max Monday','Dynamax Slowpoke during Max Monday']);
 const one=cards[0];assert.equal(one.start,at('2027-01-04T06:00:00'));assert.equal(one.end,at('2027-01-04T21:00:00'));
 assert.equal(ctx.isDashboardEvent(one),true);assert.ok(RaidSchedule.maxMondayGuide(one));
 assert.equal(ctx.offlineMaxMondayCards({events:[one]},now).filter(x=>x.title===one.title).length,0);
 assert.equal(ctx.offlineMaxMondayCards({events:[{...one,end:one.end+60000}]},now).filter(x=>x.title===one.title).length,1);
 assert.equal(ctx.offlineMaxMondayCards(null,one.end).filter(x=>x.title===one.title).length,0);
 ctx.tab='Today';const html=ctx.renderEventTile(one,true);
 assert.match(html,/data-event-type="max"/);assert.match(html,/data-event-countdown-start/);assert.match(html,/Reviewed community schedule/);assert.doesNotMatch(html,/Official details/);
 assert.match(html,/100% IV CP: 688/);assert.match(html,/Add to calendar:/);
 assert.match(ctx.eventCalendarRecord(one,now).description,/Community event listing:/);
 assert.doesNotMatch(html,/3★|5★|6★/); // tier is not announced
});
