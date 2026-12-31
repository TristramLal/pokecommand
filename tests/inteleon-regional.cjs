const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
for(const file of ['index.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const extract=(a,b)=>{const x=html.indexOf(a),y=html.indexOf(b,x+1);assert.ok(x>=0&&y>x);return html.slice(x,y)};
 const scripts=extract("function knownOverseasEventLocation(","function eventArtwork(")+extract(" function toxtricityJanuaryNews("," function januaryDateNoticeRows(")+extract(" const chinglingEventId="," function openVerifiedHatchPlan(")+extract(" function weekendBounds("," const weekendPopupSeen=");
 const ctx=vm.createContext({URL,eventSafeDetail:x=>x,cloneRaidUmbrella:()=>false,
   newsEventNorm:x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
 vm.runInContext(scripts,ctx);
 const id='gigantamax-inteleon-makeup-2027';
 assert.equal(ctx.verifiedPlayEvents(null,Date.parse("2026-12-15T08:00:00Z")).some(e=>e.id===id),false);
 for(const [tz,first] of Object.entries({'Australia/Brisbane':'04:00','Australia/Sydney':'03:00','Asia/Singapore':'06:00','Pacific/Kiritimati':'00:00'})){
  process.env.TZ=tz;
  const feed={checked:Date.now(),events:[{title:'Gigantamax Inteleon returns in a special Max Battle event.',url:'https://www.pokemongo.com/news/gmax-inteleon-returns',start:Date.parse('2027-01-17T04:00Z'),end:Date.parse('2027-01-17T07:00Z')}]};
  const at=new Date(2027,0,17,13).getTime();feed.checked=at;
  const rows=ctx.verifiedPlayEvents(feed,at).filter(r=>r.id===id);assert.equal(rows.length,1,tz);assert.equal(new Date(rows[0].start).toISOString(),'2027-01-17T'+first+':00.000Z');
  assert.equal(ctx.verifiedPlayFeedKind(feed.events[0]),'inteleon-makeup');
  assert.equal(rows[0].guideTitle,'Inteleon battle and particle guide');
  assert.deepEqual(Array.from(rows[0].pokemon),['Gigantamax Inteleon']);
  assert.match(rows[0].note,/2–5 pm local/);
  const guide=rows[0].infographicBonuses.join(' ');
  assert.match(guide,/8× Max Particles.*1,600 daily collection limit.*not a storage limit/);
  assert.match(guide,/Midnight–5 pm local.*one-quarter distance.*Nearby particles first/);
  assert.match(guide,/three Special Trades.*resets trained Max Moves/);
  assert.match(guide,/10 am–7 pm AEST.*Separate from battle hours/);
  assert.match(guide,/No new tickets.*original research and bonuses/);
  assert.match(rows[0].guideNote,/1,693 CP is the hundo.*exact Shiny odds are not confirmed/);
  for(const invalid of [NaN,undefined,null,'','not a date']){
   assert.equal(ctx.verifiedPlayFeedKind({...feed.events[0],start:invalid}),'');
  }
  assert.equal(ctx.regionalInteleonEvent(NaN),null);
  assert.equal(ctx.verifiedPlayFeedKind({...feed.events[0],title:'Max Battle Day',url:'https://pokemongo.com/events/max-battle-day',start:Date.parse('2027-01-23T04:00Z')}),'');
  assert.equal(ctx.weekendHighlights(+new Date(2027,0,16,20),feed,[]).some(e=>e.id===id),false);
  assert.equal(ctx.weekendHighlights(at,feed,[]).filter(e=>e.id===id).length,1);
  assert.equal(ctx.weekendHighlights(+new Date(2027,0,17,17),feed,[]).some(e=>e.id===id),false);
 }
 for(const tz of ['America/Los_Angeles','Europe/London','Asia/Bangkok']){
  process.env.TZ=tz;
  const when=+new Date(2027,0,17,13);
  assert.equal(ctx.verifiedPlayEvents(null,when).some(e=>e.id===id),false,tz);
 }
}
console.log('Regional Inteleon schedule, alias dedupe and Sunday-only local popup checks passed');
const {test}=require('node:test');
test('Inteleon regional infographic has exact battle window, particle advice and artwork',()=>{
 process.env.TZ='Australia/Brisbane';
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),now=Date.parse('2027-01-15T09:00:00+10:00');
 const nodes={todayEvent:{},liveEvents:{}};
 const ctx=vm.createContext({Date:class extends Date{static now(){return now}},tab:'News',document:{getElementById:id=>nodes[id]},eventFeedError:'',eventFeed:null,esc:String,URL,RaidSchedule:require('../raid-schedule.js')});
 vm.runInContext(html.slice(html.indexOf('function isDashboardEvent('),html.indexOf('async function refreshLiveEvents(')),ctx);
 ctx.renderLiveEvents();
 assert.match(nodes.liveEvents.innerHTML,/Inteleon battle and particle guide/);
 assert.match(nodes.liveEvents.innerHTML,/1,600 daily collection limit/);
 const e=ctx.verifiedPlayEvents(null,now).find(e=>e.id==='gigantamax-inteleon-makeup-2027');
 assert.equal(e.start,Date.parse('2027-01-17T04:00Z'));assert.equal(e.end,Date.parse('2027-01-17T07:00Z'));
 vm.runInContext('infographicButton = x => x',ctx);
 const {eventCard,draw}=require('../infographics.js'),card=eventCard(ctx.eventInfographic(e,e.url));
 assert.deepEqual(card.artwork.map(x=>x.name),['Gigantamax Inteleon']);
 const highlights=card.parts.find(([key])=>key==='Highlights')[1];
 assert.match(highlights,/8× Max Particles.*1,600 daily collection limit/);
 assert.match(highlights,/No new tickets/);
 assert.match(card.parts.find(([key])=>key==='What to know')[1],/1,693 CP is the hundo/);
 const draws=[],images=[],gradient={addColorStop(){}};
 const context=new Proxy({font:'',measureText(t){return {width:String(t).length*(Number(/(\d+)px/.exec(this.font)?.[1])||29)*.6}},fillText(t,x,y){draws.push({t,x,y})},drawImage(...a){images.push(a)},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get(o,k){return k in o?o[k]:()=>{}}});
 const canvas={getContext:()=>context};
 draw(canvas,card,card.artwork.map(subject=>({subject,image:{naturalWidth:100,naturalHeight:100}})));
 assert.equal(images.length,1);
 assert.match(draws.map(d=>d.t).join(' '),/1,693 CP is the hundo/);
 assert.ok(draws.every(d=>d.y>=0&&d.y<canvas.height));
});
