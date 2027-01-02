const test=require('node:test');
const assert=require('node:assert/strict');
const raid=require('../raid-schedule.js');
const now=Date.parse('2026-12-23T07:00:00+10:00');
test('separates raid passes and particles and only includes confirmed qualifying tiers',()=>{
 const raidRows=raid.lookahead(null,now,{resource:'raid'});
 assert.ok(raidRows.some(r=>r.name==='Lugia'&&r.cp.normal===2115&&r.cp.boosted===2645));
 assert.ok(raidRows.every(r=>r.kind!=='Max'));
 const max=raid.lookahead(null,now,{resource:'max'});
 assert.equal(max.length,26);
 assert.equal(new Set(max.map(r=>r.name)).size,13);
 assert.equal(new Set(max.map(r=>r.key)).size,26);
 assert.ok(max.every(r=>r.kind==='Max'&&r.tier==='3'&&r.community));
 assert.ok(max.some(r=>r.name==='Dynamax Chansey'));
 const next=raid.lookahead(null,now,{week:1,resource:'raid'});
 assert.ok(next.some(r=>r.name==='Mega Falinks'));
 assert.ok(!next.some(r=>r.name==='Lugia'));
});
test('distinguishes expiring exact sessions from boss availability',()=>{
 const end=Date.parse('2026-12-23T19:00:00+10:00');
 assert.equal(raid.lookahead(null,end-1).find(r=>r.name==='Lugia').session.end,end);
 assert.equal(raid.lookahead(null,end).find(r=>r.name==='Lugia').session,null);
});
test('future Max catch CP has no raid weather boost and exact Shadow Palkia is eligible',()=>{
 const future=Date.parse('2027-01-07T08:00:00+10:00');
 const max=raid.lookahead(null,future,{week:1,resource:'max',goal:'hundo'});
 assert.deepEqual(max.find(r=>r.name==='Gigantamax Inteleon').cp,{normal:1693,minimum:1614,level:20,floor:10,source:'https://db.pokemongohub.net/pokemon/818-Gigantamax'});
 assert.equal(raid.lookahead(null,future,{goal:'shiny'}).some(r=>r.name==='Shadow Palkia'),true);
 assert.equal(raid.lookahead(null,future,{goal:'hundo'}).some(r=>r.name==='Shadow Palkia'),true);
});
test('collection hints require exact form and correct known goal',()=>{
 const lugia=raid.lookahead(null,now,{goal:'hundo'}).find(r=>r.name==='Lugia');
 const logged={name:'Lugia',atk:15,def:'15',hp:15,flags:'Shiny'};
 assert.equal(raid.lookaheadOwned(lugia,logged,'hundo'),true);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,hp:14},'hundo'),false);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,flags:'Shadow, Shiny'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(lugia,{...logged,form:'Unknown'},'shiny'),false);
});
test('quick role selection prefers three distinct entries and respects known Max move mechanics',()=>{
 const fixtures=[
  {id:'a',name:'Eternatus',fast:'Poison Jab',maxAttack:3,maxGuard:3},
  {id:'b',name:'Dragonite',flags:'Dynamax',fast:'Dragon Tail',maxAttack:2},
  {id:'c',name:'Chansey',flags:'Dynamax',fast:'Hidden Power',maxSpirit:3}
 ];
 const entries=fixtures.map((p,i)=>({p,max:raid.maxProfile(p,['Poison','Dragon','Fire'][i],['Dragon'])}));
 assert.equal(entries[0].max.type,'Dragon');
 assert.equal(entries[2].max.type,'Normal');
 assert.deepEqual(raid.maxQuickPicks(entries,true).map(x=>[x.role,x.p.id]),[['attack','b'],['guard','a'],['spirit','c']]);
});
test('retains separate announced windows for the same boss without duplicating overlapping reports',()=>{
 const entry=(start,end,path)=>({category:'Raid Battles',title:'Darkrai in 5-star Raid Battles',
  article_url:'https://leekduck.com/events/'+path+'/',start_time:start,end_time:end,is_local_time:true,
  details:{raids:[{name:'Darkrai',shiny_available:true}],shiny:[{name:'Darkrai'}]}});
 const rows=raid.normalize({'Raid Battles':[
  entry('2026-12-24T10:00','2026-12-24T12:00','fixture-one'),
  entry('2026-12-24T10:30','2026-12-24T12:00','fixture-overlap'),
  entry('2026-12-28T10:00','2026-12-28T12:00','fixture-return')
 ]});
 const matches=raid.lookahead({checked:now,rows},now).filter(r=>r.name==='Darkrai');
 assert.deepEqual(matches.map(r=>new Date(r.start).toISOString()),['2026-12-24T00:00:00.000Z','2026-12-28T00:00:00.000Z']);
 assert.equal(new Set(matches.map(r=>r.key)).size,2);
});
test('does not advertise a session before the selected lookahead week',()=>{
 const early=Date.parse('2026-12-16T21:00:00+10:00');
 const next=raid.lookahead(null,early,{week:1}).find(r=>r.name==='Lugia');
 assert.ok(next);
 assert.equal(next.session,null);
});
test('attaches one shared December 30 Raid Hour to the three exact Therian bosses',()=>{
 const start=Date.parse('2026-12-30T18:00:00+10:00'),end=Date.parse('2026-12-30T19:00:00+10:00');
 const before=raid.lookahead(null,now,{week:1,resource:'raid'});
 const trio=before.filter(r=>r.kind==='Standard'&&/^(Tornadus|Thundurus|Landorus) \(Therian\)$/.test(r.name));
 assert.equal(trio.length,3);
 assert.deepEqual(trio.map(r=>r.session),Array(3).fill({
  title:'Therian trio Raid Hour',start,end,url:'https://leekduck.com/events/raidhour20261230/',
  note:'Features Therian Forme Tornadus, Thundurus and Landorus.'
 }));
 assert.equal(before.find(r=>r.name==='Shadow Dialga').session,null);
 assert.equal(raid.lookahead(null,end,{resource:'raid'}).find(r=>r.name==='Landorus (Therian)').session,null);
});
test('base and resolved Therian Forme labels consistently recognize exact owned targets',()=>{
 const lugia=raid.lookahead(null,now,{goal:'hundo'}).find(r=>r.name==='Lugia');
 const logged={name:'Lugia',form:'Standard',atk:15,def:15,hp:15,flags:'Shiny'};
 for(const form of ['Standard','Normal','Base','Default','']){
  assert.equal(raid.lookaheadOwned(lugia,{...logged,form},'hundo'),true);
  assert.equal(raid.lookaheadOwned(lugia,{...logged,form},'shiny'),true);
 }
 for(const form of ['Unknown','Therian Forme','Shadow','Purified','Dynamax','Gigantamax'])
  assert.equal(raid.lookaheadOwned(lugia,{...logged,form},'shiny'),false);
 for(const flags of ['Shadow, Shiny','Purified, Shiny','Dynamax, Shiny','Gigantamax, Shiny'])
  assert.equal(raid.lookaheadOwned(lugia,{...logged,flags},'shiny'),false);
 const t=raid.lookahead(null,now,{week:1,goal:'hundo'}).find(r=>r.name==='Tornadus (Therian)');
 const therian={...logged,name:'Tornadus',form:'Therian Forme'};
 assert.equal(raid.lookaheadOwned(t,therian,'shiny'),true);
 assert.equal(raid.lookaheadOwned(t,therian,'hundo'),true);
 assert.equal(raid.lookaheadOwned(t,{...therian,hp:14},'hundo'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,flags:''},'shiny'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,name:'Tornadus (Therian Forme)',form:'Therian'},'shiny'),true);
 for(const form of ['Incarnate','Incarnate Forme','Unknown','Normal'])
  assert.equal(raid.lookaheadOwned(t,{...therian,form},'shiny'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,name:'Tornadus (Incarnate Forme)'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,name:'Tornadus (Therian Forme)',form:'Incarnate'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,name:'Tornadus (Therian Forme)',form:'Standard'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(t,{...therian,name:'Tornadus (Therian Forme)',form:''},'shiny'),true);
 const next=raid.lookahead(null,now,{week:1,goal:'hundo',resource:'raid'}).filter(r=>r.name.startsWith('Tornadus')||r.name.startsWith('Thundurus'));
 assert.equal(next.find(r=>!raid.lookaheadOwned(r,therian,'hundo')).name,'Thundurus (Therian)');
 const mega=raid.lookahead(null,now,{goal:'hundo'}).find(r=>r.name==='Mega Glalie');
 assert.equal(raid.lookaheadOwned(mega,{...logged,name:'Glalie'},'hundo'),true);
 assert.equal(raid.lookaheadOwned(mega,{...logged,name:'Glalie',form:'Mega'},'hundo'),false);
 const max=raid.lookahead(null,Date.parse('2027-01-12T08:00:00+10:00'),{goal:'hundo',resource:'max'}).find(r=>r.name==='Gigantamax Inteleon');
 assert.equal(raid.lookaheadOwned(max,{...logged,name:'Inteleon',form:'Dynamax',flags:'Dynamax, Shiny'},'hundo'),false);
 assert.equal(raid.lookaheadOwned(max,{...logged,name:'Inteleon',form:'Standard',flags:'Gigantamax, Shiny'},'hundo'),true);
 assert.equal(raid.lookaheadOwned(max,{...logged,name:'Gigantamax Inteleon',form:'Standard',flags:'Dynamax, Shiny'},'hundo'),false);
 const shadow=raid.lookahead(null,now,{goal:'hundo'}).find(r=>r.name==='Shadow Dialga');
 assert.equal(raid.lookaheadOwned(shadow,{...logged,name:'Dialga',flags:'Shadow, Shiny'},'hundo'),true);
 assert.equal(raid.lookaheadOwned(shadow,{...logged,name:'Dialga',flags:'Purified, Shiny'},'hundo'),false);
 assert.equal(raid.lookaheadOwned(shadow,{...logged,name:'Dialga',flags:'Shadow, Dynamax, Shiny'},'hundo'),false);
});
test('hundo callouts prefer known natural encounter odds without hiding rarity',()=>{
 const clock=Date.parse('2026-12-24T19:48:00+10:00');
 const rows=raid.lookahead(null,clock,{goal:'hundo',resource:'raid'});
 const shadow=rows.find(r=>r.name==='Shadow Dialga'),lugia=rows.find(r=>r.name==='Lugia');
 assert.equal(raid.lookaheadHundoOdds(shadow).denominator,1000);
 assert.equal(raid.lookaheadHundoOdds(lugia).denominator,216);
 assert.equal(raid.lookaheadSuggestion(rows,'hundo','raid').name,'Lugia');
 assert.equal(raid.lookaheadSuggestion(rows,'shiny','raid').name,'Lugia','Prefer the reviewed benchmark, without inventing Shadow odds');
 assert.ok(raid.lookaheadSuggestion(rows.map(r=>({...r,owned:r.name==='Lugia'})),'hundo','raid').name!=='Lugia');
 assert.equal(raid.lookaheadHundoOdds({...lugia,special:true}),null);
 assert.equal(raid.lookaheadHundoOdds({...lugia,hundoFloor:undefined}),null);
 const future=Date.parse('2027-01-03T09:00:00+10:00');
 const froslass=raid.lookahead(null,future,{goal:'hundo'}).find(r=>r.name==='Mega Froslass');
 assert.equal(raid.lookaheadReason(froslass,'hundo'),'Featured target · hundo odds unverified');
 assert.equal(raid.lookaheadReason(froslass,'shiny'),'Boosted shiny chance');
 const max=raid.lookahead(null,Date.parse('2027-01-12T08:00:00+10:00'),{goal:'hundo',resource:'max'});
 assert.equal(raid.lookaheadHundoOdds(max[0]),null);
 assert.equal(raid.lookaheadSuggestion(max,'hundo','max').kind,'Max');
 assert.equal(raid.lookaheadSuggestion(rows.map(r=>({...r,owned:true})),'hundo','raid'),null);
});
test('rendered Hundo lookahead shows odds-based suggestion, retains owned rows and separates Max',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 assert.ok(source.startsWith('function raidLookaheadRows('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'hundo',resource:'all'},data:{pokemon:[]},
  raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},
  raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);
 const clock=Date.parse('2026-12-24T19:48:00+10:00');
 run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/<strong>Raid Passes<\/strong><p>Lugia<\/p><small[^>]*>1 in 216 per encounter/);
 assert.match(root.innerHTML,/<h4>Shadow Dialga<\/h4>/);
 assert.match(root.innerHTML,/1 in 1,000 per encounter/);
 assert.match(root.innerHTML,/not per pass/);
 assert.match(root.innerHTML,/IV odds basis/);
 assert.match(root.innerHTML,/<strong>Max Particles<\/strong>/);
 assert.match(root.innerHTML,/558 catch CP · Level 20/);
 assert.match(root.innerHTML,/717 catch CP · Level 20/);
 assert.match(root.innerHTML,/Catch CP basis/);
 env.data.pokemon=[{name:'Lugia',form:'Standard',flags:'',atk:15,def:15,hp:15}];
 run.renderRaidLookahead(clock);
 assert.doesNotMatch(root.innerHTML,/<strong>Raid Passes<\/strong><p>Lugia<\/p>/);
 assert.match(root.innerHTML,/Hundo already in My Pokémon/);
 env.lookaheadView={week:0,goal:'shiny',resource:'raid'};
 run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/<strong>Raid Passes<\/strong><p>Lugia<\/p>/);
 assert.doesNotMatch(root.innerHTML,/IV odds basis|not per pass/);
});
test('precise Max catch CP references do not imply weather boost or encounter odds',()=>{
 const max=raid.lookahead(null,now,{goal:'hundo',resource:'max'});
 for(const [name,cp] of [['Dynamax Beldum',558],['Dynamax Chansey',717]]){
  const row=max.find(r=>r.name===name);
  assert.equal(row.cp.normal,cp);
  assert.equal(row.cp.level,20);
  assert.equal(row.cp.boosted,undefined);
  assert.equal(raid.lookaheadHundoOdds(row),null);
  assert.equal(row.community,true);
  assert.equal(raid.lookaheadMaxCP(name,'Standard'),null);
  assert.equal(raid.lookaheadMaxCP(name.replace('Dynamax','Shadow'),'Max'),null);
  assert.equal(raid.lookaheadMaxCP(name.replace('Dynamax','Gigantamax'),'Max'),null);
 }
 assert.equal(raid.lookaheadMaxCP('Dynamax Unknown','Max'),null);
});
test('exact Super Mega and Max makeup resources stay distinct from ordinary Mega',()=>{
 const jan3=raid.lookahead(null,Date.parse('2027-01-03T09:00:00+10:00'),{goal:'hundo'});
 const f=jan3.find(r=>r.name==='Mega Froslass'),l=jan3.find(r=>r.name==='Mega Latios');
 assert.match(raid.lookaheadEntryHint(f),/Link Charges.*Link Holder.*Team shield raid/);
 assert.equal(raid.lookaheadEntryHint(l),'');
 const max=raid.lookahead(null,Date.parse('2027-01-12T08:00:00+10:00'),{goal:'hundo',resource:'max'}).find(r=>r.name==='Gigantamax Inteleon');
 assert.match(raid.lookaheadEntryHint(max),/Max Particles.*Remote Raid Pass/);
 assert.doesNotMatch(raid.lookaheadEntryHint(max),/Link Charges/);
 assert.equal(raid.lookaheadEntryHint({...l,special:true}),'');
});
test('Inteleon makeup uses the existing local News window and suppresses its exact community alias',()=>{
 const clock=Date.parse('2027-01-13T00:00:00Z');
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const extract=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)+1));
 const vm=require('node:vm');
 const ctx=vm.createContext({URL,eventSafeDetail:x=>x,newsEventNorm:x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
 vm.runInContext(extract(' const chinglingEventId=',' function openVerifiedHatchPlan('),ctx);
 const oldTZ=process.env.TZ;
 try{
  for(const [tz,start] of [['Australia/Brisbane','2027-01-17T04:00:00Z'],['Pacific/Auckland','2027-01-17T01:00:00Z'],['Europe/London',null]]){
   process.env.TZ=tz;
   const window=ctx.regionalInteleonEvent(clock);
   const snapshot={checked:clock,rows:[{id:'mock-makeup',kind:'Max',tier:'6',name:'Gigantamax Inteleon',shiny:true,start:Date.parse('2027-01-17T04:00Z'),end:Date.parse('2027-01-17T07:00Z'),url:'https://leekduck.com/events/gigantamax-inteleon-max-battle-day-makeup/'}]};
   const rows=raid.lookahead(snapshot,clock,{resource:'max',goal:'hundo',inteleonWindow:window}).filter(r=>r.name==='Gigantamax Inteleon');
   assert.equal(rows.length,start?1:0,tz);
   if(start){assert.equal(rows[0].start,Date.parse(start));assert.equal(rows[0].session.start,Date.parse(start));assert.equal(rows[0].cp.normal,1693);assert.match(raid.lookaheadEntryHint(rows[0]),/Local event: 2–5 pm/)}
  }
 }finally{if(oldTZ===undefined)delete process.env.TZ;else process.env.TZ=oldTZ}
 const alias={title:'[Makeup] Gigantamax Inteleon Max Battle Day',url:'https://leekduck.com/events/gigantamax-inteleon-max-battle-day-makeup/',start:Date.parse('2027-01-17T04:00Z')};
 assert.equal(ctx.verifiedPlayFeedKind(alias),'inteleon-makeup');
 assert.equal(ctx.verifiedPlayFeedKind({...alias,start:Date.parse('2026-12-06T04:00Z')}),'');
});
test('exact community Toxtricity feed has one qualified 6-star session without official claims',()=>{
 const start=Date.parse('2027-01-23T04:00:00Z'),end=Date.parse('2027-01-23T07:00:00Z'),clock=start-6*86400000;
 const category='Max Battles',title='Gigantamax Toxtricity Max Battle Day';
 const url='https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/';
 const event={category,title,article_url:url,start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true};
 const old={...event,article_url:'https://leekduck.com/events/max-battle-day-january-2027/'};
 const unrelated={...event,article_url:'https://leekduck.com/events/unrelated-example/'};
 const weak={...event,title:'Gigantamax Unrelated Max Battle Day'};
 const shifted={...event,start_time:'2027-01-24T14:00:00',end_time:'2027-01-24T17:00:00'};
 for(const events of [[event,old,unrelated,weak,shifted],[unrelated,old,event,weak,shifted]]){
  const rows=raid.normalize({[category]:events});
  const exact=rows.find(r=>r.start===start&&r.name==='Gigantamax Toxtricity');
  assert.equal(exact.url,url);assert.equal(exact.tier,'6');assert.equal(exact.community,true);
  assert.equal(rows.find(r=>r.name==='Gigantamax Unrelated').tier,'');
  assert.equal(rows.find(r=>r.start===start+86400000).tier,'');
  for(const goal of ['shiny','hundo']){
   const found=raid.lookahead({checked:clock,rows},clock,{goal,resource:'max'}).filter(r=>r.name==='Gigantamax Toxtricity');
   assert.equal(found.length,1);const [row]=found;
   assert.equal(row.shiny,true);assert.equal(row.start,start);assert.equal(row.end,end);
   assert.equal(row.session.start,start);assert.equal(row.cp.normal,1486);assert.equal(row.cp.level,20);assert.equal(row.cp.boosted,undefined);
   assert.equal(raid.lookaheadHundoOdds(row),null);assert.match(raid.lookaheadReason(row,goal),/Community-listed/);
   assert.match(raid.lookaheadEntryHint(row),/Amped or Low Key.*Max Particles.*Remote Raid Pass/);
   assert.doesNotMatch(raid.lookaheadEntryHint(row),/Link Charges/);
   assert.equal(raid.lookaheadOwned(row,{name:'Toxtricity',form:'Standard',flags:'Gigantamax Shiny',atk:15,def:15,hp:15},goal),false);
  }
  assert.equal(raid.lookahead({checked:end,rows},end,{goal:'hundo',resource:'max'}).filter(r=>r.name==='Gigantamax Toxtricity').length,0);
  assert.equal(raid.lookahead({checked:clock-86400000,rows},clock,{goal:'hundo',resource:'max'}).filter(r=>r.name==='Gigantamax Toxtricity').length,0);
 }
 assert.equal(raid.lookahead(null,clock,{goal:'hundo',resource:'max'}).filter(r=>r.name==='Gigantamax Toxtricity').length,0);
});
test('rendered community Toxtricity marks unconfirmed timing and suppresses calendar export',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2027-01-17T04:00:00Z');
 const event={category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day',article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'hundo',resource:'max'},data:{pokemon:[]},raidScheduleCache:{checked:clock,rows:raid.normalize({'Max Battles':[event]})},raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'<button>Save event calendar</button>',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/<h4>Gigantamax Toxtricity<\/h4>/);assert.match(root.innerHTML,/6★/);assert.match(root.innerHTML,/1486 catch CP · Level 20/);
 assert.match(root.innerHTML,/Community-listed timing and tier; awaiting official confirmation/);assert.match(root.innerHTML,/Community listing/);
 assert.doesNotMatch(root.innerHTML,/Save event calendar/);
 assert.match(root.innerHTML,/Dynamax Excadrill with Mud Shot or Mud-Slap.*Ground-type Max Quake/);
 assert.match(root.innerHTML,/4 Jan Roggenrola Max Monday.*Dynamax Gigalith with Mud-Slap/);
 assert.match(root.innerHTML,/Normal non-Max versions cannot enter.*wait for the official event details/);
 assert.match(root.innerHTML,/Official Max Move rules.*Dynamax Excadrill move reference/);
 env.lookaheadView={week:0,goal:'shiny',resource:'max'};run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/Community-listed · shiny possible/);
});
test('Toxtricity Plan battle prefills both weaknesses and identifies double-weak Ground Max attackers',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const extract=(start,end)=>{const offset=html.indexOf(start);assert.notEqual(offset,-1);const stop=html.indexOf(end,offset+1);assert.ok(stop>offset);return html.slice(offset,stop)};
 const clock=Date.parse('2027-01-17T04:00:00Z');
 const event={category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day',article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true};
 const rows=raid.normalize({'Max Battles':[event]});
 const fixtures=[
  {id:'ground',name:'Excadrill',nickname:'Ground Max sample',flags:'Dynamax',fast:'Mud Shot',cp:2000,maxAttack:2},
  {id:'psychic',name:'Metagross',nickname:'Psychic Max sample',flags:'Dynamax',fast:'Zen Headbutt',cp:2000,maxAttack:2},
  {id:'regular',name:'Excadrill',nickname:'Ordinary sample',flags:'',fast:'Mud Shot',cp:3000,maxAttack:3},
  {id:'tox',name:'Toxtricity',nickname:'Electric Max sample',form:'Gigantamax · Low Key',fast:'Poison Jab',cp:2000,maxAttack:2}
 ];
 const stages=[],buttons=[],make=()=>({value:'',dataset:{},querySelectorAll:()=>[],querySelector:()=>({}),focus(){},scrollIntoView(){}});
 const fields=Object.fromEntries(['raidLookahead','maxTeam','maxWeaknesses','maxBossName','maxBossPreset','maxWeaknessPicker','maxWeaknessChips','maxBossSetup','maxPlannerHeading','maxCatchReference','maxEventEntry'].map(k=>[k,make()]));
 fields.raidLookahead.querySelectorAll=selector=>{
  if(selector!=='[data-look-plan]')return [];
  return Array.from(fields.raidLookahead.innerHTML.matchAll(/data-look-plan="([^"]+)"/g),m=>{
   const b={dataset:{lookPlan:m[1]}};buttons.push(b);return b;
  });
 };
 const DateMock=class extends Date{static now(){return clock}};
 const env={RaidSchedule:raid,Date:DateMock,document:{getElementById:id=>fields[id]},lookaheadView:{week:0,goal:'hundo',resource:'max'},data:{pokemon:fixtures},
  raidScheduleCache:{checked:clock,rows},raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null,
  raidControlKey:()=>'',showRaidView:(...args)=>stages.push(args),maxPlan:{},POKEMON_TYPES:['Electric','Grass','Ground','Psychic'],moveType:p=>p.fast==='Mud Shot'?'Ground':p.fast==='Poison Jab'?'Poison':'Psychic'};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));
 vm.runInContext(extract('function raidLookaheadRows(','function showMaxLookahead('),run);
 vm.runInContext(extract('function openScheduledRaid(','function makeRaidPlan('),run);
 vm.runInContext(extract("let maxRole='all';\nfunction maxReadiness(", 'function editMeetup('),run);
 run.renderRaidLookahead(clock);
 const index=run.raidLookaheadRows(clock).findIndex(r=>r.name==='Gigantamax Toxtricity');
 assert.ok(index>=0);buttons.find(b=>b.dataset.lookPlan===run.raidLookaheadRows()[index].key).onclick();
 assert.deepEqual(stages.at(-1),['build','max']);
 assert.equal(fields.maxBossName.value,'Gigantamax Toxtricity');assert.equal(fields.maxWeaknesses.value,'Ground, Psychic');
 assert.equal(fields.maxBossSetup.open,false);
 assert.equal(fields.maxCatchReference.hidden,false);assert.match(fields.maxCatchReference.textContent,/1,486 · Level 20 Max catch; no weather-boosted CP/);
 assert.equal(fields.maxEventEntry.hidden,false);assert.match(fields.maxEventEntry.textContent,/Community-listed; check official updates.*Amped or Low Key.*Max Particles.*Remote Raid Pass/);
 fields.maxWeaknesses.value='Ground';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxEventEntry.hidden,false);
 fields.maxWeaknesses.value='Ground, Psychic';run.storeMaxPlan();run.maxReadiness();
 assert.match(fields.maxTeam.innerHTML,/Double weakness: <b>Ground<\/b>/);
 assert.match(fields.maxTeam.innerHTML,/Ground Max sample<\/h5>[^<]*<p[^>]*>[^<]*Ground · Double weakness match/);
 assert.match(fields.maxTeam.innerHTML,/Psychic Max sample<\/h5>[^<]*<p[^>]*>[^<]*Psychic · Weakness match/);
 assert.doesNotMatch(fields.maxTeam.innerHTML,/Ordinary sample/);
 assert.equal(raid.maxProfile(fixtures[2],'Ground',['Ground','Psychic']),null);
 // A different manually entered boss cannot retain Toxtricity's event info,
 // and going back to the same name manually must not resurrect the old event.
 fields.maxBossName.value='Dynamax Beldum';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxEventEntry.hidden,true);
 assert.equal(fields.maxWeaknesses.value,'Fire, Ground, Ghost, Dark');assert.equal(fields.maxBossPreset.value,'Dynamax Beldum');
 assert.doesNotMatch(fields.maxTeam.innerHTML,/Psychic · Weakness match/);
 run.chooseMaxBossPreset('Gigantamax Inteleon');assert.equal(fields.maxBossName.value,'Gigantamax Inteleon');assert.equal(fields.maxWeaknesses.value,'Electric, Grass');assert.equal(fields.maxBossPreset.value,'Gigantamax Inteleon');
 fields.maxWeaknesses.value='Electric';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxWeaknesses.value,'Electric');
 fields.maxBossName.value='Unknown Max Boss';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxWeaknesses.value,'');assert.equal(fields.maxBossPreset.value,'');
 fields.maxWeaknesses.value='Ground';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxWeaknesses.value,'Ground');
 fields.maxBossName.value='Gigantamax Toxtricity';run.storeMaxPlan();run.maxReadiness();assert.equal(fields.maxEventEntry.hidden,true);
 const makeup=raid.lookahead(null,clock,{goal:'hundo',resource:'max',inteleonWindow:{start:Date.parse('2027-01-17T04:00:00Z'),end:Date.parse('2027-01-17T07:00:00Z')}}).find(r=>r.name==='Gigantamax Inteleon');
 // Test the real regional hint before its end, plus the expired guard.
 assert.ok(makeup);
 run.openScheduledRaid(makeup,true,{});
 assert.match(fields.maxEventEntry.textContent,/Local event: 2–5 pm.*Max Particles.*Remote Raid Pass/);
 assert.doesNotMatch(fields.maxEventEntry.textContent,/Community-listed|Link Charges/);
 run.maxPlan.end=clock-1;run.maxReadiness();assert.equal(fields.maxEventEntry.hidden,true);
 run.openScheduledRaid({name:'Gigantamax Inteleon',kind:'Max'},true,{});
 assert.equal(fields.maxEventEntry.hidden,true);
 assert.equal(fields.maxWeaknesses.value,'Electric, Grass');assert.doesNotMatch(fields.maxTeam.innerHTML,/Double weakness/);
 assert.match(fields.maxCatchReference.textContent,/1,693/);
 assert.match(fields.maxTeam.innerHTML,/Quick role picks[\s\S]*<strong>Attack<\/strong>: Electric Max sample/);
 assert.match(fields.maxTeam.innerHTML,/Electric Max sample<\/h5>[^<]*<p[^>]*>[^<]*G-Max Stun Shock Lv 2 · Electric · Weakness match/);
 assert.match(fields.maxTeam.innerHTML,/Attack \(1\)/);
 run.openScheduledRaid({name:'Gigantamax Unverified',kind:'Max'},true,{});
 assert.equal(fields.maxWeaknesses.value,'');assert.equal(fields.maxBossSetup.open,true);assert.doesNotMatch(fields.maxTeam.innerHTML,/Double weakness/);
 assert.equal(fields.maxCatchReference.hidden,true);assert.equal(fields.maxCatchReference.textContent,'');
 env.data.pokemon=[];run.openScheduledRaid({name:'Dynamax Roggenrola',kind:'Max'},true,{});
 assert.match(fields.maxCatchReference.textContent,/688/);assert.match(fields.maxTeam.innerHTML,/No Max-capable entries/);env.data.pokemon=fixtures;
 fields.maxBossName.value='Gigantamax Toxtricity';fields.maxWeaknesses.value='Psychic';run.maxReadiness();
 assert.doesNotMatch(fields.maxTeam.innerHTML,/Double weakness/);
});
test('reviewed December Shadow three-star targets remain visible past Winter Holiday with exact hundo CP',()=>{
 const date=s=>Date.parse(s+'+10:00');
 const expected={'Shadow Onix':[629,787,['Partly Cloudy','Sunny/Clear']],'Shadow Lapras':[1509,1886,['Rainy','Snow']],'Shadow Stantler':[1236,1546,['Partly Cloudy']]};
 for(const clock of [date('2026-12-26T08:47'),date('2026-12-28T20:00'),date('2027-01-05T20:00')]){
  for(const goal of ['shiny','hundo']){
   const rows=raid.lookahead(null,clock,{resource:'raid',goal});
   for(const [name,[normal,boosted,weather]] of Object.entries(expected)){
    const found=rows.filter(r=>r.name===name);assert.equal(found.length,1,name);
    const [row]=found;assert.equal(row.tier,'3');assert.equal(row.community,true);assert.equal(row.rotation,true);
    assert.equal(row.shiny,true);assert.equal(raid.hasShiny(row),true);assert.equal(row.session,null);
    const cp=raid.catchCP(name,'Shadow');assert.deepEqual(row.cp,cp);
    assert.deepEqual([cp.normal,cp.boosted,cp.weather],[normal,boosted,weather]);
    assert.equal(cp.floor,6);assert.equal(cp.odds,1000);assert.equal(raid.lookaheadHundoOdds(row),null);
    assert.match(raid.lookaheadReason(row,goal),/Community-listed/);
    assert.equal(raid.hasShiny({...row,url:'https://leekduck.com/events/unknown/'}),false);
    assert.equal(raid.hasShiny({...row,end:row.end+1}),false);
    const logged={name:name.slice(7),form:'Standard',flags:'Shadow, Shiny',atk:15,def:15,hp:15};
    assert.equal(raid.lookaheadOwned(row,logged,goal),true);
    assert.equal(raid.lookaheadOwned(row,{...logged,flags:'Shiny Purified'},goal),false);
    assert.equal(raid.catchCP(name.slice(7),'Shadow'),null);
   }
   assert.equal(rows.some(r=>r.name==='Shadow Palkia'&&r.shiny),clock+7*86400000>date('2027-01-06T06:00'));
  }
 }
 const clock=date('2026-12-28T20:00');
 const feed={checked:clock,rows:Object.keys(expected).map(name=>({name,kind:'Shadow',tier:'3',start:clock,end:date('2027-01-05T21:30'),url:'https://leekduck.com/events/fixture-shadow/',shiny:false}))};
 for(const goal of ['shiny','hundo']){
  assert.equal(raid.lookahead(feed,clock,{resource:'raid',goal}).filter(r=>Object.hasOwn(expected,r.name)).length,3);
  assert.equal(raid.lookahead({...feed,checked:clock-86400000},clock,{resource:'raid',goal}).filter(r=>Object.hasOwn(expected,r.name)).length,3);
  assert.equal(raid.lookahead(null,date('2027-01-05T21:30'),{resource:'raid',goal}).filter(r=>Object.hasOwn(expected,r.name)).length,0);
  assert.equal(raid.lookahead(null,clock,{resource:'max',goal}).filter(r=>Object.hasOwn(expected,r.name)).length,0);
 }
 assert.deepEqual(raid.doubleWeak('Shadow Onix'),['Water','Grass']);assert.deepEqual(raid.doubleWeak('Shadow Lapras'),[]);
 assert.equal(raid.catchCP('Shadow Dialga','Shadow').normal,2307);
 assert.equal(raid.catchCP('Shadow Palkia','Shadow').normal,2280);
});
test('rendered community Shadow targets show date-only window, correct CP and local availability warning',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2026-12-28T10:00:00Z');
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'hundo',resource:'raid'},data:{pokemon:[]},raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short'}),raidCompactWindow:()=> 'timed window',eventCalendarButton:()=>'<button>Save event calendar</button>',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 for(const [name,normal,boosted] of [['Shadow Onix',629,787],['Shadow Lapras',1509,1886],['Shadow Stantler',1236,1546]]){
  const card=root.innerHTML.split('<article').find(s=>s.includes('<h4>'+name+'</h4>'));assert.ok(card);
  assert.match(card,/Shadow · 3★/);assert.match(card,/2 Dec – 5 Jan \(approx\.\) AEST/);
  assert.match(card,/Community-listed shiny possible/);assert.match(card,/Community-reported rotation\. Check Nearby/);
  assert.ok(card.includes(normal+' normal · '+boosted+' weather-boosted'));
  assert.match(card,/Community listing/);assert.match(card,/Catch CP basis/);assert.doesNotMatch(card,/Save event calendar|Boosted shiny chance|timed window/);
 }
});

