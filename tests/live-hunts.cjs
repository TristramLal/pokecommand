const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const hunt={id:'old-hunt',name:'Shadow Tornadus',normal:55,shiny:6,history:[{shiny:true,time:'2026-11-18T08:00:00Z'}]};
const initial=structuredClone(hunt);
const collection=[{id:'existing-pokemon',name:'Eternatus'}];
const data={hunts:[hunt],pokemon:structuredClone(collection),community:[]};
let fail=true,confirmed=true,writes=0,stored=null;
const ctx=vm.createContext({tab:'Today',KEY:'pokecommand:data:v1',data,render:()=>{},alert:()=>{},confirm:()=>confirmed,localStorage:{setItem(key,value){
 assert.equal(key,'pokecommand:data:v1');
 if(fail)throw Error('quota');
 writes++;
 stored=JSON.parse(value);
}}});
ctx.reportCollectionSaveError=()=>{};
ctx.writeCollection=()=>ctx.localStorage.setItem(ctx.KEY,JSON.stringify(ctx.data));
vm.runInContext(html.slice(html.indexOf('function huntCompleted('),html.indexOf('function modal(')),ctx);
assert.equal(ctx.huntCompleted(hunt),false);
assert.equal(ctx.completeHunt(hunt.id),false);
assert.deepEqual(hunt,initial,'Failed completion leaves old hunts unchanged');
assert.equal(ctx.addRaid(hunt.id,true),false);
assert.equal(ctx.undoRaid(hunt.id),false);
assert.deepEqual(hunt,initial,'Failed raid changes leave counts and history unchanged');
fail=false;
confirmed=false;
assert.equal(ctx.completeHunt(hunt.id),false);
assert.equal(writes,0);
confirmed=true;
assert.equal(ctx.completeHunt(hunt.id),true);
assert.equal(ctx.huntCompleted(stored.hunts[0]),true);
assert.deepEqual(stored.pokemon,collection);
assert.deepEqual(Object.fromEntries(Object.entries(stored.hunts[0]).filter(([key])=>key!=='completedAt')),initial);
assert.equal(ctx.addRaid(hunt.id,false),false);
assert.equal(ctx.undoRaid(hunt.id),false);
assert.equal(writes,1);
assert.equal(ctx.reopenHunt(hunt.id),true);
assert.equal(ctx.huntCompleted(stored.hunts[0]),false);
assert.deepEqual(stored.hunts[0].history,initial.history);
assert.deepEqual(stored.pokemon,collection);
const typed={id:'typed',name:'Eevee',goal:'shundo',normal:4,shiny:1,hundo:2,history:[]};
data.hunts.push(typed);
const plain=v=>JSON.parse(JSON.stringify(v));
const rateFixtures=[
 [{raids:0,shundos:0},'—'],
 [{raids:4320,shundos:0},'0.0%'],
 [{raids:4320,shundos:1},'0.023%'],
 [{raids:100000,shundos:1},'0.001%'],
 [{raids:100001,shundos:1},'&lt;0.001%'],
 [{raids:10,shundos:1},'10.0%']
];
for(const [counts,expected] of rateFixtures){
 const text=ctx.huntStats({shinies:0,hundos:0,...counts},'shundo');
 assert.ok(text.includes('<b>'+expected+'</b><small>Observed rate</small>'),text);
}
assert.equal(ctx.huntGoal(hunt),'shiny');
assert.equal(ctx.huntGoal(typed),'shundo');
assert.equal(ctx.huntGoal({goal:'constructor'}),'shiny');
assert.equal(ctx.addRaid(typed.id,'hundo'),true);
assert.equal(ctx.addRaid(typed.id,'shundo'),true);
assert.deepEqual(plain(ctx.huntTotals([typed])),{raids:9,shinies:2,hundos:4,shundos:1},'Each encounter counts once; shundo qualifies for all three goals');
assert.deepEqual(plain(typed.history.map(t=>t.outcome)),['hundo','shundo']);
assert.equal(ctx.undoRaid(typed.id),true);
assert.deepEqual(plain(ctx.huntTotals([typed])),{raids:8,shinies:1,hundos:3,shundos:0});
assert.equal(ctx.addRaid(typed.id,'__proto__'),false);
delete typed.shundo;
fail=true;
const beforeFailed=structuredClone(typed);
assert.equal(ctx.addRaid(typed.id,'shundo'),false);
assert.deepEqual(plain(typed),beforeFailed,'A failed first shundo does not add fields or mutate history');
fail=false;
assert.equal(ctx.undoRaid(hunt.id),true,'Original boolean-only history still undoes the right counter');
assert.equal(hunt.shiny,5);
assert.deepEqual(stored.pokemon,collection);
// Imported unknown outcomes must not be interpreted as normal or shiny,
 // even if an obsolete boolean value exists next to the unknown outcome.
