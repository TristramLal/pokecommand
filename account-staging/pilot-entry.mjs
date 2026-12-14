import staging, {StagingCollection,StagingRehearsal} from './entry.mjs';

export {StagingCollection,StagingRehearsal};

function deny(status, message) {
 return new Response(message,{status,headers:{'cache-control':'no-store','content-type':'text/plain; charset=utf-8','x-robots-tag':'noindex, nofollow'}});
}
export function createSamplePilot(app) {
 return {async fetch(request,env,ctx) {
  const url=new URL(request.url);
  const allowed=new Set(String(env.PILOT_ALLOWED_EMAILS??'').split(',').map(value=>value.trim().toLowerCase()).filter(value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)));
  if(!env.STAGING_ORIGIN||url.origin!==env.STAGING_ORIGIN||!env.STAGING_ACCESS_AUD||!allowed.size)
   return deny(503,'The private pilot is not configured.');
  if(ctx?.access?.aud!==env.STAGING_ACCESS_AUD)return deny(403,'Private pilot sign-in is required.');
  let identity;
  try { identity=await ctx.access.getIdentity(); } catch {return deny(403,'Private pilot sign-in is required.');}
  if(typeof identity?.email!=='string'||!allowed.has(identity.email.toLowerCase())||identity.service_token_id||identity.service_token_status)
   return deny(403,'This account is not invited to the private pilot.');
  if(url.pathname==='/compare/'||url.pathname.startsWith('/private-import/'))
   return deny(404,'Only generated sample backups are available in this pilot.');
  const response=await app.fetch(request,env,ctx);
  if(url.pathname==='/'&&response.ok){
   const html=(await response.text())
    .replace('Private staging · synthetic data only','Private account pilot · sample data only')
    .replace(' <a href="/compare/">Compare your backup (read only)</a>','');
   return new Response(html,{status:response.status,headers:response.headers});
  }
  return response;
 }};
}
export default createSamplePilot(staging);
