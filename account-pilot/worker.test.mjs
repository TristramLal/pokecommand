import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{PilotCollection} from './worker.mjs';
export const ORIGIN='https://accounts.example.test';
export const A={user_uuid:'550e8400-e29b-41d4-a716-446655440000',email:'trainer-a@example.test'};
export const B={user_uuid:'550e8400-e29b-41d4-a716-446655440001',email:'trainer-b@example.test'};
export const context=(user, aud='pilot-test-aud')=>({access:{aud,getIdentity:async()=>user}});
export function setup(accountOrigin=ORIGIN){
 const dbs=new Map(),lookups=[];
 function instantiate(id){
  if(!dbs.has(id))dbs.set(id,new DatabaseSync(':memory:'));
  const db=dbs.get(id);
  return new PilotCollection({storage:{sql:{exec(query,...parameters){
   const statement=db.prepare(query);
   if(statement.columns().length){
    const rows=statement.all(...parameters);
    return {toArray:()=>rows,one:()=>{assert.equal(rows.length,1);return rows[0]}};
   }
   statement.run(...parameters);
   return {toArray:()=>[]};
  }}}});
 }
 const env={ACCOUNT_ORIGIN:accountOrigin,ACCESS_AUD:'pilot-test-aud',PILOT_COLLECTIONS:{idFromName:id=>{lookups.push(id);return id},get:id=>({
  fetch:(input,init)=>instantiate(id).fetch(new Request(input,init))
 })}};
 return {env,lookups,call:(route,ctx,init)=>worker.fetch(new Request(accountOrigin+route,init),env,ctx)};
}
const POST=(fields,origin=ORIGIN)=>({method:'POST',headers:{origin},body:new URLSearchParams(fields)});
const add=(fields={})=>({id:'0d8f791c-d9bc-483a-8ee7-abbb4151dc05',name:'Gengar',form:'Normal',cp:'1888',...fields});

test('fails closed if not configured, not an authorized human, or wrong host',async()=>{
 const s=setup();
 const cases=[
  [undefined,403],[context(A,'different-application'),403],[context(null),403],
  [context({...A,service_token_status:true}),403],[context({...A,service_token_id:'synthetic-service-id'}),403],
  [context({...A,user_uuid:''}),403]
 ];
 for(const [ctx,status] of cases)assert.equal((await s.call('/',ctx)).status,status);
 assert.equal((await worker.fetch(new Request('https://another.site/'),s.env,context(A))).status,503);
 assert.equal((await worker.fetch(new Request(ORIGIN),{...s.env,ACCESS_AUD:''},context(A))).status,503);
 assert.deepEqual(s.lookups,[]);
});

test('each authenticated trainer has private records and profile, with no overwrite or cache',async()=>{
 const s=setup(),a=context(A),b=context(B);
 let page=await s.call('/',a);
 assert.equal(page.status,200);
 assert.match(page.headers.get('cache-control'),/no-store/);
 assert.match(page.headers.get('content-security-policy'),/default-src 'none'/);
 assert.match(await page.text(),/No test Pokémon yet/);
 const save=await s.call('/trainer',a,POST({name:'<Test Trainer>',level:'70',revision:'0'}));
 assert.equal(save.status,303);assert.equal(save.headers.get('location'),'/');
 assert.equal((await s.call('/pokemon',a,POST(add()))).status,303);
 assert.equal((await s.call('/pokemon',a,POST(add({name:'Do not overwrite'})))).status,303);
 assert.equal((await s.call('/pokemon',b,POST(add({name:'Pikachu',cp:'100'})))).status,303);
 page=await (await s.call('/',a)).text();
 assert.match(page,/&lt;Test Trainer&gt;/);assert.doesNotMatch(page,/<Test Trainer>/);
 assert.match(page,/Gengar.+CP 1888/);assert.doesNotMatch(page,/Pikachu|Do not overwrite|trainer-a@example/);
 page=await (await s.call('/',b)).text();
 assert.match(page,/Pikachu.+CP 100/);assert.doesNotMatch(page,/Test Trainer|Gengar/);
 assert.equal((await s.call('/trainer',a,POST({name:'Stale',level:'30',revision:'0'}))).status,409);
 assert.doesNotMatch(await (await s.call('/',a)).text(),/Stale/);
});

test('writes require same origin, known routes, bounded fields and no client-supplied account',async()=>{
 const s=setup(),a=context(A);
 assert.equal((await s.call('/pokemon',a,POST(add(),'https://other.example'))).status,403);
 assert.equal((await s.call('/pokemon',a,{...POST(add()),headers:{}})).status,403);
 assert.equal((await s.call('/pokemon',a,POST(add({account:B.user_uuid})))).status,400);
 assert.equal((await s.call('/pokemon',a,POST(add({name:'x'.repeat(4200)})))).status,400);
 assert.equal((await s.call('/pokemon',a,POST(add({cp:'1e3'})))).status,400);
 assert.equal((await s.call('/trainer',a,POST({name:'No',level:'81',revision:'0'}))).status,400);
 assert.equal((await s.call('/state',a)).status,404);
 assert.equal((await s.call('/pokemon',undefined,POST(add()))).status,403);
 assert.match(await (await s.call('/',a)).text(),/No test Pokémon yet/);
});
