// Local-only browser test harness. This file is not imported by the Worker entry.
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker,{StagingCollection,StagingRehearsal} from './entry.mjs';
import accounts,{AccountBetaCollection,createAccountBeta} from './account-beta-entry.mjs';

const origin='http://127.0.0.1:8794', audience='local-staging-fixture';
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
const slowReaderMode=process.env.PC_SYNTHETIC_MIRRORS;
const simulatedProvider=async (url,options)=>{
 const parsed=new URL(url),name=parsed.pathname.split('/').pop();
 if(!['cdn.jsdelivr.net','unpkg.com'].includes(parsed.hostname))throw Error('Unexpected fixture hostname');
 return await new Promise((resolve,reject)=>{
  const controller=options.signal;
  const timer=setTimeout(()=>resolve(new Response(readFileSync(ocrFixtureDirectory+'/'+name))),parsed.hostname==='cdn.jsdelivr.net'?30000:6000);
  controller.addEventListener('abort',()=>{clearTimeout(timer);reject(Error('fixture timeout'))},{once:true});
 });
};
const slowReader=slowReaderMode?(await import(slowReaderMode==='sequential'?'./ocr-sequential-baseline.mjs':'./ocr-package-source.mjs')).pinnedPackageReader(simulatedProvider):null;
const ocrFixtureDirectory=process.env.PC_OCR_FIXTURE_DIRECTORY;
const accountApp=process.env.PC_OWNER_PANEL_FIXTURE==='1'?
 createAccountBeta(worker,{installIcon:readFileSync(new URL('../icon-192.png',import.meta.url)),
  ...(ocrFixtureDirectory?{readOcrBytes:async (name,expected)=>{
   // Force the two bundled executables to work without an upstream reader.
   if(!/^(?:tesseract-core-(?:simd-)?lstm\.wasm\.js|eng\.traineddata\.gz)$/.test(name))throw Error('fixture upstream unavailable');
   return slowReader?slowReader(name,expected):readFileSync(ocrFixtureDirectory+'/'+name);
  }}:{})}):accounts;
const useAccounts=process.env.PC_ACCOUNT_BETA_FIXTURE==='1';
const FixtureAccountCollection=process.env.PC_INCUMBENT_STORAGE_FIXTURE==='1'?
 (await import('./account-canary-entry.mjs')).AccountBetaCollection:AccountBetaCollection;
const accountEnv={ACCOUNT_BETA_ENABLED:'true',ACCOUNT_BETA_ORIGIN:origin,ACCOUNT_BETA_AUD:audience,ACCOUNT_FRIENDS_ENABLED:process.env.PC_FRIENDS_FIXTURE==='1'?'true':'false',ACCOUNT_BETA_ALLOWED_EMAILS:process.env.PC_FRIENDS_FIXTURE==='1'?'A@example.test,B@example.test,C@example.test':'A@example.test,B@example.test',ACCOUNT_BETA_COLLECTIONS:fixtureBinding(FixtureAccountCollection)};
createServer(async (incoming,outgoing)=>{
  const raw=new URL(incoming.url,origin);
  // Synthetic local identities only. This server only listens on loopback.
  const name=/(?:^|; )fixture=([ABCD])(?:;|$)/.exec(incoming.headers.cookie??'')?.[1];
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
  const response=useAccounts?await accountApp.fetch(request,options,ctx):await worker.fetch(request,name==='C'&&process.env.PC_ENABLE_RECOVERY_FIXTURE==='1'?{...env,STAGING_IMPORT_EMAIL:'C@example.test'}:env,ctx);
  outgoing.writeHead(response.status,Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(8794,'127.0.0.1');
