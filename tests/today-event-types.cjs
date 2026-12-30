const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
class FixtureDate extends Date{static now(){return Date.parse('2026-12-29T00:00:00Z')}}
const ctx=vm.createContext({URL,esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),Date:FixtureDate});
vm.runInContext(src.slice(src.indexOf('function isDashboardEvent('),src.indexOf('async function refreshLiveEvents(')),ctx);
const examples=[
 ['Raid Hour','Tornadus (Therian Forme), Thundurus (Therian Forme), and Landorus (Therian Forme) Raid Hour','raid','Raid Hour','Tornadus, Thundurus & Landorus (Therian)'],
 ['Pokémon Spotlight Hour','Mankey Spotlight Hour','spotlight','Spotlight Hour','Mankey'],
 ['Community Day','January 2027 Community Day: Charcadet','community','Community Day','Charcadet'],
 ['Community Day Classic','Community Day Classic: Treecko','community','Community Day Classic','Treecko'],
 ['Max Battle Day','Gigantamax Toxtricity Max Battle Day','max','Max Battle Day','Gigantamax Toxtricity'],
 ['Max Battles','Gigantamax Toxtricity Max Battle Day','max','Max Battle Day','Gigantamax Toxtricity'],
 ['Raid Battles','Froslass Super Mega Raid Day','raid','Super Mega Raid Day','Froslass'],
 ['Max Battles','Dynamax Deino during Max Monday','max','Max Monday','Dynamax Deino'],
 ['Raid Battles','Rayquaza Raid Hour','raid','Raid Hour','Rayquaza'],
 ['Max Mondays','Dynamax Deino during Max Monday','max','Max Monday','Dynamax Deino'],
 ['Raid Hours','Rayquaza Raid Hour','raid','Raid Hour','Rayquaza'],
 ['Pokémon Spotlight Hours','Mankey Spotlight Hour','spotlight','Spotlight Hour','Mankey'],
 ['Hatch Day','Chingling Hatch Day','hatch','Hatch Day','Chingling'],
 ['Super Mega Raid Day','Froslass Super Mega Raid Day','raid','Super Mega Raid Day','Froslass'],
 ['Event','New Year’s 2027','event','Event','New Year’s 2027'],
 ['Timed Research','Holiday Gift Timed Research','research','Timed Research','Holiday Gift']
];
test('Today identifies event categories and removes repetitive type text without losing Pokémon or form information',()=>{
 for(const [category,title,kind,label,short] of examples){
  const event={category,title};
  const result=ctx.eventDisplayType(event);
  assert.equal(result.kind,kind,title);assert.equal(result.label,label,title);
  assert.equal(ctx.compactEventTitle(event,result),short,title);
 }
 assert.equal(ctx.eventDisplayType({category:'GO Pass',title:'Raid Hour bonus',claimOnly:true}).label,'Reward claim');
 assert.equal(ctx.eventDisplayType({category:'Event',title:'A bonus event'}).kind,'event');
 assert.equal(ctx.eventDisplayType({category:'Timed Research',title:'Raid Hour Timed Research'}).kind,'research');
});
test('compact Today card has visible type, short title and time, with original details behind one closed disclosure',()=>{
 const [category,title,kind,label,short]=examples[0];
 const e={category,title,start:Date.parse('2026-12-30T18:00+10:00'),end:Date.parse('2026-12-30T19:00+10:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',url:'https://leekduck.com/events/raidhour20261230/'};
 ctx.tab='Today';const compact=ctx.renderEventTile(e,true);ctx.tab='News';const news=ctx.renderEventTile(e,false,true);
 assert.match(compact,/data-event-type="raid" data-event-compact="true"/);
 assert.match(compact,/<p class="event-meta event-type-badge">Raid Hour<\/p>/);
 assert.match(compact,/<h3 class="event-title" aria-label="[^"]+">Tornadus, Thundurus &amp; Landorus \(Therian\)<\/h3>/);
 assert.match(compact,/event-when.*6:00.*7:00.*AEST.*<details class="event-compact-actions" data-event-disclosure="[^"]+"><summary aria-label="Details &amp; actions: [^"]+">Details &amp; actions<\/summary>/);
 assert.match(compact,/Download infographic: Tornadus \(Therian Forme\).*Add to calendar: Tornadus \(Therian Forme\).*href="https:\/\/leekduck.com\/events\/raidhour20261230\//);
 assert.doesNotMatch(news,/data-event-compact|event-compact-actions/);
 assert.match(news,/<h3 class="event-title">Tornadus \(Therian Forme\)/);
 assert.equal(e.title,title);
});

test('Today includes announced Monday Max hours but not ordinary weekday Max rotations or related research',()=>{
 const start=Date.parse('2027-01-04T18:00:00+10:00'),end=Date.parse('2027-01-04T19:00:00+10:00');
 const base={start,end,timeZone:'Australia/Brisbane',timeLabel:'AEST',url:'https://leekduck.com/events/synthetic-max-monday/'};
 const monday={...base,category:'Max Mondays',title:'Dynamax Deino during Max Monday'};
 assert.equal(ctx.isDashboardEvent(monday),true);
 assert.equal(ctx.isDashboardEvent({...monday,category:'Event'}),true);
 assert.equal(ctx.isDashboardEvent({...base,category:'Max Battles',title:'Dynamax Deino in Max Battles'}),false);
 assert.equal(ctx.isDashboardEvent({...base,category:'Timed Research',title:'Max Monday Timed Research'}),false);
 ctx.tab='Today';
 const card=ctx.renderEventTile(monday,true);
 assert.match(card,/data-event-type="max" data-event-compact="true"/);
 assert.match(card,/<p class="event-meta event-type-badge">Max Monday<\/p>/);
 assert.match(card,/<h3 class="event-title" aria-label="Dynamax Deino during Max Monday">Dynamax Deino<\/h3>/);
 assert.match(card,/event-when.*6:00.*7:00.*AEST/);
 assert.match(card,/Add to calendar: Dynamax Deino during Max Monday/);
});

test('broad raid and Max feed categories yield precise labels; generic News filter follows the visible label',()=>{
 assert.equal(ctx.eventDisplayType({category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day'}).label,'Max Battle Day');
 assert.equal(ctx.eventDisplayType({category:'Raid Battles',title:'Froslass Super Mega Raid Day'}).label,'Super Mega Raid Day');
 assert.equal(ctx.eventDisplayType({category:'Raid Battles',title:'Rayquaza in Raid Battles'}).label,'Raids');
 assert.equal(ctx.eventDisplayType({category:'Max Battles',title:'Dynamax Beldum in Max Battles'}).label,'Max Battle');
 assert.equal(ctx.eventDisplayType({category:'Timed Research',title:'Max Monday Timed Research'}).label,'Timed Research');
 for(const [title,group] of [['Rayquaza Raid Hour','raids'],['Mankey Spotlight Hour','community'],['Charcadet Community Day','community'],['Dynamax Deino during Max Monday','raids'],['Holiday Gift Timed Research','research'],['New Year’s 2027','other']]){
  const event={category:'Event',title};
  assert.equal(ctx.newsEventKind(event),group,title);
  assert.equal(ctx.newsMatches(event,[],group),true,title);
 }
});

test('calendar focus and open disclosures survive repaint by exact event key without jumping to a same-name date',()=>{
 const history=[];
 const oldEvent={title:'Same name',start:1000,end:2000},otherEvent={title:'Same name',start:3000,end:4000};
 const key=ctx.eventCardKey(oldEvent),wrong=ctx.eventCardKey(otherEvent);
 const focusable=(name,extras={})=>({focus(options){assert.equal(options.preventScroll,true);history.push(name)},...extras});
 const expanded={dataset:{eventDisclosure:key+':actions'},open:false,parentElement:{closest:()=>null},querySelector:()=>null};
 const correct=focusable('correct calendar',{tagName:'BUTTON',closest:()=>expanded});
 const other=focusable('wrong calendar');
 const summary=focusable('same card summary',{tagName:'SUMMARY',parentElement:expanded,closest:()=>expanded});
 const cards=[{dataset:{eventCardKey:wrong},querySelector:selector=>selector==='[data-event-calendar]'?other:null},
  {dataset:{eventCardKey:key},querySelector:selector=>selector==='[data-event-calendar]'?correct:null}];
 let newCards=cards,folds=[expanded];
 const oldButton={tagName:'BUTTON',dataset:{eventCalendar:'{}'},closest:()=>({dataset:{eventCardKey:key}})};
 const refresh=focusable('refresh');
 const root={eventMarkup:'old',contains:element=>element===oldButton,
  querySelectorAll:selector=>selector==='[data-event-card-key]'?newCards:selector==='details[data-event-disclosure][open]'?[{dataset:{eventDisclosure:key+':actions'}}]:selector==='details[data-event-disclosure]'?folds:[],
  querySelector:selector=>selector==='#refreshEventCards'?refresh:null};
 ctx.document={activeElement:oldButton,getElementById:()=>null};
 ctx.paintEventRegion(root,'new');
 assert.equal(expanded.open,true);
 assert.deepEqual(history,['correct calendar']);
 ctx.paintEventRegion(root,'new');assert.deepEqual(history,['correct calendar']);
 newCards=[cards[0],{dataset:{eventCardKey:key},querySelector:selector=>selector==='.event-compact-actions > summary'?summary:null}];
 ctx.paintEventRegion(root,'action removed');assert.deepEqual(history,['correct calendar','same card summary']);
 newCards=[cards[0]];folds=[];
 ctx.paintEventRegion(root,'event removed');assert.deepEqual(history,['correct calendar','same card summary','refresh']);
 ctx.document.activeElement={dataset:{eventCalendar:'{}'}};
 ctx.paintEventRegion(root,'unrelated focus');assert.deepEqual(history,['correct calendar','same card summary','refresh']);
});


test('exact January Max Monday cards keep the prep guide collapsed and share the exact poster payload',()=>{
 ctx.RaidSchedule=require('../raid-schedule.js');
 for(const [species,day,cp] of [['Roggenrola','04',688],['Slowpoke','11',700],['Mareanie','18',555],['Trapinch','25',728]]){
  const date='2027-01-'+day,title='Dynamax '+species+' during Max Monday';
  const event={title,category:'Max Mondays',timeZone:'Australia/Brisbane',weekendLocal:true,start:Date.parse(date+'T06:00:00+10:00'),end:Date.parse(date+'T21:00:00+10:00'),url:'https://leekduck.com/events/max-mondays-'+date+'/',pokemon:[],infographicBonuses:[]};
  ctx.tab='Today';const today=ctx.renderEventTile(event,true);
  assert.match(today,/event-compact-actions/);assert.match(today,/<summary>Max Monday guide<\/summary>/);
  assert.match(today,new RegExp('100% IV CP: '+cp));assert.match(today,/Shiny possible; exact shiny rate is unconfirmed/);
  assert.match(today,/No weather-boosted catch CP/);assert.match(today,/1 in 216 if the usual/);
  assert.doesNotMatch(today,/<details[^>]*data-event-disclosure=[^>]* open/);
  assert.ok(today.includes('data-event-disclosure="'+ctx.esc(ctx.eventCardKey(event)+':guide')+'"'));
  ctx.tab='News';const news=ctx.renderEventTile(event,false,true);
  const payload=JSON.parse(news.match(/data-pc-infographic="([^"]+)"/)[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&'));
  assert.deepEqual(payload.pokemon,['Dynamax '+species]);assert.equal(payload.bonuses.length,species==='Roggenrola'?6:5);assert.match(payload.bonuses[2],new RegExp(String(cp)));
  if(species==='Roggenrola'){assert.match(payload.bonuses[5],/eligible traded Boldore.*200-Candy/);assert.match(payload.note,/Mud-Slap.*Max Quake.*not officially confirmed/);assert.match(news,/https:\/\/pokemongo.com\/news\/trade-evolution/);assert.match(news,/https:\/\/db.pokemongohub.net\/pokemon\/526-Dynamax/);}else{assert.doesNotMatch(news,/Trade Evolution details/);}

  assert.equal(event.infographicBonuses.length,0);
  assert.doesNotMatch(ctx.renderEventTile({...event,weekendLocal:false}),/Max Monday guide/);
  assert.doesNotMatch(ctx.renderEventTile({...event,end:event.end-60000}),/Max Monday guide/);
 }
});

test('overseas in-person GO Tour and Manila references stay in News, not local Today or weekend highlights',()=>{
 const base={category:'Pokémon GO Tour',start:Date.parse('2027-02-20T03:00:00+10:00'),end:Date.parse('2027-02-22T11:00:00+10:00'),timeZone:'Australia/Brisbane',timeLabel:'AEST',weekendLocal:false};
 for(const [city,place] of [['Los Angeles','Los Angeles, USA'],['Kaohsiung','Kaohsiung, Taiwan']]){
  for(const prefix of ['','Ultra Night at ']){
   const event={...base,title:prefix+'Pokémon GO Tour: Alola - '+city+' 2027',url:'https://leekduck.com/events/pokemon-go-tour-alola-'+city.toLowerCase().replace(' ','-')+'-2027/'};
   assert.equal(ctx.knownOverseasEventLocation(event),place);
   assert.equal(ctx.isDashboardEvent(event),false);assert.equal(ctx.isWeekendPlayEvent(event),false);
   assert.equal(ctx.isWeekendPlayEvent({...event,weekendLocal:true}),false);
   ctx.tab='News';const card=ctx.renderEventTile(event,false,true);
   assert.match(card,/On-site event in .*not a local Queensland event/);assert.ok(card.includes(place));
   assert.match(card,/Download infographic|Add to calendar/);
  }
 }
 const manila={...base,category:'Event',title:'PokéXciting! in Manila',weekendLocal:true,url:'https://pokemongo.com/news/event-manila-30th-anniversary-2027'};
 assert.equal(ctx.isDashboardEvent(manila),false);assert.equal(ctx.isWeekendPlayEvent(manila),false);
 assert.match(ctx.renderEventTile(manila,false,true),/SM Mall of Asia, Manila/);
 const global={...base,title:'Pokémon GO Tour: Alola - Global 2027',weekendLocal:true};
 assert.equal(ctx.isDashboardEvent(global),true);assert.equal(ctx.isWeekendPlayEvent(global),true);
 assert.doesNotMatch(ctx.renderEventTile(global,false,true),/not a local Queensland event/);
});


test('Today session countdown is concise, changes at boundaries, and hides when ended or distant',()=>{
 const start=Date.parse('2027-01-02T14:00:00+10:00'),end=Date.parse('2027-01-02T17:00:00+10:00');
 const label=now=>ctx.eventSessionCountdown(start,end,now);
 assert.equal(label(start-3600001),'');assert.equal(label(start-3600000),'Starts in 1h');
 assert.equal(label(start-30_000),'Starts in under 1 min');assert.equal(label(start),'Live · 3h left');
 assert.equal(label(start+31*60_000),'Live · 2h 29m left');assert.equal(label(end-30_000),'Live · under 1 min left');
 assert.equal(label(end),'');assert.equal(label(end+1),'');
 assert.equal(ctx.eventSessionCountdown(start,end,NaN),'');assert.equal(ctx.eventSessionCountdown(end,start,start),'');
 assert.equal(ctx.eventSessionCountdown(start,start+2*86400000,start),'');
});

test('compact countdown only attaches to exact scheduled gameplay, never claims, unresolved events, or stale generic feed',()=>{
 const e={title:'Treecko Community Day Classic',category:'Community Day Classic',start:Date.parse('2027-01-02T14:00:00+10:00'),end:Date.parse('2027-01-02T17:00:00+10:00'),timeZone:'Australia/Brisbane',url:'https://leekduck.com/events/treecko-community-day-classic-january-2027/'};
 ctx.tab='Today';ctx.eventFeed={checked:FixtureDate.now()};ctx.eventFeedError='';const html=ctx.renderEventTile(e,true);
 assert.match(html,/data-event-countdown-start="\d+" data-event-countdown-end="\d+"/);
 for(const flags of [{communityTiming:true},{approximate:true},{bonusOnly:true},{claimOnly:true},{dateOnly:true},{category:'Event',title:'Season'},{end:e.start+86400000}]){
  assert.doesNotMatch(ctx.renderEventTile({...e,...flags},true),/data-event-countdown-start/);
 }
 ctx.eventFeed.checked=FixtureDate.now()-3600000;assert.doesNotMatch(ctx.renderEventTile(e,true),/data-event-countdown-start/);
 ctx.eventFeed.checked=FixtureDate.now();ctx.eventFeedError='Feed unavailable';assert.doesNotMatch(ctx.renderEventTile(e,true),/data-event-countdown-start/);
 ctx.eventFeedError='';ctx.tab='News';assert.doesNotMatch(ctx.renderEventTile(e,true,true),/data-event-countdown-start/);
 delete ctx.eventFeed;delete ctx.eventFeedError;
});

test('minute updates change only timer text and visibility rather than replacing a card',()=>{
 const start=Date.parse('2027-01-02T14:00:00+10:00'),end=start+3*3600000;
 let writes=0,value='';
 const node={dataset:{eventCountdownStart:String(start),eventCountdownEnd:String(end)},hidden:true,get textContent(){return value},set textContent(v){writes++;value=v}};
 const root={querySelectorAll(selector){assert.equal(selector,'[data-event-countdown-start]');return [node]},set innerHTML(v){throw Error('card replaced')}};
 ctx.updateTodayEventCountdowns(root,start-30_000);assert.equal(node.hidden,false);assert.equal(value,'Starts in under 1 min');
 ctx.updateTodayEventCountdowns(root,start-29_000);assert.equal(writes,1);
 ctx.updateTodayEventCountdowns(root,start);assert.equal(value,'Live · 3h left');
 ctx.updateTodayEventCountdowns(root,end);assert.equal(node.hidden,true);assert.equal(value,'');
});