test('both Gigantamax Toxtricity forms retain Electric signature and enter attack picks',()=>{
 const cases=[
  {name:'Toxtricity',form:'Amped Form',flags:'Gigantamax',fast:'Poison Jab'},
  {name:'Toxtricity',form:'Low Key',flags:'Dynamax, Gigantamax',fast:'Spark'},
  {name:'Toxtricity',form:'Gigantamax · Amped',fast:'Acid'},
  {name:'Toxtricity',form:'Gigantamax · Low Key',fast:'Spark'},
  {name:'Gigantamax Toxtricity',form:'Low Key Forme',fast:'Poison Jab'},
  {name:'Gigantamax Toxtricity (Amped)',fast:'Poison Jab'},
  {name:'Toxtricity (Amped)',form:'Gigantamax',fast:'Poison Jab'},
  {name:'Toxtricity (Low Key)',form:'Gigantamax · Low Key',fast:'Spark'}
 ];
 for(const p of cases){
  p.id='tox';p.maxAttack=2;
  const fast=p.fast==='Spark'?'Electric':'Poison';
  const max=raid.maxProfile(p,fast,['Electric','Grass']);
  assert.equal(max.mode,'Gigantamax');assert.equal(max.type,'Electric');
  assert.equal(max.attackName,'G-Max Stun Shock');assert.equal(max.match,true);
  assert.deepEqual(raid.maxRoleRows([{p,max}],'attack',true).map(e=>e.p.id),['tox']);
  assert.deepEqual(raid.maxQuickPicks([{p,max}],true).map(e=>e.role),['attack']);
  const off=raid.maxProfile(p,fast,['Ground','Psychic']);
  assert.equal(off.match,false);assert.deepEqual(raid.maxQuickPicks([{p,max:off}],true),[]);
 }
 const ordinary={name:'Toxtricity',form:'Amped',fast:'Poison Jab'};
 assert.equal(raid.maxProfile(ordinary,'Poison',['Electric']),null);
 assert.equal(raid.maxProfile({...ordinary,flags:'Dynamax'},'Poison',['Poison']).type,'Poison');
 assert.equal(raid.maxProfile({...ordinary,form:'Dynamax · Amped',flags:'Dynamax'},'Poison',['Poison']).type,'Poison');
 for(const p of [
  {...ordinary,form:'Unknown',flags:'Gigantamax'},
  {...ordinary,form:'Dynamax · Amped',flags:'Gigantamax'},
  {...ordinary,name:'Toxtricity (Amped)',form:'Gigantamax · Low Key',flags:'Gigantamax'},
  {...ordinary,form:'Gigantamax · Amped',flags:'Dynamax'},
  {...ordinary,flags:'Gigantamax, Shadow'},
  {...ordinary,nickname:'Gigantamax Toxtricity'}
 ])assert.notEqual(raid.maxProfile(p,'Poison',['Electric'])?.attackName,'G-Max Stun Shock');
});
test('all three Therian trio prefix and embedded exact labels match collection goals',()=>{
 for(const species of ['Tornadus','Thundurus','Landorus']){
  const row={name:species+' (Therian)',kind:'Standard'};
  for(const p of [{name:'Therian '+species},{name:species+' (Therian)',form:'Therian'},{name:species+' (Therian Forme)',form:'Therian Form'}]){
   const owned={...p,flags:'Shiny',atk:15,def:15,hp:15};
   assert.equal(raid.lookaheadOwned(row,owned,'shiny'),true);
   assert.equal(raid.lookaheadOwned(row,owned,'hundo'),true);
   assert.equal(raid.lookaheadOwned(row,{...owned,form:'Incarnate'},'shiny'),false);
   assert.equal(raid.lookaheadOwned(row,{...owned,flags:'Shadow, Shiny'},'shiny'),false);
  }
  assert.equal(raid.lookaheadOwned(row,{name:species,flags:'Shiny'},'shiny'),false);
  assert.equal(raid.lookaheadOwned(row,{name:'Incarnate '+species,flags:'Shiny'},'shiny'),false);
 }
});
test('Gigantamax Toxtricity Lookahead records both exact form goals independently',()=>{
 const row={name:'Gigantamax Toxtricity',kind:'Max',battleMode:'max-community-day'};
 const amped={name:'Toxtricity',form:'Amped Form',flags:'Gigantamax, Shiny',atk:15,def:15,hp:14};
 const low={name:'Toxtricity',form:'Gigantamax · Low Key',atk:15,def:15,hp:15};
 const unknown={name:'Gigantamax Toxtricity',flags:'Shiny',atk:15,def:15,hp:15};
 const empty={forms:[],unknown:false,complete:false};
 assert.deepEqual(raid.lookaheadFormProgress(row,[amped,low,unknown],'shiny'),{forms:['Amped'],unknown:true,complete:false});
 assert.deepEqual(raid.lookaheadFormProgress(row,[amped,low,unknown],'hundo'),{forms:['Low Key'],unknown:true,complete:false});
 for(const goal of ['shiny','hundo']){
  const qualify=p=>({...p,flags:'Gigantamax, Shiny',atk:15,def:15,hp:15});
  assert.deepEqual(raid.lookaheadFormProgress(row,[qualify(amped),qualify(low)],goal),{forms:['Amped','Low Key'],unknown:false,complete:true});
  for(const p of [
   {...amped,flags:'Dynamax, Shiny'},{...amped,form:'Dynamax · Amped'},
   {...amped,name:'Toxtricity (Low Key)'},{...amped,flags:'Gigantamax, Shiny, Shadow'},
   {...amped,flags:'Gigantamax, Shiny, Purified'},{...amped,form:'Unknown'},
   {...low,flags:'Dynamax, Shiny'},{...amped,name:'Pikachu'}
  ]) assert.deepEqual(raid.lookaheadFormProgress(row,[{...p,atk:15,def:15,hp:15}],goal),empty);
  assert.deepEqual(raid.lookaheadFormProgress(row,[qualify(unknown)],goal),{forms:[],unknown:true,complete:false});
  assert.deepEqual(raid.lookaheadFormProgress(row,[qualify({...amped,name:'Gigantamax Toxtricity (Amped)',form:''})],goal),{forms:['Amped'],unknown:false,complete:false});
  assert.equal(raid.lookaheadFormProgress({...row,name:'Gigantamax Inteleon'},[amped],goal),null);
 }
});
test('one Toxtricity Lookahead card displays goal-specific form progress without implying selection',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2027-01-17T04:00:00Z');
 const event={category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day',article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true};
 const amped={name:'Toxtricity',form:'Gigantamax · Amped',flags:'Shiny'};
 const low={name:'Toxtricity',form:'Low Key Form',flags:'Gigantamax',atk:15,def:15,hp:15};
 const unknown={name:'Gigantamax Toxtricity',flags:'Shiny'};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'shiny',resource:'max'},data:{pokemon:[amped,low,unknown]},raidScheduleCache:{checked:clock,rows:raid.normalize({'Max Battles':[event]})},raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'<button>Save event calendar</button>',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 assert.equal((root.innerHTML.match(/<h4>Gigantamax Toxtricity<\/h4>/g)||[]).length,1);
 assert.match(root.innerHTML,/Shiny recorded: Amped</);
 assert.match(root.innerHTML,/Shiny Gigantamax recorded · form not recorded/);
 assert.match(root.innerHTML,/Amped or Low Key/);
 assert.doesNotMatch(root.innerHTML,/Shiny recorded: Amped and Low Key|Save event calendar|Shiny already in My Pokémon/);
 env.lookaheadView.goal='hundo';run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/Hundo recorded: Low Key</);
 assert.doesNotMatch(root.innerHTML,/Shiny recorded:|form not recorded/);
 env.lookaheadView.goal='shiny';env.data.pokemon.push({...low,flags:'Gigantamax, Shiny'});run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/Shiny recorded: Amped and Low Key/);
 assert.doesNotMatch(root.innerHTML,/<div data-resource="max"><strong>Max Particles<\/strong><p>Gigantamax Toxtricity<\/p>/);
});
test('reviewed Mega Mawile is a next-week raid target with its regular catch and exact ownership',()=>{
 const clock=Date.parse('2027-01-13T10:01:00+10:00');
 const start=Date.parse('2027-01-20T06:00:00+10:00'),end=Date.parse('2027-01-26T22:00:00+10:00');
 const event={category:'Raid Battles',title:'Mega Mawile in Mega Raids',article_url:'https://leekduck.com/events/mega-mawile-in-mega-raids-january-2027/',start_time:'2027-01-20T06:00',end_time:'2027-01-26T22:00',is_local_time:true,details:{raids:[{name:'Mega Mawile',shiny_available:true}],shiny:[{name:'Mawile'}]}};
 const snapshots=[null,...['Mawile','Mega Mawile'].map(name=>({checked:clock,rows:raid.normalize({'Raid Battles':[{...event,details:{...event.details,shiny:[{name}]}}]})}))];
 for(const snapshot of snapshots) for(const goal of ['shiny','hundo']){
  const rows=raid.lookahead(snapshot,clock,{week:1,goal,resource:'raid'}).filter(r=>r.name==='Mega Mawile');
  assert.equal(rows.length,1);
  const [row]=rows;assert.equal(row.start,start);assert.equal(row.end,end);assert.equal(row.session,null);
  assert.equal(row.shiny,true);assert.deepEqual(row.cp,{normal:934,boosted:1167,weather:['Cloudy','Snow'],encounter:'Mawile'});
  assert.equal(raid.lookaheadHundoOdds(row).denominator,216);
  assert.deepEqual(raid.weak(row.name),['Fire','Ground']);assert.deepEqual(raid.doubleWeak(row.name),[]);
  const owned={name:'Mawile',form:'Standard',flags:'Shiny',atk:15,def:15,hp:15};
  assert.equal(raid.lookaheadOwned(row,owned,goal),true);
  for(const p of [{...owned,form:'Unknown'},{...owned,form:'Mega'},{...owned,name:'Mega Mawile'},{...owned,flags:'Shadow, Shiny'},{...owned,flags:'Purified, Shiny'},{...owned,flags:'Dynamax, Shiny'}])assert.equal(raid.lookaheadOwned(row,p,goal),false);
  assert.equal(raid.lookahead(snapshot,clock,{week:1,goal,resource:'max'}).some(r=>r.name==='Mega Mawile'),false);
  assert.equal(raid.lookahead(null,end,{goal}).some(r=>r.name==='Mega Mawile'),false);
 }
});
test('Mega Mawile Lookahead card shows the catch CP and goal-specific ownership without a Raid Hour',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2027-01-13T10:01:00+10:00');
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:1,goal:'shiny',resource:'raid'},data:{pokemon:[{name:'Mawile',form:'Standard',flags:'Shiny',atk:15,def:15,hp:14}]},raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'<button>Save event calendar</button>',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 const card=()=>root.innerHTML.slice(root.innerHTML.indexOf('<h4>Mega Mawile</h4>')).split('</article>')[0];
 assert.match(card(),/Shiny already in My Pokémon/);
 assert.doesNotMatch(card(),/Raid Hour|Save event calendar/);
 env.lookaheadView.goal='hundo';run.renderRaidLookahead(clock);
 assert.match(card(),/934 normal · 1167 weather-boosted/);
 assert.match(card(),/1 in 216 per encounter/);assert.doesNotMatch(card(),/Hundo already in My Pokémon/);
 env.data.pokemon[0].hp=15;run.renderRaidLookahead(clock);
 assert.match(card(),/Hundo already in My Pokémon/);
});
test('January Shadow Palkia exact rotation is shiny-eligible with its Shadow catch reference',()=>{
 const clock=Date.parse('2026-12-30T10:01:00+10:00');
 const start=Date.parse('2027-01-06T06:00:00+10:00'),end=Date.parse('2027-02-02T22:00:00+10:00');
 const url='https://leekduck.com/events/shadow-palkia-in-shadow-raids-january-2027/';
 const event={category:'Raid Battles',title:'Shadow Palkia in Shadow Raids',article_url:url,start_time:'2027-01-06T06:00',end_time:'2027-02-02T22:00',is_local_time:true,details:{raids:[{name:'Palkia',shiny_available:false}],shiny:[]}};
 const snapshot={checked:clock,rows:raid.normalize({'Raid Battles':[event]})};
 assert.equal(snapshot.rows.length,1);assert.equal(snapshot.rows[0].tier,'5');assert.equal(raid.hasShiny(snapshot.rows[0]),true);
 const planner=raid.plannerChoices(snapshot,clock).flatMap(b=>b.raids).filter(r=>r.name==='Shadow Palkia');
 assert.equal(planner.length,1);assert.equal(raid.hasShiny(planner[0]),true);
 for(const r of [{...snapshot.rows[0],url:'https://leekduck.com/events/other/'},{...snapshot.rows[0],start:start+1},{...snapshot.rows[0],end:end+1},{...snapshot.rows[0],name:'Shadow Palkia (Origin)'}])assert.equal(raid.hasShiny(r),false);
 for(const input of [null,snapshot])for(const goal of ['shiny','hundo']){
  const results=raid.lookahead(input,clock,{week:1,goal,resource:'raid'}).filter(r=>r.name==='Shadow Palkia');
  assert.equal(results.length,1);const [r]=results;
  assert.equal(r.start,start);assert.equal(r.end,end);assert.equal(r.shiny,true);assert.equal(r.rotation,true);assert.equal(r.session,null);assert.equal(r.boosted,undefined);
  assert.deepEqual([r.cp.normal,r.cp.boosted,r.cp.weather,r.cp.floor,r.cp.odds],[2280,2850,['Rainy','Windy'],6,1000]);
  assert.equal(raid.lookaheadHundoOdds(r).denominator,1000);
  const own={name:'Palkia',flags:'Shadow, Shiny',form:'Standard',atk:15,def:15,hp:15};
  assert.equal(raid.lookaheadOwned(r,own,goal),true);
  for(const p of [{...own,flags:'Shiny'},{...own,flags:'Shiny, Purified'},{...own,flags:'Shadow, Purified, Shiny'},{...own,form:'Origin'},{...own,name:'Palkia (Origin)'},{...own,form:'Unknown'}])assert.equal(raid.lookaheadOwned(r,p,goal),false);
  assert.equal(raid.lookahead(null,end,{goal}).some(x=>x.name==='Shadow Palkia'),false);
  assert.equal(raid.lookahead(input,clock,{week:1,goal,resource:'max'}).some(x=>x.name==='Shadow Palkia'),false);
 }
 assert.deepEqual(raid.weak('Shadow Palkia'),['Dragon','Fairy']);assert.deepEqual(raid.doubleWeak('Shadow Palkia'),[]);
 assert.equal(raid.catchCP('Palkia','Shadow'),null);
 assert.equal(raid.catchCP('Shadow Palkia (Origin)','Shadow'),null);
});
test('Shadow Palkia card exposes correct CP and exact ownership without a calendar slot or boosted shiny claim',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2026-12-30T10:01:00+10:00');
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:1,goal:'shiny',resource:'raid'},data:{pokemon:[{name:'Palkia',flags:'Shiny',atk:15,def:15,hp:15}]},raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short'}),raidCompactWindow:()=>'',eventCalendarButton:()=>'<button>Save event calendar</button>',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 const card=()=>root.innerHTML.slice(root.innerHTML.indexOf('<h4>Shadow Palkia</h4>')).split('</article>')[0];
 assert.match(card(),/check Nearby/i);assert.doesNotMatch(card(),/Shiny already in My Pokémon|Raid Hour|Save event calendar|Boosted shiny chance/);
 env.data.pokemon[0].flags='Shadow, Shiny';run.renderRaidLookahead(clock);assert.match(card(),/Shiny already in My Pokémon/);
 env.lookaheadView.goal='hundo';run.renderRaidLookahead(clock);
 assert.match(card(),/2280 normal · 2850 weather-boosted/);assert.match(card(),/Hundo already in My Pokémon/);assert.match(card(),/1 in 1,000 per encounter/);
});
test('late January has five exact shiny/hundo fallback targets even when the raid feed is absent or overlapping',()=>{
 const trio=['Raikou','Entei','Suicune'];
 const windows=[
  {names:trio,start:'2027-01-20T06:00',end:'2027-01-26T22:00',clock:'2027-01-13T10:01',hour:'2027-01-20T18:00',hourEnd:'2027-01-20T19:00',hourTitle:'Raikou, Entei and Suicune Raid Hour',hourUrl:'raidhour20270120/',url:'raikou-entei-suicune-in-5-star-raid-battles-january-2027/'},
  {names:['Reshiram','Mega Steelix'],start:'2027-01-27T06:00',end:'2027-02-02T22:00',clock:'2027-01-20T10:01',hour:'2027-01-27T18:00',hourEnd:'2027-01-27T19:00',hourTitle:'Reshiram Raid Hour',hourUrl:'raidhour20270127/',url:'reshiram-in-5-star-raid-battles-january-2027/'}
 ];
 const expected={Raikou:[1972,2466,['Rainy'],['Ground']],Entei:[1984,2480,['Sunny/Clear'],['Ground','Rock','Water']],Suicune:[1704,2130,['Rainy'],['Electric','Grass']],Reshiram:[2307,2884,['Sunny/Clear','Windy'],['Dragon','Ground','Rock']],'Mega Steelix':[1379,1724,['Sunny/Clear','Snow'],['Fighting','Fire','Ground','Water']]};
 const ts=s=>Date.parse(s+':00+10:00');
 const ld='https://leekduck.com/events/';
 for(const w of windows){
  const clock=ts(w.clock),start=ts(w.start),end=ts(w.end);
  const event=(name,url,raids)=>({category:'Raid Battles',title:name+' in '+(name==='Mega Steelix'?'Mega Raids':'5-star Raid Battles'),article_url:ld+url,start_time:w.start,end_time:w.end,is_local_time:true,details:{raids:raids.map(name=>({name,shiny_available:true})),shiny:raids.map(name=>({name}))}});
  const members=w.names.map(n=>event(n,n==='Mega Steelix'?'mega-steelix-in-mega-raids-january-2027/':w.url,[n]));
  const group=w.names===trio?[event('Raikou, Entei, and Suicune',w.url,trio)]:[];
  const snapshots=[null,{checked:clock,rows:raid.normalize({'Raid Battles':members})},{checked:clock,rows:raid.normalize({'Raid Battles':[...group,...members]})}];
  for(const input of snapshots)for(const goal of ['shiny','hundo']){
   const rows=raid.lookahead(input,clock,{week:1,goal,resource:'raid'}).filter(r=>w.names.includes(r.name));
   assert.equal(rows.length,w.names.length);
   for(const r of rows){
    const [normal,boosted,weather,weak]=expected[r.name],mega=r.name==='Mega Steelix';
    assert.equal(r.start,start);assert.equal(r.end,end);assert.equal(r.shiny,true);assert.equal(r.boosted,undefined);assert.equal(r.kind,mega?'Mega':'Standard');
    assert.deepEqual(r.cp,{normal,boosted,weather,...(mega?{encounter:'Steelix'}:{})});
    assert.deepEqual(raid.weak(r.name),weak);assert.deepEqual(raid.doubleWeak(r.name),[]);
    assert.equal(raid.goWeaknessSearch(weak),weak.map(x=>'@'+x.toLowerCase()).join(','));
    assert.equal(raid.lookaheadHundoOdds(r).denominator,216);
    assert.deepEqual(r.session,mega?null:{title:w.hourTitle,start:ts(w.hour),end:ts(w.hourEnd),url:ld+w.hourUrl});
    const owned={name:mega?'Steelix':r.name,form:'Standard',flags:'Shiny',atk:15,def:15,hp:15};
    assert.equal(raid.lookaheadOwned(r,owned,goal),true);
    for(const p of [{...owned,form:'Unknown'},{...owned,form:'Mega'},{...owned,name:'Shadow '+owned.name},{...owned,flags:'Shadow, Shiny'},{...owned,flags:'Purified, Shiny'},{...owned,flags:'Dynamax, Shiny'}])assert.equal(raid.lookaheadOwned(r,p,goal),false);
    if(mega)assert.equal(raid.lookaheadOwned(r,{...owned,name:'Mega Steelix'},goal),false);
    assert.equal(raid.lookahead(input,end,{goal}).some(x=>x.name===r.name),false);
    assert.equal(raid.lookahead(input,clock,{week:1,goal,resource:'max'}).some(x=>x.name===r.name),false);
    assert.equal(raid.lookahead(input,ts(w.hourEnd),{goal}).find(x=>x.name===r.name).session,null);
   }
  }
 }
});
test('shared January trio renders one calendar button and one timed calendar entry, not three',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const calendar=html.slice(html.indexOf(' function eventCalendarStamp('),html.indexOf(' function openEventCalendar('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2027-01-13T10:01:00+10:00');
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:1,goal:'hundo',resource:'raid'},data:{pokemon:[]},raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;'),regionalInteleonEvent:()=>null,URL,TextEncoder};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(calendar+'\n'+source,run);run.renderRaidLookahead(clock);
 for(const [name,n,b] of [['Raikou',1972,2466],['Entei',1984,2480],['Suicune',1704,2130]]){
  const card=root.innerHTML.slice(root.innerHTML.indexOf('<h4>'+name+'</h4>')).split('</article>')[0];
  assert.match(card,new RegExp(n+' normal · '+b+' weather-boosted'));
  assert.match(card,/Raikou, Entei and Suicune Raid Hour/);
 }
 const payloads=Array.from(root.innerHTML.matchAll(/data-event-calendar="([^"]+)"/g),m=>JSON.parse(m[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&')));
 const trio=payloads.filter(e=>e.url.endsWith('raidhour20270120/'));
 assert.equal(trio.length,1);
 const record=run.eventCalendarRecord(trio[0],clock),ics=run.eventCalendarIcs(record,clock);
 assert.match(ics,/DTSTART:20270120T080000Z/);assert.match(ics,/DTEND:20270120T090000Z/);
 assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,1);
 assert.match(ics,/SUMMARY:Raikou\\, Entei and Suicune Raid Hour/);
 assert.equal(new URL(run.eventCalendarGoogle(record)).searchParams.get('dates'),'20270120T080000Z/20270120T090000Z');
 const later=Date.parse('2027-01-20T10:01:00+10:00');run.renderRaidLookahead(later);
 const steelix=root.innerHTML.slice(root.innerHTML.indexOf('<h4>Mega Steelix</h4>')).split('</article>')[0];
 assert.match(steelix,/1379 normal · 1724 weather-boosted/);assert.doesNotMatch(steelix,/Raid Hour|data-event-calendar=/);
 const reshiram=root.innerHTML.slice(root.innerHTML.indexOf('<h4>Reshiram</h4>')).split('</article>')[0];
 assert.match(reshiram,/2307 normal · 2884 weather-boosted/);assert.match(reshiram,/raidhour20270127/);
});

