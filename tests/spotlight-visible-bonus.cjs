const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const test=require('node:test');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({URL,Date,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(source.slice(source.indexOf('function isDashboardEvent('),source.indexOf('async function refreshLiveEvents(')),ctx);
const rows=[
 ['2026-12-31','Plusle and Minun','Catch Candy'],
 ['2027-01-07','Machop','Transfer Candy'],
 ['2027-01-14','Shroomish','Catch Stardust'],
 ['2027-01-21','Goldeen, Remoraid and Finneon','Evolution XP'],
 ['2027-01-28','Stunky','Catch XP']
]; // https://leekduck.com/events/pokemonspotlighthour2027-01-14/ and corresponding dated listings.
function event(date,name,bonus,override={}){
 const raw={category:'Pokémon Spotlight Hour',description:'The Pokémon is '+name+' and the special bonus is 2× '+bonus+'.',details:{},...override};
 return {title:name+' Spotlight Hour',category:raw.category,start:Date.parse(date+'T18:00:00+10:00'),end:Date.parse(date+'T19:00:00+10:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',url:'https://leekduck.com/events/pokemonspotlighthour'+date+'/',pokemon:[name],...ctx.huntFeedFields(raw)};
}
function render(e,tab){ctx.tab=tab;return ctx.renderEventTile(e,false,tab==='News')}
function count(html){return (html.match(/class="event-feature-note event-spotlight-bonus"/g)||[]).length}
test('five dated Spotlight cards show exactly one compact bonus inside Today Details & actions and News; poster unchanged',()=>{
 for(const [date,name,bonus] of rows){
  const e=event(date,name,bonus),today=render(e,'Today'),news=render(e,'News');
  assert.match(today,new RegExp('Details &amp; actions<\\/summary><p class="event-feature-note event-spotlight-bonus"><strong>Bonus:<\\/strong> 2× '+bonus+'<\\/p>'));
  assert.match(news,new RegExp('<p class="event-feature-note event-spotlight-bonus"><strong>Bonus:<\\/strong> 2× '+bonus+'<\\/p>'));
  assert.equal(count(today),1);assert.equal(count(news),1);assert.doesNotMatch(today,/<details[^>]* open/);
  const poster=JSON.parse(news.match(/data-pc-infographic="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
  assert.deepEqual(poster.bonuses,['2× '+bonus]);
  assert.equal(e.end-e.start,3600000);assert.match(today,/6:00.*7:00.*AEST/);
 }
});
test('structured exact bonus normalised once, conflicting/ambiguous/absent/non-Spotlight omitted',()=>{
 const [date,name,bonus]=rows[2];
 const structured=event(date,name,bonus,{details:{bonuses:[{text:'2x catch stardust'},{text:'2× Catch Stardust'}]}});
 assert.equal(count(render(structured,'Today')),1);assert.match(render(structured,'News'),/Bonus:<\/strong> 2× Catch Stardust/);
 for(const override of [
  {details:{bonuses:[{text:'2× Catch Stardust'},{text:'3× Catch XP'}]}},
  {description:'The special bonus is 2× Catch XP and another bonus.'},
  {description:'No bonus announced.'},
  {category:'Event'},
  {description:'The special bonus is 2× Shiny encounters.'},
  {details:{bonuses:[{text:'50× Catch XP'}]}},
 ]){
  assert.equal(count(render(event(date,name,bonus,override),'Today')),0);
  assert.equal(count(render(event(date,name,bonus,override),'News')),0);
 }
 const withGuide={...event(date,name,bonus),guideTitle:'Existing guide'};
 assert.equal(count(render(withGuide,'News')),0);
});

test('official January Spotlight events work with no feed, dedupe exact feed rows and retain exact bonus artwork payload',()=>{
 const now=Date.parse('2027-01-01T09:00:00+10:00');
 const first=ctx.verifiedPlayEvents(null,now).filter(e=>e.category==='Pokémon Spotlight Hour');
 assert.deepEqual(Array.from(first,e=>e.title),['Machop Spotlight Hour','Shroomish Spotlight Hour']);
 for(const [date,name,bonus] of rows.slice(1)){
  const start=Date.parse(date+'T18:00:00+10:00'),end=start+3600000;
  const exact=event(date,name,bonus);
  const offline=ctx.verifiedPlayEvents(null,start-86400000).find(e=>e.start===start&&e.category==='Pokémon Spotlight Hour');
  assert.ok(offline,date);assert.equal(offline.end,end);
  assert.deepEqual(Array.from(offline.infographicBonuses),['2× '+bonus]);
  assert.equal(offline.url,'https://www.pokemongo.com/news/monthly-content-update-jan2027');
  assert.equal(ctx.isDashboardEvent(offline),true);assert.equal(offline.weekendFeature,false);
  assert.equal(ctx.verifiedPlayFeedKind(exact),offline.feedKind);
  assert.equal(ctx.verifiedPlayFeedKind({...exact,end:exact.end-60000}),'');
  assert.equal(ctx.verifiedPlayFeedKind({...exact,url:'https://leekduck.com/events/irrelevant/'}),'');
  assert.equal(ctx.verifiedPlayFeedKind({...exact,title:'Other Pokémon Spotlight Hour'}),'');
  const matches=ctx.verifiedPlayEvents({events:[exact,exact]},start-86400000).filter(e=>e.id===offline.id);
  assert.equal(matches.length,1);
  const markup=render(offline,'Today');assert.equal(count(markup),1);
  assert.match(markup,new RegExp('Bonus:<\\/strong> 2× '+bonus));
  assert.match(markup,/Official details/);
  assert.equal(ctx.verifiedPlayEvents(null,end).some(e=>e.id===offline.id),false);
  const poster=JSON.parse(render(offline,'News').match(/data-pc-infographic="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
  assert.deepEqual(poster.bonuses,['2× '+bonus]);
  assert.equal(poster.pokemon.length,date==='2027-01-21'?3:1);
 }
});