const invalidOutcomes=[null,{}, {outcome:'unknown',shiny:true}, {outcome:'',shiny:false}, {shiny:'false'}, {outcome:'constructor'}];
for(const [i,entry] of invalidOutcomes.entries()){
 const imported={id:'malformed-'+i,name:'Fixture',normal:2,shiny:2,hundo:1,history:[{outcome:'normal'},entry]};
 data.hunts.push(imported);
 const before=structuredClone(imported),beforeWrites=writes;
 assert.equal(ctx.undoRaid(imported.id),false);
 assert.deepEqual(imported,before);assert.equal(writes,beforeWrites);
 // A freshly logged known result may still be undone; old records stay intact.
 assert.equal(ctx.addRaid(imported.id,'hundo'),true);
 assert.equal(ctx.undoRaid(imported.id),true);
 assert.deepEqual(plain(imported),before);
 assert.equal(ctx.undoRaid(imported.id),false);
 data.hunts.pop();
}
const legacyNormal={id:'legacy-normal',name:'Fixture',normal:2,history:[{shiny:false}]};
data.hunts.push(legacyNormal);assert.equal(ctx.undoRaid(legacyNormal.id),true);assert.equal(legacyNormal.normal,1);assert.deepEqual(plain(legacyNormal.history),[]);data.hunts.pop();

