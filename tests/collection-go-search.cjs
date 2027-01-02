const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ref=require('../pokedex-data.json');
const parties=require('../raid-parties.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({PokemonArtwork:require('../pokemon-artwork.js'),GoPokedex:require('../pokedex.js'),RaidSchedule:require('../raid-schedule.js'),collectionSearchReference:ref,collectionFormLabel:p=>p.form||'',resolvedPokemonTypes:p=>({types:p.types||[]})});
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
 assert.match(html,/collectionSearchNeedsReference\(collectionQuery\)/);
 vm.runInContext(html.slice(html.indexOf('function collectionSearchNeedsReference('),html.indexOf('async function loadCollectionSearchReference(')),ctx);
 assert.equal(ctx.collectionSearchNeedsReference('+Pikachu'),true);
 assert.equal(ctx.collectionSearchNeedsReference('@1ice'),true);
 assert.equal(ctx.collectionSearchNeedsReference('4*&!Alola'),true);
 assert.equal(ctx.collectionSearchNeedsReference('Johto fan'),false);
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
 state.useCollectionSearchExample('count2-');assert.equal(controls['#search'].value,'count2-');
 state.useCollectionSearchExample('fusion');assert.equal(controls['#search'].value,'fusion');
 state.useCollectionSearchExample('alola');assert.equal(controls['#search'].value,'alola');
 state.useCollectionSearchExample('cp2500-');assert.equal(controls['#search'].value,'cp2500-');
 state.restoreCollectionSearchExample();assert.equal(controls['#search'].value,q);
 assert.match(html,/aria-label="More collection searches"/);
 for(const token of ['count2-','fusion','alola','cp2500-'])assert.ok(html.includes('data-search-example="'+token+'"'));
 state.useCollectionSearchExample('+Pikachu');state.setCollectionQuery('25');assert.equal(undo.hidden,true);
 assert.match(html,/data-search-example="0-1attack&amp;3-4defense&amp;3-4hp"/);
 assert.match(html,/Tap an example|tap an example/);
 assert.match(html,/collectionSearchExampleUndo=null;collectionQuery=result.text/);
});

