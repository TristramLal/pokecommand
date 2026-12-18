// Candidate for a separately protected, temporary sample-only Worker, not production.
import {DurableObject} from 'cloudflare:workers';
import {firstPartyProfile} from '../profile-route.mjs';
import {rehearsalRouter} from './router.mjs';
import {rehearsalSessions,samples} from './hosted-session.mjs';
import {ownerAccess} from './owner-access.mjs';
import {previewScript,previewIcon} from './preview-assets.mjs';

const bindingName='temporary-fictional-preview-v1';
const cookieName='__Host-pc-rehearsal';
function storeRequest(path,request,method='GET'){
 const headers=new Headers();
 const sample=(request.headers.get('cookie')??'').split(';').map(segment=>segment.trim())
  .filter(segment=>segment.startsWith(cookieName+'='));
 if(sample.length===1)headers.set('cookie',sample[0]);
 // No real provider headers, cookies, bodies or user details cross into the sample store.
 return new Request('https://rehearsal-store.invalid/'+path,{method,headers});
}
const closed=()=>new Response(null,{status:503,headers:{'cache-control':'private, no-store'}});
export class PrivateRehearsalSessions extends DurableObject {
 state(){return rehearsalSessions({storage:this.ctx.storage,deadline:Number(this.env.REHEARSAL_UNTIL)});}
 async fetch(req){
  const url=new URL(req.url),s=this.state();
  if(url.origin!=='https://rehearsal-store.invalid'||url.search)return new Response(null,{status:404});
  if(req.method==='GET'&&url.pathname==='/read')return Response.json(await s.read(req));
  if(req.method==='POST'&&['/open/a','/open/b','/close'].includes(url.pathname)){
   const cookie=url.pathname==='/close'?await s.close(req):await s.open(url.pathname.at(-1));
   return new Response(null,{status:204,headers:{'set-cookie':cookie}});
  }
  return new Response(null,{status:404});
 }
 async alarm(){await this.state().alarm();}
}
export default {async fetch(request,env,ctx){
 try{
  const origin=env.REHEARSAL_ORIGIN,deadline=Number(env.REHEARSAL_UNTIL);
  const gate=ownerAccess({access:ctx.access,privateAudience:env.REHEARSAL_ACCESS_AUD,ownerEmail:env.REHEARSAL_OWNER});
  let store;
  const stub=()=>store??=env.FICTIONAL_REHEARSAL_STORE.get(env.FICTIONAL_REHEARSAL_STORE.idFromName(bindingName));
  async function mint(path,req){
   const response=await stub().fetch(storeRequest(path,req,'POST'));
   const cookie=response.headers.get('set-cookie');
   if(!response.ok||!cookie)throw new Error('Unable to update sample session');
   return cookie;
  }
  const router=rehearsalRouter({
   origin,deadline,authorize:gate,
   profile:firstPartyProfile({
    origin,
    readSession:async req=>{
     const response=await stub().fetch(storeRequest('read',req));
     if(!response.ok)throw new Error('Sample session unavailable');
     return response.json();
    },
    readProfile:async subject=>subject===samples.a?{version:1,name:'Sample Eevee',level:42}:null
   }),
   signIn:(key,req)=>mint('open/'+key,req),
   signOut:req=>mint('close',req),
   script:previewScript,icon:previewIcon
  });
  return await router(request);
 }catch{return closed()}
}};
