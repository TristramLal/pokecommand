const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const htmlSafe=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
test('January Community Day late guide is a News-only continuation, not a calendar event or popup',()=>{
 let now=0;
 const nodes={todayEvent:{},liveEvents:{}};
 const ctx=vm.createContext({Date:class extends Date{static now(){return now}},tab:'News',document:{getElementById:id=>nodes[id]},eventFeedError:'',eventFeed:null,esc:htmlSafe,URL,TextEncoder});
 vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
 for(const [name,date,slug] of [['Treecko','2027-01-02','january-communitydayclassic2027'],['Charcadet','2027-01-16','january-communityday2027']]){
  const start=Date.parse(date+'T14:00:00+10:00'),mainEnd=Date.parse(date+'T17:00:00+10:00'),lateEnd=Date.parse(date+'T21:00:00+10:00');
  now=mainEnd-1;
  const original=ctx.verifiedPlayEvents(null,now).find(e=>e.title.startsWith(name)),key=ctx.eventCardKey(original);
  assert.ok(original);assert.equal(original.start,start);assert.equal(original.end,mainEnd);
  const calendar=ctx.eventCalendarRecord(original,now);assert.equal(calendar.end,mainEnd);
  assert.match(ctx.eventCalendarIcs(calendar,now),/DTEND:202701(?:02|16)T070000Z/);
  assert.equal(ctx.verifiedCommunityBonusRows(now).filter(e=>e.title.startsWith(name)).length,0);
  for(const t of [mainEnd,lateEnd-1]){
   now=t;
   assert.equal(ctx.verifiedPlayEvents(null,now).filter(e=>e.title.startsWith(name)).length,0);
   const phase=ctx.verifiedCommunityBonusRows(now).filter(e=>e.title.startsWith(name));
   assert.equal(phase.length,1);const event=phase[0];
   assert.equal(ctx.eventCardKey(event),key);assert.equal(event.start,mainEnd);assert.equal(event.end,lateEnd);
   assert.equal(event.newsOnly,true);assert.equal(event.infoOnly,true);assert.equal(event.weekendFeature,false);
   assert.equal(ctx.eventCalendarRecord(event,now),null);assert.equal(ctx.eventCalendarButton(event),'');
   assert.match(event.note,/main Community Day.*ended.*9 pm AEST/i);
   assert.match(event.note,/regular Lures last one hour/);assert.doesNotMatch(event.note,/3× catch|2× catch/);
   if(name==='Treecko')assert.match(event.note,/Frenzy Plant/);
   else{assert.match(event.note,/Armor Cannon.*Bitter Blade/);assert.match(event.note,/half the Stardust cost.*two Special Trades/)}
   const payload=ctx.eventInfographic(event,event.url);
   assert.match(payload,/Remaining bonuses until/);
   const feedEvent={title:original.feedTitle,start,end:mainEnd,url:'https://leekduck.com/events/'+slug+'/',category:original.category};
   ctx.eventFeed={checked:now,events:[feedEvent]};ctx.tab='News';
   ctx.renderLiveEvents();
   assert.match(nodes.liveEvents.innerHTML,/Remaining bonuses/);
   assert.equal((nodes.liveEvents.innerHTML.match(new RegExp('data-event-card-key="'+key+'"','g'))||[]).length,1);
   const card=nodes.liveEvents.innerHTML.match(new RegExp('<article[^>]*data-event-card-key="'+key+'"[\\s\\S]*?<\\/article>'))?.[0];
   assert.ok(card);assert.match(card,/Community Day bonuses/);assert.doesNotMatch(card,/Add to calendar|Plan this event|3× catch|2× catch/);
   ctx.tab='Today';ctx.renderLiveEvents();
   assert.doesNotMatch(nodes.todayEvent.innerHTML+nodes.liveEvents.innerHTML,new RegExp('data-event-card-key="'+key+'"'));
  }
  now=lateEnd;assert.equal(ctx.verifiedCommunityBonusRows(now).filter(e=>e.title.startsWith(name)).length,0);
  ctx.tab='News';ctx.renderLiveEvents();
  assert.doesNotMatch(nodes.liveEvents.innerHTML,new RegExp('data-event-card-key="'+key+'"'));
 }
});