test('Lookahead Shiny ownership matches the exact My Pokémon marker, not descriptive notes',()=>{
 const row={name:'Landorus (Therian)',kind:'Standard'};
 const base={name:'Landorus',form:'Therian',atk:15,def:'15',hp:15};
 for(const flags of ['Shiny',' SHINY ,','Favorite, Shiny','Favorite | Shiny','Favorite; Shiny']){
  assert.equal(raid.lookaheadOwned(row,{...base,flags},'shiny'),true,flags);
 }
 for(const flags of ['', 'Not shiny','Shiny candidate','Not shiny; Favorite','Favorite / Shiny','Shiny Shadow']){
  assert.equal(raid.lookaheadOwned(row,{...base,flags},'shiny'),false,flags);
  // Other form markers and hundo rules are unchanged; Shadow is a different form.
  if(flags!=='Shiny Shadow')assert.equal(raid.lookaheadOwned(row,{...base,flags},'hundo'),true,flags);
 }
 const shadow={name:'Shadow Dialga',kind:'Shadow'};
 const sh={name:'Dialga',form:'Standard',atk:15,def:15,hp:15,flags:'Shadow Shiny'};
 assert.equal(raid.lookaheadOwned(shadow,sh,'shiny'),false);
 assert.equal(raid.lookaheadOwned(shadow,sh,'hundo'),true);
 const fake={...row,owned:raid.lookaheadOwned(row,{...base,flags:'Not shiny'},'shiny')};
 assert.equal(raid.lookaheadSuggestion([fake],'shiny','raid'),fake);
});
test('Gigantamax Toxtricity note text cannot complete both shiny forms or remove the suggestion',()=>{
 const row={name:'Gigantamax Toxtricity',kind:'Max',battleMode:'max-community-day'};
 const amped={name:'Toxtricity',form:'Gigantamax · Amped',flags:'Not shiny',atk:15,def:15,hp:15};
 const low={name:'Toxtricity',form:'Gigantamax · Low Key',flags:'Shiny candidate',atk:15,def:15,hp:15};
 const both=[amped,low];
 const falseProgress=raid.lookaheadFormProgress(row,both,'shiny');
 assert.deepEqual(falseProgress,{forms:[],unknown:false,complete:false});
 const suggested={...row,owned:falseProgress.complete};
 assert.equal(raid.lookaheadSuggestion([suggested],'shiny','max'),suggested);
 assert.deepEqual(raid.lookaheadFormProgress(row,both,'hundo'),{forms:['Amped','Low Key'],unknown:false,complete:true});
 const explicit=[{...amped,flags:'Favorite | Shiny'},{...low,flags:'SHINY; Favorite'}];
 assert.deepEqual(raid.lookaheadFormProgress(row,explicit,'shiny'),{forms:['Amped','Low Key'],unknown:false,complete:true});
 assert.equal(raid.lookaheadSuggestion([{...row,owned:true}],'shiny','max'),null);
});
test('rendered synthetic lookahead retains sole target when notes are not explicit Shiny markers',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const source=html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead('));
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const clock=Date.parse('2027-01-17T04:00:00Z');
 const event={category:'Max Battles',title:'Gigantamax Toxtricity Max Battle Day',article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00',is_local_time:true};
 const snapshot={checked:clock,rows:raid.normalize({'Max Battles':[event]})};
 const target=raid.lookahead(snapshot,clock,{goal:'shiny',resource:'max'}).find(r=>r.name==='Gigantamax Toxtricity');
 assert.ok(target);
 const amped={name:'Toxtricity',form:'Gigantamax · Amped',flags:'Not shiny'};
 const low={name:'Toxtricity',form:'Gigantamax · Low Key',flags:'Shiny candidate'};
 const env={RaidSchedule:{...raid,lookahead:()=>[target]},document:{getElementById:()=>root},lookaheadView:{week:0,goal:'shiny',resource:'max'},data:{pokemon:[amped,low]},raidScheduleCache:snapshot,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null};
 const run=vm.createContext(Object.assign(env,{raidInfographic:row=>'<button>Download infographic: '+row.name+'</button>'}));vm.runInContext(source,run);run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/<div data-resource="max"><strong>Max Particles<\/strong><p>Gigantamax Toxtricity<\/p>/);
 assert.doesNotMatch(root.innerHTML,/Shiny recorded:/);
 env.data.pokemon=[{...amped,flags:'Shiny'},{...low,flags:'Favorite, Shiny'}];run.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/Shiny recorded: Amped and Low Key/);
 assert.match(root.innerHTML,/<div data-resource="max"><strong>Max Particles<\/strong><p>All listed targets recorded<\/p>/);
});