test('copy current search copies exactly on explicit request, with safe manual selection fallback',async()=>{
 const controls=Object.fromEntries(['#search','#clearCollectionSearch','#collectionSearchExampleUndo','#collectionSearchCopy','#collectionSearchCopyStatus','#collectionSearchReviewStatus','#collectionExtraFilterHint'].map(id=>[id,{hidden:true,value:'',textContent:'',isConnected:true,focus(){this.focused=true},select(){this.selected=true}}]));
 const root={querySelector:id=>controls[id]};
 const copies=[],clipboard={writeText:async t=>{copies.push(t)}};
 const state=vm.createContext({document:{querySelector:id=>root.querySelector(id),getElementById:id=>root.querySelector('#'+id)},navigator:{clipboard},filterPokemon:()=>{}});
 vm.runInContext(html.slice(html.indexOf('const collectionFilterDefaults='),html.indexOf('function collectionFormLabel(')),state);
 const q=Array.from({length:100},(_,i)=>i+500).join(',')+',471&@1Frost Breath&@Avalanche';
 state.setCollectionQuery(q);assert.deepEqual(copies,[]);
 assert.equal(controls['#collectionSearchCopy'].hidden,false);
 await state.copyCollectionSearch();assert.deepEqual(copies,[q]);assert.equal(controls['#collectionSearchCopyStatus'].textContent,'Search copied.');
 state.setCollectionQuery('!missingiv&shiny');
 assert.equal(controls['#collectionSearchReviewStatus'].hidden,false);
 await state.copyCollectionSearch();
 assert.equal(copies.at(-1),'!missingiv&shiny');
 assert.match(controls['#collectionSearchCopyStatus'].textContent,/Not compatible with Pokémon GO/);
 state.setCollectionQuery('!missingcp&missinghp');
 assert.equal(controls['#collectionSearchReviewStatus'].hidden,false);
 state.setCollectionQuery('missingivory');
 assert.equal(controls['#collectionSearchReviewStatus'].hidden,true);
 state.setCollectionQuery('25');assert.equal(controls['#collectionSearchCopyStatus'].hidden,true);
 clipboard.writeText=async()=>{throw Error('Permission denied')};controls['#search'].selected=false;
 await state.copyCollectionSearch();assert.equal(controls['#search'].selected,true);assert.match(controls['#collectionSearchCopyStatus'].textContent,/Use Copy/);
 let settle;clipboard.writeText=()=>new Promise(r=>{settle=r});
 const pending=state.copyCollectionSearch();state.setCollectionQuery('94');settle();await pending;
 assert.equal(controls['#collectionSearchCopyStatus'].hidden,true);
 state.setCollectionQuery('');assert.equal(controls['#collectionSearchCopy'].hidden,true);await state.copyCollectionSearch();
 assert.deepEqual(copies,[q,'!missingiv&shiny']);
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

test('region searches use recorded exact forms and exclude unknowns under negation',()=>{
 const match=(p,q)=>ctx.matchesCollectionSearch(p,p.dexNumber,q);
 const standard={name:'Rattata',dexNumber:19},regional={name:'Alolan Rattata',dexNumber:19};
 assert.equal(match(standard,'kanto'),true);assert.equal(match(standard,'alola'),false);
 assert.equal(match(regional,'alola'),true);assert.equal(match(regional,'kanto'),false);
 assert.equal(match({name:'Meowth',form:'Galarian',dexNumber:52},'galar'),true);
 assert.equal(match({name:'Typhlosion',form:'Hisuian',dexNumber:157},'hisui'),true);
 assert.equal(match({name:'Typhlosion',form:'Hisuian',dexNumber:157},'johto'),false);
 assert.equal(match({name:'Wyrdeer',dexNumber:899},'hisui'),true);
 assert.equal(match({name:'Zacian',dexNumber:888,form:'Crowned Sword'},'galar'),true);
 assert.equal(match({name:'Sprigatito',dexNumber:906},'paldea'),true);
 assert.equal(match({name:'Tauros',form:'Paldean Combat Breed',dexNumber:128},'paldea'),true);
 assert.equal(match({name:'Wooper',form:'Paldean',dexNumber:194},'johto'),false);
 assert.equal(match({name:'Dynamax Sneasel',form:'Hisuian',dexNumber:215},'!hisui'),false);
 assert.equal(match({name:'Basculin',form:'White Striped',dexNumber:550},'hisui'),true);
 // Darmanitan's reference default is Galarian, not a safe ordinary inference.
 assert.equal(match({name:'Darmanitan',dexNumber:555},'!galar'),false);
 assert.equal(match({name:'Darmanitan',form:'Standard',dexNumber:555},'!unova'),false);
 assert.equal(match({name:'Darmanitan',form:'Galarian Standard',dexNumber:555},'galar'),true);
 assert.equal(match({name:'Darmanitan',form:'Galarian Standard',dexNumber:555},'unova'),false);
 assert.equal(match({name:'Darmanitan',form:'Galarian Zen',dexNumber:555},'galar'),true);
 assert.equal(match({name:'Darmanitan',form:'Zen',dexNumber:555},'unova'),true);
 assert.equal(match({name:'Dynamax Darmanitan',dexNumber:555},'galar'),true);
 assert.equal(match({name:'Paldean Tauros',dexNumber:128},'paldea'),true);
 assert.equal(match({name:'Paldean Aqua Breed Tauros',dexNumber:128},'paldea'),true);
 assert.equal(match({name:'Paldean Tauros (Blaze Breed)',dexNumber:128},'paldea'),true);
 assert.equal(match({name:'Paldean Tauros',form:'Combat Breed',dexNumber:128},'paldea'),true);
 assert.equal(match({name:'Paldean Tauros (Aqua Breed)',form:'Blaze Breed',dexNumber:128},'!paldea'),false);
 assert.equal(match({name:'Paldean Tauros',form:'Normal',dexNumber:128},'!kanto'),false);
 assert.equal(match({name:'Paldean Tauros',dexNumber:19},'!kanto'),false);
 assert.equal(match({name:'Galarian Darmanitan',dexNumber:555},'galar'),true);
 assert.equal(match({name:'Galarian Darmanitan (Zen)',dexNumber:555},'galar'),true);
 assert.equal(match({name:'Galarian Standard Darmanitan',form:'Galarian Zen',dexNumber:555},'!unova'),false);
 assert.equal(match({name:'Meltan',dexNumber:808},'alola'),false);
 assert.equal(match({name:'Meltan',dexNumber:808},'!alola'),false);
 assert.equal(match({name:'Unknown',dexNumber:19},'!alola'),false);
 assert.equal(match({name:'Alolan Rattata',dexNumber:19,form:'Standard'},'alola'),false);
 assert.equal(match({name:'Rattata',form:'unrecorded-form',dexNumber:19},'!alola'),false);
 assert.equal(match({...regional,flags:'Shiny'},'alola&shiny'),true);
});

test('browser origin classification covers every bundled regional form and complete regional name alias',()=>{
 const browser=vm.createContext({URL,document:{currentScript:{src:'https://fixture.invalid/pokedex.js'}}});
 for(const file of ['raid-movesets.js','pokedex.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),browser);
 const regions=['kanto','johto','hoenn','sinnoh','unova','kalos','alola','galar','hisui','paldea'];
 const before=JSON.stringify(ref);let tested=0;
 for(const species of ref.species)for(const form of species.forms)if(form.c==='Regional'){
  const expected=regions.find(region=>form.id.includes(region));assert.ok(expected,form.id);
  for(const record of [{name:species.name,dexNumber:species.n,form:form.l},{name:form.l+' '+species.name,dexNumber:species.n}]){
   const original=JSON.stringify(record);
   assert.deepEqual(regions.filter(region=>browser.GoPokedex.inRegion(ref,record,region)===true),[expected],JSON.stringify(record));
   assert.equal(JSON.stringify(record),original);
  }
  tested++;
 }
 assert.ok(tested>=59);assert.equal(JSON.stringify(ref),before);
});

test('fusion searches find only reviewed base and fused forms, not donors or unreleased transformations',()=>{
 const rows=[
  {name:'Kyurem',dexNumber:646},{name:'Black Kyurem',dexNumber:646,flags:'Shiny'},{name:'Kyurem',form:'White',dexNumber:646},
  {name:'Necrozma',dexNumber:800},{name:'Dawn Wings Necrozma',dexNumber:800},{name:'Necrozma',form:'Dusk Mane',dexNumber:800},
  {name:'Black Kyurem',form:'Fused',dexNumber:646},{name:'Kyurem (White)',form:'Fusion',dexNumber:646},
  {name:'Kyurem',form:'Fused · Black',dexNumber:646},{name:'Dawn Wings Necrozma',form:'Fused',dexNumber:800},
  {name:'Necrozma',form:'Fusion',dexNumber:800},
 ];
 for(const row of rows){assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'fusion'),true,JSON.stringify(row));assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'!fusion'),false)}
 assert.equal(ctx.matchesCollectionSearch(rows[1],646,'fusion&shiny&unova'),true);
 for(const [name,dexNumber] of [['Solgaleo',791],['Lunala',792],['Reshiram',643],['Zekrom',644],['Meltan',808],['Zacian',888],['Pikachu',25]]){
  const row={name,dexNumber};assert.equal(ctx.matchesCollectionSearch(row,dexNumber,'fusion'),false);assert.equal(ctx.matchesCollectionSearch(row,dexNumber,'!fusion'),true,JSON.stringify(row))
 }
 const uncertain=[{name:'Calyrex',dexNumber:898},{name:'Kyurem',form:'Unknown',dexNumber:646},{name:'Black Kyurem',form:'White',dexNumber:646},{name:'Necrozma',form:'Ultra',dexNumber:800},{name:'Black Kyurem',dexNumber:25},{name:'Unknown nickname',dexNumber:646},{name:'Black Kyurem',form:'Fused · White',dexNumber:646},{name:'Kyurem',form:'Fused · Dusk Mane',dexNumber:646},{name:'Pikachu',form:'Fused',dexNumber:25}];
 for(const row of uncertain)for(const term of ['fusion','!fusion'])assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,term),false,JSON.stringify(row)+' '+term);
 const browser=vm.createContext({URL,document:{currentScript:{src:'https://fixture.invalid/pokedex.js'}}});
 for(const file of ['raid-movesets.js','pokedex.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),browser);
 for(const row of rows){const original=JSON.stringify(row);assert.equal(browser.GoPokedex.fusionStatus(ref,row),true);assert.equal(browser.GoPokedex.inRegion(ref,row,row.dexNumber===646?'unova':'alola'),true);assert.equal(JSON.stringify(row),original);}
 for(const row of uncertain)assert.equal(browser.GoPokedex.fusionStatus(ref,row),null);
});

