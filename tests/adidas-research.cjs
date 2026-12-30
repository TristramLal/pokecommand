const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({URL,Date,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
const start=Date.parse('2026-09-25T10:00:00+10:00'),pickup=Date.parse('2027-01-15T20:00:00+10:00'),end=Date.parse('2027-02-13T20:00:00+10:00');
const id='adidas-research-2026',feedRow={title:'adidas × Pokémon Timed Research',category:'Research',start,end:pickup,url:'https://leekduck.com/events/pokemon-x-adidas-2026/'};
test('adidas acquisition guide is one News-only event with exact source, pickup and separate completion deadlines',()=>{
 assert.equal(ctx.verifiedPlayFeedKind(feedRow),'adidas-research');
 assert.equal(ctx.verifiedPlayFeedKind({...feedRow,start:start+30*86400000}),'');
 const e=ctx.verifiedPlayEvents({events:[feedRow]},pickup-1).filter(e=>e.id===id);
 assert.equal(e.length,1);const row=e[0];assert.equal(row.newsOnly,true);assert.equal(row.weekendFeature,false);assert.equal(ctx.isDashboardEvent(row),false);
 assert.match(row.note,/8 pm AEST on 15 Jan.*participating store.*location is not assumed.*ADIDASxPOKEMON.*no exact cutoff hour.*8 pm AEST on 13 Feb/);
 assert.equal(row.infographicBonuses.length,4);assert.match(row.infographicBonuses[2],/100 PokéStops\/Gyms.*30 catch Berries.*30 km/);
 assert.equal(ctx.verifiedPlayEvents({events:[feedRow]},pickup).some(e=>e.id===id),false);
 assert.equal(ctx.verifiedRewardClaimRows(pickup-1).some(e=>e.id===id),false);
 const claim=ctx.verifiedRewardClaimRows(pickup).find(e=>e.id===id);
 assert.equal(claim.claimOnly,true);assert.equal(claim.category,'Timed Research rewards');assert.equal(claim.end,end);
 assert.match(claim.note,/Only if you already picked up.*13 Feb.*Store pickup has ended.*no exact cutoff hour/);
 assert.equal(ctx.eventCalendarRecord(claim,pickup),null);
 assert.equal(ctx.verifiedRewardClaimRows(end).some(e=>e.id===id),false);
});
test('adidas event and claim-only posters preserve the Lucario reward and concise task guide',()=>{
 ctx.tab='News';
 const active=ctx.verifiedPlayEvents(null,pickup-1).find(e=>e.id===id),claim=ctx.verifiedRewardClaimRows(pickup).find(e=>e.id===id);
 for(const row of [active,claim]){
  const html=ctx.renderEventTile(row,false,true);
  const payload=JSON.parse(html.match(/data-pc-infographic="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
  assert.equal(payload.pokemon[0],'Lucario');assert.equal(payload.bonuses.length,4);
  assert.match(payload.bonuses.join(' '),/10 Egg hatches.*50 catches.*20 km/);
  assert.match(html,/<summary>Research tasks and rewards<\/summary>/);
  if(row.claimOnly){assert.doesNotMatch(html,/Add to calendar:/);assert.equal(payload.claimOnly,true);}
 }
});

test('adidas actions follow separate acquisition and date-only code boundaries',()=>{
 ctx.tab='News'; const shoeDateEnd=Date.parse('2027-01-16T00:00:00+10:00');
 const active=ctx.verifiedPlayEvents(null,pickup-1).find(e=>e.id===id);
 const claim=now=>ctx.verifiedRewardClaimRows(now).find(e=>e.id===id);
 const map=/www\.google\.com\/maps\/d\/viewer\?mid=/,shoe=/store\.pokemongo\.com\/offer-redemption\?passcode=ADIDASxPOKEMON/;
 const before=ctx.renderEventTile(active,false,true);assert.match(before,map);assert.match(before,shoe);
 const after=ctx.renderEventTile(claim(pickup),false,true);assert.doesNotMatch(after,map);assert.match(after,shoe);assert.match(after,/no exact cutoff hour/);
 assert.match(ctx.adidasResearchActions(claim(shoeDateEnd-1)),shoe);
 assert.equal(ctx.adidasResearchActions(claim(shoeDateEnd)), '');
 assert.equal(ctx.adidasResearchActions({id:'other',adidasShoeDateOpen:true}), '');
 assert.match(active.infographicBonuses[3],/200 Lucario Mega Energy/);assert.match(active.guideNote,/No raid is required/);
});