test('Gone Fishing three-star raids appear a week in advance with exact hundo CP and shiny eligibility',()=>{
 const start=Date.parse('2027-01-19T10:00:00+10:00'),end=Date.parse('2027-01-25T20:00:00+10:00');
 const pre=Date.parse('2027-01-12T07:00:00+10:00');
 const names=['Pyukumuku','Dondozo'];
 const lineup=raid.eventLineups(pre,'Standard').find(r=>r.id==='gone-fishing-3star-2027');
 assert.deepEqual(lineup.names,names);
 assert.deepEqual([lineup.start,lineup.end,lineup.tier,lineup.shiny],[start,end,'3',true]);
 assert.equal(raid.eventLineups(end,'Standard').some(r=>r.id==='gone-fishing-3star-2027'),false);
 for(const n of names){
  const row=raid.lookahead(null,pre,{week:1,resource:'raid',goal:'shiny'}).find(r=>r.name===n);
  assert.ok(row&&row.tier==='3'&&row.shiny&&row.start===start&&row.end===end);
  assert.equal(raid.lookaheadHundoOdds(row).denominator,216);
  assert.deepEqual(raid.weak(n),['Electric','Grass']);
  assert.deepEqual(row.cp, n==='Pyukumuku'?{normal:784,boosted:980,weather:['Rainy']}:{normal:1712,boosted:2140,weather:['Rainy']});
  assert.equal(raid.catchCP('Shadow '+n,'Shadow'),null);
  assert.equal(raid.plannerChoices(null,start).find(g=>g.label.startsWith('Current')).raids.some(r=>r.name===n),true);
  assert.equal(raid.lookahead(null,end,{resource:'raid'}).some(r=>r.name===n),false);
 }
 assert.equal(raid.lookahead(null,pre,{week:1,resource:'max'}).some(r=>names.includes(r.name)),false);
 // Feed copies of the same exact window and source do not duplicate the official lineup.
 const row={name:'Dondozo',kind:'Standard',tier:'3',start,end,url:'https://leekduck.com/events/gone-fishing-2027/',shiny:true,id:'feed-copy'};
 const snapshot={checked:pre,rows:[row]};
 assert.equal(raid.visible(snapshot,pre,'Standard').some(r=>r.name==='Dondozo'),false);
 assert.equal(raid.lookahead(snapshot,pre,{week:1,resource:'raid'}).filter(r=>r.name==='Dondozo').length,1);
});

