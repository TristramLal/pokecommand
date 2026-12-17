import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountBeta} from './account-beta-entry.mjs';
import {transportPath} from './profile-transport-check.mjs';

const origin='https://pokecommand-invite-account-beta.tristram-b30.workers.dev';
const trainer='trainer@example.test';
const id='550e8400-e29b-41d4-a716-446655440000';
const aud='sample-audience';
const worker=createAccountBeta({fetch(){throw Error('Transport must never visit the app or storage')}});
const env={
 ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:aud,
 ACCOUNT_BETA_ALLOWED_EMAILS:trainer+',friend@example.test',
 ACCOUNT_BETA_COLLECTIONS:{get(){throw Error('No data access')},idFromName(){throw Error('No identity-based lookup')}},
 REGULAR_PROFILE_CHECK_OWNER:trainer,REGULAR_PROFILE_CHECK_UNTIL:String(Date.now()+60000)
};
const ctx=(email=trainer,claims={},audience=aud)=>({access:{aud:audience,getIdentity:async()=>({email,user_uuid:id,...claims})}});
const call=(c,settings=env,path=transportPath,method='GET')=>worker.fetch(new Request(origin+path,{method}),settings,c);
test('owner check is textual, frame-scoped, not cacheable, no credential or profile output',async()=>{
 const response=await call(ctx());
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-security-policy'),/default-src 'none'; frame-ancestors https:\/\/tristramlal\.github\.io;/);
 assert.match(response.headers.get('cache-control'),/no-store/);
 for(const h of ['set-cookie','location','access-control-allow-origin'])assert.equal(response.headers.get(h),null);
 const body=await response.text();
 assert.match(body,/Account sign-in reached this check/);
 assert.doesNotMatch(body,/trainer@example|550e8400|<script|<form/);
});
test('existing Access and invite checks still precede the owner check',async()=>{
 for(const principal of [undefined,ctx(trainer,{},'different-app'),ctx('outside@example.test'),ctx(trainer,{service_token_id:'sample'})])
  assert.equal((await call(principal)).status,403);
 assert.equal((await call(ctx('friend@example.test'))).status,404);
 assert.equal((await call(ctx(trainer,{user_uuid:'invalid'}))).status,404);
});
test('disabled, expired, widened, alternate-method and query requests cannot show a check',async()=>{
 for(const expiry of [undefined,'not-a-time',String(Date.now()-1),String(Date.now()+3*60*60*1000)])
  assert.equal((await call(ctx(),{...env,REGULAR_PROFILE_CHECK_UNTIL:expiry})).status,404);
 for(const method of ['HEAD','POST','OPTIONS'])
  assert.equal((await call(ctx(),env,transportPath,method)).status,404);
 assert.equal((await call(ctx(),env,transportPath+'?name=sample')).status,404);
 const main=await call(ctx(),env,'/');
 assert.match(main.headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
