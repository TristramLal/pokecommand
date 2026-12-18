// Transport contract for a separate, fictional-only iPhone rehearsal.
// The host must supply verified access and session adapters. No deploy entry point.
const root='/app/';
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="apple-mobile-web-app-title" content="PC Rehearsal"><link rel="manifest" href="/app/rehearsal.webmanifest"><link rel="apple-touch-icon" href="/app/icon-192.png"><title>PokéCommand Rehearsal</title><main><h1>PokéCommand Rehearsal</h1><p>Fictional accounts only. This does not connect to your regular app.</p><p id="profile" role="status"></p><form method="post" action="/app/sample/a"><button>Sign in as Sample A</button></form><form method="post" action="/app/sample/b"><button>Sign in as Sample B</button></form><form method="post" action="/app/sign-out"><button>Sign out</button></form></main><script src="/app/shell.js"></script>';
const manifest=JSON.stringify({name:'PokéCommand Rehearsal',short_name:'PC Rehearsal',id:'/app/iphone-rehearsal',start_url:root,scope:root,display:'standalone',icons:[{src:'/app/icon-192.png',sizes:'192x192',type:'image/png'}]});
const policy="default-src 'none'; script-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; worker-src 'none'";
function response(status,body=null,headers={}){
 return new Response(body,{status,headers:{
  'cache-control':'private, no-store','referrer-policy':'same-origin','x-content-type-options':'nosniff',
  'content-security-policy':policy,'x-robots-tag':'noindex, nofollow',...headers
 }});
}
export function rehearsalRouter({origin,deadline,clock=Date.now,authorize,signIn,signOut,profile,script,icon}){
 if(new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin)throw new TypeError('Exact HTTPS origin required');
 const shortWindow=()=>Number.isSafeInteger(deadline)&&deadline>clock()&&deadline-clock()<=2*60*60_000;
 const get={
  [root]:[html,'text/html; charset=utf-8'],
  '/app/rehearsal.webmanifest':[manifest,'application/manifest+json'],
  '/app/shell.js':[script,'text/javascript; charset=utf-8'],
  '/app/icon-192.png':[icon,'image/png']
 };
 return async request=>{
  const url=new URL(request.url),method=request.method;
  const site=request.headers.get('sec-fetch-site'),from=request.headers.get('origin');
  if(url.origin!==origin||url.search||url.hash)return response(404);
  if(!shortWindow())return response(410,'This rehearsal is closed.');
  const topLevel=method==='GET'&&url.pathname===root&&request.headers.get('sec-fetch-mode')==='navigate'&&request.headers.get('sec-fetch-dest')==='document';
  if(((site==='cross-site'||site==='same-site')&&!topLevel)||(from!==null&&from!==origin))return response(403);
  try{
   if(await authorize?.(request)!==true)return response(403);
   if(!shortWindow())return response(410,'This rehearsal is closed.');
   if(method==='GET'){
    if(url.pathname==='/app/account/profile'){
     const result=await profile(request);
     return shortWindow()?result:response(410,'This rehearsal is closed.');
    }
    if(Object.hasOwn(get,url.pathname)&&get[url.pathname][0]!=null)
      return response(200,get[url.pathname][0],{'content-type':get[url.pathname][1]});
   }
   if(method==='POST'&&['/app/sample/a','/app/sample/b','/app/sign-out'].includes(url.pathname)){
    if(from!==origin)return response(403);
    const cookie=await (url.pathname==='/app/sign-out'?signOut(request):signIn(url.pathname.at(-1),request));
    if(!shortWindow())return response(410,'This rehearsal is closed.');
    return response(303,null,{location:root,'set-cookie':cookie});
   }
   return response(404);
  }catch{return response(503)}
 };
}