test('Gone Fishing Brisbane schedule includes only Asia-Pacific Stretchy Tatsugiri, separately from qualifying raid targets',()=>{
 const start=Date.parse('2027-01-19T10:00:00+10:00'),end=Date.parse('2027-01-25T20:00:00+10:00');
 const pre=Date.parse('2027-01-12T07:00:00+10:00');
 const row=raid.eventLineups(pre,'Standard').find(r=>r.id==='gone-fishing-asia-pacific-1star-2027');
 assert.deepEqual(row.names,['Tatsugiri (Stretchy)']);
 assert.match(row.title,/Asia-Pacific/);
 assert.deepEqual([row.start,row.end,row.tier,row.shiny],[start,end,'1',true]);
 assert.deepEqual(raid.catchCP(row.names[0],'Standard'),{normal:1569,boosted:1962,weather:['Windy','Rainy']});
 assert.deepEqual(raid.weak(row.names[0]),['Dragon','Fairy']);
 assert.equal(raid.catchCP('Tatsugiri (Curly)','Standard'),null);
 assert.equal(raid.catchCP('Tatsugiri (Stretchy)','Mega'),null);
 assert.ok(raid.plannerChoices(null,start).find(g=>g.label.startsWith('Current')).raids.some(r=>r.name===row.names[0]));
 assert.ok(raid.lookahead(null,pre,{week:1,resource:'raid'}).every(r=>!r.name.startsWith('Tatsugiri')));
 assert.equal(raid.eventLineups(end,'Standard').some(r=>r.id===row.id),false);
 const feedRows=['Tatsugiri (Curly)','Tatsugiri (Droopy Form)','Stretchy Form Tatsugiri','Tatsugiri'].map((name,i)=>({id:'feed'+i,name,kind:'Standard',tier:'1',start,end,url:'https://leekduck.com/events/gone-fishing-2027/',shiny:true}));
 const unrelated={...feedRows[0],id:'unrelated',url:'https://leekduck.com/events/synthetic-unrelated/',name:'Tatsugiri (Curly)'};
 const visible=raid.visible({checked:pre,rows:[...feedRows,unrelated]},pre,'Standard');
 assert.deepEqual(visible.map(r=>r.id),['unrelated'],'Only the exact event regional pool is deduplicated');
 assert.equal(raid.plannerChoices({checked:pre,rows:feedRows},pre).flatMap(g=>g.raids).filter(r=>/Tatsugiri/.test(r.name)).length,1);
});


test('current Therian and Mega Falinks rotation fallback obeys exact time and avoids duplicate fresh groups',()=>{
 const start=Date.parse('2026-12-30T06:00:00+10:00'),end=Date.parse('2027-01-05T22:00:00+10:00');
 const names=['Tornadus (Therian)','Thundurus (Therian)','Landorus (Therian)'];
 const fallback=raid.visible(null,start,'');
 assert.deepEqual(fallback.map(r=>r.name).sort(),[...names,'Mega Falinks'].sort());
 assert.ok(fallback.every(r=>r.reviewedFallback));
 assert.equal(raid.visible(null,start-1,'').filter(r=>r.reviewedFallback).length,0);
 assert.equal(raid.visible(null,end,'').filter(r=>r.reviewedFallback).length,0);
 const group={id:'fixture',title:'Therian trio',group:true,names,kind:'Standard',tier:'5',shinyNames:names,start,end,url:'https://leekduck.com/events/therian-fixture/'};
 assert.deepEqual(raid.visible({checked:start,rows:[group]},start,'').filter(r=>r.reviewedFallback).map(r=>r.name),['Mega Falinks']);
});
test('reviewed event resource guidance and historical shiny estimate remain exact and conditional',()=>{
 const today=Date.parse('2026-12-30T07:00:00+10:00');
 const rows=raid.lookahead(null,today,{goal:'shiny'}),therian=rows.find(r=>r.name==='Tornadus (Therian)');
 assert.equal(raid.lookaheadShinyBenchmark(therian).denominator,20);
 for(const change of [{special:true},{community:true},{boosted:true},{url:'https://leekduck.com/events/other/'},{start:therian.start-1}])assert.equal(raid.lookaheadShinyBenchmark({...therian,...change}),null);
 const future=raid.lookahead(null,Date.parse('2027-01-08T07:00:00+10:00'),{goal:'hundo',week:1});
 const inteleon=future.find(r=>r.name==='Gigantamax Inteleon');
 assert.match(raid.lookaheadReason(inteleon,'hundo'),/if usual Max IV floor applies/);
 assert.match(raid.lookaheadEventBonuses(inteleon).bullets.join(' '),/collection limit 1,600.*3 Special Trades/);
 assert.match(raid.lookaheadEventBonuses(inteleon).bullets.join(' '),/every active Power Spot hosts Gigantamax.*20 from 10 am to 7 pm AEST on 17 Jan.*No new event tickets are sold.*original ticket buyers/);
 assert.equal(Date.parse('2027-01-16T16:00:00-08:00'),Date.parse('2027-01-17T10:00:00+10:00'));
 assert.equal(Date.parse('2027-01-17T01:00:00-08:00'),Date.parse('2027-01-17T19:00:00+10:00'));
 assert.equal(raid.lookaheadHundoOdds(inteleon),null);
 const froslass=raid.lookahead(null,today,{week:1}).find(r=>r.name==='Mega Froslass');
 assert.match(raid.lookaheadEventBonuses(froslass).bullets.join(' '),/6 free Raid Passes.*14 total.*Premium Battle Pass/);
});

test('Lookahead refresh retains exact focused row and open details even if matching links repeat, then falls back safely',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync('index.html','utf8'),code=src.slice(src.indexOf('function raidLookaheadRows('),src.indexOf('function showMaxLookahead('));
 const clock=Date.parse('2026-12-30T07:00:00+10:00');
 const key='Standard|Tornadus (Therian)|rotation|'+Date.parse('2026-12-30T06:00:00+10:00')+'|'+Date.parse('2027-01-05T22:00:00+10:00');
 const calls=[],make=(row,label)=>({tagName:'A',textContent:'View announcement',getAttribute:()=> 'same-link',closest:()=>({dataset:{lookRowKey:row}}),focus:()=>calls.push(label)});
 const old=make(key,'old'),wrong=make('other-window','wrong'),correct=make(key,'correct');
 const heading={focus:()=>calls.push('heading')},refresh={id:'refreshRaidLookahead',focus:()=>calls.push('refresh')};
 let replacements=[wrong,correct,refresh],refreshCalls=0;
 const root={dataset:{},contains:()=>true,querySelectorAll:s=>s==='button,summary,a'?replacements:s==='.raid-lookahead-source[open]'?[{dataset:{lookKey:key}}]:[],querySelector:()=>refresh};
 const doc={activeElement:old,getElementById:id=>id==='raidLookahead'?root:heading};
 const env={RaidSchedule:raid,document:doc,data:{pokemon:[]},lookaheadView:{week:0,goal:'shiny',resource:'raid'},raidScheduleCache:null,raidScheduleBusy:true,raidScheduleError:null,raidScheduleStatus:state=>String(state.busy),raidRotationDate:{format:()=>''},raidCompactWindow:()=>'',eventCalendarButton:()=>'',raidInfographic:()=>'',regionalInteleonEvent:()=>null,esc:String,refreshRaidSchedule:()=>refreshCalls++};
 const ctx=vm.createContext(env);vm.runInContext(code,ctx);ctx.renderRaidLookahead(clock);
 assert.deepEqual(calls,['correct']);assert.ok(root.innerHTML.includes('data-look-key="'+key+'" open'));
 assert.ok(root.innerHTML.includes('data-look-plan="'+key+'"'));
 assert.match(root.innerHTML,/id="refreshRaidLookahead"[^>]*aria-disabled="true"/);
 refresh.onclick();assert.equal(refreshCalls,0);
 replacements=[wrong,refresh];env.raidScheduleBusy=false;ctx.renderRaidLookahead(clock);
 assert.deepEqual(calls,['correct','heading']);
 refresh.onclick();assert.equal(refreshCalls,1);
 assert.notEqual(ctx.lookaheadControlKey({tagName:'BUTTON',dataset:{pcInfographic:'payload',pcInfographicAction:'share'},closest:()=>({dataset:{lookRowKey:key}})}),ctx.lookaheadControlKey({tagName:'BUTTON',dataset:{pcInfographic:'payload'},closest:()=>({dataset:{lookRowKey:key}})}));
});


