// Default to the incumbent byte-for-byte app; only the approved invite opens the new candidate.
function address(value){return typeof value==='string'?value.trim().toLowerCase():'';}
export function selectAccountRelease(incumbent,candidate){
 return {async fetch(request,env,ctx){
  const owner=address(env.ACCOUNT_INSTALL_ALLOWED_EMAIL);
  if(owner&&env.ACCOUNT_BETA_ENABLED==='true'&&ctx?.access?.aud&&ctx.access.aud===env.ACCOUNT_BETA_AUD&&
     new URL(request.url).origin===env.ACCOUNT_BETA_ORIGIN){
   const invited=String(env.ACCOUNT_BETA_ALLOWED_EMAILS??'').split(',').some(email=>address(email)===owner);
   let identity;
   if(invited){try{identity=await ctx.access.getIdentity()}catch{}}
   if(identity?.user_uuid&&address(identity.email)===owner&&!identity.service_token_id&&!identity.service_token_status)
    return candidate.fetch(request,env,ctx);
  }
  return incumbent.fetch(request,env,ctx);
 }};
}
