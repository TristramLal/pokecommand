import {confirmedDeleteHeader, readConfirmedDeleteHeader, serveConfirmedDelete} from './confirmed-delete.mjs';
import {accountAppUpdateRoute,addAccountAppUpdate} from './account-app-update.mjs';
import {tidyOwnerAccountPanel} from './account-panel.mjs';
import {cacheVerifiedOcrModels} from './ocr-model-cache.mjs';
import {pinnedPackageReader} from './ocr-package-source.mjs';
import {privateOcrReader} from './private-ocr-assets.mjs';
import {servePinnedOcr,bundledOcrReader} from './pinned-ocr.mjs';
import {installAssets,attachInstallMetadata} from './install-routes.mjs';
import {checkProfileTransport,transportPath} from './profile-transport-check.mjs';
import staging,{StagingCollection} from './entry.mjs';
import {ASSETS,ACCOUNT_OCR_BUNDLE,ACCOUNT_INSTALL_ICON_B64,ACCOUNT_APP_BUILD_ID,ACCOUNT_APP_UPDATE_SCRIPT} from './bundle.mjs';
import {forwardFriends,internalFriends} from './friends/transport.mjs';
export class AccountBetaCollection extends StagingCollection {
 constructor(state){super(state,{originalsOnly:true});this.friendStorage=state.storage;}
 async fetch(request){
  const deletion=await serveConfirmedDelete(request,this.importer);
  if(deletion)return deletion;
  if(new URL(request.url).origin==='https://friends-storage')return internalFriends(request,this.friendStorage);
  return super.fetch(request);
 }
}