test('shiny suggestion prioritises verified boost then historical rate evidence, not unsupported odds or already-owned forms',()=>{
 const current=raid.lookahead(null,Date.parse('2026-12-30T06:01:00+10:00'),{goal:'shiny',resource:'raid'});
 const shadow=current.find(r=>r.name==='Shadow Dialga'),therian=current.filter(r=>r.name.includes('(Therian)'));
 assert.ok(therian.includes(raid.lookaheadSuggestion(current,'shiny','raid')));
 const next=raid.lookahead(null,Date.parse('2026-12-30T06:01:00+10:00'),{goal:'shiny',resource:'raid',week:1});
 const froslass=next.find(r=>r.name==='Mega Froslass');
 assert.equal(raid.lookaheadSuggestion([shadow,...therian,froslass],'shiny','raid'),froslass);
 assert.equal(raid.lookaheadSuggestion([shadow,...therian,{...froslass,url:'https://leekduck.com/events/unverified/'}],'shiny','raid'),therian[0]);
 assert.equal(raid.lookaheadSuggestion([shadow,...therian.map(r=>({...r,owned:true})),{...froslass,owned:true}],'shiny','raid'),shadow);
 const max={name:'Gigantamax Toxtricity',kind:'Max',community:true,shiny:true};
 assert.equal(raid.lookaheadSuggestion([...therian,max],'shiny','max'),max);
 assert.ok(current.some(r=>r.name==='Shadow Dialga'),'Do not hide the rarer unquantified target');
});


test('raid pass callouts show reviewed session timing or listed dates without implying live local availability',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),src=fs.readFileSync('index.html','utf8');
 const ctx=vm.createContext({raidCompactWindow:(start,end)=>start+'–'+end,raidRotationDate:{format:t=>String(t)}});
 vm.runInContext(src.slice(src.indexOf('function lookaheadSuggestionTiming('),src.indexOf('function renderRaidLookahead(')),ctx);
 const row={start:100,end:400,session:{start:200,end:300}};
 assert.equal(ctx.lookaheadSuggestionTiming(row,150),'Raid Hour · 200–300 AEST');
 assert.equal(ctx.lookaheadSuggestionTiming({...row,special:true},150),'Battle day · 200–300 AEST');
 assert.equal(ctx.lookaheadSuggestionTiming({...row,session:null},50),'Listed from 100');
 assert.equal(ctx.lookaheadSuggestionTiming({...row,session:null},150),'Listed through 399');
 assert.equal(ctx.lookaheadSuggestionTiming({...row,community:true},150),'Community-listed through 399');
 assert.equal(ctx.lookaheadSuggestionTiming({...row,community:true},50),'Community-listed from 100');
 assert.equal(ctx.lookaheadSuggestionTiming(row,400),'');
 assert.equal(ctx.lookaheadSuggestionTiming(null,0),'');
 assert.match(src,/listed\.map\(r=>lookaheadSuggestionTiming\(r,now\)\)/);
 assert.match(src,/data-look-suggestion-timing/);
});


test('Max planner honours explicit mode in collection form or names without relying on nickname or unverified G-Max attack',()=>{
 for(const p of [{name:'Machamp',form:'Dynamax'},{name:'Dynamax Machamp'},{name:'Machamp (Dynamax)',form:'Standard'}]){
  const max=raid.maxProfile({...p,maxAttack:2},'Fighting',['Fighting']);
  assert.equal(max.mode,'Dynamax');assert.equal(max.type,'Fighting');
 }
 for(const p of [{name:'Sample',form:'Gigantamax'},{name:'Gigantamax Sample'},{name:'Sample (Gigantamax)'}]){
  const max=raid.maxProfile(p,'Fire',['Fire']);assert.equal(max.mode,'Gigantamax');assert.equal(max.type,null);
 }
 for(const p of [{name:'Machamp',nickname:'Dynamax Machamp'},{name:'Machamp',form:'Not Dynamax'},{name:'Machamp',flags:'No Dynamax'},
  {name:'Dynamax Machamp',form:'Unknown'},{name:'Dynamax Machamp',form:'Gigantamax'},{name:'Machamp',form:'Dynamax',flags:'Shadow'}])
  assert.equal(raid.maxProfile(p,'Fighting',['Fighting']),null);
});


test('all available G-Max signature attack types are independent of Fast Attack and exact form-aware',()=>{
 const signatures=[['Venusaur','G-Max Vine Lash','Grass'],['Charizard','G-Max Wildfire','Fire'],['Blastoise','G-Max Cannonade','Water'],
 ['Butterfree','G-Max Befuddle','Bug'],['Meowth','G-Max Gold Rush','Normal'],['Machamp','G-Max Chi Strike','Fighting'],['Gengar','G-Max Terror','Ghost'],
 ['Kingler','G-Max Foam Burst','Water'],['Lapras','G-Max Resonance','Ice'],['Snorlax','G-Max Replenish','Normal'],['Garbodor','G-Max Malodor','Poison'],
 ['Melmetal','G-Max Meltdown','Steel'],['Rillaboom','G-Max Drum Solo','Grass'],['Cinderace','G-Max Fireball','Fire'],['Inteleon','G-Max Hydrosnipe','Water'],
 ['Pikachu','G-Max Volt Crash','Electric'],['Toxtricity','G-Max Stun Shock','Electric'],['Grimmsnarl','G-Max Snooze','Dark'],['Duraludon','G-Max Depletion','Dragon']];
 for(const [name,move,type] of signatures){
  const fast=type==='Psychic'?'Normal':'Psychic';
  for(const p of [{name,flags:'Gigantamax'}, {name,form:'Gigantamax'}, {name:'Gigantamax '+name,form:'Standard'}]){
   // Toxtricity's two-form resolver intentionally requires its named/base-form compatibility.
   if(name==='Toxtricity'&&p.name.startsWith('Gigantamax'))continue;
   const max=raid.maxProfile(p,fast,[type]);assert.equal(max.mode,'Gigantamax',name);
   assert.equal(max.type,type,name);assert.equal(max.attackName,move,name);assert.equal(max.match,true,name);
   assert.match(max.reference,/https:\/\/db\.pokemongohub\.net\/move\/\d+/);
  }
  assert.equal(raid.maxProfile({name,flags:'Dynamax'},fast,[type]).type,fast,name);
  assert.equal(raid.maxProfile({name,nickname:'Gigantamax '+name},fast,[type]),null,name);
 }
 assert.notEqual(raid.maxProfile({name:'Inteleon',form:'Gigantamax',flags:'Dynamax'},'Grass',['Water'])?.attackName,'G-Max Hydrosnipe');
 assert.notEqual(raid.maxProfile({name:'Inteleon',flags:'Gigantamax, Shadow'},'Grass',['Water'])?.attackName,'G-Max Hydrosnipe');
});

test('Max role picks distinguish double weaknesses at equal recorded attack levels without changing guard/spirit ordering',()=>{
 const rows=[
  {p:{id:'single'},max:raid.maxProfile({name:'Dynamax Charmander',maxAttack:2,maxGuard:3,cp:1800},'Fire',['Fire','Ground'],['Ground'])},
  {p:{id:'double'},max:raid.maxProfile({name:'Dynamax Drilbur',maxAttack:2,maxGuard:1,cp:900},'Ground',['Fire','Ground'],['Ground'])},
  {p:{id:'high'},max:raid.maxProfile({name:'Dynamax Charizard',maxAttack:3,maxSpirit:2,cp:1000},'Fire',['Fire','Ground'],['Ground'])},
  {p:{id:'unmatched'},max:raid.maxProfile({name:'Dynamax Psyduck',maxAttack:3},'Water',['Fire','Ground'],['Water'])}
 ];
 assert.deepEqual(rows.map(x=>x.max.edge),[1,2,1,0]);
 assert.deepEqual(raid.maxRoleRows(rows,'attack',true).map(x=>x.p.id),['high','double','single']);
 assert.deepEqual(raid.maxRoleRows(rows,'guard',true).map(x=>x.p.id),['single','double']);
 assert.deepEqual(raid.maxQuickPicks(rows,true).map(x=>[x.role,x.p.id]),[['attack','double'],['guard','single'],['spirit','high']]);
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 assert.match(html,/maxProfile\(p,moveType\(p,'fast'\),valid,doubles\)/);
 assert.match(html,/double-weakness matches first at equal level/);
 assert.match(html,/role==='attack'&&max\.type/);
});

test('Toxtricity preparation distinguishes community-listed bonuses from confirmed events and unconfirmed ticket tasks',()=>{
 const now=Date.parse('2027-01-11T07:00:00+10:00');
 const raw={'Max Battles':[{title:'Gigantamax Toxtricity Max Battle Day',category:'Max Battles',article_url:'https://leekduck.com/events/gigantamax-toxtricity-max-battle-day-2027/',is_local_time:true,start_time:'2027-01-23T14:00:00',end_time:'2027-01-23T17:00:00'}]};
 const row=raid.lookahead({checked:now,rows:raid.normalize(raw)},now,{week:1,resource:'max'}).find(r=>r.name==='Gigantamax Toxtricity');
 assert.ok(row?.community);
 const info=raid.lookaheadEventBonuses(row);
 assert.equal(info.community,true);
 assert.equal(info.prepGoSearch,'dynamax&!gigantamax&@1ground');
 assert.match(info.bullets.join(' '),/Fast TM.*community references report retained Max Move levels.*Fixed Gigantamax attacks do not change/);
 assert.match(info.bullets.join(' '),/not yet confirmed.*8× Max Particles.*1,600.*3 Special Trades.*Individual tasks are not confirmed/);
 assert.equal(Date.parse('2027-01-22T16:00:00-08:00'),Date.parse('2027-01-23T10:00:00+10:00'));
 assert.equal(Date.parse('2027-01-23T20:00:00-08:00'),Date.parse('2027-01-24T14:00:00+10:00'));
 for(const change of [{community:false},{start:row.start-1},{url:'https://leekduck.com/events/unrelated/'},{name:'Gigantamax Inteleon'}])assert.equal(raid.lookaheadEventBonuses({...row,...change}),null);
 const html=require('node:fs').readFileSync('index.html','utf8');
 assert.match(html,/bonuses.community\?'Community-listed bonuses \(unconfirmed\)':'Official event bonuses'/);
});

test('Max planner distinguishes locked, missing and temporary levels without ranking invalid values or editing records',()=>{
 const p={id:'synthetic',name:'Dynamax Drilbur',maxAttack:'4',maxGuard:0,maxSpirit:'',cp:1000};
 const before=JSON.stringify(p);
 const max=raid.maxProfile(p,'Ground',['Ground']);
 assert.equal(max.attack,4);assert.equal(max.guard,null);assert.equal(max.guardLocked,true);assert.equal(max.spiritLocked,false);
 const bad=raid.maxProfile({...p,maxAttack:12,maxGuard:true,maxSpirit:'0'},'Ground',['Ground']);
 assert.equal(bad.attack,null);assert.equal(bad.guard,null);assert.equal(bad.guardLocked,false);assert.equal(bad.spiritLocked,true);
 assert.deepEqual(raid.maxRoleRows([{p,max}],'guard',true),[]);
 assert.deepEqual(raid.maxQuickPicks([{p,max}],true).map(x=>x.role),['attack']);
 assert.equal(JSON.stringify(p),before);
 const html=require('node:fs').readFileSync('index.html','utf8');
 assert.match(html,/level===4\?' \(temporary boost only\)'/);
 assert.match(html,/locked\?' locked':' level not recorded'/);
});

test('conflicting Max collection metadata remains visible for correction but is excluded from role recommendations',()=>{
 const bad=[
  {id:'shadow',name:'Inteleon',flags:'Gigantamax, Shadow'},
  {id:'mixed',name:'Inteleon',form:'Gigantamax',flags:'Dynamax'},
  {id:'mega',name:'Charizard',form:'Mega X',flags:'Gigantamax'},
  {id:'purified',name:'Machamp',flags:'Dynamax, Purified'}
 ].map(p=>({...p,maxAttack:3,maxGuard:3,maxSpirit:3,cp:4000}));
 const good={id:'valid',name:'Drilbur',flags:'Dynamax',maxAttack:1,maxGuard:1,maxSpirit:1};
 const rows=[...bad,good].map(p=>({p,max:raid.maxProfile(p,'Ground',['Ground'])}));
 assert.ok(rows.slice(0,4).every(x=>x.max.conflict&&!x.max.match&&x.max.type===null));
 assert.equal(rows[4].max.conflict,false);
 assert.equal(raid.maxRoleRows(rows,'all',true).length,5);
 for(const role of ['attack','guard','spirit'])assert.deepEqual(raid.maxRoleRows(rows,role,true).map(x=>x.p.id),['valid']);
 assert.deepEqual(raid.maxQuickPicks(rows,true).map(x=>x.p.id),['valid']);
 const legacy=raid.maxProfile({name:'Lapras',flags:'Dynamax, Shiny Gigantamax'},'Water',['Ice']);
 assert.equal(legacy.conflict,false);assert.equal(legacy.type,'Ice');
 assert.match(require('node:fs').readFileSync('index.html','utf8'),/max.conflict\?'Check recorded form'/);
});

