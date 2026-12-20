// Local-only browser test harness. This file is not imported by the Worker entry.
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {pinnedPackageReader} from './ocr-package-source.mjs';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import worker,{StagingCollection,StagingRehearsal} from './entry.mjs';
import accounts,{AccountBetaCollection,createAccountBeta} from './account-beta-entry.mjs';

const fixturePort=Number(process.env.PC_BROWSER_FIXTURE_PORT||8794);
const origin='http://127.0.0.1:'+fixturePort, audience='local-staging-fixture';
function sqliteFixture(){
  const db=new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  return {
    sql:{exec(query,...params){
      if(!params.length&&query.trim().startsWith('CREATE TABLE')&&query.trim().includes(';')){
        db.exec(query);return {next:()=>({done:true}),rowsWritten:0};
      }
      const statement=db.prepare(query);
      const args=params.map(arg=>arg instanceof ArrayBuffer?new Uint8Array(arg):arg);
      if(!statement.columns().length){
        const result=statement.run(...args);
        return {next:()=>({done:true}),toArray:()=>[],rowsWritten:Number(result.changes)};
      }
      const cursor=statement.iterate(...args);
      return {next:()=>cursor.next(),one:()=>cursor.next().value,toArray:()=>[...cursor],[Symbol.iterator]:()=>cursor};
    }},
    transactionSync(fn){
      db.exec('BEGIN IMMEDIATE');
      try{const outcome=fn();db.exec('COMMIT');return outcome}
      catch(e){db.exec('ROLLBACK');throw e}
    }
  };
}
function fixtureBinding(ctor){
  const stores=new Map();
  return {idFromName:x=>x,get(name){
    if(!stores.has(name))stores.set(name,new ctor({storage:sqliteFixture()}));
    return {fetch:(url,init)=>stores.get(name).fetch(new Request(url,init))};
  }};
}
const env={...(['1','preview'].includes(process.env.PC_ENABLE_IMPORT)?{STAGING_IMPORT_ENABLED:process.env.PC_ENABLE_IMPORT==='1'?'true':'preview',STAGING_IMPORT_EMAIL:'A@example.test'}:{}), STAGING_ORIGIN:origin,STAGING_ACCESS_AUD:audience,STAGING_COLLECTIONS:fixtureBinding(StagingCollection),
 STAGING_REHEARSAL:fixtureBinding(StagingRehearsal)};
const ocrFixtureDirectory=process.env.PC_OCR_FIXTURE_DIRECTORY;
let firstFixtureLanguage=true;
const fixtureReader=ocrFixtureDirectory&&pinnedPackageReader(async url=>{
 const name=new URL(url).pathname.split('/').at(-1);
 if(!/^(?:tesseract-core-(?:simd-)?lstm\.wasm\.js|eng\.traineddata\.gz)$/.test(name))return new Response(null,{status:404});
 const requireFailure=process.env.PC_OCR_FIXTURE_FAIL_PHASE;
 if(requireFailure==='all'||requireFailure==='engine'&&name.endsWith('.wasm.js')||requireFailure==='language'&&name==='eng.traineddata.gz')
  return new Response(null,{status:503});
 if(process.env.PC_OCR_FIXTURE_FIRST_503==='1'&&name==='eng.traineddata.gz'&&firstFixtureLanguage){
  firstFixtureLanguage=false;console.log('Fixture language download: simulated HTTP 503');
  return new Response(null,{status:503});
 }
 const bytes=readFileSync(ocrFixtureDirectory+'/'+name);
 if(name==='eng.traineddata.gz')console.log('Fixture language download: returning pinned bytes');
 return new Response(bytes);
});
const accountApp=process.env.PC_OWNER_PANEL_FIXTURE==='1'?
 createAccountBeta(worker,{installIcon:readFileSync(new URL('../icon-192.png',import.meta.url)),
  ...(fixtureReader?{readOcrBytes:fixtureReader}:{})}):accounts;
const useAccounts=process.env.PC_ACCOUNT_BETA_FIXTURE==='1';
const candidate=process.env.PC_PAIRED_RELEASE_FIXTURE==='1'||process.env.PC_INCUMBENT_STORAGE_FIXTURE==='1'?
 await import('./account-canary-entry.mjs'):null;
const paired=process.env.PC_PAIRED_RELEASE_FIXTURE==='1'?candidate.default:null;
const rollback=paired&&process.env.PC_PAIRED_ROLLBACK_ENTRY?
 (await import(pathToFileURL(process.env.PC_PAIRED_ROLLBACK_ENTRY))).default:null;
const FixtureAccountCollection=candidate?.AccountBetaCollection??AccountBetaCollection;
const accountEnv={ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:audience,ACCOUNT_FRIENDS_ENABLED:process.env.PC_FRIENDS_FIXTURE==='1'?'true':'false',ACCOUNT_BETA_ALLOWED_EMAILS:process.env.PC_FRIENDS_FIXTURE==='1'?'A@example.test,B@example.test,C@example.test':'A@example.test,B@example.test',ACCOUNT_BETA_COLLECTIONS:fixtureBinding(FixtureAccountCollection),...(paired?{ACCOUNT_INSTALL_ALLOWED_EMAIL:'A@example.test'}:{})};
createServer(async (incoming,outgoing)=>{
  const raw=new URL(incoming.url,origin);
  // Synthetic local identities only. This server only listens on loopback.
  const name=/(?:^|; )fixture=([ABCD])(?:;|$)/.exec(incoming.headers.cookie??'')?.[1];
  if(process.env.PC_APP_UPDATE_REDIRECT_FIXTURE==='1'&&name&&raw.pathname==='/account-app-build'&&
     /(?:^|; )fixtureUpdateRedirect=1(?:;|$)/.test(incoming.headers.cookie??'')){
    outgoing.writeHead(302,{location:'/?fixture-signed-out=1','cache-control':'no-store'}).end();
    return;
  }
  if(raw.pathname==='/cdn-cgi/access/logout'){
    outgoing.writeHead(200,{'set-cookie':'fixture=; Path=/; Max-Age=0','content-type':'text/plain'}).end('Signed out of the fixture.');
    return;
  }
  const parts=[];
  for await(const part of incoming)parts.push(part);
  const request=new Request(raw,{method:incoming.method,headers:incoming.headers,...(parts.length&&{body:Buffer.concat(parts)})});
  const ctx=name?{access:{aud:audience,getIdentity:async()=>({
    email:name+'@example.test',user_uuid:'550e8400-e29b-41d4-a716-44665544000'+({A:0,B:1,C:2,D:3}[name])
  })}}:undefined;
  // Toggling this loopback-only switch changes availability without recreating storage.
  const pauseFile=process.env.PC_ACCOUNT_BETA_PAUSE_FILE;
  const options=pauseFile&&existsSync(pauseFile)?{...accountEnv,ACCOUNT_BETA_ENABLED:'false'}:accountEnv;
  const selected=rollback&&process.env.PC_PAIRED_ROLLBACK_FLAG&&existsSync(process.env.PC_PAIRED_ROLLBACK_FLAG)
   ?rollback:paired??accountApp;
  const response=useAccounts?await selected.fetch(request,options,ctx):await worker.fetch(request,name==='C'&&process.env.PC_ENABLE_RECOVERY_FIXTURE==='1'?{...env,STAGING_IMPORT_EMAIL:'C@example.test'}:env,ctx);
  outgoing.writeHead(response.status,Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(fixturePort,'127.0.0.1');
