const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ref=require('../pokedex-data.json');
const parties=require('../raid-parties.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({GoPokedex:require('../pokedex.js'),RaidSchedule:require('../raid-schedule.js'),collectionSearchReference:ref,collectionFormLabel:p=>p.form||'',resolvedPokemonTypes:p=>({types:p.types||[]})});
vm.runInContext(html.split('\n').find(x=>x.startsWith('function pokeIVTotal(')),ctx);
vm.runInContext(html.slice(html.indexOf('function matchesCollectionSearch('),html.indexOf('function filterPokemon(')),ctx);
const records=[
 {name:'Glaceon',dex:471,fast:'Frost Breath',charged:'Avalanche',cp:2900,atk:15,def:15,hp:15,flags:'Shiny',types:['Ice']},
 {name:'Blastoise',dex:9,fast:'Bubble',charged:'Hydro Cannon',cp:2300,atk:12,def:12,hp:12,types:['Water']},
 {name:'Gengar',dex:94,fast:'Shadow Claw',charged:'Shadow Ball',cp:2400,types:['Ghost','Poison']},
 {name:'Lapras',dex:131,types:['Water','Ice']},
 {name:'Machamp',dex:68,fast:'Counter',charged:'Dynamic Punch',cp:2200,flags:'Shadow',types:['Fighting']},
 {name:'Unown',dex:201,fast:'Hidden Power',fastType:'Ice',charged:'Struggle'},
 {name:'Unown',dex:201,fast:'Hidden Power',charged:'Struggle'},
 {name:'Castform',dex:351,fast:'Tackle',charged:'Weather Ball Ice',charged2:'Thunder',types:['Normal']},
];
const names=q=>records.filter(p=>ctx.matchesCollectionSearch(p,p.dex,q)).map(p=>p.name);
test('GO search joins alternatives and required clauses against recorded attacks and exact dex IDs',()=>{
 const saved=structuredClone(records);
 assert.deepEqual(names('@ice,@water'),['Glaceon','Blastoise','Unown','Castform']);
 assert.deepEqual(names('471,9,94&@ice,@water'),['Glaceon','Blastoise']);
 assert.deepEqual(names('471,9&@1Bubble,@1Frost Breath&@Avalanche,@Hydro Cannon'),['Glaceon','Blastoise']);
 assert.deepEqual(names('@1Bubble'),['Blastoise']);
 assert.deepEqual(names('@2Bubble'),[]);
 assert.deepEqual(names('@3Thunder'),['Castform']);
 assert.deepEqual(names('@Coun'),['Machamp']);
 assert.deepEqual(names('471:9;94|cp2300-2900&!shiny'),['Blastoise','Gengar']);
 assert.deepEqual(names('4*&shiny'),['Glaceon']);
 assert.deepEqual(names('ice'),['Glaceon','Lapras']);
 assert.deepEqual(names('71'),[]);
 assert.deepEqual(names('9-94&!shadow'),['Blastoise','Gengar']);
 assert.deepEqual(records,saved);
});
test('long counter searches are deterministic, match recorded pairs, and leave the reference unchanged',()=>{
 const saved=JSON.stringify(ref);
 const result=parties.goSimilarCounterSearch(ref,['Ice'],['Ice']);
 assert.equal(result.count,30);
 assert.ok(result.text.length>120&&result.text.length<=8192);
 assert.equal(result.text.split('&').length,3);
 assert.equal(new Set(result.shortlist.map(r=>r.dex)).size,result.count);
 for(const dex of [646,998,471])assert.ok(result.shortlist.some(r=>r.dex===dex));
 for(const r of result.shortlist)for(const p of r.pairs)assert.ok(ctx.matchesCollectionSearch({name:r.name,fast:p.fast,charged:p.charged},r.dex,result.text),r.name);
 assert.deepEqual(parties.goSimilarCounterSearch(ref,['Ice'],['Ice']),result);
 assert.equal(parties.goSimilarCounterSearch(ref,[]),null);
 assert.equal(parties.goSimilarCounterSearch(ref,['unknown']),null);
 assert.equal(parties.goSimilarCounterSearch(null,['Ice']),null);
 assert.equal(JSON.stringify(ref),saved);
 const long=Array.from({length:100},(_,i)=>i+500).join(',')+',471&@1Frost Breath&@Avalanche';
 assert.ok(ctx.matchesCollectionSearch(records[0],471,long));
 assert.equal(ctx.matchesCollectionSearch(records[1],9,long),false);
});

test('a retained filter is visible during compound search and clearing it preserves the query and sort',()=>{
 const controls=Object.fromEntries(['#search','#clearCollectionSearch','#collectionExtraFilterHint','#pokeSort','#pokeType','#pokeFlag','#pokeIV','#pokeMinCP','#pokeMaxCP','.filter-panel summary'].map(id=>[id,{hidden:true,value:'',focus(){this.focused=true}}]));
 const panel={open:false,isConnected:true,addEventListener(){}};
 const root={querySelector:id=>id==='.filter-panel'?panel:controls[id]};
 const rendered=[];
 const state=vm.createContext({document:{querySelector:id=>root.querySelector(id),getElementById:id=>root.querySelector('#'+id)},filterPokemon:q=>rendered.push(q)});
 vm.runInContext(html.slice(html.indexOf('const collectionFilterDefaults='),html.indexOf('function collectionFormLabel(')),state);
 state.mountCollectionFilters(root);
 const cue=controls['#collectionExtraFilterHint'];
 state.setPokeFilter('sort','cpHigh');
 const query='471&@1Frost Breath&@Avalanche';
 state.setCollectionQuery(query);
 assert.equal(cue.hidden,true,'sorting is not an extra filter');
 state.setPokeFilter('type','Water');
 state.mountCollectionFilters(root);
 assert.equal(panel.open,false);
 assert.equal(cue.hidden,false,'collapsed conflicting filter remains visible');
 assert.equal(controls['#search'].value,query);
 assert.equal(controls['#pokeType'].value,'Water');
 state.clearCollectionExtraFilters();
 assert.equal(cue.hidden,true);
 assert.equal(controls['#search'].value,query);
 assert.equal(controls['#pokeType'].value,'');
 assert.equal(controls['#pokeSort'].value,'cpHigh');
 assert.equal(rendered.at(-1),query);
 assert.equal(controls['.filter-panel summary'].focused,true);
 state.setPokeFilter('minCP','4000');
 assert.equal(cue.hidden,false);
 state.clearCollectionSearch();
 assert.equal(cue.hidden,true);
 state.setCollectionQuery('471');
 assert.equal(cue.hidden,false);
 state.clearPokeFilters();
 assert.equal(cue.hidden,true);
 assert.match(html,/id="collectionExtraFilterHint".*Clear extra filters/);
});

test('special moves use the recorded slot and exact reviewed form, not merely the species move name',()=>{
 const cases=[
  [{name:'Mewtwo',dex:150,fast:'Psycho Cut',charged:'Shadow Ball'},true,'@2special'],
  [{name:'Mewtwo',dex:150,fast:'Psycho Cut',charged:'Ice Beam'},false,'@special'],
  [{name:'Mewtwo',dex:150,form:'Armored Mewtwo',charged:'Shadow Ball'},false,'@special'],
  [{name:'Armored Mewtwo',dex:150,dexNumber:150,charged:'Shadow Ball'},false,'@special'],
  [{name:'Armored Mewtwo',dex:150,dexNumber:150,charged:'Psystrike'},true,'@special'],
  [{name:'Armored Mewtwo',dex:150,dexNumber:150,form:'Normal',charged:'Shadow Ball'},false,'@special'],
  [{name:'Unknown specimen',dex:150,dexNumber:150,charged:'Shadow Ball'},false,'@special'],
  [{name:'Charizard',dex:6,fast:'Dragon Breath',charged:'Fire Blast'},true,'@1special'],
  [{name:'Charizard',dex:6,fast:'Dragon Breath',charged:'Fire Blast'},false,'@2special'],
  [{name:'Charizard',dex:6,fast:'Air Slash',charged:'Overheat',charged2:'Blast Burn'},true,'@3special'],
  [{name:'Kyogre',dex:382,charged:'Origin Pulse'},true,'@special'],
  [{name:'Zacian',dex:888,form:'Crowned Sword',charged:'Behemoth Blade'},true,'@special'],
  [{name:'Zacian',dex:888,form:'Hero of Many Battles',charged:'Behemoth Blade'},false,'@special'],
  [{name:'Kyurem (Black)',dex:646,form:'White',charged:'Freeze Shock'},false,'@special'],
  [{name:'Pikachu',dex:25,form:'Gigantamax',charged:'G-Max Volt Crash'},false,'@special'],
  [{name:'Gengar',dex:94,charged:'Return',flags:'Purified'},true,'@special'],
  [{name:'Gengar',dex:94,charged:'Return',flags:'Shadow'},false,'@special'],
  [{name:'Gengar',dex:94,charged:'Frustration',flags:'Shadow'},true,'@special'],
  [{name:'Gengar',dex:94,charged:'Return',flags:'Shadow; Purified'},false,'@special'],
  [{name:'Charizard',dex:6,charged:'Unknown exclusive move'},false,'@special'],
 ];
 for(const [record,expected,q] of cases){
  const before={...record};assert.equal(ctx.matchesCollectionSearch(record,record.dex,q),expected,JSON.stringify(record)+' '+q);assert.deepEqual(record,before);
 }
 assert.equal(ctx.matchesCollectionSearch(cases[0][0],150,'150&@special&!shadow'),true);
 assert.equal(ctx.GoPokedex.hasSpecialAttack(null,cases[0][0]),false);
 const exact=structuredClone(ref),m=exact.species.find(p=>p.n===150).forms.find(f=>f.id==='normal');
 m.m[1].push('Shadow Ball');
 assert.equal(ctx.GoPokedex.hasSpecialAttack(exact,cases[0][0]),false,'ordinary pool overrules a legacy duplicate after a move update');
});

test('browser reference uses exact name aliases rather than guessing an ordinary form from Dex ID',()=>{
 const browser=vm.createContext({URL,document:{currentScript:{src:'https://fixture.invalid/pokedex.js'}}});
 for(const file of ['raid-movesets.js','pokedex.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),browser);
 const match=(record)=>browser.GoPokedex.hasSpecialAttack(ref,record);
 const fixtures=[
  [{name:'Armored Mewtwo',dexNumber:150,charged:'Shadow Ball'},false],
  [{name:'Armored Mewtwo',dexNumber:150,charged:'Psystrike'},true],
  [{name:'Armored Mewtwo',dexNumber:150,form:'Normal',charged:'Shadow Ball'},false],
  [{name:'Mewtwo',form:'Armored Mewtwo',dexNumber:150,charged:'Shadow Ball'},false],
  [{name:'Unknown specimen',dexNumber:150,charged:'Shadow Ball'},false],
  [{name:'Crowned Sword Zacian',dexNumber:888,charged:'Behemoth Blade'},true],
  [{name:'Crowned Sword Zacian',dexNumber:150,charged:'Behemoth Blade'},false],
  [{name:'Galarian Slowbro',dexNumber:80,charged:'Surf'},false],
  [{name:'Obstagoon',dexNumber:862,charged:'Obstruct'},true],
  [{name:'Gigantamax Pikachu',dexNumber:25,charged:'G-Max Volt Crash'},false],
 ];
 for(const [record,value] of fixtures){const before={...record};assert.equal(match(record),value,JSON.stringify(record));assert.deepEqual(before,record);}
});

test('family search follows listed evolution links back, forward and across branches, with no fusion or private data inference',()=>{
 const family=[{name:'Pichu',dex:172},{name:'Pikachu',dex:25,flags:'Shiny'}, {name:'Raichu',dex:26},{name:'Eevee',dex:133},{name:'Glaceon',dex:471,fast:'Frost Breath'},{name:'Sylveon',dex:700},{name:'Meowth',dex:52},{name:'Perrserker',dex:863},{name:'Persian',dex:53},{name:'Kyurem',dex:646},{name:'Reshiram',dex:643}];
 const snapshot=JSON.stringify(ref),saved=structuredClone(family);
 const find=q=>family.filter(p=>ctx.matchesCollectionSearch(p,p.dex,q)).map(p=>p.name);
 assert.deepEqual(find('+Pikachu'),['Pichu','Pikachu','Raichu']);
 assert.deepEqual(find('+25&shiny'),['Pikachu']);
 assert.deepEqual(find('+Sylveon'),['Eevee','Glaceon','Sylveon']);
 assert.deepEqual(find('+Eevee&@ice'),['Glaceon']);
 assert.deepEqual(find('+Perrserker'),['Meowth','Perrserker','Persian']);
 assert.deepEqual(find('+Kyurem'),['Kyurem']);
 assert.deepEqual(find('+unknown'),[]);
 assert.deepEqual(find('!+unknown'),[]);
 assert.equal(ctx.matchesCollectionSearch({name:'Unknown'},null,'!+Pikachu'),false);
 assert.deepEqual(find('!+Pikachu&133,471,700'),['Eevee','Glaceon','Sylveon']);
 assert.deepEqual(family,saved);assert.equal(JSON.stringify(ref),snapshot);
 assert.match(html,/\/\[@\+\]\/\.test\(collectionQuery\)/);
});

test('single-stat appraisal bars and ranges use exact IV categories while unknowns stay unknown under negation',()=>{
 const bins=[[0,0],[1,1],[5,1],[6,2],[10,2],[11,3],[14,3],[15,4]];
 for(const [iv,bar] of bins)for(const [field,name] of [['atk','attack'],['def','defense'],['hp','hp']]){
  for(const value of [iv,String(iv),String(iv).padStart(2,'0')]){
   const p={name:'Fixture',dex:25,[field]:value};
   assert.equal(ctx.matchesCollectionSearch(p,25,bar+name),true);
   assert.equal(ctx.matchesCollectionSearch(p,25,'!'+bar+name),false);
   assert.equal(ctx.matchesCollectionSearch(p,25,'0-4'+name),true);
   assert.equal(ctx.matchesCollectionSearch(p,25,((bar+1)%5)+name),false);
   assert.equal(ctx.matchesCollectionSearch(p,25,'!'+((bar+1)%5)+name),true);
  }
 }
 for(const iv of [undefined,null,'',' ',false,true,[],{},-1,16,1.5,'1.5','1e1','oops']){
  const p={name:'Fixture 4attack',atk:iv};
  for(const q of ['0attack','4attack','!4attack','!0-4attack','0-4attack','!!4attack'])assert.equal(ctx.matchesCollectionSearch(p,25,q),false,q);
 }
 const az={name:'Azumarill',atk:0,def:'15',hp:15,currentHP:181,cp:1498,fast:'Bubble',charged:'Play Rough'};
 const snapshot={...az};
 assert.equal(ctx.matchesCollectionSearch(az,184,'0-1attack&3-defense&3-4hp&cp-1500'),true);
 assert.equal(ctx.matchesCollectionSearch(az,184,'0attack&4defence&4hp&hp181'),true);
 assert.equal(ctx.matchesCollectionSearch(az,184,'4hp&hp15'),false);
 assert.equal(ctx.matchesCollectionSearch(az,184,'-1attack&@1Bubble'),true);
 assert.equal(ctx.matchesCollectionSearch(az,184,'4-0attack'),false);
 assert.equal(ctx.matchesCollectionSearch(az,184,'!5attack'),false);
 assert.equal(ctx.matchesCollectionSearch(az,184,'!4attack&4hp'),true);
 assert.equal(ctx.matchesCollectionSearch(az,184,'!4attack&@1Frost Breath'),false);
 assert.deepEqual(az,snapshot);
 const glaceon={name:'Glaceon',atk:15,def:14,hp:12,fast:'Frost Breath',charged:'Avalanche',cp:2900};
 assert.equal(ctx.matchesCollectionSearch(glaceon,471,'4attack&@1Frost Breath'),true);
 assert.equal(ctx.matchesCollectionSearch(glaceon,471,'!4attack'),false);
 assert.equal(ctx.matchesCollectionSearch(glaceon,471,'4attack,0attack&@ice'),true);
});

test('appraisal predicates combine with special attack slots without guessing missing IVs or form identity',()=>{
 const normal={name:'Mewtwo',dex:150,atk:15,def:12,hp:13,charged:'Shadow Ball'};
 const armored={name:'Armored Mewtwo',dex:150,atk:15,def:12,hp:13,charged:'Shadow Ball'};
 assert.equal(ctx.matchesCollectionSearch(normal,150,'4attack&3-4defense&@2special'),true);
 assert.equal(ctx.matchesCollectionSearch(armored,150,'4attack&3-4defense&@2special'),false);
 assert.equal(ctx.matchesCollectionSearch({...normal,atk:null},150,'!4attack&@2special'),false);
 assert.equal(ctx.matchesCollectionSearch({...armored,charged:'Psystrike'},150,'4attack&@2special'),true);
});

test('family search composes with appraisal filters and recorded special attacks',()=>{
 const p={name:'Blastoise',dex:9,atk:15,def:12,hp:13,fast:'Bubble',charged:'Hydro Cannon'};
 assert.equal(ctx.matchesCollectionSearch(p,9,'+Squirtle&4attack&3-4defense&@2special'),true);
 assert.equal(ctx.matchesCollectionSearch(p,9,'+Charmander&4attack&@2special'),false);
 assert.equal(ctx.matchesCollectionSearch({...p,atk:null},9,'+Squirtle&!4attack&@2special'),false);
 assert.equal(ctx.matchesCollectionSearch(p,9,'!+Pikachu&4attack&@special'),true);
});

test('tappable search examples keep extra filters and can restore the exact original long query',()=>{
 const ids=['#search','#clearCollectionSearch','#collectionSearchExampleUndo','#collectionExtraFilterHint','#pokeSort','#pokeType','#pokeFlag','#pokeIV','#pokeMinCP','#pokeMaxCP','.filter-panel summary'];
 const controls=Object.fromEntries(ids.map(id=>[id,{hidden:true,value:'',focus(){}}]));
 const root={querySelector:id=>controls[id]};
 const rendered=[],state=vm.createContext({document:{querySelector:id=>root.querySelector(id),getElementById:id=>root.querySelector('#'+id)},filterPokemon:q=>rendered.push(q)});
 vm.runInContext(html.slice(html.indexOf('const collectionFilterDefaults='),html.indexOf('function collectionFormLabel(')),state);
 const q=Array.from({length:100},(_,i)=>i+500).join(',')+',471&@1Frost Breath&@Avalanche';
 state.setCollectionQuery(q);state.setPokeFilter('sort','cpHigh');state.setPokeFilter('type','Ice');state.mountCollectionFilters(root);
 const undo=controls['#collectionSearchExampleUndo'];assert.equal(undo.hidden,true);
 state.useCollectionSearchExample('4*');assert.equal(undo.hidden,false);assert.equal(controls['#search'].value,'4*');
 state.useCollectionSearchExample('@special');assert.equal(controls['#search'].value,'@special');
 state.mountCollectionFilters(root);assert.equal(undo.hidden,false);state.restoreCollectionSearchExample();
 assert.equal(controls['#search'].value,q);assert.equal(rendered.at(-1),q);assert.equal(undo.hidden,true);
 assert.equal(controls['#pokeType'].value,'Ice');assert.equal(controls['#pokeSort'].value,'cpHigh');
 state.useCollectionSearchExample('+Pikachu');state.setCollectionQuery('25');assert.equal(undo.hidden,true);
 assert.match(html,/data-search-example="0-1attack&amp;3-4defense&amp;3-4hp"/);
 assert.match(html,/Tap an example|tap an example/);
 assert.match(html,/collectionSearchExampleUndo=null;collectionQuery=result.text/);
});

test('copy current search copies exactly on explicit request, with safe manual selection fallback',async()=>{
 const controls=Object.fromEntries(['#search','#clearCollectionSearch','#collectionSearchExampleUndo','#collectionSearchCopy','#collectionSearchCopyStatus','#collectionExtraFilterHint'].map(id=>[id,{hidden:true,value:'',textContent:'',isConnected:true,focus(){this.focused=true},select(){this.selected=true}}]));
 const root={querySelector:id=>controls[id]};
 const copies=[],clipboard={writeText:async t=>{copies.push(t)}};
 const state=vm.createContext({document:{querySelector:id=>root.querySelector(id),getElementById:id=>root.querySelector('#'+id)},navigator:{clipboard},filterPokemon:()=>{}});
 vm.runInContext(html.slice(html.indexOf('const collectionFilterDefaults='),html.indexOf('function collectionFormLabel(')),state);
 const q=Array.from({length:100},(_,i)=>i+500).join(',')+',471&@1Frost Breath&@Avalanche';
 state.setCollectionQuery(q);assert.deepEqual(copies,[]);
 assert.equal(controls['#collectionSearchCopy'].hidden,false);
 await state.copyCollectionSearch();assert.deepEqual(copies,[q]);assert.equal(controls['#collectionSearchCopyStatus'].textContent,'Search copied.');
 state.setCollectionQuery('25');assert.equal(controls['#collectionSearchCopyStatus'].hidden,true);
 clipboard.writeText=async()=>{throw Error('Permission denied')};controls['#search'].selected=false;
 await state.copyCollectionSearch();assert.equal(controls['#search'].selected,true);assert.match(controls['#collectionSearchCopyStatus'].textContent,/Use Copy/);
 let settle;clipboard.writeText=()=>new Promise(r=>{settle=r});
 const pending=state.copyCollectionSearch();state.setCollectionQuery('94');settle();await pending;
 assert.equal(controls['#collectionSearchCopyStatus'].hidden,true);
 state.setCollectionQuery('');assert.equal(controls['#collectionSearchCopy'].hidden,true);await state.copyCollectionSearch();
 assert.deepEqual(copies,[q]);
});

test('Max move search uses the planner eligibility and known levels without guessing unknown or stale values',()=>{
 const rows=[
  {name:'Blastoise',flags:'Dynamax',maxAttack:2,maxGuard:2,maxSpirit:1},
  {name:'Gengar',flags:'Gigantamax',maxAttack:3,maxGuard:'0',maxSpirit:''},
  {name:'Zacian',form:'Crowned Sword',maxAttack:4,maxGuard:3,maxSpirit:2},
  {name:'Zamazenta',form:'Crowned Shield'},
  {name:'Eternatus',maxAttack:1,maxGuard:1,maxSpirit:0},
  {name:'Pikachu',maxAttack:3,maxGuard:3,maxSpirit:3},
  {name:'Charizard',flags:'Dynamax, Shadow',maxAttack:3,maxGuard:3,maxSpirit:3},
  {name:'Eternatus',form:'Eternamax',maxAttack:3,maxGuard:3,maxSpirit:3},
  {name:'Machamp',flags:'Dynamax',maxAttack:'not recorded',maxGuard:'',maxSpirit:null},
 ];
 const saved=structuredClone(rows),found=q=>rows.filter(p=>ctx.matchesCollectionSearch(p,0,q)).map(p=>p.name);
 assert.deepEqual(found('maxmove2'),['Blastoise']);
 assert.deepEqual(found('maxguard2-'),['Blastoise','Zacian']);
 assert.deepEqual(found('maxspirit1'),['Blastoise']);
 assert.deepEqual(found('maxmove1-'),['Blastoise','Gengar','Zacian','Zamazenta','Eternatus','Machamp']);
 assert.deepEqual(found('maxmove4'),['Zacian']);
 assert.deepEqual(found('maxguard0'),['Gengar']);
 assert.deepEqual(found('maxspirit0'),['Eternatus']);
 assert.deepEqual(found('!maxguard1-'),['Gengar']);
 assert.deepEqual(found('!maxguard2-'),['Gengar','Eternatus']);
 assert.deepEqual(found('!maxspirit1'),['Zacian','Eternatus']);
 assert.deepEqual(found('dynamax&maxguard2-'),['Blastoise']);
 assert.deepEqual(found('maxmove2-4&maxguard2-3'),['Blastoise','Zacian']);
 assert.deepEqual(found('maxguard4-2'),[]);
 assert.deepEqual(found('!maxguard5'),[]);
 assert.deepEqual(rows,saved);
});

test('Dynamax and Gigantamax unlocked-move searches recognise recorded forms and do not invent locked status',()=>{
 const rows=[
  {name:'Blastoise',form:'Dynamax',maxAttack:2,maxGuard:2,maxSpirit:1},
  {name:'Gengar',form:'Gigantamax',maxAttack:3,maxGuard:'0',maxSpirit:''},
  {name:'Charizard',flags:'Gigantamax',maxGuard:1,maxSpirit:0},
  {name:'Machamp',flags:'Dynamax',maxGuard:1,maxSpirit:null},
  {name:'Pikachu',flags:'Dynamax',maxGuard:0,maxSpirit:0},
  {name:'Eternatus',maxAttack:3,maxGuard:3,maxSpirit:3},
  {name:'Zacian',form:'Crowned Sword',maxGuard:3,maxSpirit:3},
  {name:'Oddish',maxAttack:3,maxGuard:3,maxSpirit:3},
  {name:'Snorlax',flags:'Gigantamax, Shadow',maxGuard:3,maxSpirit:3}
 ];
 const saved=structuredClone(rows),found=q=>rows.filter(p=>ctx.matchesCollectionSearch(p,0,q)).map(p=>p.name);
 assert.deepEqual(found('dynamax'),['Blastoise','Machamp','Pikachu']);
 assert.deepEqual(found('gigantamax'),['Gengar','Charizard']);
 assert.deepEqual(found('dynamax3'),['Blastoise']);
 assert.deepEqual(found('dynamax2-'),['Blastoise','Machamp']);
 assert.deepEqual(found('dynamax1'),['Pikachu']);
 assert.deepEqual(found('gigantamax2-'),['Charizard']);
 assert.deepEqual(found('gigantamax1-2'),['Gengar','Charizard']);
 assert.deepEqual(found('gigantamax1'),[]);
 assert.deepEqual(found('!dynamax3'),['Pikachu']);
 assert.deepEqual(found('!gigantamax3'),['Gengar','Charizard']);
 assert.deepEqual(found('dynamax&maxguard2-'),['Blastoise']);
 assert.deepEqual(found('dynamax3-1'),[]);
 assert.deepEqual(found('!dynamax4'),[]);
 assert.deepEqual(rows,saved);
});

test('appraisal star ranges use complete recorded IVs, including exclusions and boundary totals',()=>{
 const fixtures=[
  {name:'Zero',atk:0,def:0,hp:0},{name:'22',atk:10,def:7,hp:5},
  {name:'23',atk:10,def:7,hp:6},{name:'29',atk:15,def:14,hp:0},
  {name:'30',atk:15,def:15,hp:0},{name:'36',atk:15,def:15,hp:6},
  {name:'37',atk:15,def:15,hp:7},{name:'44',atk:'15',def:'15',hp:'14'},
  {name:'45',atk:'15',def:'15',hp:'15',flags:'Shiny'},
  {name:'Unknown',atk:15,def:15},{name:'Malformed 4*',atk:15,def:15,hp:' '},
  {name:'Invalid',atk:16,def:14,hp:15},{name:'Boolean',atk:true,def:15,hp:15},
  {name:'Array',atk:[],def:15,hp:15},{name:'Decimal',atk:1.5,def:15,hp:15}
 ];
 const before=structuredClone(fixtures),find=q=>fixtures.filter(p=>ctx.matchesCollectionSearch(p,25,q)).map(p=>p.name);
 assert.deepEqual(find('0-2*'),['Zero','22','23','29','30','36']);
 assert.deepEqual(find('3-4*'),['37','44','45']);
 assert.deepEqual(find('0-4*'),fixtures.slice(0,9).map(p=>p.name));
 assert.deepEqual(find('!3-4*'),['Zero','22','23','29','30','36']);
 assert.deepEqual(find('!4*'),fixtures.slice(0,8).map(p=>p.name));
 assert.deepEqual(find('!!4*'),['45']);
 assert.deepEqual(find('3-4*&shiny'),['45']);
 assert.deepEqual(find('0*,4*'),['Zero','22','45']);
 for(const q of ['4-0*','0-5*','5*','!4-0*','!5*','-*','!0-5*'])assert.deepEqual(find(q),[],q);
 assert.deepEqual(fixtures,before);
 assert.match(html,/<b>3-4\*<\/b> finds three- or four-star Pokémon; incomplete appraisals are excluded\./);
});

test('open-ended dex bounds, known numeric exclusions and hundo aliases are consistent',()=>{
 const match=(record,dex,q)=>ctx.matchesCollectionSearch(record,dex,q);
 assert.deepEqual(names('151-'),['Glaceon','Unown','Unown','Castform']);
 assert.deepEqual(names('-151'),['Blastoise','Gengar','Lapras','Machamp']);
 assert.deepEqual(names('!cp2300-'),['Machamp']);
 assert.deepEqual(names('!cp-2300'),['Glaceon','Gengar']);
 assert.deepEqual(names('#9-94'),['Blastoise','Gengar','Machamp']);
 assert.deepEqual(names('!94-9'),[]);
 assert.deepEqual(names('!cp-'),[]);
 assert.deepEqual(names('!cp1000000000000'),[]);
 for(const invalid of [null,undefined,'',false,'  ','12.5','0x100',-1,0]){
  assert.equal(match({cp:invalid},null,'cp1-'),false);
  assert.equal(match({cp:invalid},null,'!cp1-'),false);
  assert.equal(match({},invalid,'!151-'),false);
 }
 assert.equal(match({currentHP:'145'},25,'hp140-'),true);
 assert.equal(match({currentHP:'145',maxHP:'150'},25,'!hp-145'),true);
 assert.equal(match({atk:16,def:14,hp:15},25,'hundo'),false);
 assert.equal(match({atk:16,def:14,hp:15},25,'!hundo'),false);
 assert.equal(match({atk:null,def:15,hp:15},25,'!hundo'),false);
 assert.deepEqual(names('hundo'),names('4*'));
 assert.deepEqual(names('!hundo'),names('!4*'));
});
