// Candidate no-data check. Called only after the existing invite gate admits a human.
// No account store, CORS, script, token exchange, identifiers or alternate login.
export const transportPath='/regular-app-profile-check';
const parentOrigin='https://tristramlal.github.io';
const accountOrigin='https://pokecommand-invite-account-beta.tristram-b30.workers.dev';
const maxWindow=2*60*60*1000;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const baseline={'cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff',
 'x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'};
export function checkProfileTransport(request,env,identity,now=Date.now()){
 const expiry=typeof env.REGULAR_PROFILE_CHECK_UNTIL==='string'&&/^\d{13}$/.test(env.REGULAR_PROFILE_CHECK_UNTIL)
  ?Number(env.REGULAR_PROFILE_CHECK_UNTIL):0;
 if(request.method!=='GET'||request.url!==accountOrigin+transportPath||
    expiry<=now||expiry-now>maxWindow||
    typeof env.REGULAR_PROFILE_CHECK_OWNER!=='string'||!env.REGULAR_PROFILE_CHECK_OWNER||
    typeof identity?.email!=='string'||identity.email.toLowerCase()!==env.REGULAR_PROFILE_CHECK_OWNER||
    typeof identity.user_uuid!=='string'||!uuid.test(identity.user_uuid)||identity.service_token_id||identity.service_token_status)
  return new Response(null,{status:404,headers:{...baseline,'content-security-policy':"default-src 'none'; frame-ancestors 'none'"}});
 return new Response('<!doctype html><html lang="en-AU"><meta charset="utf-8"><title>Regular app sign-in check</title><p>Account sign-in reached this check. No trainer profile was opened.</p></html>',{headers:{...baseline,
  'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; frame-ancestors "+parentOrigin+"; base-uri 'none'; form-action 'none'"}});
}
