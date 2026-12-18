// Installation metadata belongs after the existing invite/session gate.
const manifestPath='/account.webmanifest',iconPath='/account-icon.png';
// iOS may fetch Home Screen artwork without the account session. Reuse only the
// original public artwork at its immutable revision; account routes stay private.
const publicArtwork='https://raw.githubusercontent.com/TristramLal/pokecommand/b143429a2b4419ce26977ec422f525e1b31a0619/';
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'};
const config={
 name:'PokéCommand Account',short_name:'PokéCommand Account',
 id:'/signed-in-pokecommand',start_url:'/?collection=1',scope:'/',display:'standalone',
 background_color:'#090c1c',theme_color:'#11122b',
 icons:[{src:publicArtwork+'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
  {src:publicArtwork+'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]
};
const installTags='<link rel="manifest" href="'+manifestPath+'" crossorigin="use-credentials"><link rel="apple-touch-icon" sizes="180x180" href="'+publicArtwork+'icon-180.png">';
export function installAssets(request,icon){
 const url=new URL(request.url);
 if(url.pathname!==manifestPath&&url.pathname!==iconPath)return null;
 if(request.method!=='GET'||url.search||url.hash)return new Response(null,{status:404,headers});
 if(url.pathname===manifestPath)return new Response(JSON.stringify(config),{headers:{...headers,'content-type':'application/manifest+json'}});
 if(!icon||!icon.byteLength)return new Response(null,{status:503,headers});
 return new Response(icon,{headers:{...headers,'content-type':'image/png'}});
}
export async function attachInstallMetadata(request,response){
 const url=new URL(request.url);
 if(request.method!=='GET'||url.pathname!=='/'||url.search!=='?collection=1'||!response.ok||
    !/^text\/html\b/i.test(response.headers.get('content-type')||''))return response;
 const policy=response.headers.get('content-security-policy');
 if(!policy||!policy.includes("frame-ancestors 'none'"))throw new Error('Account shell policy missing');
 const html=await response.text();
 if((html.match(/<\/head>/gi)||[]).length!==1||/rel=["']manifest["']/.test(html))throw new Error('Account manifest insertion boundary failed');
 const updatedPolicy=policy.split(';').map(s=>s.trim()).filter(Boolean);
 if(updatedPolicy.some(s=>/^manifest-src\b/i.test(s)))throw new Error('Unexpected account manifest policy');
 // Do not change the existing script, asset, frame or network rules.
 const output=new Headers(response.headers);
 output.set('content-security-policy',[...updatedPolicy,"manifest-src 'self'"].join('; '));
 output.set('cache-control','private, no-store');
 output.delete('content-length');
 output.delete('etag');
 return new Response(html.replace(/<\/head>/i,installTags+'</head>'),{status:response.status,headers:output});
}
