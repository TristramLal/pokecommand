import {applyFriends,newState} from './core.mjs';

const TABLE='poke_friends_pilot_v1';
const MAX_BODY=1024,MAX_STATE=192*1024,MAX_PROFILES=100;
const WINDOW=10*60*1000,MAX_ATTEMPTS=8;
const identity=/^[A-Za-z0-9_-]{1,128}$/;
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'};
function json(value,status=200){return new Response(JSON.stringify(value),{status,headers});}
const error=(message,status)=>json({error:message},status);
const shapes=Object.freeze({enable:['name'],rotate:[],disable:[],request:['code'],accept:['id'],decline:['id'],cancel:['id'],remove:['id'],block:['id'],unblock:['id']});
async function payload(request){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return null;
 const body=request.body?.getReader();if(!body)return null;
 const bytes=new Uint8Array(MAX_BODY);let size=0;
 try{
  for(;;){const {done,value}=await body.read();if(done)break;
   if(size+value.length>MAX_BODY){void body.cancel().catch(()=>{});return null;}
   bytes.set(value,size);size+=value.length;
  }
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
  if(!value||Array.isArray(value)||!Object.hasOwn(shapes,value.action))return null;
  const fields=shapes[value.action],keys=Object.keys(value);
  if(keys.length!==fields.length+1||fields.some(k=>typeof value[k]!=='string'||value[k].length>128))return null;
  return value;
 }catch{return null;}finally{body.releaseLock();}
}

export async function friendsScope(actor){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('full-stage:v1:'+actor.toLowerCase()));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function forwardFriends(request,env,actor){
 if(typeof actor!=='string'||!identity.test(actor))return error('Sign in to use Friends.',403);
 const scope=await friendsScope(actor);
 let command={action:'list'};
 if(request.method==='POST'){
  if(request.headers.get('origin')!==env.ACCOUNT_BETA_ORIGIN)return error('Open Friends in PokéCommand to make changes.',403);
  if(request.headers.get('x-poke-friends-account')!==scope)return error('Sign-in changed. Refresh Friends before making changes.',409);
  command=await payload(request);if(!command)return error('Could not read this Friends action.',400);
 }else if(request.method!=='GET')return error('Method not allowed.',405);
 const namespace=env.ACCOUNT_BETA_COLLECTIONS;
 // Disjoint from account-beta-v1:full-stage:v1:<account> and restricted to the internal host.
 const store=namespace.get(namespace.idFromName('friends-pilot-v1'));
 const result=await store.fetch('https://friends-storage/action',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({actor:actor.toLowerCase(),command})});
 const scoped=new Headers(result.headers);scoped.set('x-poke-friends-account',scope);
 return new Response(result.body,{status:result.status,headers:scoped});
}

export function dispatchFriends(storage,actor,command,now=Date.now()){
 return storage.transactionSync(()=>{
  const sql=storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS '+TABLE+' (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL)');
  const raw=sql.exec('SELECT value FROM '+TABLE+' WHERE id=1').toArray()[0]?.value;
  const saved=raw?JSON.parse(raw):null;
  const state=saved?{profiles:new Map(saved.profiles),codes:new Map(saved.codes),relations:new Map(saved.relations),blocks:new Map(saved.blocks)}:newState();
  const attempts=new Map((saved?.attempts??[]).filter(([,times])=>times.some(t=>now-t<WINDOW)));
  const persist=()=>{
   const packed=JSON.stringify({profiles:[...state.profiles],codes:[...state.codes],relations:[...state.relations],blocks:[...state.blocks],attempts:[...attempts]});
   if(new TextEncoder().encode(packed).length>MAX_STATE)throw Error('Friends pilot is at capacity.');
   sql.exec('INSERT INTO '+TABLE+' VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',packed);
  };
  if(command.action==='request'){
   const times=(attempts.get(actor)??[]).filter(t=>now-t<WINDOW);
   if(times.length>=MAX_ATTEMPTS)return {status:429,body:{error:'Too many friend-code attempts. Try again in a few minutes.'}};
   if(!state.profiles.has(actor))return {status:403,body:{error:'Set up your Friends profile first.'}};
   attempts.set(actor,[...times,now]);
  }
  if(command.action==='enable'&&!state.profiles.has(actor)&&state.profiles.size>=MAX_PROFILES)
   return {status:503,body:{error:'The Friends pilot is full.'}};
  try{
   const body=applyFriends(state,actor,command);
   if(command.action!=='list')persist();
   return {status:200,body};
  }catch(e){
   if(!Number.isInteger(e.status))throw e;
   if(command.action==='request')persist(); // Failed exact-code lookups count too.
   return {status:e.status,body:{error:e.message}};
  }
 });
}
export async function internalFriends(request,storage){
 if(request.method!=='POST'||request.url!=='https://friends-storage/action')return error('Not found.',404);
 try{
  const {actor,command}=await request.json();
  if(typeof actor!=='string'||!identity.test(actor)||!command)return error('Not found.',404);
  const result=dispatchFriends(storage,actor,command);
  return json(result.body,result.status);
 }catch{return error('Friends is temporarily unavailable. No action was confirmed.',503);}
}