assert.match(html,/<h3 id="activeHuntsHeading" tabindex="-1">Active hunts<\/h3>/);
assert.match(html,/Completed hunts/);
assert.match(html,/Complete hunt/);
assert.match(html,/Reopen hunt/);
assert.match(html,/data\.hunts\.filter\(h=>!huntCompleted\(h\)\)\.length\+.*Active hunts/);

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const h={...initial,completedAt:'2026-12-02T00:00:00Z'};
 const second={id:'second',name:'Kyurem',normal:'9',shiny:'1',completedAt:'2026-12-01T00:00:00Z'};
 const empty={id:'empty',name:'No raids',normal:0,shiny:0,completedAt:'2026-11-28T00:00:00Z'};
 const active={id:'active',name:'Reshiram',goal:'hundo',normal:20,shiny:20,hundo:10};
 const data={hunts:[active,empty,second,h]};
 const input=structuredClone(data);
 const context=vm.createContext({data,tab:'Hunts',out:'',
  card:(title,body)=>'<section><h3>'+title+'</h3>'+body+'</section>',
  btn:(label)=>'<button>'+label+'</button>',esc:String});
 vm.runInContext(source.slice(source.indexOf('const huntSuggestionSources='),source.indexOf('function setHuntCompleted(')),context);
 const block=source.slice(source.indexOf("if(tab==='Hunts'){"),source.indexOf("if(tab==='Pokémon'){"));
 const render=()=>{vm.runInContext(block,context);return context.out};
 let output=render();
 const summary=()=>output.split('<h3>Lifetime shiny hunt totals')[1].split('</section>')[0];
 assert.match(output,/Browse suggestions/);
 assert.match(output,/<h3 id="activeHuntsHeading" tabindex="-1">Active hunts<\/h3>.*?Reshiram.*?>10<.*?Hundos/);
 assert.match(output,/<details class="card hunt-completed"><summary id="completedHuntsSummary"><strong>Completed hunts \(3\)<\/strong><\/summary>/);
 assert.ok(output.indexOf('Completed hunts (3)')<output.indexOf('Shadow Tornadus'));
 assert.match(summary(),/Completed hunts only.*>71<.*>7<.*>9\.9%<.*Observed rate/);
 assert.match(output,/<h3>Shadow Tornadus<\/h3>.*?>61<.*?>6<.*?>9\.8%</);
 assert.match(output,/<h3>No raids<\/h3>[^]*?>—<\/b>/);
 assert.ok(output.indexOf('Shadow Tornadus')<output.indexOf('Kyurem'));
 assert.deepEqual(data,input,'Rendering does not change stored records or order');
 if(file==='index.html'){
  assert.equal((output.match(/Goal logged · complete when ready/g)||[]).length,1);
  assert.match(output,/<h3>Reshiram<\/h3>.*?Goal logged · complete when ready/);
  assert.doesNotMatch(output.split('Completed hunts (3)')[1],/Goal logged · complete when ready/);
  const beforeGoal=structuredClone(active);
  active.goal='shundo';
  assert.doesNotMatch(render(),/Goal logged · complete when ready/,'Separate shiny and hundo do not meet a shundo goal');
  active.shundo=1;
  assert.match(render(),/Goal logged · complete when ready/);
  assert.equal(active.completedAt,undefined,'A reached goal is not automatically completed');
  delete active.shundo;Object.assign(active,beforeGoal);
  h.goal='shundo';
  vm.runInContext("completedHuntGoal='shundo'",context);
  output=render();
  assert.match(output,/Completed hunts \(3\)/);
  assert.match(output,/Show completed goals.*value="shundo" selected/);
  assert.match(output,/Shadow Tornadus/);
  assert.doesNotMatch(output,/Kyurem|No raids|Lifetime shiny hunt totals/);
  vm.runInContext("completedHuntGoal='hundo'",context);
  assert.match(render(),/No completed hundo hunts yet/);
  vm.runInContext("completedHuntGoal='all'",context);
  delete h.goal;
  vm.runInContext("completedHuntResultFilter='reached'",context);
  output=render();
  assert.match(output,/Show completed results.*value="reached" selected/);
  assert.match(output,/Shadow Tornadus.*Kyurem/);
  assert.doesNotMatch(output,/<h3>No raids<\/h3>/);
  assert.match(summary(),/>71<.*>7<.*>9\.9%</);
  vm.runInContext("completedHuntResultFilter='notLogged'",context);
  output=render();
  assert.doesNotMatch(output,/Shadow Tornadus|Kyurem/);
  assert.match(output,/<h3>No raids<\/h3>/);
  assert.match(summary(),/>71<.*>7<.*>9\.9%</);
  vm.runInContext("completedHuntResultFilter='all'",context);

 }
 h.completedAt=null;
 output=render();
 assert.match(summary(),/>10<.*>1<.*>10\.0%</);
 h.completedAt='2026-12-03T00:00:00Z';
 output=render();
 assert.match(summary(),/>71<.*>7<.*>9\.9%</);
 data.hunts=[active];
 output=render();
 assert.doesNotMatch(output,/Lifetime .* hunt totals/);
 assert.match(output,/Completed hunts \(0\)/);
}
console.log('Hunt goals, single-count logging, old-history undo, goal summaries and completed disclosure passed');

