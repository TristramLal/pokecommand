const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const schedule=require('../raid-schedule.js'),html=fs.readFileSync('index.html','utf8');
const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ctx=vm.createContext({URL,Date,RaidSchedule:schedule,newsEventNorm:norm,eventSafeDetail:s=>s});
vm.runInContext(html.slice(html.indexOf("const chinglingEventId="),html.indexOf(" function openVerifiedHatchPlan(")),ctx);
vm.runInContext(html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function paintHuntSuggestions(')),ctx);
const at=s=>Date.parse(s+'+10:00');
const rows=(time,goal='hundo',only=true,order='best',feed=null)=>Array.from(ctx.huntSuggestionData(schedule,feed,at(time),goal,only,order));
test('Field Research hundo suggestions are reviewed, separate from wild, conditional and limited to event main windows',()=>{
 for(const[name,cp,start,end] of [['Treecko',451,'2027-01-02T14:00:00','2027-01-02T17:00:00'],['Charcadet',313,'2027-01-16T14:00:00','2027-01-16T17:00:00'],['Clobbopus',487,'2027-01-05T10:00:00','2027-01-11T20:00:00']]){
  const find=t=>rows(t).find(r=>r.kind==='Field Research'&&r.name===name);
  const r=find(start);assert.ok(r,name);assert.equal(r.den,216);assert.equal(r.conditional,true);
  assert.equal(r.start,at(start));assert.equal(r.end,at(end));assert.equal(r.cp.normal,cp);assert.equal(r.cp.level,15);
  assert.match(r.note,/per actual research encounter, not per task/);assert.match(r.note,/No event-specific Shiny rate assumed/);
  assert.equal(ctx.huntSuggestionCPLabel(r),'Hundo CP: '+cp+' · Level 15 research catch');
  assert.equal(find(end),undefined);
  assert.equal(rows(start,'shiny').some(r=>r.kind==='Field Research'),false);
  assert.equal(rows(start,'shundo').some(r=>r.kind==='Field Research'),false);
  assert.equal(ctx.originalHuntSuggestion(r).kind,'Field Research');
  assert.equal(ctx.huntSuggestionRecorded(schedule,[{name,atk:15,def:15,hp:15}],r),true);
  assert.equal(ctx.huntSuggestionRecorded(schedule,[{name,atk:15,def:15,hp:15,flags:'Shadow'}],r),false);
  const wild=rows(start).find(x=>x.name===name&&x.kind.includes('wild'));
  if(wild){assert.equal(wild.den,4096);assert.equal(wild.cp,null);const ranked=rows(start);assert.ok(ranked.findIndex(x=>x.key===r.key)<ranked.findIndex(x=>x.key===wild.key));}
 }
});
test('an unverified event feed cannot establish a Field Research recommendation',()=>{
 const t='2027-01-13T12:00:00',feed={checked:at(t),events:[{title:'Eevee Community Day',category:'Community Day',start:at('2027-01-13T11:00:00'),end:at('2027-01-13T15:00:00'),url:'https://leekduck.com/events/fixture/',wild:[{name:'Eevee',shiny:true}]}]};
 assert.equal(rows(t,'hundo',true,'best',feed).some(r=>r.kind==='Field Research'),false);
 assert.doesNotMatch(html,/option\.cp\.boosted\+' weather boosted/);
});
test('optional original catch CP survives the suggestion snapshot; invalid and legacy fields stay absent',()=>{
 const r=rows('2027-01-02T14:00:00').find(r=>r.name==='Treecko'&&r.kind==='Field Research');
 const saved=ctx.originalHuntSuggestion(r);
 assert.equal(saved.cp.normal,451);assert.equal(saved.cp.level,15);
 assert.equal(ctx.huntSuggestionCPLabel(ctx.originalHuntSuggestion(saved)),'Hundo CP: 451 · Level 15 research catch');
 assert.equal(ctx.originalHuntSuggestion({...saved,cp:undefined}).cp,undefined);
 assert.equal(ctx.originalHuntSuggestion({...saved,cp:{normal:451,level:20}}).cp,undefined);
 assert.equal(ctx.originalHuntSuggestion({...saved,cp:{normal:'451',level:15}}).cp,undefined);
 assert.equal(ctx.originalHuntSuggestion({...saved,cp:{normal:451,level:15,boosted:999,weather:['Windy']}}).cp.boosted,undefined);
 const raid={...r,kind:'5★ raid',cp:{normal:2000,boosted:2500,weather:['Windy','<script>','Sunny/Clear','Windy']}};
 const rc=ctx.originalHuntSuggestion(raid).cp;
 assert.equal(rc.normal,2000);assert.equal(rc.boosted,2500);assert.deepEqual(Array.from(rc.weather),['Windy','Sunny/Clear']);
 assert.equal(ctx.originalHuntSuggestion({...raid,goal:'shiny'}).cp,undefined);
 const max=ctx.originalHuntSuggestion({...r,kind:'Max Battle',cp:{normal:717,level:20,boosted:900}});
 assert.equal(ctx.huntSuggestionCPLabel(max),'Hundo CP: 717 · Level 20 Max catch');
 assert.equal(max.cp.boosted,undefined);
});
test('research catch reference and legacy manual hunts round-trip through collection backup unchanged',async()=>{
 const backup=require('../collection-backup.js');
 const r=rows('2027-01-02T14:00:00').find(r=>r.name==='Treecko'&&r.kind==='Field Research');
 const hunt=JSON.parse(JSON.stringify(ctx.suggestionSavedHunt(r,'synthetic-research')));
 const records={version:1,pokemon:[],community:[],hunts:[{id:'legacy',name:'Manual Hunt',history:[]},hunt]};
 const {file}=await backup.build(records,async()=>[],async()=>{throw Error('no photo expected')},[]);
 const opened=await backup.preview(file);
 assert.deepEqual(opened.records,records);
 assert.deepEqual(opened.records.hunts[1].originalSuggestion.cp,{normal:451,level:15});
 assert.equal(opened.records.hunts[0].originalSuggestion,undefined);
});
test('original suggested hunts produce GO storage searches without assuming exact form or encounter',()=>{
 ctx.PokemonArtwork=require('../pokemon-artwork.js');
 assert.equal(ctx.huntGoalGoSearch({name:'Treecko',goal:'hundo',kind:'Field Research'}),'252&4*');
 assert.equal(ctx.huntGoalGoSearch({name:'Landorus (Therian)',goal:'shundo',kind:'5★ raid'}),'645&shiny&4*');
 assert.equal(ctx.huntGoalGoSearch({name:'Shadow Dialga',goal:'shiny',kind:'Shadow raid'}),'483&shiny&shadow');
 assert.equal(ctx.huntGoalGoSearch({name:'Dynamax Roggenrola',goal:'hundo',kind:'Max Battle'}),'524&4*&dynamax');
 assert.equal(ctx.huntGoalGoSearch({name:'Gigantamax Inteleon',goal:'shundo',kind:'Max Battle'}),'818&shiny&4*&gigantamax');
 assert.equal(ctx.huntGoalGoSearch({name:'Nidoran♀',goal:'shiny',kind:'Spotlight Hour'}),'29&shiny');
 assert.equal(ctx.huntGoalGoSearch({name:'Nidoran♂',goal:'shiny',kind:'Spotlight Hour'}),'32&shiny');
 assert.equal(ctx.huntGoalGoSearch({name:'Unknown&!shiny',goal:'shiny',kind:'Spotlight Hour'}),'');
 assert.equal(ctx.huntGoalGoSearch({name:'Treecko',goal:'bogus',kind:'Field Research'}),'');
 ctx.esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 assert.match(ctx.huntGoalGoSearchHTML({name:'Treecko',goal:'hundo',kind:'Field Research'}),/252&amp;4\*/);
 assert.match(ctx.huntGoalGoSearchHTML({name:'Treecko',goal:'hundo',kind:'Field Research'}),/Check exact form, costume and encounter source yourself/);
});