test('New Year three-star community pool is exact, time-bounded, labelled and separate from official costumes',()=>{
 const start=Date.parse('2026-12-30T06:00:00+10:00'),end=Date.parse('2027-01-04T20:00:00+10:00');
 const names=['Mr. Mime (Galarian)','Aggron','Avalugg (Hisuian)'];
 const lineup=raid.eventLineups(start,'Standard').find(r=>r.id==='new-years-community-3star-2027');
 assert.deepEqual(lineup.names,names);assert.equal(lineup.community,true);assert.equal(lineup.communityShiny,true);
 assert.equal(lineup.start,start);assert.equal(lineup.end,end);
 assert.equal(raid.eventLineups(end,'Standard').some(r=>r.id===lineup.id),false);
 assert.equal(raid.eventLineups(start,'Shadow').some(r=>r.id===lineup.id),false);
 assert.deepEqual(names.map(n=>{const cp=raid.catchCP(n);return [cp.normal,cp.boosted]}),[[1181,1477],[1714,2143],[1975,2469]]);
 assert.deepEqual(raid.doubleWeak('Aggron'),['Fighting','Ground']);
 assert.deepEqual(raid.doubleWeak('Avalugg (Hisuian)'),['Fighting','Steel']);
 assert.ok(!raid.weak('Mr. Mime (Galarian)').includes('Fighting'));
 for(const goal of ['shiny','hundo']){
  const rows=raid.lookahead(null,start,{goal,resource:'raid'}).filter(r=>names.includes(r.name));
  assert.equal(rows.length,3);assert.ok(rows.every(r=>r.community&&r.tier==='3'&&raid.lookaheadHundoOdds(r)===null));
  assert.ok(rows.every(r=>/Community-listed/.test(raid.lookaheadReason(r,goal))));
  assert.equal(raid.lookahead(null,start,{goal,resource:'raid',week:1}).filter(r=>names.includes(r.name)).length,0);
 }
 const feedRows=['Galarian Mr. Mime','Aggron','Hisuian Avalugg'].map((name,i)=>({id:'feed'+i,name,kind:'Standard',tier:'3',start,end,url:'https://leekduck.com/events/new-years-2027/',shiny:true}));
 assert.equal(raid.visible({checked:start,rows:feedRows},start,'Standard').filter(r=>r.id.startsWith('feed')).length,0);
 const shiny={flags:'Shiny'};
 assert.equal(raid.lookaheadOwned({...lineup,name:names[0]},{name:'Galarian Mr. Mime',...shiny},'shiny'),true);
 assert.equal(raid.lookaheadOwned({...lineup,name:names[0]},{name:'Mr. Mime',form:'Galarian',...shiny},'shiny'),true);
 assert.equal(raid.lookaheadOwned({...lineup,name:names[0]},{name:'Mr. Mime',...shiny},'shiny'),false);
 assert.equal(raid.lookaheadOwned({...lineup,name:names[2]},{name:'Avalugg (Hisuian)',form:'Hisuian',...shiny},'shiny'),true);
 assert.equal(raid.lookaheadOwned({...lineup,name:names[2]},{name:'Avalugg',...shiny},'shiny'),false);
 assert.match(require('node:fs').readFileSync('index.html','utf8'),/Community listing · check Nearby/);
});

test('New Year community Tier 3 Max pool lists 13 exact forms with level 20 CP, no promised local spawn or numeric odds',()=>{
 const now=Date.parse('2026-12-30T10:00:00+10:00');
 const expected={Cryogonal:1598,Beldum:558,Sableye:843,Hitmontop:1232,Falinks:1347,Magmar:1367,Drampa:1665,Deino:606,Hitmonlee:1472,Electabuzz:1333,Passimian:1733,Chansey:717,Hitmonchan:1332};
 for(const goal of ['shiny','hundo']){
  const rows=raid.lookahead(null,now,{goal,resource:'max'}).filter(r=>r.community&&r.tier==='3');
  assert.equal(rows.length,13);
  for(const r of rows){
   assert.equal(r.name.startsWith('Dynamax '),true);
   assert.equal(r.start,Date.parse('2026-12-29T10:00:00+10:00'));
   assert.equal(r.end,Date.parse('2027-01-04T20:00:00+10:00'));
   assert.equal(r.cp.normal,expected[r.name.slice(8)]);
   assert.equal(r.cp.level,20);assert.equal(r.cp.boosted,undefined);
   assert.equal(raid.lookaheadHundoOdds(r),null);
   assert.doesNotMatch(r.name,/Moltres|Inteleon/);
  }
 }
 assert.equal(raid.lookahead(null,Date.parse('2027-01-04T20:00:00+10:00'),{goal:'hundo',resource:'max'}).some(r=>r.community&&r.tier==='3'),false);
 assert.equal(raid.lookahead(null,now,{goal:'hundo',resource:'raid'}).some(r=>r.kind==='Max'),false);
});

test('community 3-star Max pool is compact without dropping individual targets or focused controls',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),html=fs.readFileSync('index.html','utf8');
 const now=Date.parse('2026-12-30T10:00:00+10:00');
 const rows=raid.lookahead(null,now,{goal:'hundo',resource:'max'});
 const ctx=vm.createContext({esc:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;'),raidCompactWindow:()=> '29 Dec–4 Jan'});
 vm.runInContext(html.slice(html.indexOf('function renderLookaheadTargetCards('),html.indexOf('function renderRaidLookahead(')),ctx);
 const render=(r,i)=>'<article data-look-row-key="'+ctx.esc(r.key)+'"><button data-look-plan="'+ctx.esc(r.key)+'">Plan '+r.name+'</button></article>';
 const renderPool=(opened,focused,suggested)=>ctx.renderLookaheadTargetCards(rows,render,opened,focused,suggested);
 const actual=renderPool(new Set(),'','');
 const [visible,hiddenSection]=actual.split('<details class="raid-lookahead-pool"');
 assert.ok(hiddenSection);assert.match(hiddenSection,/^ data-look-pool-key="[^"]+"><summary>Other 3★ Max targets \(11\)<\/summary>/);
 const count=markup=>(markup.match(/<article /g)||[]).length;
 assert.equal(count(actual),13);assert.equal(count(visible),2);assert.equal(count(hiddenSection),11);
 const key=JSON.stringify([rows[0].start,rows[0].end,rows[0].url]),hidden=rows[2].key;
 assert.match(renderPool(new Set([key]),'',''),/data-look-pool-key="[^"]+" open>/);
 assert.match(renderPool(new Set(),hidden,''),/data-look-pool-key="[^"]+" open>/);
 const suggested=renderPool(new Set(),'',hidden).split('<details class="raid-lookahead-pool"');
 assert.equal(count(suggested[0]),3);assert.equal(count(suggested[1]),10);
 assert.equal((suggested.join('').match(/data-look-plan=/g)||[]).length,13);
 const future=raid.lookahead(null,Date.parse('2027-01-12T08:00:00+10:00'),{goal:'hundo',resource:'max'});
 assert.doesNotMatch(ctx.renderLookaheadTargetCards(future,render,new Set(),'',''),/raid-lookahead-pool/);
});

test('return from Max planner reopens a folded community pool before restoring the exact plan button',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),html=fs.readFileSync('index.html','utf8');
 const calls=[],pool={open:false,parentElement:{closest:()=>null}};
 const button={dataset:{lookPlan:'max-fixture'},closest:selector=>selector.includes('data-look-pool-key')?pool:null,
  focus:()=>{assert.equal(pool.open,true);calls.push('focus')},scrollIntoView:()=>calls.push('scroll')};
 const context=vm.createContext({raidScheduleOrigin:'',raidLookaheadOrigin:'max-fixture',showRaidView:v=>calls.push(v),
  raidLookaheadRows:()=>[{key:'max-fixture'}],document:{getElementById:id=>id==='raidLookahead'?{querySelectorAll:()=>[button]}:null,querySelector:()=>null}});
 vm.runInContext(html.slice(html.indexOf('function returnToRaidSchedule('),html.indexOf('function openScheduledRaid(')),context);
 context.returnToRaidSchedule();assert.deepEqual(calls,['schedule','focus','scroll']);
});

test('Super Mega entry guidance stays visible when opening the team planner, ordinary raids stay compact',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),html=fs.readFileSync('index.html','utf8');
 let c=vm.createContext({RaidSchedule:raid,esc:String});
 vm.runInContext(html.slice(html.indexOf('function makeRaidPlan('),html.indexOf('function syncRaidBossPicker(')),c);
 vm.runInContext(html.slice(html.indexOf('function raidPlanEntryHTML('),html.indexOf('function paintScheduledPlanner(')),c);
 const rows=raid.lookahead(null,Date.parse('2027-01-08T12:00:00+10:00'),{goal:'hundo',resource:'raid'});
 const superMega=c.makeRaidPlan(rows.find(r=>r.name==='Mega Froslass'));
 assert.equal(superMega.battleMode,'super-mega');
 assert.equal(superMega.special,true);
 assert.match(c.raidPlanEntryHTML(superMega),/Battle entry:.*Link Charges.*Link Holder.*Team shield raid/);
 assert.equal(c.raidPlanEntryHTML(c.makeRaidPlan(rows.find(r=>r.name==='Mega Latios'))),'');
 assert.match(html,/raidShinyBadge\(plannedRaid,plannedRaid.shiny\)\+raidPlanEntryHTML\(plannedRaid\)\+/);
});

test('Max boss presets contain only explicitly reviewed Max forms and are not a live schedule',()=>{
 const names=raid.maxBossPresets();
 assert.ok(names.includes('Gigantamax Inteleon'));assert.ok(names.includes('Dynamax Beldum'));
 assert.ok(names.every(name=>/^(?:Dynamax|Gigantamax) /.test(name)&&raid.weak(name).length>0));
 assert.equal(names.includes('Rillaboom'),false);
 assert.notEqual(raid.maxBossPresets(),names);
});

test('all bundled exact Max forms and generic flags agree with Dex, and G-Max signatures agree with artwork',()=>{
 const dex=require('../pokedex-data.json'),GO=require('../pokedex.js'),{artwork}=require('../pokemon-artwork.js');
 const forms=dex.species.flatMap(p=>p.forms.filter(f=>f.c==='Max battle'&&f.s!=='boss').map(f=>({p,f})));
 assert.ok(forms.length>=177);
 let generic=0,gmax=0;
 for(const {p,f} of forms){
  const record={id:'synthetic',name:p.name,form:f.l,flags:'Shiny',maxAttack:3};
  const exact=GO.collectionIndex(dex,[record]).get(p.n);
  assert.ok(exact?.get(f.id)?.has('shiny'),p.name+' '+f.id);
  if(['dynamax','gigantamax'].includes(f.id)){
   generic++;
   const marked=GO.collectionIndex(dex,[{...record,form:'Standard',flags:f.id+', Shiny'}]).get(p.n);
   assert.ok(marked?.get(f.id)?.has('shiny')&&!marked.has(p.base),p.name+' '+f.id);
  }
  if(f.id.startsWith('gigantamax')){
   gmax++;
   const normal=artwork({...record,flags:''}),shiny=artwork(record),profile=raid.maxProfile(record,'Normal',[]);
   assert.ok(normal&&shiny&&shiny.includes('/shiny/')&&shiny.replace('/shiny/','/')===normal,p.name+' '+f.id);
   assert.equal(profile?.mode,'Gigantamax',p.name);
   if(f.g)assert.deepEqual([profile.attackName,profile.type],f.g,p.name+' '+f.id);
  }
 }
 assert.ok(generic>=171);assert.ok(gmax>=19);
});

test('New Year midnight does not truncate the announced weekly raid and Max lookahead windows',()=>{
 const before=Date.parse('2026-12-31T23:59:59+10:00'),after=before+1000;
 const signature=rows=>rows.map(r=>[r.name,r.kind,r.start,r.end,r.tier,r.community]);
 for(const goal of ['shiny','hundo'])for(const resource of ['raid','max','all'])for(const week of [0,1]){
  const options={week,goal,resource};
  assert.deepEqual(signature(raid.lookahead(null,before,options)),signature(raid.lookahead(null,after,options)));
 }
 const first=raid.lookahead(null,after,{week:0,resource:'all',goal:'hundo'});
 assert.ok(first.some(r=>r.name==='Shadow Dialga'&&r.kind==='Shadow'&&r.end===Date.parse('2027-01-05T22:00:00+10:00')));
 assert.ok(first.some(r=>r.name==='Dynamax Beldum'&&r.kind==='Max'&&r.community));
 const second=raid.lookahead(null,after,{week:1,resource:'raid',goal:'shiny'});
 assert.ok(second.some(r=>r.name==='Mega Froslass'&&r.start===Date.parse('2027-01-09T14:00:00+10:00')));
 assert.ok(second.every(r=>r.kind!=='Max'));
});

test('Lookahead battle-form ownership needs a standalone or fully recognised legacy status segment',()=>{
 const shadow={kind:'Shadow',name:'Shadow Palkia'},max={kind:'Max',name:'Dynamax Roggenrola'};
 const normal={kind:'Standard',name:'Palkia'};
 const gmax={kind:'Max',name:'Gigantamax Toxtricity',battleMode:'max-community-day'};
 const p={name:'Palkia',form:'Standard',atk:15,def:15,hp:15};
 const r={...p,name:'Roggenrola'};
 const tox={...p,name:'Toxtricity',form:'Amped'};
 const empty={forms:[],unknown:false,complete:false};
 for(const flags of ['Not Shadow','Shadow candidate','No / Shadow','Shadow for future','Not Shadow, Shiny','Favorite; Not Shadow']){
  assert.equal(raid.lookaheadOwned(shadow,{...p,flags},'hundo'),false,flags);
  assert.equal(raid.lookaheadOwned(normal,{...p,flags},'hundo'),true,flags);
 }
 for(const flags of ['No Dynamax','Dynamax candidate','Not / Dynamax','Dynamax someday','No Dynamax, Shiny']){
  assert.equal(raid.lookaheadOwned(max,{...r,flags},'hundo'),false,flags);
  assert.equal(raid.maxProfile({...r,flags},'Rock',['Flying']),null,flags);
 }
 for(const flags of ['No Gigantamax','Gigantamax candidate','Not / Gigantamax','Gigantamax someday','No Gigantamax, Shiny']){
  assert.deepEqual(raid.lookaheadFormProgress(gmax,[{...tox,flags}],'hundo'),empty,flags);
 }
 for(const flags of ['Shadow','Shadow, Shiny','Shadow Shiny','Favorite / Shadow','Shadow; Not Dynamax']){
  assert.equal(raid.lookaheadOwned(shadow,{...p,flags},'hundo'),true,flags);
 }
 for(const flags of ['Dynamax','Dynamax, Shiny','Dynamax Shiny','Favorite / Dynamax','Dynamax; Not Shadow']){
  assert.equal(raid.lookaheadOwned(max,{...r,flags},'hundo'),true,flags);
  assert.equal(raid.maxProfile({...r,flags},'Rock',['Flying'])?.mode,'Dynamax',flags);
 }
 for(const flags of ['Gigantamax','Gigantamax, Shiny','Gigantamax Shiny','Favorite / Gigantamax','Gigantamax; Not Shadow']){
  assert.deepEqual(raid.lookaheadFormProgress(gmax,[{...tox,flags}],'hundo'),{forms:['Amped'],unknown:false,complete:false},flags);
 }
 assert.equal(raid.lookaheadOwned(shadow,{...p,flags:'Shadow, Purified, Shiny'},'hundo'),false);
 assert.equal(raid.lookaheadOwned(max,{...r,flags:'Dynamax, Gigantamax, Shiny'},'hundo'),false);
 assert.equal(raid.lookaheadOwned(max,{...r,flags:'Dynamax Shiny'},'shiny'),false);
 assert.equal(raid.lookaheadOwned(max,{...r,flags:'Dynamax, Shiny'},'shiny'),true);
 const notOwned={...shadow,owned:raid.lookaheadOwned(shadow,{...p,flags:'Not Shadow'},'hundo')};
 assert.equal(raid.lookaheadSuggestion([notOwned],'hundo','raid'),notOwned);
});

