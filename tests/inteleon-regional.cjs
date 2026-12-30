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
