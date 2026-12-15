import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccountBeta} from '../account-beta-entry.mjs';
import {internalFriends,friendsScope} from './transport.mjs';
const origin='https://fixture.example';
const build=()=>{
 const db=new DatabaseSync(':memory:');
 const storage={
  sql:{exec(q,...args){const stmt=db.prepare(q);return q.startsWith('SELECT')?{toArray:()=>stmt.all(...args)}:stmt.run(...args);}},
  transactionSync(f){db.exec('BEGIN IMMEDIATE');try{const v=f();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}
 };
 const names=[];
 const env={ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:'fixture',
  ACCOUNT_BETA_ALLOWED_EMAILS:'a@example.com,b@example.com,c@example.com',
  ACCOUNT_FRIENDS_ENABLED:'true',ACCOUNT_BETA_COLLECTIONS:{idFromName(n){names.push(n);return n},
   get(key){assert.equal(key,'friends-pilot-v1');return {fetch(url,init){return internalFriends(new Request(url,init),storage)}}}}};
 const app=createAccountBeta({fetch(){throw Error('Collection store must not be used')}});
 const call=async(who,body,options={})=>{
  const target=options.origin??origin;
  const request=new Request(target+(options.path??'/friends/state'),body===undefined?undefined:{method:'POST',headers:{origin,'content-type':'application/json','x-poke-friends-account':await friendsScope('fixture_'+who),...options.headers},body:typeof body==='string'?body:JSON.stringify(body)});
  return app.fetch(request,env,{access:{aud:options.aud??'fixture',getIdentity:async()=>({user_uuid:'fixture_'+who,email:who+'@example.com'})}});
 };
 return {call,names,env,db};
};
test('Access and same-origin checks precede a separate, persisted Friends transaction',async()=>{
 const {call,names,env,db}=build();
 assert.equal((await call('a',undefined,{aud:'wrong'})).status,403);
 assert.equal((await call('not-invited')).status,403);
 env.ACCOUNT_FRIENDS_ENABLED='false';assert.equal((await call('a')).status,404);
 env.ACCOUNT_FRIENDS_ENABLED='true';assert.deepEqual(names,[]);
 assert.equal((await call('a',{action:'enable',name:'Trainer A'},{headers:{origin:'https://wrong.example'}})).status,403);
 assert.equal((await call('a',{action:'enable',name:'Trainer A',actor:'fixture_b'})).status,400);
 assert.equal((await call('a','x'.repeat(2000))).status,400);
 assert.equal((await call('a',{action:'enable',name:'Trainer A'},{headers:{'x-poke-friends-account':await friendsScope('fixture_b')}})).status,409);
 assert.deepEqual(names,[]);
 await call('a',{action:'enable',name:'Trainer A'});
 const b=await (await call('b',{action:'enable',name:'Trainer B'})).json();
 const pending=await (await call('a',{action:'request',code:b.profile.code})).json();
 const rid=pending.rows[0].id;
 assert.equal((await call('c',{action:'accept',id:rid})).status,403);
 assert.equal((await call('a',{action:'accept',id:rid})).status,409);
 const accepted=await (await call('b',{action:'accept',id:rid})).json();
 assert.deepEqual(accepted.rows,[{id:rid,name:'Trainer A',state:'friend'}]);
 const fresh=await call('a');assert.match(fresh.headers.get('cache-control'),/no-store/);
 assert.deepEqual((await fresh.json()).rows,[{id:rid,name:'Trainer B',state:'friend'}]);
 assert.deepEqual((await (await call('c')).json()).rows,[]);
 const serialized=db.prepare('SELECT value FROM poke_friends_pilot_v1').get().value;
 assert.doesNotMatch(serialized,/@example\.com/);
});
test('Friends page and script stay behind the invite gate and do not read collections',async()=>{
 const {call,env,names}=build();
 const path='/friends/';
 assert.equal((await call('not-invited',undefined,{path})).status,403);
 env.ACCOUNT_FRIENDS_ENABLED='false';
 assert.equal((await call('a',undefined,{path})).status,404);
 env.ACCOUNT_FRIENDS_ENABLED='true';
 const page=await call('a',undefined,{path});
 assert.equal(page.status,200);
 assert.match(await page.text(),/<h1>Friends<\/h1>/);
 assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);
 const script=await call('a',undefined,{path:'/friends/ui.js'});
 assert.match(script.headers.get('content-type'),/javascript/);
 assert.match(await script.text(),/document.createElement/);
 assert.deepEqual(names,[]);
});
test('automatic enablement is confined to the existing production origin and can be turned off',async()=>{
 const {call,env,names}=build(),path='/friends/';
 delete env.ACCOUNT_FRIENDS_ENABLED;
 assert.equal((await call('a',undefined,{path})).status,404);
 const production='https://pokecommand-invite-account-beta.tristram-b30.workers.dev';
 env.ACCOUNT_BETA_ORIGIN=production;
 assert.equal((await call('a',undefined,{path,origin:production})).status,200);
 assert.equal((await call('not-invited',undefined,{path,origin:production})).status,403);
 env.ACCOUNT_FRIENDS_ENABLED='false';
 assert.equal((await call('a',undefined,{path,origin:production})).status,404);
 assert.deepEqual(names,[]);
});
test('failed code attempts persist and are rate limited per signed-in account',async()=>{
 const {call}=build();
 await call('a',{action:'enable',name:'Trainer A'});
 await call('b',{action:'enable',name:'Trainer B'});
 for(let i=0;i<8;i++)assert.equal((await call('a',{action:'request',code:'A'.repeat(20)})).status,404);
 assert.equal((await call('a',{action:'request',code:'A'.repeat(20)})).status,429);
 assert.equal((await call('b',{action:'request',code:'A'.repeat(20)})).status,404);
});
