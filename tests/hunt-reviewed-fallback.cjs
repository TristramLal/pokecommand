const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const schedule=require('../raid-schedule.js'),html=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({URL,Date,RaidSchedule:schedule,newsEventNorm:s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
vm.runInContext(html.slice(html.indexOf(' const januarySpotlights='),html.indexOf(' const verifiedPlayWindows=')),ctx);
vm.runInContext(html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function paintHuntSuggestions(')),ctx);
const at=s=>Date.parse(s+'+10:00');
test('official offline Spotlight and reviewed raid windows support upcoming hunt discovery without fabricated shiny odds',()=>{
 const now=at('2026-12-30T18:32:00'),get=(goal,feed=null)=>ctx.huntSuggestionData(schedule,feed,now,goal);
 const hundo=get('hundo'),shiny=get('shiny');
 const machop=hundo.find(x=>x.name==='Machop'&&x.kind==='Spotlight Hour');assert.ok(machop);assert.equal(machop.start,at('2027-01-07T18:00:00'));assert.equal(machop.den,4096);assert.match(machop.odds,/if not weather boosted/);assert.match(machop.url,/monthly-content-update-jan2027/);
 assert.ok(!hundo.some(x=>x.name==='Shroomish'&&x.kind==='Spotlight Hour'));
 assert.ok(!shiny.some(x=>x.kind==='Spotlight Hour')); // timing is not proof of a shiny rate
 assert.ok(hundo.some(x=>x.name==='Latios'&&x.kind==='Mega raid catch'&&x.den===216));
 assert.ok(shiny.some(x=>x.name==='Landorus (Therian)'&&x.den===20));
 assert.ok(!hundo.some(x=>x.name==='Froslass'&&x.kind==='Mega raid catch')); // special floor unknown
 const feed={checked:now,events:[{title:'Machop Spotlight Hour',category:'Spotlight Hour',start:machop.start,end:machop.end,url:'https://leekduck.com/events/pokemonspotlighthour20270107/',wild:[{name:'Machop',shiny:true}],shinyBoostHint:false}],huntRaidRows:[]};
 assert.equal(get('hundo',feed).filter(x=>x.name==='Machop'&&x.kind==='Spotlight Hour').length,1);
 assert.ok(!get('shiny',feed).some(x=>x.name==='Machop'),'Known Winter Marathon boost overrides the generic Spotlight hint');
});
test('exact Max Mondays and regional Inteleon retain conditional hundo suggestions without a live feed',()=>{
 const now=at('2027-01-12T07:00:00');const dates=schedule.maxMondayHuntWindows(now);assert.deepEqual(dates.map(r=>r.name),['Dynamax Mareanie','Dynamax Trapinch']);assert.ok(dates.every(r=>r.tier===''));
 let options=ctx.huntSuggestionData(schedule,null,now,'hundo');assert.ok(!options.some(r=>r.name==='Gigantamax Inteleon'));
 ctx.regionalInteleonEvent=()=>({start:at('2027-01-17T14:00:00'),end:at('2027-01-17T17:00:00')});
 options=ctx.huntSuggestionData(schedule,null,now,'hundo');
 const max=options.filter(r=>r.kind==='Max Battle');assert.deepEqual(Array.from(max,r=>r.name),['Gigantamax Inteleon','Dynamax Mareanie','Dynamax Trapinch']);
 assert.ok(max.every(r=>r.conditional&&r.den===216&&r.odds.includes('if usual Max IV floor applies')));
 assert.ok(max.every(r=>!r.cp.boosted));assert.equal(ctx.huntSuggestionCPLabel(max[0]),'Hundo CP: 1693 · Level 20 Max catch');
 assert.ok(!ctx.huntSuggestionData(schedule,null,now,'shiny').some(r=>r.kind==='Max Battle'));
 assert.ok(!ctx.huntSuggestionData(schedule,null,now,'hundo',true).some(r=>r.kind==='Max Battle'));
 delete ctx.regionalInteleonEvent;
});
test('hunt catch CP formatter handles missing weather boost and uncertain community odds stay unranked',()=>{
 assert.equal(ctx.huntSuggestionCPLabel({goal:'hundo',kind:'3★ raid',cp:{normal:1234}}),'Hundo CP: 1234');
 assert.equal(ctx.huntSuggestionCPLabel({goal:'hundo',kind:'3★ raid',cp:{normal:1234,boosted:1543}}),'Hundo CP: 1234 · 1543 weather boosted');
 assert.equal(ctx.huntSuggestionCPLabel({goal:'shiny',kind:'3★ raid',cp:{normal:1234}}),'');
 const now=at('2026-12-30T18:32:00');for(const goal of ['shiny','hundo'])assert.ok(!ctx.huntSuggestionData(schedule,null,now,goal).some(x=>x.name==='Dynamax Beldum'||x.name==='Aggron'));
});

test('fresh and overlapping raid reports cannot invent a ranked denominator; shared reviewed windows win',()=>{
 const now=at('2027-01-27T08:00:00');
 const raw=(boss,url,start,end)=>({category:'Raid Battles',title:boss+' in 5-star Raid Battles',start_time:start,end_time:end,is_local_time:true,article_url:url,details:{raids:[{name:boss,shiny_available:true}],shiny:[{name:boss}]}});
 const verifiedURL='https://leekduck.com/events/reshiram-in-5-star-raid-battles-january-2027/';
 const fixtureURL='https://leekduck.com/events/fixture-unknown-kyurem/';
 const unknown=raw('Kyurem',fixtureURL,'2027-01-27T06:00:00','2027-01-29T22:00:00');
 const exact=raw('Reshiram',verifiedURL,'2027-01-27T06:00:00','2027-02-02T22:00:00');
 const overlapping=raw('Reshiram','https://leekduck.com/events/fixture-overlap/','2027-01-27T07:00:00','2027-01-30T22:00:00');
 const feeds=[schedule.normalize({'Raid Battles':[unknown,overlapping,exact]}),schedule.normalize({'Raid Battles':[exact,overlapping,unknown]})];
 for(const rows of feeds){
  const unknownRow=rows.find(r=>r.name==='Kyurem'); assert.ok(unknownRow?.shiny);
  // A cached numeric value must not supply the evidence for an unreviewed window.
  const injected=[...rows.filter(r=>r!==unknownRow),{...unknownRow,hundoFloor:10}];
  for(const sourceRows of [rows,injected]){
   const snapshot={checked:now,rows:sourceRows};
   const feed={checked:now,huntRaidRows:sourceRows,events:[]};
   const visible=schedule.visible(snapshot,now,''); assert.ok(visible.some(r=>r.name==='Kyurem'));
   for(const goal of ['shiny','hundo']){
    const look=schedule.lookahead(snapshot,now,{goal,week:0});
    const unreviewed=look.find(r=>r.name==='Kyurem');assert.ok(unreviewed);assert.equal(schedule.lookaheadShinyBenchmark(unreviewed),null);assert.equal(schedule.lookaheadHundoOdds(unreviewed),null);
    if(unreviewed.cp)assert.ok(unreviewed.cp.normal>0,'Catch CP can remain visible separately');
    const rated=ctx.huntSuggestionData(schedule,feed,now,goal);
    assert.ok(!rated.some(r=>r.name==='Kyurem'));
    const reshiram=rated.filter(r=>r.name==='Reshiram');assert.equal(reshiram.length,1);assert.equal(reshiram[0].url,verifiedURL);assert.equal(reshiram[0].start,at('2027-01-27T06:00:00'));assert.equal(reshiram[0].den,goal==='shiny'?20:216);
   }
  }
 }
 const retired=at('2026-12-19T12:00:00');
 const shiny=ctx.huntSuggestionData(schedule,null,retired,'shiny');assert.ok(!shiny.some(r=>r.name==='Armored Mewtwo'));
 const hundo=ctx.huntSuggestionData(schedule,null,retired,'hundo');assert.ok(hundo.some(r=>r.name==='Armored Mewtwo'&&r.den===216&&r.cp.normal===1821));
 const official=ctx.huntSuggestionData(schedule,null,at('2026-12-30T15:00:00'),'hundo');assert.ok(official.some(r=>r.name==='Pikachu (Party Top Hat)'&&r.den===216),'Explicitly reviewed 1★ ordinary floor remains usable in Hunts');
});

test('Shundo suggestions require both reviewed rates for the same raid window and label the independence assumption',()=>{
 const now=at('2027-01-01T19:00:00'),rows=ctx.huntSuggestionData(schedule,null,now,'shundo');
 assert.ok(rows.some(r=>r.name==='Landorus (Therian)'));
 assert.ok(rows.every(r=>r.goal==='shundo'&&r.kind==='5★ raid'&&r.conditional&&r.den===4320&&r.odds.includes('if independent')));
 for(const r of rows){
  assert.match(r.note,/historical shiny ~1 in 20 × usual natural hundo 1 in 216.*not a measured event rate/);
  assert.ok(r.cp?.normal>0&&r.source&&r.ivSource&&r.url);
  const saved=ctx.originalHuntSuggestion(r);assert.equal(saved.goal,'shundo');assert.equal(saved.ivSource,r.ivSource);assert.equal(saved.odds,r.odds);
  assert.equal(ctx.suggestionSavedHunt(r,'synthetic').goal,'shundo');
  assert.match(ctx.huntSuggestionCPLabel(r),/Hundo CP:/);
 }
 assert.deepEqual(Array.from(ctx.huntSuggestionData(schedule,null,now,'shundo',true)),[]);
 const withoutHundo={...schedule,lookaheadHundoOdds:()=>null};assert.equal(ctx.huntSuggestionData(withoutHundo,null,now,'shundo').length,0);
 const withoutShiny={...schedule,lookaheadShinyBenchmark:()=>null};assert.equal(ctx.huntSuggestionData(withoutShiny,null,now,'shundo').length,0);
 const feed={checked:now,huntRaidRows:[],events:[{category:'Spotlight Hour',start:now,end:now+3600000,wild:[{name:'Machop',shiny:true}],shinyBoostHint:false,url:'https://leekduck.com/events/example/'}]};
 assert.ok(!ctx.huntSuggestionData(schedule,feed,now,'shundo').some(r=>r.kind==='Spotlight Hour'||r.kind==='Max Battle'));
 assert.equal(ctx.originalHuntSuggestion({...rows[0],ivSource:'javascript:alert(1)'}).ivSource,undefined);
});

test('Shundo suggestion catch CP labels only exact valid weather references',()=>{
 const cp=schedule.catchCP('Landorus (Therian)','Standard');
 assert.deepEqual(cp.weather,['Sunny/Clear','Windy']);
 assert.equal(ctx.huntSuggestionCPLabel({goal:'shundo',kind:'5★ raid',cp}),'Hundo CP: '+cp.normal+' · '+cp.boosted+' weather boosted (Sunny/Clear or Windy)');
 for(const boosted of [undefined,null,0,-1,'882'])assert.equal(ctx.huntSuggestionCPLabel({goal:'shundo',kind:'5★ raid',cp:{normal:1234,boosted,weather:['Windy']}}),'Hundo CP: 1234');
 for(const normal of [undefined,null,0,-1,'1234'])assert.equal(ctx.huntSuggestionCPLabel({goal:'shundo',kind:'5★ raid',cp:{normal,boosted:1543}}),'');
 assert.equal(ctx.huntSuggestionCPLabel({goal:'hundo',kind:'Max Battle',cp:{normal:1234,level:20,boosted:1543,weather:['Windy']}}),'Hundo CP: 1234 · Level 20 Max catch');
});


test('overlapping official wild boost suppresses only unsupported Machop/Scraggy benchmarks',()=>{
 const start=at('2027-01-05T10:00:00'),end=at('2027-01-11T20:00:00'),check=ctx.reviewedWildShinyBoostOverlap;
 for(const name of ['Machop','Scraggy',' MACHOP ']){assert.equal(check(name,start,end),true);assert.equal(check(name,start-1,start),false);assert.equal(check(name,end,end+1),false);assert.equal(check(name,start-1,start+1),true);assert.equal(check(name,end-1,end+1),true);}
 for(const name of ['Shroomish','Shadow Machop','Machoke','Clobbopus'])assert.equal(check(name,start,end),false);
 assert.equal(check('Machop',end,start),false);assert.equal(check('Machop',NaN,end),false);
 const now=at('2027-01-02T18:00:00'),window={category:'Spotlight Hour',url:'https://leekduck.com/events/synthetic-spotlight/',shinyBoostHint:false};
 const events=[{...window,start:at('2027-01-07T18:00:00'),end:at('2027-01-07T19:00:00'),wild:[{name:'Machop',shiny:true},{name:'Scraggy',shiny:true},{name:'Shroomish',shiny:true}]},{...window,start:at('2027-01-14T18:00:00'),end:at('2027-01-14T19:00:00'),wild:[{name:'Machop',shiny:true}]}];
 const feed={checked:now,events,huntRaidRows:[]};const list=ctx.huntSuggestionData(schedule,feed,now,'shiny');
 assert.equal(list.filter(r=>r.name==='Machop').length,1);assert.equal(list.find(r=>r.name==='Machop').start,events[1].start);assert.equal(list.find(r=>r.name==='Machop').den,512);assert.ok(!list.some(r=>r.name==='Scraggy'));assert.ok(list.some(r=>r.name==='Shroomish'&&r.den===512));
 assert.ok(ctx.huntSuggestionData(schedule,feed,now,'hundo').some(r=>r.name==='Machop'&&r.start===events[0].start&&r.den===4096));
 const machop=vm.runInContext('reviewedSpotlights.find(e=>e.id==="spotlight-2027-01-07")',ctx);
 assert.match(machop.note,/increased Shiny Machop chance, exact rate unannounced/);assert.match(machop.note,/2× Transfer Candy/);
 assert.match(ctx.spotlightBoostHuntNotice(now,false),/not ranked here/);assert.equal(ctx.spotlightBoostHuntNotice(now,true),'');assert.match(ctx.spotlightBoostHuntNotice(events[0].start,true),/Machop/);assert.equal(ctx.spotlightBoostHuntNotice(events[0].end,false),'');
});
