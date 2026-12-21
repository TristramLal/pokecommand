const buildPath='/account-app-build',scriptPath='/account-app-update.js';
const htmlAssets='<script src="'+scriptPath+'" defer></script>';
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'};
const okId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
export function accountAppUpdateRoute(request,build,script){
 const url=new URL(request.url);
 if(url.pathname!==buildPath&&url.pathname!==scriptPath)return null;
 if(request.method!=='GET'||url.search||url.hash)return new Response(null,{status:404,headers});
 if(!okId(build)||typeof script!=='string')return new Response(null,{status:503,headers});
 const json=url.pathname===buildPath;
 return new Response(json?JSON.stringify({build}):script,{headers:{...headers,'content-type':json?'application/json; charset=utf-8':'text/javascript; charset=utf-8'}});
}
export function addAccountAppUpdate(shell,build){
 if(!okId(build))throw new TypeError('Invalid account app build fingerprint');
 const settings="function settings(){modal('Settings & backups',";
 const badge=/<span id="appVersionBadge">Version \d+\.\d+\.\d+<\/span>/;
 if(!badge.test(shell)||shell.split(settings).length!==2||shell.split('</head>').length!==2||shell.split('</body>').length!==2)
  throw new Error('Where the account update control belongs has changed');
 return shell.replace('</head>','<meta name="pc-account-build-id" content="'+build+'"></head>')
  .replace(badge,'<span id="appVersionBadge">Build '+build.slice(0,8)+'</span>')
  .replace(settings,settings+"accountAppUpdateControls()+")
  .replace('</body>',htmlAssets+'</body>');
}
