const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const schedule=require('../raid-schedule.js'),html=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({URL,Date,RaidSchedule:schedule,newsEventNorm:s=>String(s??'').toLowerCase()});
vm.runInContext(html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function paintHuntSuggestions(')),ctx);
test('known Max Battle encounters offer labelled conditional hundo suggestions without inventing shiny odds',()=>{
 const now=Date.parse('2027-01-04T07:00:00+10:00');
 const row=(species,date)=>({category:'Max Mondays',title:'Dynamax '+species+' during Max Monday',start_time:date+'T06:00:00',end_time:date+'T21:00:00',is_local_time:true,article_url:'https://leekduck.com/events/max-mondays-'+date+'/',details:{}});
 const rows=schedule.normalize({'Max Mondays':[row('Roggenrola','2027-01-04'),row('Slowpoke','2027-01-11')]});
 rows.push({name:'Dynamax Beldum',kind:'Max',start:now-1,end:now+10000,url:'https://leekduck.com/events/fixture-unknown-floor/'});
 const feed={checked:now,huntRaidRows:rows,events:[]};
 const options=ctx.huntSuggestionData(schedule,feed,now,'hundo');
 const max=options.filter(o=>o.kind==='Max Battle');assert.equal(max.length,3);assert.ok(max.some(o=>o.name==='Dynamax Mareanie'));
 const r=max.find(o=>o.name==='Dynamax Roggenrola'),s=max.find(o=>o.name==='Dynamax Slowpoke');
 for(const [o,cp] of [[r,688],[s,700]]){
  assert.equal(o.conditional,true);assert.equal(o.den,216);assert.match(o.odds,/if usual Max IV floor applies/);
  assert.match(o.note,/not confirmed for this event/);assert.equal(o.cp.normal,cp);assert.equal(o.cp.boosted,undefined);assert.equal(ctx.huntSuggestionCPLabel(o),'Hundo CP: '+cp+' · Level 20 Max catch');
  const saved=ctx.originalHuntSuggestion(o);assert.equal(saved.odds,o.odds);assert.equal(saved.source,o.source);
 }
 assert.equal(ctx.huntSuggestionData(schedule,feed,now,'shiny').some(o=>o.kind==='Max Battle'),false);
 assert.deepEqual(Array.from(ctx.huntSuggestionData(schedule,feed,now,'hundo',true).filter(o=>o.kind==='Max Battle'),o=>o.name),['Dynamax Roggenrola']);
 assert.deepEqual(Array.from(ctx.huntSuggestionData(schedule,{...feed,checked:now-86400000},now,'hundo').filter(o=>o.kind==='Max Battle'),o=>o.name),['Dynamax Roggenrola','Dynamax Slowpoke','Dynamax Mareanie']);
 assert.equal(ctx.huntSuggestionLink('https://www.dittobase.com/not-verified'),'');
});

test('community-only encounter odds are not ranked as confirmed hunt suggestions',()=>{
 const now=Date.parse('2026-12-30T15:00:00+10:00');
 const names=['Mr. Mime (Galarian)','Aggron','Avalugg (Hisuian)'];
 const lineup=schedule.eventLineups(now,'Standard').find(r=>r.id==='new-years-community-3star-2027');
 assert.deepEqual(lineup.names,names);assert.equal(lineup.community,true);
 const feed={checked:now,events:[],huntRaidRows:[
  {name:'Lugia',kind:'Standard',tier:'5',start:now-1,end:now+1000,url:'https://leekduck.com/events/fixture-lugia/',shiny:true},
  {name:'Mewtwo',kind:'Standard',tier:'5',start:now-1,end:now+1000,url:'https://leekduck.com/events/fixture-special/',shiny:true,special:true},
  {name:'Regice',kind:'Standard',tier:'5',start:now-1,end:now+1000,url:'https://leekduck.com/events/fixture-community/',shiny:true,community:true},
  {name:'Shadow Palkia',kind:'Shadow',tier:'5',start:now-1,end:now+1000,url:'https://leekduck.com/events/shadow-palkia-in-shadow-raids-january-2027/',shiny:true,community:true}
 ]};
 for(const goal of ['shiny','hundo'])for(const order of ['rare','best']){
  const options=ctx.huntSuggestionData(schedule,feed,now,goal,false,order);
  assert.ok(!options.some(o=>o.name==='Lugia'),'Unreviewed fresh window must not inherit odds from a past Lugia listing');
  assert.ok(options.some(o=>o.name==='Landorus (Therian)'&&o.den===(goal==='shiny'?20:216)));
  assert.ok(!options.some(o=>[...names,'Regice','Mewtwo'].includes(o.name)));
  const palkia=options.filter(o=>o.name==='Shadow Palkia');
  if(goal==='shiny')assert.equal(palkia.length,0);else{assert.equal(palkia.length,1);assert.equal(palkia[0].start,Date.parse('2027-01-06T06:00:00+10:00'));assert.equal(palkia[0].den,1000);}
 }
 const current=schedule.lookahead(null,now,{goal:'hundo',resource:'raid'}).filter(r=>names.includes(r.name));
 assert.equal(current.length,3);assert.ok(current.every(r=>schedule.lookaheadHundoOdds(r)===null));
 // Manual hunt creation remains independent of the suggestions list.
 assert.match(html,/function startSuggestedHunt\(/);
});