test('species count searches group recorded Dex IDs across the entire collection, before filter clauses',()=>{
 const rows=[
  {name:'Rattata',dex:19,id:'a'},{name:'Alolan Rattata',dex:19,id:'b',flags:'Shiny'},
  {name:'Kyurem',dex:646,id:'c'},{name:'Black Kyurem',dex:646,id:'d',flags:'Shiny'},{name:'White Kyurem',dex:646,id:'e'},
  {name:'Pikachu',dex:25,id:'f'},{name:'Unknown',id:'g'},{name:'Invalid',dex:-25,id:'h'},
 ];
 const before=JSON.stringify(rows);
 const counts=ctx.collectionSpeciesCounts(rows,row=>row.dex);
 const search=q=>rows.filter(row=>ctx.matchesCollectionSearch(row,row.dex,q,null,counts)).map(row=>row.id);
 assert.deepEqual(search('count2-'),['a','b','c','d','e']);
 assert.deepEqual(search('count3'),['c','d','e']);
 assert.deepEqual(search('count1'),['f']);
 assert.deepEqual(search('count2-3'),['a','b','c','d','e']);
 assert.deepEqual(search('count-2'),['a','b','f']);
 assert.deepEqual(search('!count2-'),['f']);
 assert.deepEqual(search('count2-&shiny'),['b','d'],'other clauses do not recount the filtered subset');
 assert.deepEqual(search('count3&fusion'),['c','d','e']);
 assert.deepEqual(search('count2,25'),['a','b','f']);
 for(const q of ['count','!count','count-','!count3-2','!count1--2','count0'])assert.deepEqual(search(q),[],q);
 assert.equal(ctx.matchesCollectionSearch(rows[0],19,'!count2',null,null),false);
 const parsed=ctx.parseCollectionSearch('count2-&shiny');parsed.counts=counts;
 assert.deepEqual(rows.filter(row=>ctx.matchesCollectionSearch(row,row.dex,'count2-&shiny',parsed)).map(row=>row.id),['b','d']);
 assert.equal(JSON.stringify(rows),before);
});

test('costume search uses exact recorded flags or reviewed costume-form categories, not nickname text',()=>{
 const yes=[{name:'Pikachu',form:'Rock Star',dexNumber:25},{name:'Pop Star Pikachu',dexNumber:25},{name:'Pikachu (Holiday 2016)',dexNumber:25,flags:'Shiny'},{name:'Eevee',form:'Holiday 2022',dexNumber:133},{name:'Pikachu',form:'Costume',dexNumber:25},{name:'Eevee',form:'Costume',flags:'Costume;Shiny',dexNumber:133},{name:'Pikachu',form:'Uncatalogued festive outfit',flags:'Costume',dexNumber:25}];
 for(const row of yes){assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'costume'),true,JSON.stringify(row));assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'!costume'),false);}
 assert.equal(ctx.matchesCollectionSearch(yes[2],25,'costume&shiny'),true);
 const no=[{name:'Pikachu',nickname:'Costume fan',dexNumber:25},{name:'Pikachu',flags:'Not Costume',dexNumber:25},{name:'Charizard',form:'Mega X',dexNumber:6},{name:'Kyurem',form:'Black',dexNumber:646},{name:'Black Kyurem',form:'Fused',dexNumber:646},{name:'Pikachu',form:'Shiny',dexNumber:25}];
 for(const row of no){assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'costume'),false);assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,'!costume'),true,JSON.stringify(row));}
 const uncertain=[{name:'Pikachu',form:'Unknown outfit',dexNumber:25},{name:'Pop Star Pikachu',form:'Rock Star',dexNumber:25},{name:'Pikachu (Rock Star)',form:'Pop Star',dexNumber:25},{name:'Pikachu (Rock Star)',form:'Normal',dexNumber:25},{name:'Pikachu',dexNumber:94,form:'Costume'},{name:'Charizard',form:'Mega X',flags:'Costume',dexNumber:6},{name:'Unknown costume',dexNumber:25}];
 for(const row of uncertain)for(const q of ['costume','!costume'])assert.equal(ctx.matchesCollectionSearch(row,row.dexNumber,q),false,JSON.stringify(row)+' '+q);
});

