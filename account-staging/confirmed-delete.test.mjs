import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedDeletePlan,writeConfirmedDelete} from './confirmed-delete.mjs';
const ids=['legacy','sidecar','keep','no-photo'];
const saved={collection:{pokemon:ids.map(id=>({id})),hunts:[{id:'hunt'}],community:[]},photos:[{id:'legacy',data:'fixture-one'},{id:'keep',data:'fixture-two'}],profile:{name:'Sample'},teams:[]};
const stored=[{id:'sidecar'}];
const draft=(...removed)=>({...saved,photos:[],collection:{...saved.collection,pokemon:saved.collection.pokemon.filter(x=>!removed.includes(x.id))}});
test('keeps every unrelated appraisal and ordinary draft edit',()=>{
 const next=draft('sidecar','legacy','no-photo');
 next.profile={name:'Updated synthetic trainer'};
 const result=confirmedDeletePlan(saved,stored,next,['sidecar','legacy']);
 assert.deepEqual(result,{next:{...next,photos:[saved.photos[1]]},retire:['sidecar']});
 assert.equal(saved.collection.pokemon.length,4);
});
test('blocks all unconfirmed detachments and deletion of a retained or unrelated record',()=>{
 for(const [proposed,keys] of [[draft('legacy','sidecar'),['legacy']],[draft('legacy'),['legacy','sidecar']],[draft('legacy'),['legacy','legacy']],[draft('legacy','keep'),['legacy']],[draft('no-photo'),['no-photo']],[draft('legacy'),[]]]){
  assert.throws(()=>confirmedDeletePlan(saved,stored,proposed,keys),{status:400});
 }
});
test('revision check prevents touching either records or appraisal rows',()=>{
 let writes=0;
 const importer={storage:{transactionSync:fn=>fn()},current:()=>({revision:9,snapshot:saved}),photoRows:()=>stored,one:()=>{writes++;throw Error('unexpected')},sql:{exec(){writes++}}};
 assert.throws(()=>writeConfirmedDelete(importer,8,draft('legacy'),['legacy']),{status:409});
 assert.equal(writes,0);
});
