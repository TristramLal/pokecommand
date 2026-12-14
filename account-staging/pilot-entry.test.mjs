import test from 'node:test';
import assert from 'node:assert/strict';
import {createSamplePilot} from './pilot-entry.mjs';

test('pilot fails closed and keeps real backup routes unavailable',async()=>{
 const origin='https://pilot.example.test';
 let calls=0;
 const pilot=createSamplePilot({async fetch(){calls++;return new Response('sample');}});
 const env={STAGING_ORIGIN:origin,STAGING_ACCESS_AUD:'pilot-only',PILOT_ALLOWED_EMAILS:'owner@example.test',STAGING_IMPORT_ENABLED:'true'};
 const session=(email,aud='pilot-only')=>({access:{aud,getIdentity:async()=>({email})}});
 const get=(path,ctx,variables=env)=>pilot.fetch(new Request(origin+path),variables,ctx);
 assert.equal((await get('/',session('owner@example.test'),{...env,PILOT_ALLOWED_EMAILS:''})).status,503);
 assert.equal((await get('/',undefined)).status,403);
 assert.equal((await get('/stage-client.js',session('owner@example.test','old-audience'))).status,403);
 assert.equal((await get('/',session('new@example.test'))).status,403);
 assert.equal((await get('/private-import/',session('owner@example.test'))).status,404);
 assert.equal((await get('/compare/',session('owner@example.test'))).status,404);
 assert.equal(calls,0);
 assert.equal(await (await get('/',session('OWNER@example.test'))).text(),'sample');
 assert.equal(calls,1);
});
