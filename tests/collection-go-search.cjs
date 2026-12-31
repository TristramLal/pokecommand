const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ref=require('../pokedex-data.json');
const parties=require('../raid-parties.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({collectionSearchReference:ref,collectionFormLabel:p=>p.form||'',resolvedPokemonTypes:p=>({types:p.types||[]})});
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
