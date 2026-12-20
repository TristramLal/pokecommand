import assert from 'node:assert/strict';
import {test} from 'node:test';
import {selectAccountRelease} from './select-account-release.mjs';
const origin='https://fixture.example.invalid',aud='private';
const owner='owner@example.invalid',other='friend@example.invalid';
const env={ACCOUNT_INSTALL_ALLOWED_EMAIL:owner,ACCOUNT_BETA_ALLOWED_EMAILS:owner+','+other,ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:aud};
const request=new Request(origin+'/?collection=1');
function ctx(email,attrs={},audience=aud){
 return {access:{aud:audience,getIdentity:async()=>({email,user_uuid:'550e8400-e29b-41d4-a716-446655440001',...attrs})}};
}
test('the same installed app serves existing human invites while preserving the gate',async()=>{
 const fixture=selectAccountRelease({fetch:()=>new Response('old')},{fetch:()=>new Response('new')});
 for(const [context,config,expected] of [
  [ctx(owner),env,'new'],[ctx(other),env,'new'],[ctx('not-invited@example.invalid'),env,'old'],[ctx(other,{user_uuid:null}),env,'old'],[ctx(other,{service_token_status:'active'}),env,'old'],[null,env,'old'],[ctx(owner,{},'wrong'),env,'old'],
  [ctx(owner,{service_token_id:'service'}),env,'old'],[ctx(owner),{...env,ACCOUNT_BETA_ALLOWED_EMAILS:other},'old'],
  [ctx(owner),{...env,ACCOUNT_INSTALL_ALLOWED_EMAIL:''},'old']
 ]){
  assert.equal(await (await fixture.fetch(request,config,context)).text(),expected);
 }
});