const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'};
const send=(body,status=200,html=false)=>new Response(body,{status,headers:{...headers,
 'content-type':html?'text/html; charset=utf-8':'text/plain; charset=utf-8',
 ...(html?{'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}:{})}});
const welcome='<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PokéCommand account beta</title><style>body{background:#172f48;color:#eef8ff;font:1.05rem/1.6 system-ui;max-width:33rem;margin:auto;padding:1.2rem}a{color:#a7f2ec}</style><h1>Invite-only account beta</h1><p>This is a separate account collection. Your original PokéCommand and its offline collection stay on your device. Nothing is copied or uploaded by signing in. A new account starts empty.</p><p><a href="/?collection=1">Open my account collection</a></p><p><a href="/compare/">Preview an existing backup (read only)</a></p><p><a href="https://tristramlal.github.io/pokecommand/" rel="noreferrer">Return to local PokéCommand</a></p></html>';
export function createAccountBeta(app,{installIcon=null,readOcrBytes=null}={}){
 return {async fetch(request,env,ctx){
  const url=new URL(request.url);
  const allow=new Set(String(env.ACCOUNT_BETA_ALLOWED_EMAILS??'').split(',').map(s=>s.trim().toLowerCase()).filter(s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)));
  if(env.ACCOUNT_BETA_ENABLED!=='true'||!allow.size||url.origin!==env.ACCOUNT_BETA_ORIGIN||
     !env.ACCOUNT_BETA_AUD||!env.ACCOUNT_BETA_COLLECTIONS)
   return send('The invite-only account beta is not available.',503);
  if(ctx?.access?.aud!==env.ACCOUNT_BETA_AUD)return send('Sign in again to open your account collection.',403);
  let id;
  try{id=await ctx.access.getIdentity()}catch{return send('Sign in again to open your account collection.',403)}
  if(!id?.user_uuid||typeof id.email!=='string'||!allow.has(id.email.toLowerCase())||id.service_token_id||id.service_token_status)
   return send('This sign-in is not on the invite list.',403);
  const ocrReader=readOcrBytes??(env.ACCOUNT_OCR_SOURCE==='pinned-packages'
   ?cacheVerifiedOcrModels(pinnedPackageReader(),env.ACCOUNT_BETA_ORIGIN,{
     cacheStorage:globalThis.caches,waitUntil:typeof ctx.waitUntil==='function'?ctx.waitUntil.bind(ctx):null})
   :privateOcrReader(env.ACCOUNT_OCR_ASSETS));
  const ocr=await servePinnedOcr(request,bundledOcrReader(ACCOUNT_OCR_BUNDLE,ocrReader));
  if(ocr)return ocr;
  const installAllowed=typeof env.ACCOUNT_INSTALL_ALLOWED_EMAIL==='string'&&
   env.ACCOUNT_INSTALL_ALLOWED_EMAIL.trim().toLowerCase()===id.email.toLowerCase();
  const approvedIcon=installIcon??(installAllowed?Uint8Array.from(atob(ACCOUNT_INSTALL_ICON_B64),c=>c.charCodeAt(0)):null);
  if(approvedIcon){
   const update=accountAppUpdateRoute(request,ACCOUNT_APP_BUILD_ID,ACCOUNT_APP_UPDATE_SCRIPT);
   if(update)return update;
   const install=installAssets(request,approvedIcon);
   if(install)return install;
  }
  if(url.pathname===transportPath)return checkProfileTransport(request,env,id);
  // Only the existing invite-only production origin defaults to on. Tests must opt in.
  const friendsEnabled=env.ACCOUNT_FRIENDS_ENABLED==='true'||(
   env.ACCOUNT_FRIENDS_ENABLED===undefined&&url.origin==='https://pokecommand-invite-account-beta.tristram-b30.workers.dev');
  if(url.pathname==='/friends/'||url.pathname==='/friends/ui.js'){
   if(!friendsEnabled)return send('Friends is not available yet.',404);
   if(request.method!=='GET')return send('Method not allowed.',405);
   const html=url.pathname==='/friends/';
   return new Response(ASSETS[url.pathname],{headers:{...headers,
    'content-type':html?'text/html; charset=utf-8':'text/javascript; charset=utf-8',
    'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
  }
  if(url.pathname==='/friends/state'){
   if(!friendsEnabled)return send('Friends is not available yet.',404);
   return forwardFriends(request,env,id.user_uuid);
  }
  if(/^\/(?:private-import|rehearsal|import-lab)(?:\/|$)/.test(url.pathname))
   return send('Backup transfers and sample labs are not enabled in the account beta.',404);
  const comparing=url.pathname==='/compare/';
  if(comparing&&request.method!=='GET')return send('Backup preview is read only.',405);
  if(request.method==='GET'&&url.pathname==='/'&&url.searchParams.get('collection')!=='1')
   return send(welcome,200,true); // A sign-in/landing view does not touch account storage.
  const store=env.ACCOUNT_BETA_COLLECTIONS;
  const deletionHeader=url.pathname==='/metadata'&&request.method==='PUT'?request.headers.get(confirmedDeleteHeader):null;
  let confirmed=null;
  if(deletionHeader!==null){
   if(!approvedIcon)return send('This deletion flow is not available here.',403);
   try{confirmed=readConfirmedDeleteHeader(deletionHeader);}
   catch{return send('The appraisal deletion was not confirmed. Nothing was saved.',400);}
  }
  const scopes={idFromName:name=>store.idFromName('account-beta-v1:'+name),get:key=>{
   const stub=store.get(key);
   if(!confirmed)return stub;
   return {fetch(target,init){
    if(target!=='https://staging-storage/metadata'||init?.method!=='PUT')
     return new Response(null,{status:400,headers});
    return stub.fetch('https://staging-storage/confirmed-delete',{...init,headers:{[confirmedDeleteHeader]:deletionHeader}});
   }};
  }};
  const response=await app.fetch(request,{STAGING_ORIGIN:env.ACCOUNT_BETA_ORIGIN,
   STAGING_ACCESS_AUD:env.ACCOUNT_BETA_AUD,STAGING_COLLECTIONS:scopes},ctx);
  if(comparing&&response.ok){
   // Keep the original hashed script intact, and refuse to render without its offline policy.
   if(!response.headers.get('content-security-policy')?.includes("connect-src 'none'"))
    return send('The offline backup preview is not available.',503);
   const raw=await response.text();
   const marker=raw.indexOf('<script id="comparison-snapshot"');
   if(marker<0)return send('The offline backup preview is not available.',503);
   const body=raw.slice(0,marker)
    .replace('Compare your saved JSON with the signed-in <strong>private staging account</strong>, not the live app. Your backup stays on this device. This page cannot transfer anything or change either collection.',
     'Preview your saved JSON against the <strong>account beta collection</strong>. Your backup stays on this device. Nothing can be uploaded, imported, or changed here. You can clear the results or leave at any time.')
    .replace('Would add','Not in the saved account')
    .replace('Back to private staging','Leave preview and return to account beta')+raw.slice(marker);
   return new Response(body,{status:response.status,headers:response.headers});
  }
  if(request.method==='GET'&&url.pathname==='/'&&response.ok){
   const page=ASSETS['/friends/'];
   const inner=page.match(/<main>[\s\S]*?<h1>Friends<\/h1>([\s\S]*?)<\/main>/)?.[1];
   const inline=inner?'<section id="friendsInline" hidden aria-labelledby="friendsInlineHeading"><button class="secondary" id="friendsInlineBack" type="button">Back to PokéCommand</button><h1 id="friendsInlineHeading" tabindex="-1">Friends</h1>'+inner+'</section>':'';
   const body=(await response.text())
    .replace('<main id="view"></main>',friendsEnabled?'<main id="view"></main>'+inline:'<main id="view"></main>')
    .replace('</body>',friendsEnabled&&inline?'<script src="/friends/ui.js" defer></script></body>':'</body>')
    .replace(/(<aside id="stage-panel">[^]*?<\/aside>)(<header>[^]*?<\/header>)/,(_,panel,header)=>
      header.replace(/Staging · (0\.13\.[0-9]+)/,'Version $1')
        .replace('<div class="header-actions">','<div class="header-actions"><button id="stage-account-toggle" type="button" class="secondary" aria-controls="stage-panel" aria-expanded="false">Account</button>')+
      panel.replace('<aside id="stage-panel">','<aside id="stage-panel" hidden>'))
    .replace('Private staging · synthetic data only','Invite-only account beta')
    .replace('Use test Pokémon only. This copy is separate from the live app. Save a test snapshot before leaving.',
             'This is your separate account collection. Your device-local collection is unchanged.')
    .replace('Checking this staging sign-in…','Checking your account sign-in…')
    .replace('<a href="/">Reopen staging</a>', approvedIcon
      ? '<a id="account-beta-reopen" data-pc-same-app href="/?collection=1">Reopen PokéCommand</a>'
      : '<a id="account-beta-reopen" href="/">Reopen account beta</a>')
    .replace('Save test snapshot</button>','Save to account</button>')
    .replace('Use Save test snapshot to keep this staging profile.',
             'Select Save profile, then Save to account to see it on your other devices. No Pokémon GO sign-in needed.')
    .replace('Prepare staging backup</button>','Prepare account backup</button>')
    .replace('Download staging JSON</a>','Download account JSON</a>')
    .replace(' <a href="/compare/">Compare your backup (read only)</a>','')
    .replace('<p id="stage-status"',friendsEnabled?'<p><button id="friendsInlineOpen" aria-controls="friendsInline" class="secondary" type="button">Friends</button></p><p id="stage-status"':'<p id="stage-status"')
    .replace('<p id="stage-status"', '<p><a href="/">Account beta welcome</a> · <a href="https://tristramlal.github.io/pokecommand/" rel="noreferrer">Return to local PokéCommand</a></p><p id="stage-draft-review" hidden><a href="/?collection=1" target="_blank" rel="noopener noreferrer">Open saved account in a new tab</a>. Keep this tab open to refer to your unsaved edits. Closing or reloading it discards them. Opening the saved account does not copy or merge them.</p><p id="stage-status"')
    .replace('<h3>Generated backups only</h3>','<h3>Invite-only account</h3>')
    .replace('Do not use your real PokéCommand backup here. To export your saved staging copy, use Prepare staging backup at the top of the page.','This is separate from your offline collection. Open Account to save, check your other devices or download an account backup.')
    .replace('Use a generated sample to test backup recovery, or open the separate 24 MiB rehearsal.','Existing device collections are not copied automatically.')
    .replace(/<p><button[^>]*>Go to sample backups<\/button> <a href="\/rehearsal\/">Open large backup rehearsal<\/a><\/p>/,'')
    .replace('</style>','#friendsInline{max-width:64rem;margin:0 auto;padding:12px 14px 6rem}#friendsInline[hidden],main#view[hidden]{display:none!important}#friendsInline .actions{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem} #friendsInline button,#friendsInline input{min-height:44px;max-width:100%} #friendsInline code{overflow-wrap:anywhere;user-select:all} #friendsInline .name{overflow-wrap:anywhere;font-weight:700} #stage-panel[hidden]{display:none} #stage-sample-preview,#stage-batch-preview,#stage-mixed-preview,#stage-destination-preview,a[href="/rehearsal/"],a[href="/import-lab/"]{display:none!important}</style>');
   const deleteAction="if(collectionCanWrite()&&confirm('Delete '+p.name+' from your collection? This cannot be undone.')){data.pokemon=data.pokemon.filter(x=>x.id!==id);save()}";
   const markedDelete=approvedIcon?body.replace(deleteAction,
    "if(collectionCanWrite()&&confirm(stagePokemonDeletePrompt(p))){stageMarkConfirmedDelete(id);data.pokemon=data.pokemon.filter(x=>x.id!==id);save()}"):body;
   const painted=new Response(approvedIcon?addAccountAppUpdate(tidyOwnerAccountPanel(markedDelete),ACCOUNT_APP_BUILD_ID):body,{status:response.status,headers:response.headers});
   return approvedIcon?attachInstallMetadata(request,painted):painted;
  }
  if(request.method==='GET'&&url.pathname==='/stage-client.js'&&response.ok){
   const body=(await response.text()).replaceAll('Save test snapshot','Save to account')
    .replaceAll('Test snapshot saved.','Account collection saved.')
    .replaceAll('pokecommand-private-staging-r','pokecommand-account-r')
    .replaceAll('Preparing a backup of the saved staging copy…','Preparing a backup of the saved account…')
    .replaceAll('Staging backup ready:','Account backup ready:')
    .replaceAll('Checking this staging sign-in…','Checking your account sign-in…')
    .replaceAll('This staging session ended. Reopen staging to continue.','This account session ended. Reopen account beta to continue.')
    .replaceAll('Staging is locked while offline or signed out. Reopen staging or try again.','Your account is locked while offline or signed out. Reopen account beta or try again.')
    .replaceAll('Leave staging without saving your test changes?','Leave the account beta without saving your changes?')
    .replaceAll('Unsaved staging changes are still here. Save or finish them before checking for another device’s changes.','Your unsaved edits are still here. Open the saved account in a new tab to see the latest save without closing this draft.')
    .replaceAll('Checking for saved staging changes…','Checking for saves from your other devices…')
    .replaceAll('Could not check the saved staging copy. Nothing was changed.','Couldn’t check for saves from your other devices. Nothing changed. Try again.')
    .replaceAll('Could not verify the saved staging copy. Nothing was changed.','Couldn’t verify the latest account save. Nothing changed. Try again.')
    .replaceAll('Staging changed during the check. Try again.','Your account changed during the check. Try again.')
    .replaceAll('You have the latest saved staging copy.','You have the latest saved account collection.')
    .replaceAll('Opening the newer saved staging copy…','Opening the newer saved account collection…');
   return new Response(body,{status:response.status,headers:response.headers});
  }
  return response;
 }};
}
export default createAccountBeta(staging);
