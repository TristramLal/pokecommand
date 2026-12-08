// Local-only browser test harness. This file is not imported by the Worker entry.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import worker,{StagingCollection} from './entry.mjs';

const origin='http://127.0.0.1:8794', audience='local-staging-fixture';
const stores=new Map();
function getStore(name) {
  if(!stores.has(name)){
    const db=new DatabaseSync(':memory:');
    stores.set(name,new StagingCollection({storage:{sql:{exec(query,...args){
      const statement=db.prepare(query);
      if(!statement.columns().length){statement.run(...args);return {toArray:()=>[]}}
      const rows=statement.all(...args);
      return {toArray:()=>rows,one:()=>rows[0]};
    }}}}));
  }
  return {fetch:(url,init)=>stores.get(name).fetch(new Request(url,init))};
}
const env={STAGING_ORIGIN:origin,STAGING_ACCESS_AUD:audience,STAGING_COLLECTIONS:{idFromName:x=>x,get:getStore}};
createServer(async (incoming,outgoing)=>{
  const raw=new URL(incoming.url,origin);
  // Synthetic local identities only. This server only listens on loopback.
  const name=/(?:^|; )fixture=([AB])(?:;|$)/.exec(incoming.headers.cookie??'')?.[1];
  if(raw.pathname==='/cdn-cgi/access/logout'){
    outgoing.writeHead(200,{'set-cookie':'fixture=; Path=/; Max-Age=0','content-type':'text/plain'}).end('Signed out of the fixture.');
    return;
  }
  const parts=[];
  for await(const part of incoming)parts.push(part);
  const request=new Request(raw,{method:incoming.method,headers:incoming.headers,...(parts.length&&{body:Buffer.concat(parts)})});
  const ctx=name?{access:{aud:audience,getIdentity:async()=>({
    email:name+'@example.test',user_uuid:'550e8400-e29b-41d4-a716-44665544000'+({A:0,B:1}[name])
  })}}:undefined;
  const response=await worker.fetch(request,env,ctx);
  outgoing.writeHead(response.status,Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(8794,'127.0.0.1');
