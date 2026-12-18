import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountBeta} from './account-beta-entry.mjs';

const origin='https://accounts.example.test';
const ctx=(email='trainer@example.test',aud='account-beta-aud',extra={})=>({access:{aud,getIdentity:async()=>({email,user_uuid:'550e8400-e29b-41d4-a716-446655440000',...extra})}});
test('account beta is closed until explicitly configured and checks invites on every route',async()=>{
 let hits=0;
 const w=createAccountBeta({fetch(){hits++;return new Response('downstream')}});
 const env={ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:'account-beta-aud',
  ACCOUNT_BETA_ALLOWED_EMAILS:'trainer@example.test',ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_COLLECTIONS:{}};
 const get=(path,session,variables=env)=>w.fetch(new Request(origin+path),variables,session);
 assert.equal((await get('/',ctx(),{...env,ACCOUNT_BETA_ENABLED:'false'})).status,503);
 assert.equal((await get('/',ctx(),{...env,ACCOUNT_BETA_COLLECTIONS:undefined,STAGING_COLLECTIONS:{}})).status,503);
 assert.equal((await get('/?collection=1',undefined)).status,403);
 assert.equal((await get('/stage-client.js',ctx('trainer@example.test','pilot-aud'))).status,403);
 assert.equal((await get('/photo',ctx('notinvited@example.test'))).status,403);
 assert.equal((await get('/',ctx('trainer@example.test','account-beta-aud',{service_token_id:'service'}))).status,403);
 for(const path of ['/private-import/','/private-import/preview','/rehearsal/','/import-lab/'])
  assert.equal((await get(path,ctx())).status,404);
 const welcome=await get('/',ctx());
 assert.match(await welcome.text(),/Nothing is copied or uploaded by signing in/);
 assert.equal((await get('/compare/',ctx('notinvited@example.test'))).status,403);
 assert.equal((await w.fetch(new Request(origin+'/compare/',{method:'POST'}),env,ctx())).status,405);
 assert.equal(hits,0);
 assert.equal((await get('/compare/',ctx())).status,503); // Downstream stub has no offline policy.
});
test('the collection path uses only the separate account binding and never passes import flags',async()=>{
 const focused={idFromName:name=>name,get:key=>key};
 const w=createAccountBeta({async fetch(request,env){
  assert.equal(env.STAGING_COLLECTIONS.idFromName('full-stage:v1:example'),'account-beta-v1:full-stage:v1:example');
  assert.equal(env.STAGING_COLLECTIONS.get('probe'),'probe');
  assert.equal(env.STAGING_IMPORT_ENABLED,undefined);
  assert.equal(env.STAGING_ORIGIN,origin);
  return new Response('<style></style><strong>Private staging · synthetic data only</strong>');
 }});
 const r=await w.fetch(new Request(origin+'/?collection=1'),{ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,
  ACCOUNT_BETA_AUD:'account-beta-aud',ACCOUNT_BETA_ALLOWED_EMAILS:'trainer@example.test',
  ACCOUNT_BETA_COLLECTIONS:focused,STAGING_IMPORT_ENABLED:'true',STAGING_COLLECTIONS:{idFromName(){throw Error('wrong namespace')}}},ctx());
 assert.match(await r.text(),/Invite-only account beta/);
});

test('opening help keeps the original denial and leaves account APIs and other origin responses unchanged',async()=>{
 const {addAccountOpenHelp}=await import('./account-open-help.mjs');
 const denied='Sign in again to open your account collection.';
 const plain=()=>new Response(denied,{status:403,headers:{'content-type':'text/plain; charset=utf-8'}});
 const env={ACCOUNT_BETA_ORIGIN:origin};
 const html=(path='/'+ '?collection=1',host=origin)=>new Request(host+path,{headers:{accept:'text/html,application/xhtml+xml'}});
 const recovery=addAccountOpenHelp({fetch:plain});
 const document=await recovery.fetch(html(),env);
 assert.equal(document.status,403);
 assert.equal(document.headers.get('location'),null);
 assert.equal(document.headers.get('cache-control'),'private, no-store');
 assert.match(await document.text(),/href="\/\?collection=1">Try opening PokéCommand again/);
 for(const req of [html('/session'),html('/?collection=1&extra=1'),html('/?collection=1','https://another.example'),new Request(origin+'/?collection=1')]){
  const response=await recovery.fetch(req,env);
  assert.equal(response.status,403);
  assert.equal(await response.text(),denied);
 }
 const noInvite=addAccountOpenHelp({fetch:()=>new Response('This sign-in is not on the invite list.',{status:403})});
 assert.equal(await(await noInvite.fetch(html(),env)).text(),'This sign-in is not on the invite list.');
});
