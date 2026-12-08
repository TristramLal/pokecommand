import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{StagingCollection} from './worker.mjs';

const origin = 'https://staging.example.test';
const aud = 'staging-aud';
const identity = n => ({user_uuid: '550e8400-e29b-41d4-a716-44665544000' + n, email: 'sample'+n+'@example.test'});
const ctx = (user, audience=aud) => ({access:{aud:audience,getIdentity:async()=>user}});
const A = identity(0), B = identity(1);
function setup(){
  const stores = new Map(), names = [];
  function instance(id) {
    if (!stores.has(id)) {
      const db=new DatabaseSync(':memory:');
      stores.set(id,new StagingCollection({storage:{sql:{exec(query,...values) {
        const statement=db.prepare(query);
        if (!statement.columns().length) { statement.run(...values); return {toArray:()=>[]}; }
        const rows=statement.all(...values);
        return {toArray:()=>rows,one:()=>{assert.equal(rows.length,1);return rows[0]}};
      }}}}));
    }
    return stores.get(id);
  }
  const env={STAGING_ORIGIN:origin,STAGING_ACCESS_AUD:aud,STAGING_COLLECTIONS:{
    idFromName:id=>{names.push(id);return id},
    get:id=>({fetch:(input,init)=>instance(id).fetch(new Request(input,init))})
  }};
  const fetch = (path,user,init) => worker.fetch(new Request(origin+path,init),env,ctx(user));
  const session = async user => (await (await fetch('/session',user)).json()).account;
  const read = (user,account) => fetch('/state',user,{headers:{'x-stage-account':account}});
  const put = (user,account,value,overrides={}) => fetch('/state',user,{
    method:'PUT',headers:{'x-stage-account':account,origin,'content-type':'application/json',...overrides},body:JSON.stringify(value)
  });
  return {env,names,fetch,session,read,put};
}
const sample = (name, pokemon) => ({
  collection:{version:1,pokemon:[{id:'one',name:pokemon}],hunts:[],community:[]},
  profile:{version:1,name,level:41}, teams:[],photos:[]
});

test('signed-out, wrong service, and wrong hostname never access storage',async()=>{
  const s=setup();
  for (const context of [undefined,ctx(A,'other'),ctx(null),ctx({...A,service_token_id:'service'})])
    assert.equal((await worker.fetch(new Request(origin+'/session'),s.env,context)).status,403);
  assert.equal((await worker.fetch(new Request('https://elsewhere.test/session'),s.env,ctx(A))).status,503);
  assert.equal((await worker.fetch(new Request(origin+'/session'),{...s.env,STAGING_ACCESS_AUD:''},ctx(A))).status,503);
  assert.deepEqual(s.names,[]);
});

test('same browser account switch cannot read or save the previous account state',async()=>{
  const s=setup(), a=await s.session(A), b=await s.session(B);
  assert.match(a,/^[a-f0-9]{64}$/); assert.notEqual(a,b);
  assert.equal((await s.put(A,a,{revision:0,snapshot:sample('Trainer A','Pikachu')})).status,200);
  const cross=(await s.read(B,a)); assert.equal(cross.status,409);
  assert.equal((await s.put(B,a,{revision:0,snapshot:sample('Trainer A','Pikachu')})).status,409);
  assert.deepEqual(await (await s.read(B,b)).json(),{revision:0,snapshot:{profile:null,collection:null,teams:[],photos:[]}});
  assert.equal((await s.put(B,b,{revision:0,snapshot:sample('Trainer B','Bulbasaur')})).status,200);
  for (const [user,tag,name,pokemon] of [[A,a,'Trainer A','Pikachu'],[B,b,'Trainer B','Bulbasaur']]) {
    const response=await s.read(user,tag);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(await response.json(),{revision:1,snapshot:sample(name,pokemon)});
  }
  assert.ok(s.names.every(name=>name.startsWith('full-stage:v1:')));
});

test('stale saves, cross-origin writes, and oversized requests preserve the saved snapshot',async()=>{
  const s=setup(), a=await s.session(A), snapshot=sample('Trainer A','Pikachu');
  const initial={revision:0,snapshot};
  assert.equal((await s.put(A,a,initial)).status,200);
  assert.equal((await s.put(A,a,{revision:0,snapshot:sample('Stale','Mew')})).status,409);
  assert.equal((await s.put(A,a,{revision:1,snapshot},{origin:'https://elsewhere.test'})).status,403);
  assert.equal((await s.put(A,a,{revision:1,snapshot:{...snapshot,photos:[{id:'unassociated',type:'image/png',data:'aGVs'}]}})).status,400);
  assert.equal((await s.put(A,a,{revision:1,snapshot:{...snapshot,collection:{...snapshot.collection,large:'x'.repeat(513*1024)}}})).status,413);
  assert.deepEqual(await (await s.read(A,a)).json(),{revision:1,snapshot});
});