const schedule=require('../raid-schedule.js');
const clock=Date.parse('2026-12-15T09:30:00Z');
const context2=vm.createContext({RaidSchedule:schedule,Date:class extends Date{static now(){return clock}},document:{getElementById:()=>null},tab:'Hunts',collectionCanWrite:()=>true,uid:()=> 'draft-hunt',render:()=>{},reportCollectionSaveError:()=>{},URL});
const read=html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function modal('));
vm.runInContext(read,context2);
context2.newsEventNorm=v=>String(v??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const event={category:'Pokémon Spotlight Hour',start:clock+1000,end:clock+4000,url:'https://leekduck.com/events/fixture',wild:[{name:'Bergmite',shiny:true},{name:'No shiny fixture',shiny:false}],shinyBoostHint:false};
const raids=[
 {name:'Ho-Oh',id:'ho',kind:'Standard',tier:'5',start:clock-1000,end:clock+10000,url:'https://leekduck.com/events/fixture-raid/',shiny:true},
 {name:'Shadow Dialga',id:'sd',kind:'Shadow',tier:'5',start:clock-1000,end:clock+10000,url:'https://leekduck.com/events/shadow-dialga-in-shadow-raids-december-2026/',shiny:true},
 {name:'Fixture unknown',id:'unknown',kind:'Standard',tier:'5',start:clock-1000,end:clock+10000,url:'https://leekduck.com/events/fixture-unknown/',shiny:false}
];
context2.eventFeed={checked:clock,events:[event,{...event,wild:[{name:'Fixture boosted shiny',shiny:true}],shinyBoostHint:true}],huntRaidRows:raids};
const choose=(goal)=>plain(context2.huntSuggestionData(schedule,context2.eventFeed,clock,goal));
const shinies=choose('shiny');
assert.deepEqual(shinies.slice(0,2).map(x=>[x.name,x.den]),[['Bergmite',512],['Lugia',20]]);
assert.ok(shinies.every(h=>!['Armored Mewtwo','Shadow Dialga','Ho-Oh','Fixture unknown','Fixture boosted shiny','No shiny fixture'].includes(h.name)));
assert.match(shinies[0].odds,/if unboosted/);
const hundos=choose('hundo');
assert.ok(hundos[0].den===4096&&hundos.every((h,i)=>i===0||hundos[i-1].den>=h.den));
assert.ok(hundos.some(x=>x.name==='Shadow Dialga'&&x.den===1000&&x.rotation));
assert.ok(hundos.some(x=>x.name==='Armored Mewtwo'&&x.den===216&&x.cp.normal));
const running=goal=>plain(context2.huntSuggestionData(schedule,context2.eventFeed,clock,goal,true));
assert.deepEqual(running('shiny').map(x=>x.name),[]);
assert.ok(!running('hundo').some(x=>x.name==='Ho-Oh'));
const reviewedActive=Date.parse('2026-12-24T07:00:00+10:00');
for(const goal of ['shiny','hundo'])assert.ok(context2.huntSuggestionData(schedule,null,reviewedActive,goal,true).some(x=>x.name==='Lugia'&&x.den===(goal==='shiny'?20:216)), 'Reviewed current target is retained');
assert.ok(running('hundo').every(x=>!x.rotation&&x.start<=clock&&clock<x.end));
assert.ok(running('hundo').every(x=>!['Bergmite','Shadow Dialga','Armored Mewtwo'].includes(x.name)));
assert.equal(context2.huntSuggestionIsCurrent({...event,rotation:false},event.start),true);
assert.equal(context2.huntSuggestionIsCurrent({...event,rotation:false},event.end),false);
assert.equal(context2.huntSuggestionIsCurrent({...event,rotation:true},event.start),false);
const oldFeed=context2.eventFeed;
context2.eventFeed={...oldFeed,checked:clock-86400000};
assert.ok(choose('hundo').some(x=>x.name==='Armored Mewtwo')&&!choose('hundo').some(x=>x.name==='Bergmite'));
context2.eventFeed=oldFeed;
context2.data={hunts:[],pokemon:[{name:'Fixture inventory'}]};
const movements=[];
context2.document.getElementById=id=>id==='active-hunt-draft-hunt'||id==='huntSuggestionsHeading'?{
 focus:()=>movements.push(['focus',id]),
 scrollIntoView:()=>movements.push(['scroll',id])
}:null;
context2.jumpToSuggestedHunts();
assert.deepEqual(movements,[['focus','huntSuggestionsHeading'],['scroll','huntSuggestionsHeading']]);
movements.length=0;
let n=0;
context2.writeCollection=()=>{n+=1;throw Error('quota')};
assert.equal(context2.startSuggestedHunt(shinies[0].key),false);
assert.equal(context2.data.hunts.length,0);
assert.deepEqual(movements,[]);
context2.writeCollection=()=>{n+=1;};
assert.equal(context2.startSuggestedHunt(shinies[0].key),true);
assert.deepEqual(movements,[['focus','active-hunt-draft-hunt'],['scroll','active-hunt-draft-hunt']]);
const saved=plain(context2.data.hunts[0]),{originalSuggestion,...baseRecord}=saved;
assert.deepEqual(baseRecord,{id:'draft-hunt',name:'Bergmite',goal:'shiny',normal:0,shiny:0,hundo:0,shundo:0,history:[],suggestedEncounter:'Spotlight Hour'});
assert.equal(originalSuggestion.name,'Bergmite');
assert.equal(originalSuggestion.goal,'shiny');
assert.equal(originalSuggestion.start,event.start);
assert.equal(originalSuggestion.end,event.end);
assert.equal(originalSuggestion.url,event.url);
assert.equal(originalSuggestion.odds,'~1 in 512 if unboosted');
context2.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
context2.eventRange=(start,end,tz)=>{assert.equal(tz,'Australia/Brisbane');return 'Original clock window';};
assert.equal(context2.renderOriginalHuntSuggestion(undefined),'','Older and manual hunts have no invented source');
assert.equal(context2.renderOriginalHuntSuggestion({...originalSuggestion,start:11}),'','Malformed dates never display');
assert.match(context2.renderOriginalHuntSuggestion(originalSuggestion,clock),/Original suggestion.*Original clock window AEST/);
assert.match(context2.renderOriginalHuntSuggestion(originalSuggestion,clock),/data-original-hunt-end="\d+" hidden/);
assert.doesNotMatch(context2.renderOriginalHuntSuggestion(originalSuggestion,event.end),/data-original-hunt-end="\d+" hidden/);
assert.doesNotMatch(context2.renderOriginalHuntSuggestion({...originalSuggestion,url:'javascript:alert(1)',source:'https://attacker.invalid/',name:'<img onerror="test">'},clock),/javascript:|attacker\.invalid|<img/);
assert.equal(saved.completedAt,undefined,'The archived window does not activate a completion write');
require('node:test').test('original suggestion survives backup export and restore preview with legacy records intact',async()=>{
 const backup=require('../collection-backup.js');
 const records={version:1,pokemon:[],community:[],hunts:[{id:'manual',name:'Older Hunt',history:[]},saved]};
 const {file}=await backup.build(records,async()=>[],async()=>{throw Error('no photos expected');},[]);
 const opened=await backup.preview(file);
 assert.deepEqual(opened.records,records);
 assert.deepEqual(backup.validate(JSON.parse(JSON.stringify(records))).records,records);
});
assert.equal(context2.startSuggestedHunt(shinies[0].key),false);
assert.equal(n,2);
assert.deepEqual(context2.data.pokemon,[{name:'Fixture inventory'}]);
console.log('Suggested hunts: sorted odds, event exceptions, stale cache fallback, transactional start and duplicate prevention passed');

ctx.esc=String;
const historyTime='2026-12-15T06:00:00Z';
const hits={name:'Fixture Eevee',goal:'shiny',normal:1,shundo:1,shiny:1,history:[
 {shiny:false,time:'2026-12-15T05:50:00Z'},
 {outcome:'shundo',time:historyTime},
 {shiny:true,time:'2026-12-15T06:05:00Z'}
]};
const preserve=structuredClone(hits);
assert.deepEqual(plain(ctx.completedHuntResult(hits).firstHit),{index:2,time:Date.parse(historyTime)});
for(const goal of ['hundo','shundo']) {
 const result=ctx.completedHuntResult({...hits,goal});
 assert.equal(result.firstHit.index,2,'A shundo counts as a hit for this goal');
 assert.equal(result.hits,1);
}
assert.match(ctx.completedHuntHistory(hits),/Shiny first logged on encounter 2 of 3.*Recent encounters.*#3 · Shiny.*#2 · Shundo.*#1 · Normal/);
assert.match(ctx.completedHuntHistory({...hits,normal:6}),/exact encounter number isn’t available/);
assert.doesNotMatch(ctx.completedHuntHistory({...hits,normal:6}),/#2 ·/);
assert.equal(ctx.completedHuntResult({...hits,normal:2,shundo:0}).firstHit,null,'Equal totals alone do not reconcile outcomes');
assert.equal(ctx.completedHuntResult({...hits,history:[hits.history[1],hits.history[0],hits.history[2]]}).firstHit,null,'Out-of-order timestamps do not assert a first-hit number');
assert.equal(ctx.completedHuntResult({...hits,history:[{outcome:'normal'},...hits.history.slice(1)]}).firstHit,null,'Invalid timestamps make the log incomplete');
assert.match(ctx.completedHuntHistory({goal:'hundo',normal:2}),/Closed without a logged hundo/);
assert.match(ctx.completedHuntHistory({goal:'shundo'}),/No encounters logged/);
assert.equal(ctx.completedHuntResultMatches({goal:'hundo',shundo:1},'reached'),true);
assert.equal(ctx.completedHuntResultMatches({goal:'shiny',shundo:1},'reached'),true);
assert.equal(ctx.completedHuntResultMatches({goal:'shundo',hundo:1,shiny:1},'reached'),false);
assert.equal(ctx.completedHuntResultMatches({goal:'hundo',shiny:1},'notLogged'),true);
assert.equal(ctx.completedHuntResultMatches({goal:'shundo'},'notLogged'),true);

assert.deepEqual(hits,preserve,'History is read-only');
const longHistory={normal:9,shiny:1,history:Array.from({length:10},(_,i)=>({outcome:i===0?'shiny':'normal',time:new Date(Date.parse(historyTime)+i*1000).toISOString()}))};
assert.equal(ctx.completedHuntResult(longHistory).recent.length,8);
assert.equal(ctx.completedHuntResult(longHistory).firstHit.index,1);
console.log('Completed Hunt History: exact first hit, legacy and incomplete logs, eight latest rows, and no changes to saved records passed');

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const focus=[],h={id:'synthetic-hunt',name:'Fixture Eevee',normal:0,history:[]};
 let failFocusSave=false,saved=0,painted=0;
 const document={
  activeElement:null,
  getElementById(id){
   assert.equal(id,'active-hunt-synthetic-hunt');
   return {closest(sel){assert.equal(sel,'.active-hunt');return {querySelector(key){return {focus(opts){assert.equal(opts.preventScroll,true);focus.push(key);}}}}}};
  }
 };
 const state=vm.createContext({data:{hunts:[h]},document,render:()=>{painted++;document.activeElement=null},
  writeCollection:()=>{if(failFocusSave)throw Error('quota');saved++},reportCollectionSaveError:()=>{}});
 vm.runInContext(source.slice(source.indexOf('function huntCompleted('),source.indexOf('function modal(')),state);
 const normal={dataset:{huntTally:'normal'}},undo={dataset:{huntTally:'undo'}};
 document.activeElement=normal;
 assert.equal(state.addRaid(h.id,'normal',normal),true);
 assert.equal(h.normal,1);assert.equal(saved,1);assert.equal(painted,1);
 assert.deepEqual(focus.splice(0),['[data-hunt-tally="normal"]']);
 document.activeElement=undo;
 assert.equal(state.undoRaid(h.id,undo),true);
 assert.equal(h.normal,0);assert.deepEqual(focus.splice(0),['[data-hunt-tally="undo"]']);
 failFocusSave=true;document.activeElement=normal;
 assert.equal(state.addRaid(h.id,'normal',normal),false);
 assert.equal(h.normal,0);assert.deepEqual(Array.from(h.history),[]);
 assert.deepEqual(focus.splice(0),['[data-hunt-tally="normal"]'],'Focus also survives rolling back a failed save');
 failFocusSave=false;document.activeElement={dataset:{huntTally:'undo'}};
 assert.equal(state.addRaid(h.id,'normal',normal),true);
 assert.deepEqual(focus,[],'Do not move someone who was focused elsewhere');
}
console.log('Active hunt counters preserve the focused tally or Undo button across redrawing and a failed save');

for(const file of ['index.html','beta/index.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const h={id:'focus-hunt',name:'Fixture Eevee',normal:1,history:[]},data={hunts:[h],pokemon:[{id:'untouched'}]};
 let moves=[],writes=0,draws=0,fail=false,allow=true,warnings=0;
 const state=vm.createContext({data,tab:'Hunts',confirm:()=>allow,
  render:()=>{draws++},reportCollectionSaveError:()=>{warnings++},
  writeCollection:()=>{if(fail)throw Error('quota');writes++},
  document:{getElementById(id){assert.ok(draws>0);return {
   focus(options){assert.equal(options.preventScroll,true);moves.push(['focus',id])},
   scrollIntoView(options){assert.equal(options.block,'start');moves.push(['scroll',id])}
  }}}
 });
 vm.runInContext(source.slice(source.indexOf('function focusHuntHeading('),source.indexOf('function jumpToSuggestedHunts(')),state);
 vm.runInContext(source.slice(source.indexOf('function huntCompleted('),source.indexOf('function modal(')),state);
 allow=false;
 assert.equal(state.completeHunt(h.id),false);
 assert.deepEqual([writes,draws,warnings,moves.length],[0,0,0,0]);
 allow=true;
 assert.equal(state.completeHunt(h.id),true);
 assert.deepEqual(moves.splice(0),[['focus','completedHuntsSummary'],['scroll','completedHuntsSummary']]);
 assert.match(source,/<details class="card hunt-completed"><summary id="completedHuntsSummary">/,'Moving focus never auto-opens the archive');
 const completedAt=h.completedAt;
 fail=true;
 assert.equal(state.reopenHunt(h.id),false);
 assert.equal(h.completedAt,completedAt);
 assert.deepEqual([writes,draws,warnings,moves.length],[1,1,1,0],'A failed save leaves the current disclosure and focused control in place');
 fail=false;
 assert.equal(state.reopenHunt(h.id),true);
 assert.deepEqual(moves.splice(0),[['focus','active-hunt-focus-hunt'],['scroll','active-hunt-focus-hunt']]);
 assert.equal(h.normal,1);
 assert.deepEqual(data.pokemon,[{id:'untouched'}]);
 state.tab='News';
 assert.equal(state.completeHunt(h.id),true);
 assert.deepEqual(moves,[],'Never move focus on an unrelated tab');
}
console.log('Hunt completion and reopening move focus only after a successful save');

for(const file of ['index.html','beta/index.html'])require('node:test').test(file+' suggestion sort reorders only the existing estimates and preserves running-only eligibility',()=>{
 const beta=require('node:fs').readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
 const options=vm.createContext({RaidSchedule:schedule,Date:context2.Date,document:{getElementById:()=>null},tab:'Hunts',URL,
  newsEventNorm:context2.newsEventNorm,eventFeed:oldFeed});
 vm.runInContext(beta.slice(beta.indexOf('const huntSuggestionSources='),beta.indexOf('function modal(')),options);
 const rows=(goal,nowOnly,order)=>plain(options.huntSuggestionData(schedule,oldFeed,clock,goal,nowOnly,order));
 for(const goal of ['shiny','hundo']){
  const rare=rows(goal,false,'rare'),best=rows(goal,false,'best');
  assert.ok(rare.length>1);
  assert.deepEqual(rare.map(x=>x.key).sort(),best.map(x=>x.key).sort());
  assert.deepEqual(rare.map(x=>x.den),best.map(x=>x.den).reverse());
  assert.deepEqual(rows(goal,false,'not a selection'),rare);
  const live=rows(goal,true,'best');
  if(file==='index.html'){assert.ok(live.every(h=>!h.rotation&&h.start<=clock&&clock<h.end));const active=options.huntSuggestionData(schedule,null,Date.parse('2026-12-24T07:00:00+10:00'),goal,true,'best');assert.ok(active.some(r=>r.name==='Lugia'));}
  else assert.ok(live.length>0&&live.every(h=>!h.rotation&&h.start<=clock&&clock<h.end));
 }
 assert.ok(rows('shiny',false,'best').every(h=>h.name!=='Armored Mewtwo'));
 if(file==='beta/index.html')assert.deepEqual(rows('shundo',false,'best'),[],'Unchanged beta does not offer Shundo estimates');
 else{
  const projected=rows('shundo',false,'best');
  assert.ok(projected.length>0);
  assert.ok(projected.every(r=>r.kind==='5★ raid'&&r.conditional&&r.den===4320&&r.odds.includes('if independent')&&r.ivSource&&r.source));
 }
});
