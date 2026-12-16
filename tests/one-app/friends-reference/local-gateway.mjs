import {isolatedSessionFixture} from './session-fixture.mjs';
export const appOrigin='http://127.0.0.1:8695';
export const gateOrigin='http://127.0.0.1:8697';
export const returnPath=appOrigin+'/pokecommand/account-return';
const common={'cache-control':'private, no-store','content-type':'application/json; charset=utf-8',
 'referrer-policy':'no-referrer','x-content-type-options':'nosniff','vary':'Origin'};
const routes=new Map([['/v1/redeem','POST'],['/v1/sign-out','POST'],['/v1/friends','GET']]);
const maxBody=2048, opaque=/^[A-Za-z0-9_-]{43}$/;
async function readBody(request){
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||!request.body)return null;
 const reader=request.body.getReader(),chunks=[];let count=0;
 try{
  for(;;){const item=await reader.read();if(item.done)break;count+=item.value.length;
   if(count>maxBody){void reader.cancel().catch(()=>{});return null;}chunks.push(item.value);}
  const text=new Uint8Array(count);let pos=0;for(const b of chunks){text.set(b,pos);pos+=b.length;}
  const obj=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(text));return obj&&!Array.isArray(obj)&&typeof obj==='object'?obj:null;
 }catch{return null;}finally{reader.releaseLock();}
}
function exact(body,fields){return !!body&&Object.keys(body).length===fields.length&&fields.every(k=>Object.hasOwn(body,k)&&typeof body[k]==='string');}
// Test harness only: exchange must validate provider state, issuer and PKCE server-side.
export function localGateway({exchange,readSampleFriends,sessions=isolatedSessionFixture()}){
 return {newAttempt(){const instance=sessions.newClient();return {instance,...sessions.start(instance)};},async fetch(request){
  const u=new URL(request.url),expected=routes.get(u.pathname),origin=request.headers.get('origin');
  const allowed=origin===appOrigin;
  const send=(status,value)=>new Response(JSON.stringify(value),{status,headers:{...common,...(allowed?{'access-control-allow-origin':appOrigin}:{})}});
  if(u.origin!==gateOrigin||u.search||!expected)return send(404,{error:'Not found'});
  if(!allowed)return send(403,{error:'Open the app to continue'});
  if(request.method==='OPTIONS'){
   const permitted=expected==='GET'?['authorization','x-pc-instance']:['content-type'];
   const asked=(request.headers.get('access-control-request-headers')??'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
   if(request.headers.get('access-control-request-method')!==expected||
    asked.length!==permitted.length||new Set(asked).size!==permitted.length||asked.some(x=>!permitted.includes(x)))return send(403,{error:'Request not allowed'});
   return new Response(null,{status:204,headers:{...common,'access-control-allow-origin':appOrigin,
    'access-control-allow-methods':expected,'access-control-allow-headers':permitted.join(', '),'vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
  }
  if(request.method!==expected)return send(405,{error:'Method not allowed'});
  try{
   if(u.pathname==='/v1/redeem'){
    const body=await readBody(request);
    if(!exact(body,['instance','state','code','verifier'])||!opaque.test(body.instance)||!opaque.test(body.state)||
      !opaque.test(body.verifier)||!body.code||body.code.length>512)return send(400,{error:'Invalid sign-in'});
    const result=await sessions.redeem({client:body.instance,state:body.state,callback:returnPath},
     ()=>exchange({code:body.code,verifier:body.verifier,redirectUri:returnPath,resource:gateOrigin+'/'}));
    return result?send(200,result):send(401,{error:'Sign in again'});
   }
   if(u.pathname==='/v1/sign-out'){
    const body=await readBody(request);
    if(!exact(body,['instance'])||!opaque.test(body.instance))return send(400,{error:'Invalid session'});
    sessions.signOut(body.instance);return send(200,{signedOut:true});
   }
   const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization')??'');
   const c=request.headers.get('x-pc-instance');
   const session=match&&sessions.read({token:match[1],client:c,resource:gateOrigin+'/',path:u.pathname,method:request.method});
   if(!session)return send(401,{error:'Sign in again'});
   const rows=await readSampleFriends(session.subject);
   // Refuse to return data if sign-out/replacement happened during the read.
   if(!sessions.read({token:match[1],client:c,resource:gateOrigin+'/',path:u.pathname,method:request.method}))return send(401,{error:'Sign in again'});
   const friends=rows.slice(0,100).filter(row=>typeof row.displayName==='string').map(row=>({displayName:row.displayName.slice(0,80)}));
   return send(200,{friends});
  }catch{return send(401,{error:'Sign in again'});} // no raw provider errors, credential logs, or identifiers
 }};
}
