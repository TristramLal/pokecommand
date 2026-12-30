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
 assert.ok(get('shiny',feed).some(x=>x.name==='Machop'&&x.den===512));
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
