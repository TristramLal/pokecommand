const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('./sample-import.js');
const backup=require('../collection-backup.js');
const parties=require('../raid-parties.js');
const key=party=>parties.keyFor('',party.boss,party.lineupName);
const old={id:'old',name:'Bulbasaur',cp:100};
const sample={id:'sample',name:'Eevee',cp:110};
const photo={id:'sample',type:'image/png',data:'YWJj'};
const hunt={id:'hunt',name:'Eevee',normal:8,shiny:1,history:[],completedAt:'2026-12-01T00:00:00Z'};
const team={boss:{kind:'Standard',name:'Test boss'},lineupName:'Fixture',members:[{id:'sample',name:'Eevee'}]};
const dangling={boss:{kind:'Standard',name:'Keep this team'},members:[{id:'lost',name:'Missing'}]};
const current={collection:{version:1,trainer:'Keep',pokemon:[old],hunts:[],community:[{id:'event'}]},profile:{version:1,name:'Keep',level:42},teams:[dangling],photos:[]};
const source=overrides=>backup.validate({format:'pokecommand-backup',version:3,records:{version:1,trainer:'Do not copy',pokemon:[sample],hunts:[hunt],community:[]},photos:[photo],teams:[team],...overrides});

test('adds Pokémon, photo, completed hunt and named team once, preserving all existing account data',()=>{
 const before=structuredClone(current),incoming=source();
 const result=plan(current,incoming,key);
 assert.deepEqual(result.additions,{pokemon:1,hunts:1,photos:1,teams:1});
 assert.deepEqual(result.snapshot.collection.pokemon,[old,sample]);
 assert.deepEqual(result.snapshot.collection.hunts,[hunt]);
 assert.deepEqual(result.snapshot.teams,[dangling,team]);
 assert.deepEqual(result.snapshot.photos,[photo]);
 assert.equal(result.snapshot.profile,current.profile);
 assert.equal(result.snapshot.collection.trainer,'Keep');
 assert.deepEqual(result.snapshot.collection.community,[{id:'event'}]);
 assert.deepEqual(current,before);
 const again=plan(result.snapshot,incoming,key);
 assert.deepEqual(again.additions,{pokemon:0,hunts:0,photos:0,teams:0});
 assert.deepEqual(again.snapshot,result.snapshot);
 assert.deepEqual(again.conflicts,[]);
});

test('preserves conflicting Pokémon and blocks their photos and referenced teams',()=>{
 const kept={...sample,name:'Different Pokémon'};
 const state={...current,collection:{...current.collection,pokemon:[kept]}};
 const out=plan(state,source(),key);
 assert.deepEqual(out.additions,{pokemon:0,hunts:1,photos:0,teams:0});
 assert.deepEqual(out.snapshot.collection.pokemon,[kept]);
 assert.deepEqual(out.snapshot.teams,[dangling]);
 assert.deepEqual(out.conflicts.map(x=>x.kind),['Pokémon','team']);
});

test('existing image, hunt and same-name team are never overwritten',()=>{
 const otherPhoto={...photo,data:'ZGVm'}, oldHunt={...hunt,normal:22};
 const oldTeam={...team,members:[{id:'old',name:'Bulbasaur'}]};
 const state={...current,collection:{...current.collection,pokemon:[old,sample],hunts:[oldHunt]},photos:[otherPhoto],teams:[oldTeam]};
 const out=plan(state,source(),key);
 assert.deepEqual(out.snapshot,state);
 assert.deepEqual(out.conflicts.map(x=>x.kind),['hunt','photo','team']);
});

test('refuses ambiguous destination IDs instead of silently combining them',()=>{
 const state={...current,collection:{...current.collection,pokemon:[old,old]}};
 assert.throws(()=>plan(state,source(),key),/duplicate Pokémon/);
});

// Keep the sample destination preview in the existing staging CI suite.
require("./destination-preview.test.cjs");
require("./compare.test.cjs");