test('following-week preview picks only new unowned qualifying arrivals and never compares unverified odds',()=>{
 const clock=Date.parse('2027-01-01T17:00:00+10:00');
 const current=raid.lookahead(null,clock,{goal:'shiny',resource:'raid'});
 const next=raid.lookahead(null,clock,{goal:'shiny',resource:'raid',week:1});
 const preview=raid.lookaheadNextArrival(current,next,'shiny','raid',clock);
 assert.equal(preview.target.name,'Mega Froslass');
 assert.equal(preview.betterReviewedOdds,false,'boost alone is not numerical proof');
 assert.notEqual(raid.lookaheadNextArrival(current,next.map(r=>({...r,owned:r.name==='Mega Froslass'})),'shiny','raid',clock)?.target.name,'Mega Froslass');
 assert.equal(raid.lookaheadNextArrival(current,current,'shiny','raid',clock),null);
 assert.equal(raid.lookaheadNextArrival(current,next,'shiny','max',clock),null);
 assert.equal(raid.lookaheadNextArrival(current,next.map(r=>({...r,shiny:undefined})),'shiny','raid',clock),null);
 assert.equal(raid.lookaheadNextArrival(current,next.map(r=>({...r,owned:true})),'shiny','raid',clock),null);
 const hundoNow=raid.lookahead(null,clock,{goal:'hundo',resource:'raid'});
 const hundoNext=raid.lookahead(null,clock,{goal:'hundo',resource:'raid',week:1});
 const shadow=hundoNow.find(r=>r.name==='Shadow Dialga');
 const latias=hundoNext.find(r=>r.name==='Mega Latias');
 assert.ok(shadow&&latias);
 assert.equal(raid.lookaheadNextArrival([shadow],[latias],'hundo','raid',clock)?.betterReviewedOdds,true);
 assert.equal(raid.lookaheadNextArrival([shadow],[{...latias,community:true}],'hundo','raid',clock)?.betterReviewedOdds,false);
 assert.equal(raid.lookaheadNextArrival([shadow],[{...latias,hundoFloor:undefined}],'hundo','raid',clock)?.betterReviewedOdds,false);
 const maxClock=Date.parse('2027-01-06T12:00:00+10:00');
 const outside=raid.lookahead(null,maxClock,{week:1,goal:'shiny',resource:'max',inteleonWindow:null});
 assert.ok(outside.every(r=>r.name!=='Gigantamax Inteleon'));
 const ineligible=raid.lookaheadNextArrival([],outside,'shiny','max',maxClock);
 assert.notEqual(ineligible?.target.name,'Gigantamax Inteleon');
});

test('rendered condensed following-week cue respects goal, ownership and selected window',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),html=fs.readFileSync('index.html','utf8');
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'shiny',resource:'raid'},data:{pokemon:[]},
  raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:t=>new Date(t).toISOString().slice(0,10)},
  raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null,raidInfographic:()=>''};
 const ctx=vm.createContext(env);
 vm.runInContext(html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead(')),ctx);
 const clock=Date.parse('2027-01-01T17:00:00+10:00');ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/data-look-next-preview><b>Next week:<\/b> Mega Froslass/);
 assert.doesNotMatch(root.innerHTML,/vs now 1 in/);
 const oddsHTML=ctx.raidLookaheadNextHTML({target:{name:'Mega Latias',start:clock+8*86400000},betterReviewedOdds:true,nextDenominator:216,currentDenominator:1000});
 assert.match(oddsHTML,/1 in 216 vs now 1 in 1,000/);
 env.data.pokemon=[{name:'Froslass',form:'Standard',flags:'Shiny'}];
 ctx.renderRaidLookahead(clock);assert.doesNotMatch(root.innerHTML,/data-look-next-preview><b>Next week:<\/b> Mega Froslass/);
 env.lookaheadView={week:1,goal:'shiny',resource:'raid'};ctx.renderRaidLookahead(clock);
 assert.doesNotMatch(root.innerHTML,/data-look-next-preview/);
 assert.match(html,/raid-lookahead-next\{[^}]*border-top/);
});

test('Shundo lookahead only displays and ranks exact reviewed regular raids, never unverified Max or boosted rates',()=>{
 const clock=Date.parse('2027-01-01T21:32:00+10:00');
 const rows=raid.lookahead(null,clock,{goal:'shundo',resource:'all'});
 assert.deepEqual(rows.map(r=>r.name),['Landorus (Therian)','Thundurus (Therian)','Tornadus (Therian)']);
 assert.ok(rows.every(r=>r.kind==='Standard'&&r.tier==='5'&&raid.lookaheadShundoOdds(r).denominator===4320));
 assert.deepEqual(raid.lookahead(null,clock,{goal:'shundo',resource:'max'}),[]);
 assert.deepEqual(raid.lookahead(null,clock,{goal:'shundo',week:1}),[]);
 assert.equal(raid.lookaheadSuggestion(rows,'shundo','raid'),rows[0]);
 assert.equal(raid.lookaheadSuggestion(rows.map(r=>({...r,owned:true})),'shundo','raid'),null);
 assert.equal(raid.lookaheadSuggestion([{...rows[0],community:true}], 'shundo','raid'),null);
 assert.equal(raid.lookaheadSuggestion([{...rows[0],hundoFloor:undefined}], 'shundo','raid'),null);
 const owned={name:'Landorus',form:'Therian',atk:15,def:15,hp:15,flags:'Shiny'};
 assert.equal(raid.lookaheadOwned(rows[0],owned,'shundo'),true);
 for(const change of [{flags:''},{flags:'Not Shiny'},{hp:14},{hp:''},{hp:[15]},{form:'Incarnate'},{flags:'Shadow, Shiny'}])assert.equal(raid.lookaheadOwned(rows[0],{...owned,...change},'shundo'),false);
 const nextClock=Date.parse('2027-01-20T06:00:00+10:00');
 const future=raid.lookahead(null,nextClock,{goal:'shundo',week:1,resource:'raid'});
 assert.ok(future.some(r=>r.name==='Reshiram'));
 assert.ok(future.every(r=>raid.lookaheadShundoOdds(r)));
 const preview=raid.lookaheadNextArrival([],future,'shundo','raid',nextClock);
 assert.equal(preview.target.name,'Reshiram');assert.equal(preview.betterReviewedOdds,false);
 assert.equal(raid.lookaheadNextArrival([],future.map(r=>({...r,community:true})),'shundo','raid',nextClock),null);
});

test('Shundo lookahead renders conditional odds, separate sources, collected badge and intentional empty states',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),html=fs.readFileSync('index.html','utf8');
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'shundo',resource:'all'},data:{pokemon:[]},
  raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:t=>new Date(t).toISOString().slice(0,10)},
  raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null,raidInfographic:()=>''};
 const ctx=vm.createContext(env);
 vm.runInContext(html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead(')),ctx);
 const clock=Date.parse('2027-01-01T21:32:00+10:00');
 ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/data-look-value="shundo" aria-pressed="true"/);
 assert.match(root.innerHTML,/~1 in 4,320 if independent/);
 assert.match(root.innerHTML,/Historical shiny estimate/);assert.match(root.innerHTML,/IV odds basis/);
 assert.match(root.innerHTML,/Weather-boosted catch: Sunny\/Clear or Windy.*not the usual raid IV floor/);
 assert.match(root.innerHTML,/Weather-boosted catch: Rainy or Windy/);
 assert.match(root.innerHTML,/not a measured Shundo rate/);
 assert.match(root.innerHTML,/Max Particles<\/strong><p>No reviewed Shundo odds yet/);
 assert.doesNotMatch(root.innerHTML,/data-look-row-key="Max/);
 env.data.pokemon=[{name:'Landorus',form:'Therian',flags:'Shiny',atk:15,def:15,hp:15}];
 ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/Shundo already in My Pokémon/);
 assert.match(root.innerHTML,/Raid Passes<\/strong><p>Thundurus/);
 env.lookaheadView={week:1,goal:'shundo',resource:'raid'};ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/No reviewed Shundo odds yet/);
 assert.doesNotMatch(root.innerHTML,/data-look-row-key=/);
});

test('Shundo raid lookahead and Suggested Hunts report identical reviewed windows and evidence through the January rotation',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),html=fs.readFileSync('index.html','utf8');
 const ctx=vm.createContext({URL,Date,RaidSchedule:raid,newsEventNorm:s=>String(s??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
 vm.runInContext(html.slice(html.indexOf(' const januarySpotlights='),html.indexOf(' const verifiedPlayWindows=')),ctx);
 vm.runInContext(html.slice(html.indexOf('const huntSuggestionSources='),html.indexOf('function paintHuntSuggestions(')),ctx);
 const key=r=>[r.name,r.start,r.end,r.url].join('|');
 for(const t of ['2027-01-01T12:00','2027-01-05T21:59','2027-01-06T00:00','2027-01-13T12:00','2027-01-20T12:00','2027-01-27T12:00','2027-02-02T22:00']){
  const now=Date.parse(t+'+10:00');
  const hunts=Array.from(ctx.huntSuggestionData(raid,null,now,'shundo'));
  const rows=[0,1].flatMap(week=>raid.lookahead(null,now,{week,goal:'shundo'}));
  const byKey=new Map(rows.map(r=>[key(r),r]));
  assert.deepEqual(hunts.map(key).sort(),[...byKey.keys()].sort(),t);
  for(const hunt of hunts){
   const row=byKey.get(key(hunt)),odds=raid.lookaheadShundoOdds(row);
   assert.equal(hunt.den,odds.denominator,t);
   assert.equal(hunt.source,odds.source,t);assert.equal(hunt.ivSource,odds.ivSource,t);
   assert.deepEqual(hunt.cp,row.cp,t);
  }
 }
});

test('Not collected Lookahead hides only goal-specific recorded targets and keeps all-owned distinct from no listings',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),html=fs.readFileSync('index.html','utf8');
 const root={dataset:{},querySelectorAll:()=>[],querySelector:()=>({})};
 const land={name:'Landorus',form:'Therian',flags:'Shiny',atk:15,def:15,hp:15};
 const partial={name:'Thundurus',form:'Therian',flags:'Shiny',atk:15,def:15,hp:14};
 const wrongForm={name:'Tornadus',form:'Incarnate',flags:'Shiny',atk:15,def:15,hp:15};
 const env={RaidSchedule:raid,document:{getElementById:()=>root},lookaheadView:{week:0,goal:'shundo',resource:'all',collection:'all'},data:{pokemon:[land,partial,wrongForm]},raidScheduleCache:null,raidScheduleBusy:false,raidScheduleError:null,raidScheduleStatus:()=>'',raidRotationDate:{format:t=>new Date(t).toISOString().slice(0,10)},raidCompactWindow:()=>'',eventCalendarButton:()=>'',esc:String,regionalInteleonEvent:()=>null,raidInfographic:()=>''};
 const ctx=vm.createContext(env);vm.runInContext(html.slice(html.indexOf('function raidLookaheadRows('),html.indexOf('function showMaxLookahead(')),ctx);
 const clock=Date.parse('2027-01-01T21:32:00+10:00');
 const before=structuredClone(env.data.pokemon);
 ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/data-look-filter="collection" data-look-value="all" aria-pressed="true"/);
 assert.match(root.innerHTML,/<h4>Landorus \(Therian\)<\/h4>/);
 env.lookaheadView.collection='missing';ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/1 collected target hidden/);
 assert.doesNotMatch(root.innerHTML,/<h4>Landorus \(Therian\)<\/h4>/);
 assert.match(root.innerHTML,/<h4>Thundurus \(Therian\)<\/h4>/);
 assert.match(root.innerHTML,/<h4>Tornadus \(Therian\)<\/h4>/);
 assert.match(root.innerHTML,/Raid Passes<\/strong><p>Thundurus/);
 assert.deepEqual(env.data.pokemon,before);
 env.lookaheadView.goal='shiny';ctx.renderRaidLookahead(clock);
 assert.doesNotMatch(root.innerHTML,/<h4>Thundurus \(Therian\)<\/h4>/);
 env.lookaheadView.goal='shundo';env.data.pokemon=[land,{...partial,hp:15},{...wrongForm,form:'Therian'}];ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/3 collected targets hidden/);
 assert.match(root.innerHTML,/All listed targets are recorded for this goal/);
 assert.match(root.innerHTML,/Raid Passes<\/strong><p>All listed targets recorded/);
 assert.match(root.innerHTML,/Max Particles<\/strong><p>No reviewed Shundo odds yet/);
 assert.equal((root.innerHTML.match(/<article class="raid-lookahead-row"/g)||[]).length,0);
 env.lookaheadView.collection='all';ctx.renderRaidLookahead(clock);
 assert.equal((root.innerHTML.match(/<article class="raid-lookahead-row"/g)||[]).length,3);
 env.lookaheadView.collection='missing';env.lookaheadView.week=1;ctx.renderRaidLookahead(clock);
 assert.match(root.innerHTML,/No qualifying announcements/);assert.doesNotMatch(root.innerHTML,/All listed targets are recorded for this goal/);
});
