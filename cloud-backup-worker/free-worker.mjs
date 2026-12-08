import {DurableObject} from 'cloudflare:workers';
const LIMIT=1024*1024, STORAGE_CAP=400*1024*1024;
const route='/v1/pokemon';
const isHex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const isTag=s=>typeof s==='string'&&/^"[0-9a-f]{32}"$/.test(s);
async function authMatches(header,digest){
 const token=header?.startsWith('Bearer ')?header.slice(7):null;
 if(!isHex(token)||!isHex(digest))return false;
 const asHex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
 const encoder=new TextEncoder();
 // Verification is hashed again so the value pasted into pairing is never published.
 const fingerprint=asHex(await crypto.subtle.digest('SHA-256',encoder.encode(token)));
 const actual=asHex(await crypto.subtle.digest('SHA-256',encoder.encode(fingerprint)));
 let diff=0;
 for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^digest.charCodeAt(i);
 return diff===0;
}
async function boundedBody(request){
 const length=Number(request.headers.get('Content-Length'));
 if(!request.body||length>LIMIT)return null;
 const chunks=[],reader=request.body.getReader();
 let size=0;
 try{
  for(;;){
   const {value,done}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>LIMIT){await reader.cancel();return null}
   chunks.push(value);
  }
 }finally{reader.releaseLock()}
 if(size<30)return null;
 const wire=new Uint8Array(size);
 let at=0;
 for(const part of chunks){wire.set(part,at);at+=part.byteLength}
 return wire[0]===1?wire.buffer:null;
}
export class PokemonBackupStore extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);
  this.state=ctx.storage;
  this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS snapshots (seq INTEGER PRIMARY KEY AUTOINCREMENT, tag TEXT NOT NULL UNIQUE, blob BLOB NOT NULL, total_bytes INTEGER NOT NULL)');
 }
 async fetch(request){
  if(request.method==='GET'){
   const row=this.sql.exec('SELECT tag, blob FROM snapshots ORDER BY seq DESC LIMIT 1').toArray()[0];
   return row?new Response(row.blob,{headers:{'Content-Type':'application/octet-stream',ETag:row.tag}}):new Response(null,{status:404});
  }
  if(request.method!=='PUT')return new Response(null,{status:405});
  const previous=request.headers.get('If-Match'),create=request.headers.get('If-None-Match')==='*';
  const bytes=await boundedBody(request);
  if(!bytes)return new Response(null,{status:413});
  // The old encrypted version is retained. Test the predecessor and insert
  // the new version atomically so two devices cannot overwrite each other.
  const change=this.state.transactionSync(()=>{
   const current=this.sql.exec('SELECT tag, total_bytes FROM snapshots ORDER BY seq DESC LIMIT 1').toArray()[0];
   if(create?!!current:!current||current.tag!==previous)return {status:412};
   const total=(current?.total_bytes||0)+bytes.byteLength;
   if(total>STORAGE_CAP)return {status:507};
   const tag='"'+crypto.randomUUID().replaceAll('-','')+'"';
   this.sql.exec('INSERT INTO snapshots(tag,blob,total_bytes) VALUES (?,?,?)',tag,bytes,total);
   return {status:201,tag};
  });
  return new Response(null,{status:change.status,headers:change.tag?{ETag:change.tag}:{}});
 }
}
export default {async fetch(request,env){
 const origin=request.headers.get('Origin');
 if(!env.ALLOWED_ORIGIN||origin!==env.ALLOWED_ORIGIN||new URL(request.url).pathname!==route)return new Response(null,{status:404});
 const headers={'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store',Vary:'Origin','X-Poke-Backup-Setup':isHex(env.BACKUP_PAIRING_VERIFIER)||isHex(env.BACKUP_PAIRING_NEXT)?'paired-v2':'unpaired-v2','X-Poke-Backup-Replacement':isHex(env.BACKUP_PAIRING_NEXT)?'ready':'off'};
 const fail=status=>new Response(null,{status,headers});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,
  'Access-Control-Allow-Methods':'GET, PUT, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, If-Match, If-None-Match'}});
 const credential=request.headers.get('Authorization');
 const vault=await authMatches(credential,env.BACKUP_PAIRING_NEXT)?'pokecommand-private-v2':
  await authMatches(credential,env.BACKUP_PAIRING_VERIFIER)?'pokecommand-private-v1':null;
 if(!vault)return fail(401);
 if(request.method==='PUT'){
  if(request.headers.get('Content-Type')!=='application/octet-stream')return fail(415);
  const match=request.headers.get('If-Match'),none=request.headers.get('If-None-Match');
  if(!((match===null&&none==='*')||(isTag(match)&&none===null)))return fail(428);
 }else if(request.method!=='GET')return fail(405);
 const result=await env.COLLECTION.getByName(vault).fetch(request);
 const response=new Headers(result.headers);
 for(const [key,value] of Object.entries(headers))response.set(key,value);
 response.set('Access-Control-Expose-Headers','ETag');
 return new Response(result.body,{status:result.status,headers:response});
}};