test('browser costume search recognises all 286 bundled costume categories by exact stored code, label and full alias',()=>{
 const browser=vm.createContext({URL,document:{currentScript:{src:'https://fixture.invalid/pokedex.js'}}});
 for(const file of ['raid-movesets.js','pokedex.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),browser);
 const before=JSON.stringify(ref);let tested=0;
 for(const species of ref.species)for(const form of species.forms)if(form.c==='Costume'){
  for(const row of [{name:species.name,dexNumber:species.n,form:form.id},{name:species.name,dexNumber:species.n,form:form.l},{name:form.l+' '+species.name,dexNumber:species.n}]){
   const snapshot=JSON.stringify(row);
   assert.equal(browser.GoPokedex.costumeStatus(ref,row),true,snapshot);
   const wrong={...row,dexNumber:species.n===25?1:25};
   assert.equal(browser.GoPokedex.costumeStatus(ref,wrong),null,JSON.stringify(wrong));
   assert.equal(JSON.stringify(row),snapshot);
  }
  tested++;
 }
 assert.ok(tested>=286);assert.equal(JSON.stringify(ref),before);
});

test('malformed or contradictory imported Dex IDs never inflate duplicate counts or match exclusions',()=>{
 const rows=[
  {id:'one',name:'Pikachu',dexNumber:'25',dex:25},{id:'two',name:'Pikachu',pokedexNumber:25,dex:25},
  {id:'hex',name:'Pikachu',dexNumber:'0x19',dex:25},{id:'exp',name:'Pikachu',dexNumber:'2.5e1',dex:25},
  {id:'both',name:'Pikachu',dexNumber:25,pokedexNumber:94,dex:25},{id:'wrong',name:'Gengar',dexNumber:25,dex:25},
  {id:'bool',name:'Bulbasaur',dexNumber:true,dex:1},{id:'blank',name:'Pikachu',dexNumber:' ',dex:25},
  {id:'unknown',name:'Unresolved nickname',dexNumber:25,dex:25},{id:'inferred',name:'Pikachu',dexNumber:'',dex:25}
 ];
 const original=JSON.stringify(rows),counts=ctx.collectionSpeciesCounts(rows,row=>row.dex);
 const search=q=>rows.filter(row=>ctx.matchesCollectionSearch(row,row.dex,q,null,counts)).map(row=>row.id);
 assert.deepEqual(search('25'),['one','two','unknown','inferred']);
 assert.deepEqual(search('count4'),['one','two','unknown','inferred']);
 assert.deepEqual(search('!count3'),['one','two','unknown','inferred']);
 assert.deepEqual(search('!25'),[]);
 assert.deepEqual(search('!count4'),[]);
 assert.equal(JSON.stringify(rows),original);
});

test('long numeric alternatives validate each row identity once, with no extra lookup for text or move-only searches',()=>{
 let lookups=0;
 const state=vm.createContext({PokemonArtwork:{dexNumber(){lookups++;return 25}},resolvedPokemonTypes:p=>({types:p.types||[]}),collectionFormLabel:()=>''});
 vm.runInContext(html.slice(html.indexOf('function matchesCollectionSearch('),html.indexOf('function filterPokemon(')),state);
 const row={name:'Pikachu',dexNumber:25,fast:'Thunder Shock'};
 assert.equal(state.matchesCollectionSearch(row,25,'Pikachu&@Thunder Shock'),true);assert.equal(lookups,0);
 const q=Array.from({length:60},(_,i)=>500+i).join(',')+',25&!26&!27';
 assert.equal(state.matchesCollectionSearch(row,25,q),true);assert.equal(lookups,1);
});

test('GO species-class searches use verified national Dex identity, not manual flags or raid tier',()=>{
 const rows=[
  {name:'Mewtwo',dexNumber:150},{name:'Crowned Sword Zacian',dexNumber:888},{name:'Black Kyurem',dexNumber:646},
  {name:'Type: Null',dexNumber:772},{name:'Cosmog',dexNumber:789},{name:'Mew',dexNumber:151},
  {name:'Meltan',dexNumber:808},{name:'Guzzlord',dexNumber:799},{name:'Nihilego',dexNumber:793,flags:'Legendary;Shiny'},
  {name:'Pikachu',dexNumber:25,flags:'Legendary'},{name:'Gengar',dexNumber:150},{name:'Basculegion',dexNumber:902},
  {name:'Unknown',dexNumber:1026},
 ];
 const before=JSON.stringify(rows),names=q=>rows.filter(row=>ctx.matchesCollectionSearch(row,row.dexNumber,q)).map(row=>row.name);
 assert.deepEqual(names('legendary'),['Mewtwo','Crowned Sword Zacian','Black Kyurem','Type: Null','Cosmog']);
 assert.deepEqual(names('mythical'),['Mew','Meltan']);
 assert.deepEqual(names('ultra beasts'),['Guzzlord','Nihilego']);
 assert.deepEqual(names('ultrabeast&shiny'),['Nihilego']);
 assert.deepEqual(names('!legendary&!mythical&!ultrabeast'),['Pikachu']);
 assert.deepEqual(names('!ultrabeast&legendary'),['Mewtwo','Crowned Sword Zacian','Black Kyurem','Type: Null','Cosmog']);
 assert.deepEqual(names('!legendary'),['Mew','Meltan','Guzzlord','Nihilego','Pikachu']);
 for(const [flag,query] of [['Legendary','legendary'],['Mythical','mythical'],['Ultra Beast','ultrabeast']]){
  assert.deepEqual(rows.filter(row=>ctx.matchCollectionStatus(row,flag)).map(row=>row.name),names(query));
 }
 assert.match(html,/<option>Legendary<\/option><option>Mythical<\/option><option>Ultra Beast<\/option>/);
 assert.equal(JSON.stringify(rows),before);
});

test('reference loading status survives collection remounts, clears unrelated searches and retries a failed load',async()=>{
 let current={hidden:true,textContent:''},calls=0,resolve,reject,rendered=[];
 const fresh=()=>current={hidden:true,textContent:''};
 const loader=()=>{calls++;return new Promise((yes,no)=>{resolve=yes;reject=no})};
 const env=vm.createContext({document:{getElementById:()=>current},GoPokedex:{load:loader},collectionQuery:'alola',collectionSearchReference:null,collectionSearchReferencePending:null,tab:'Pokémon',pokemonSection:'collection',filterPokemon:q=>rendered.push(q)});
 vm.runInContext(html.slice(html.indexOf('function collectionSearchNeedsReference('),html.indexOf('function clearCollectionSearch(')),env);
 const first=env.loadCollectionSearchReference();
 assert.match(current.textContent,/Loading/);assert.equal(calls,1);
 const old=current;fresh();await env.loadCollectionSearchReference();
 assert.equal(calls,1);assert.match(current.textContent,/Loading/);
 reject(Error('offline'));await first;
 assert.match(current.textContent,/unavailable/);assert.match(old.textContent,/Loading/);
 env.collectionQuery='Pikachu';await env.loadCollectionSearchReference();
 assert.equal(current.hidden,true);assert.equal(current.textContent,'');
 env.collectionQuery='@ice';const retry=env.loadCollectionSearchReference();
 assert.equal(calls,2);assert.match(current.textContent,/Loading/);
 env.collectionQuery='Bulbasaur';await env.loadCollectionSearchReference();
 assert.equal(current.hidden,true);
 env.collectionQuery='fusion';fresh();await env.loadCollectionSearchReference();
 assert.match(current.textContent,/Loading/);assert.equal(calls,2);
 resolve(ref);await retry;
 assert.equal(current.hidden,true);assert.deepEqual(rendered,['fusion']);
 env.collectionQuery='alola';await env.loadCollectionSearchReference();assert.equal(calls,2);assert.equal(current.hidden,true);
});

test('excluded special attacks require confirmed ordinary recorded moves, not missing or conflicting reference evidence',()=>{
 const mewtwo={name:'Mewtwo',dexNumber:150,fast:'Psycho Cut',charged:'Ice Beam'};
 const match=(p,q)=>ctx.matchesCollectionSearch(p,150,q);
 assert.equal(match(mewtwo,'!@special'),true);
 assert.equal(match(mewtwo,'!@1special&!@2special'),true);
 // An optional unrecorded second move cannot match an explicit @3 negation.
 assert.equal(match(mewtwo,'!@3special'),false);
 assert.equal(match({...mewtwo,charged2:'Shadow Ball'},'!@special'),false);
 assert.equal(match({...mewtwo,charged2:'Shadow Ball'},'@special'),true);
 assert.equal(match({...mewtwo,charged:undefined},'!@special'),false);
 assert.equal(match({...mewtwo,charged:'Unrecorded attack'},'!@2special'),false);
 assert.equal(match({...mewtwo,charged:'Unrecorded attack'},'!@2spe-cial'),false);
 assert.equal(match(mewtwo,'!@2spe-cial'),true);
 assert.equal(match({...mewtwo,charged:'Unrecorded attack'},'!@special'),false);
 assert.equal(match({...mewtwo,charged2:'Unrecorded attack'},'!@special'),false);
 assert.equal(match({...mewtwo,form:'Unrecognised'},'!@special'),false);
 assert.equal(match({...mewtwo,name:'Unknown specimen'},'!@special'),false);
 assert.equal(match({...mewtwo,dexNumber:9999},'!@special'),false);
 assert.equal(match({...mewtwo,pokedexNumber:25},'!@special'),false);
 assert.equal(match({...mewtwo,dexNumber:'0x96',charged:'Shadow Ball'},'@special'),false);
 assert.equal(match({...mewtwo,flags:'Shadow;Purified'},'!@special'),false);
 assert.equal(match({...mewtwo,fast:undefined,charged:'Shadow Ball'},'@special'),true);
 const prior=ctx.collectionSearchReference;
 ctx.collectionSearchReference=null;
 try{
  assert.equal(match(mewtwo,'!@special'),false);
  assert.equal(match(mewtwo,'@special'),false);
 }finally{ctx.collectionSearchReference=prior}
 assert.equal(ctx.GoPokedex.specialAttackStatus(ref,mewtwo),false);
 assert.equal(ctx.GoPokedex.specialAttackStatus(ref,{...mewtwo,charged:null}),null);
});

test('excluded named and typed attacks never turn missing or unknown slots into a match',()=>{
 const ordinary={name:'Mewtwo',dexNumber:150,fast:'Psycho Cut',charged:'Ice Beam'};
 const match=(row,q)=>ctx.matchesCollectionSearch(row,150,q);
 assert.equal(match(ordinary,'!@ghost'),true);
 assert.equal(match(ordinary,'!@ice'),false);
 assert.equal(match(ordinary,'!@2Shadow Ball'),true);
 assert.equal(match(ordinary,'!@3Shadow Ball'),false);
 assert.equal(match(ordinary,'!@3ghost'),false);
 assert.equal(match({...ordinary,charged2:'Shadow Ball'},'!@ghost'),false);
 assert.equal(match({...ordinary,charged2:'Shadow Ball'},'@3ghost'),true);
 assert.equal(match({...ordinary,fast:''},'!@ghost'),false);
 assert.equal(match({...ordinary,charged:''},'!@Shadow Ball'),false);
 assert.equal(match({...ordinary,charged:'Unrecorded move'},'!@2ghost'),false);
 assert.equal(match({...ordinary,charged:'Unrecorded move',chargedType:'unknown'},'!@2ghost'),false);
 assert.equal(match({...ordinary,fast:'Hidden Power',fastType:''},'!@1ice'),false);
 assert.equal(match({...ordinary,fast:'Hidden Power',fastType:'Dark'},'!@1ice'),true);
 assert.equal(match({...ordinary,charged2:'Weather Ball'},'!@water'),false);
 assert.equal(match({...ordinary,charged2:'Weather Ball',charged2Type:'Water'},'@3water'),true);
 assert.equal(match({...ordinary,charged2:'Weather Ball',charged2Type:'Water'},'!@ghost'),true);
 assert.equal(match({...ordinary,fast:null},'@2Ice Beam'),true);
 assert.equal(match({...ordinary,fast:null},'!!@2Ice Beam'),true);
 assert.equal(match(ordinary,'!@1'),false);
 assert.equal(match(ordinary,'!@'),false);
 const before=ctx.collectionSearchReference;
 ctx.collectionSearchReference=null;
 try{
  assert.equal(match(ordinary,'!@ghost'),false);
  assert.equal(match(ordinary,'!@2Shadow Ball'),true,'recorded names need no reference');
  assert.equal(match(ordinary,'@2Ice Beam'),true);
 }finally{ctx.collectionSearchReference=before}
});

test('compiled long positive Dex alternatives preserve mixed query semantics and conservative identity validation',()=>{
 const samples=[
  {name:'Glaceon',dexNumber:471,fast:'Frost Breath',charged:'Avalanche'},
  {name:'Blastoise',dexNumber:9,fast:'Bubble',charged:'Hydro Cannon'},
  {name:'Gengar',dexNumber:94,fast:'Shadow Claw',charged:'Shadow Ball'},
  {name:'Glaceon',dexNumber:471,pokedexNumber:94,fast:'Frost Breath',charged:'Avalanche'},
  {name:'Glaceon',dexNumber:'0x1d7',fast:'Frost Breath',charged:'Avalanche'},
  {name:'Lapras',dexNumber:131,fast:'Frost Breath',charged:'Ice Beam'}
 ];
 const query='471,#009,94,150&@1Frost Breath,@1Bubble&@Avalanche,@Hydro Cannon';
 const parsed=ctx.parseCollectionSearch(query);
 assert.equal(parsed[0].exactDexIds.size,4);
 assert.equal(parsed[1].exactDexIds,undefined);
 const matches=samples.filter(p=>ctx.matchesCollectionSearch(p,Number(p.dexNumber),query,parsed));
 assert.deepEqual(matches,samples.slice(0,2));
 for(const mixed of ['471,9,94,!150','471,9,94,150-','471,9,94,Lapras','471,9,94,cp2500-'])
  assert.equal(ctx.parseCollectionSearch(mixed)[0].exactDexIds,undefined,mixed);
 const spaced='# 0471;9:94,150';
 assert.equal(ctx.parseCollectionSearch(spaced)[0].exactDexIds.size,4);
 assert.deepEqual(samples.filter(p=>ctx.matchesCollectionSearch(p,Number(p.dexNumber),spaced,ctx.parseCollectionSearch(spaced))),samples.slice(0,3));
});

test('family searches require consistent recorded species identity for positive and negative clauses',()=>{
 const rows=[
  {id:'correct',name:'Pikachu',dexNumber:'25',dex:25},
  {id:'alolan',name:'Raichu',form:'Alolan',dexNumber:26,dex:26},
  {id:'other',name:'Gengar',dexNumber:94,dex:94},
  {id:'wrong-name',name:'Gengar',dexNumber:25,dex:25},
  {id:'wrong-number',name:'Pikachu',dexNumber:94,dex:94},
  {id:'conflicting',name:'Pikachu',dexNumber:25,pokedexNumber:94,dex:25},
  {id:'hex',name:'Pikachu',dexNumber:'0x19',dex:25},
  {id:'bad-type',name:'Pikachu',dexNumber:true,dex:25},
  {id:'unknown',name:'Unknown',dexNumber:9999,dex:9999},
  {id:'no-dex',name:'Unknown',dex:null},
  {id:'name-inferred',name:'Pichu',dexNumber:'',dex:172},
  {id:'nickname',name:'Trainer nickname',dexNumber:25,dex:25}
 ];
 const original=JSON.stringify(rows);
 const find=q=>rows.filter(p=>ctx.matchesCollectionSearch(p,p.dex,q)).map(p=>p.id);
 for(const q of ['+Pikachu','+25','!!+Pikachu'])assert.deepEqual(find(q),['correct','alolan','name-inferred','nickname'],q);
 for(const q of ['!+Pikachu','!+25','!!!+Pikachu'])assert.deepEqual(find(q),['other'],q);
 assert.deepEqual(find('+Pikachu&25'),['correct','nickname']);
 assert.deepEqual(find('+Not a species'),[]);
 assert.deepEqual(find('!+Not a species'),[]);
 assert.equal(JSON.stringify(rows),original);
});

test('collection IV totals and tiles use only valid appraisal integers, consistent with 4* search',()=>{
 vm.runInContext(html.split('\n').find(x=>x.startsWith('function pokeTileIVLabel(')),ctx);
 for(const iv of [undefined,null,'',' ',true,false,'0x0f','1.5e1','15.0',[],[15],16,-1,1.5,Infinity,NaN]){
  const row={name:'Pikachu',atk:15,def:15,hp:iv};
  assert.equal(ctx.pokeIVTotal(row),null,String(iv));
  assert.equal(ctx.pokeTileIVLabel(row),'',String(iv));
  assert.equal(ctx.matchesCollectionSearch(row,25,'4*'),false,String(iv));
 }
 for(const [value,total,percent] of [[15,45,100],['15',45,100],[' 15 ',45,100],[14,44,98],[0,30,67],['0',30,67]]){
  const row={name:'Pikachu',atk:15,def:15,hp:value};
  assert.equal(ctx.pokeIVTotal(row),total);
  assert.match(ctx.pokeTileIVLabel(row),new RegExp('>'+percent+'% IV<'));
  assert.equal(ctx.matchesCollectionSearch(row,25,'4*'),total===45);
 }
 assert.equal(ctx.pokeIVTotal({atk:'0',def:0,hp:0}),0);
});

test('explicit unknown attack placeholder text cannot prove a named or typed exclusion',()=>{
 const normal={name:'Mewtwo',dexNumber:150,fast:'Psycho Cut',charged:'Ice Beam'};
 const unknowns=['Unknown','UNKNOWN MOVE','Not recorded','Unrecorded move','N/A','None','Not detected','Missing','Unidentified','Unknown attack','?','—','0','Unknown charged attack'];
 for(const charged of unknowns){
  const p={...normal,charged,chargedType:'Ice'};
  for(const q of ['!@2Shadow Ball','!@2fire','!@Shadow Ball','!@fire','@2ice'])assert.equal(ctx.matchesCollectionSearch(p,150,q),false,charged+' '+q);
  assert.equal(ctx.matchesCollectionSearch(p,150,'@1Psycho Cut'),true);
  assert.equal(ctx.matchesCollectionSearch({...normal,charged2:charged},150,'!@Shadow Ball'),false,charged);
  assert.equal(ctx.matchesCollectionSearch({...normal,charged2:charged},150,'@2Ice Beam'),true);
 }
 assert.equal(ctx.matchesCollectionSearch({...normal,charged:'Unknown'},150,'@Unknown'),false);
 assert.equal(ctx.matchesCollectionSearch(normal,150,'!@2Shadow Ball'),true);
 assert.equal(ctx.matchesCollectionSearch(normal,150,'@2Ice Beam'),true);
 const future={...normal,charged:'Hypothetical Future Attack'};
 assert.equal(ctx.matchesCollectionSearch(future,150,'@2Hypothetical Future Attack'),true,'new recorded names still searchable offline');
});

test('typed attack fallback indexes a reference once, invalidates replacement reference and preserves duplicate ambiguity',()=>{
 const previous=ctx.collectionSearchReference;
 const originalEntries=Object.entries;
 let enumerations=0;
 const tracked=new Proxy({
  'fast:Frost Breath':{t:'Ice'},
  'charged:Shadow Ball':{t:'Ghost'},
  'charged:Shadow-Ball':{t:'Ghost'},
  'charged:Weather Ball':{t:'Normal',ambiguous:true},
  'charged:Ice Beam':{t:'Ice'}
 },{ownKeys(target){enumerations++;return Reflect.ownKeys(target)}});
 ctx.collectionSearchReference={moves:tracked};
 try{
  for(let i=0;i<60;i++){
   assert.equal(ctx.collectionSearchMoveType({fast:'Frost Breath'},'fast'),'ice');
   assert.equal(ctx.collectionSearchMoveType({charged:'Ice Beam'},'charged'),'ice');
   assert.equal(ctx.collectionSearchMoveType({charged:'Shadow Ball'},'charged'),'');
   assert.equal(ctx.collectionSearchMoveType({charged:'Weather Ball'},'charged'),'');
   assert.equal(ctx.collectionSearchMoveType({fast:'Hidden Power'},'fast'),'');
   assert.equal(ctx.collectionSearchMoveType({charged2:'Ice Beam'},'charged2'),'ice');
   assert.equal(ctx.collectionSearchMoveType({charged:'New move'},'charged'),'');
  }
  assert.equal(enumerations,1,'reference fallback must not enumerate all moves per row');
  ctx.collectionSearchReference={moves:{'charged:Ice Beam':{t:'Water'}}};
  assert.equal(ctx.collectionSearchMoveType({charged:'Ice Beam'},'charged'),'water');
  ctx.collectionSearchReference=null;
  assert.equal(ctx.collectionSearchMoveType({charged:'Ice Beam'},'charged'),'');
  ctx.collectionSearchReference={moves:tracked};
  assert.equal(ctx.collectionSearchMoveType({charged:'Ice Beam'},'charged'),'ice');
  assert.equal(enumerations,1);
 }finally{ctx.collectionSearchReference=previous}
});

test('shundo search, exclusions and status filter use recorded appraisal evidence',()=>{
 const perfect={name:'Pikachu',dex:25,flags:'Shiny',atk:15,def:'15',hp:'015'};
 const rows=[perfect,{...perfect,hp:14},{...perfect,hp:undefined},{...perfect,hp:'unknown'}, {...perfect,hp:16},{...perfect,hp:undefined,def:14},{...perfect,flags:'Not shiny',hp:undefined},{...perfect,flags:'Shadow',hp:15}];
 const expected=[true,false,null,null,null,false,false,false],before=structuredClone(rows);
 rows.forEach((row,i)=>{
  assert.equal(ctx.collectionShundoStatus(row),expected[i]);
  assert.equal(ctx.matchCollectionStatus(row,'Shundo'),expected[i]===true);
  assert.equal(ctx.matchesCollectionSearch(row,row.dex,'shundo'),expected[i]===true);
  assert.equal(ctx.matchesCollectionSearch(row,row.dex,'!shundo'),expected[i]===false);
  assert.equal(ctx.matchesCollectionSearch(row,row.dex,'!!shundo'),expected[i]===true);
  assert.equal(ctx.matchesCollectionSearch(row,row.dex,'25&shundo'),expected[i]===true);
 });
 assert.deepEqual(rows,before);
});

test('collection review searches find incomplete recorded IVs and primary moves without changing records',()=>{
 const rows=[
  {name:'Mewtwo',dex:150,atk:0,def:0,hp:0,fast:'Psycho Cut',charged:'Ice Beam'},
  {name:'Glaceon',dex:471,atk:'15',def:'15',hp:'',fast:'Frost Breath',charged:'Unknown Charged Move'},
  {name:'Blastoise',dex:9,atk:15,def:15,hp:15,fast:'',charged:'Hydro Cannon'},
  {name:'Gengar',dex:94,atk:15,def:16,hp:15,fast:'Shadow Claw',charged:'Shadow Ball',charged2:''},
  {name:'Machamp',dex:68,atk:15,def:15,hp:15,fast:'not detected',charged:'Dynamic Punch',fastType:'Fighting'},
  {name:'Lapras',dex:131,atk:15,def:15,hp:15,fast:'Ice Shard',charged:'Surf',charged2:'Unknown'},
  {name:'Unown',dex:201,atk:true,def:15,hp:15,fast:'Hidden Power',charged:'Struggle'}
 ];
 const saved=structuredClone(rows);
 const found=q=>rows.filter(p=>ctx.matchesCollectionSearch(p,p.dex,q)).map(p=>p.name);
 assert.deepEqual(found('missingiv'),['Glaceon','Gengar','Unown']);
 assert.deepEqual(found('missingmoves'),['Glaceon','Blastoise','Machamp']);
 assert.deepEqual(found('missingiv&missingmoves'),['Glaceon']);
 assert.deepEqual(found('!missingiv&!missingmoves'),['Mewtwo','Lapras']);
 assert.deepEqual(found('missingmoves&4*'),['Blastoise','Machamp']);
 assert.deepEqual(found('!missingmoves&201'),['Unown']);
 assert.deepEqual(found('missingiv,missingmoves'),['Glaceon','Blastoise','Gengar','Machamp','Unown']);
 assert.deepEqual(rows,saved);
 assert.match(html,/aria-label="Collection review searches"/);
 assert.match(html,/data-search-example="missingiv"/);
 assert.match(html,/data-search-example="missingmoves"/);
});

test('recorded CP and displayed HP review filters reject malformed values and distinguish HP IV',()=>{
 const valid=[1,2000,'  15  ','001'],invalid=[undefined,null,'','   ',0,'0',-1,'-1',1.5,'1.5',true,false,'0xff','1e2',[],[100],{},Number.MAX_SAFE_INTEGER+1,'9007199254740992'];
 for(const value of valid){
  const row={name:'Pikachu',cp:value,currentHP:value,hp:0,atk:0,def:0};
  assert.equal(ctx.matchesCollectionSearch(row,25,'missingcp'),false);
  assert.equal(ctx.matchesCollectionSearch(row,25,'missinghp'),false);
  assert.equal(ctx.matchesCollectionSearch(row,25,'!missingcp&!missinghp'),true);
 }
 for(const value of invalid){
  const row={name:'Pikachu',cp:value,currentHP:value,hp:15,atk:15,def:15};
  assert.equal(ctx.matchesCollectionSearch(row,25,'missingcp&missinghp&4*'),true);
  assert.equal(ctx.matchesCollectionSearch(row,25,'!missingcp,!missinghp'),false);
 }
 let row={name:'Pikachu',cp:100,currentHP:undefined,hp:15};
 const before=structuredClone(row);
 assert.equal(ctx.matchesCollectionSearch(row,25,'!missingcp&missinghp'),true);
 assert.deepEqual(row,before);
 assert.match(html,/data-search-example="missingcp"/);
 assert.match(html,/data-search-example="missinghp"/);
 assert.match(html,/missinghp<\/b> finds absent or invalid displayed HP/);
});

test('app-only purifiable hundo keyword requires explicit nonconflicting Shadow and complete exact IVs',()=>{
 const base={name:'Dialga',dex:483,flags:'Shadow',atk:13,def:13,hp:13};
 const match=(p,q='purifiablehundo')=>ctx.matchesCollectionSearch(p,p.dex,q);
 let matches=0;
 for(let atk=0;atk<=15;atk++)for(let def=0;def<=15;def++)for(let hp=0;hp<=15;hp++){
  const row={...base,atk,def,hp};const expected=atk>=13&&def>=13&&hp>=13;
  assert.equal(match(row),expected);assert.equal(match(row,'!purifiablehundo'),!expected);
  if(expected)matches++;
 }
 assert.equal(matches,27);
 for(const change of [{hp:null},{hp:''},{atk:true},{def:'0xf'},{def:16},{flags:'Not Shadow'},{flags:'Shadow;Purified'},{flags:'Shadow;Dynamax'},{flags:'Shadow;Lucky'},{form:'Purified'},{name:'Mega Dialga'},{flags:''}])for(const q of ['purifiablehundo','!purifiablehundo'])assert.equal(match({...base,...change},q),false);
 assert.equal(match({...base,flags:'Shadow;Shiny',atk:'13',def:'14',hp:'15'},'483&purifiablehundo&shiny&!4*'),true);
 assert.equal(match({...base,atk:15,def:15,hp:15},'purifiablehundo&!4*'),false);
 assert.equal(match(base,'484&purifiablehundo'),false);
 assert.match(html,/data-search-example="purifiablehundo"/);
 const state=vm.createContext({});vm.runInContext(html.slice(html.indexOf('function collectionHasReviewTerm('),html.indexOf('function paintCollectionSearchExampleUndo(')),state);
 for(const q of ['purifiablehundo','483&!purifiablehundo','shiny,purifiablehundo'])assert.equal(state.collectionHasReviewTerm(q),true);
 assert.equal(state.collectionHasReviewTerm('purifiablehundoes'),false);
});

test('collection review summary counts distinct incomplete Pokémon and agrees with union search',()=>{
 const complete={name:'Pikachu',cp:200,currentHP:40,atk:0,def:0,hp:0,fast:'Thunder Shock',charged:'Wild Charge'};
 const rows=[complete,{...complete,cp:'',hp:'',currentHP:0},{...complete,fast:'unknown',charged2:''},{...complete,charged2:''}];
 const before=JSON.stringify(rows);
 const summary=JSON.parse(JSON.stringify(ctx.collectionReviewSummary(rows)));
 assert.deepEqual(summary,{incomplete:2,total:4,counts:{missingiv:1,missingmoves:1,missingcp:1,missinghp:1}});
 assert.equal(rows.filter(p=>ctx.matchesCollectionSearch(p,25,'missingiv,missingmoves,missingcp,missinghp')).length,summary.incomplete);
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.collectionReviewSummary([]))),{incomplete:0,total:0,counts:{missingiv:0,missingmoves:0,missingcp:0,missinghp:0}});
 assert.equal(JSON.stringify(rows),before);
});
