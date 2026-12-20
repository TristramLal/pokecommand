// Share the installed app with already admitted human invitees; keep the fallback when disabled.
function address(value){return typeof value==='string'?value.trim().toLowerCase():'';}
export function selectAccountRelease(incumbent,candidate){
 return {async fetch(request,env,ctx){
  const owner=address(env.ACCOUNT_INSTALL_ALLOWED_EMAIL);
  if(owner&&env.ACCOUNT_BETA_ENABLED==='true'&&ctx?.access?.aud&&ctx.access.aud===env.ACCOUNT_BETA_AUD&&
     new URL(request.url).origin===env.ACCOUNT_BETA_ORIGIN){
   const invites=new Set(String(env.ACCOUNT_BETA_ALLOWED_EMAILS??'').split(',').map(address)
    .filter(email=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)));
   let identity;
   if(invites.has(owner)){try{identity=await ctx.access.getIdentity()}catch{}}
   if(identity?.user_uuid&&invites.has(address(identity.email))&&!identity.service_token_id&&!identity.service_token_status)
    return candidate.fetch(request,env,ctx);
  }
  return incumbent.fetch(request,env,ctx);
 }};
}
