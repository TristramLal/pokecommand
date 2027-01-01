const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const RaidMovesets=require('../raid-movesets.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
test('optional second charged attack is editable in both collection forms and never replaces primary rating input',()=>{
 for(const form of ['function editPokemon(id)','function showPokemonDetail(id)']){
  const source=html.split('\n').find(line=>line.startsWith(form));
  assert.match(source,/\['charged','Charged attack'\],\['charged2','Second charged attack \(optional\)'\]/);
 }
 assert.match(html,/const moveFields=\['fast','charged'\]/,'primary rating fields retain same inputs');
 assert.match(html,/@3Thunder<\/b> for a recorded second Charged Attack/);
});
test('secondary attack type tracks its own recorded move and exact identity, not the primary slot',()=>{
 const ctx=vm.createContext({
  resolvedPokemonTypes:()=>({types:['Psychic']}),
  moveType:(draft,kind,prior)=>RaidMovesets.attackTyping(draft,prior,kind,null,{'shadow ball':'Ghost','ice beam':'Ice','thunderbolt':'Electric'})
 });
 vm.runInContext(html.slice(html.indexOf('function saveAutomaticTyping('),html.indexOf('const BASE_STATS_KEY=')),ctx);
 const original={name:'Mewtwo',form:'Normal',fast:'Psycho Cut',charged:'Ice Beam',chargedType:'Ice',charged2:'Shadow Ball',charged2Type:'Ghost'};
 const typed=(changes,previous=original)=>ctx.saveAutomaticTyping({...original,...changes},previous);
 assert.equal(typed({charged2:'Thunderbolt'}).charged2Type,'Electric');
 assert.equal(typed({charged2:'Thunderbolt'}).chargedType,'Ice');
 assert.equal(typed({charged2:''}).charged2Type,'');
 assert.equal(typed({charged2:'Unrecorded attack'}).charged2Type,'');
 assert.equal(typed({charged2:'Custom move'}, {...original,charged2:'Custom move',charged2Type:'Water'}).charged2Type,'Water');
 assert.equal(typed({name:'Gengar',charged2:'Custom move'}, {...original,charged2:'Custom move',charged2Type:'Water'}).charged2Type,'');
 const before={name:'Mewtwo',charged:'Ice Beam'};
 assert.equal(Object.hasOwn(ctx.saveAutomaticTyping({...before},before),'charged2Type'),false);
 assert.equal(original.charged2,'Shadow Ball');
});

test('second-slot type searches use the same exact named-variant rules as primary charged attacks',()=>{
 const ref=require('../pokedex-data.json');
 const ctx=vm.createContext({RaidMovesets,GoPokedex:require('../pokedex.js'),collectionSearchReference:ref,moveStatsDB:null,moveDB:null});
 vm.runInContext(html.split('\n').find(x=>x.startsWith('const MOVE_TYPES=')),ctx);
 vm.runInContext(html.slice(html.indexOf('function moveType('),html.indexOf('function referenceSelection(')),ctx);
 vm.runInContext(html.slice(html.indexOf('function matchesCollectionSearch('),html.indexOf('function filterPokemon(')),ctx);
 const row={name:'Morpeko',dexNumber:877,fast:'Thunder Shock',charged:'Psychic Fangs',charged2:'Aura Wheel Electric'};
 const snapshot=structuredClone(row);
 for(const reference of [ref,null]){
  ctx.collectionSearchReference=reference;
  const match=q=>ctx.matchesCollectionSearch(row,877,q);
  assert.equal(match('@3electric'),true);
  assert.equal(match('!@3electric'),false);
  assert.equal(match('!@3dark'),true);
  assert.equal(ctx.matchesCollectionSearch({...row,charged2:'Aura Wheel'},877,'!@3electric'),false);
  assert.equal(ctx.matchesCollectionSearch({...row,charged2:'Aura Wheel Dark'},877,'@3dark'),true);
  assert.equal(ctx.matchesCollectionSearch({...row,charged2:'Aura Wheel Electric',charged2Type:'Dark'},877,'@3electric'),true);
 }
 assert.deepEqual(row,snapshot);
});
