// Local prototype: same-origin read only. Provider/session store are injected.
import {profileProjection} from './trainer-projection.mjs';
const route='/app/account/profile';
const common={'cache-control':'private, no-store','x-content-type-options':'nosniff',
 'referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; frame-ancestors 'none'"};
const reply=(status,profile)=>new Response(profile===undefined?null:JSON.stringify(profile),{
 status,headers:{...common,...(profile===undefined?{}:{'content-type':'application/json; charset=utf-8'})}});
export function firstPartyProfile({origin,readSession,readProfile,clock=Date.now}){
 if(new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin)throw new TypeError('Exact HTTPS origin required');
 const valid=s=>s?.allowed===true&&typeof s.subject==='string'&&
 /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s.subject)&&
 typeof s.generation==='string'&&s.generation.length>0&&Number.isFinite(s.expiresAt)&&s.expiresAt>clock();
 return async req=>{
  if(req.method!=='GET'||req.url!==origin+route)return reply(404);
  if(req.headers.get('Sec-Fetch-Site')==='cross-site'||req.headers.get('Sec-Fetch-Site')==='same-site'||
     (req.headers.has('Origin')&&req.headers.get('Origin')!==origin))return reply(403);
  try{
   const before=await readSession(req);
   if(!valid(before))return reply(401);
   const profile=profileProjection(await readProfile(before.subject));
   const after=await readSession(req);
   if(!valid(before)||!valid(after)||before.subject!==after.subject||before.generation!==after.generation)return reply(401);
   return reply(200,{profile});
  }catch{return reply(503)}
 };
}
