// Presentation only: identity and allowlist decisions remain with the existing
// Worker. Never turn a failed sign-in into a success or an automatic retry.
const denied='Sign in again to open your account collection.';
const page='<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in to PokéCommand</title><main><h1>Sign in again</h1><p>PokéCommand couldn’t verify your sign-in. This screen hasn’t changed your saved collection.</p><p><a href="/?collection=1">Try opening PokéCommand again</a></p><p>If this screen comes back, open the signed-in app link in Chrome and sign in there. You don’t need to reinstall the app or remove your Home Screen icon.</p></main></html>';
export function addAccountOpenHelp(app){
 return {async fetch(request,env,ctx){
  const response=await app.fetch(request,env,ctx);
  const url=new URL(request.url);
  if(response.status!==403||request.method!=='GET'||url.origin!==env.ACCOUNT_BETA_ORIGIN||
     url.pathname!=='/'||url.search!=='?collection=1'||
     !(request.headers.get('sec-fetch-mode')==='navigate'||/(?:^|[, ])text\/html(?:[;, ]|$)/i.test(request.headers.get('accept')??''))||
     !/^text\/plain\b/i.test(response.headers.get('content-type')??''))return response;
  if(await response.clone().text()!==denied)return response;
  const headers=new Headers(response.headers);
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','private, no-store');
  headers.set('content-security-policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  headers.delete('content-length');
  return new Response(page,{status:403,headers});
 }};
}
