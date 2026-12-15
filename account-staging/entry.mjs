import {createStagingWorker, StagingCollection} from './worker.mjs';
import {SHELL, ASSETS, COMPARE_PAGE, COMPARE_HASH} from './bundle.mjs';
import StagePhotoFormat from './photo-format.js';
import CompareCore from './compare-core.js';
import {SampleCore} from './rehearsal/core.mjs';
import {durableDriver} from './rehearsal/cloud-driver.mjs';
import {createSyntheticRoute} from './rehearsal/route.mjs';
const base = {
  'cache-control':'private, no-store',
  'x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow',
  'referrer-policy':'same-origin'
};
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://raw.githubusercontent.com",
  "media-src 'self' blob:",
  "connect-src 'self' https://pogoapi.net https://pokelitee.github.io https://cdn.jsdelivr.net https://tessdata.projectnaptha.com",
  "worker-src blob:",
  "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"
].join('; ');
function renderApp(account, {revision,snapshot,chunked=false}) {
  const payload=JSON.stringify({account,revision,snapshot,chunked}).replace(/</g,'\\u003c');
  return new Response(SHELL.replace('__STAGING_BOOT__',()=>payload), {headers:{
    ...base,'content-type':'text/html; charset=utf-8','content-security-policy':CSP
  }});
}
async function renderComparison(email,{revision,snapshot}) {
  const salt=CompareCore.randomSalt();
  const index=await CompareCore.index(snapshot,salt,StagePhotoFormat,false,true,true);
  const split=email.lastIndexOf('@');
  const label=split>0?email.slice(0,1)+'…'+email.slice(split):'Private staging account';
  const payload=JSON.stringify({label,revision,salt,index,at:Date.now()}).replace(/</g,'\\u003c');
  return new Response(COMPARE_PAGE.replace('__COMPARISON_SNAPSHOT__',()=>payload),{headers:{
    ...base,'content-type':'text/html; charset=utf-8',
    'content-security-policy':"default-src 'none'; script-src 'sha256-"+COMPARE_HASH+"'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    'cross-origin-opener-policy':'same-origin',
  }});
}
function asset(path) {
  if (!Object.hasOwn(ASSETS,path)) return null;
  const page=path==='/rehearsal/'||path==='/import-lab/'||path==='/private-import/';
  return new Response(ASSETS[path],{headers:{...base,...(page?{'content-security-policy':path==='/private-import/'?"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'":CSP}:{}),
    'content-type':page?'text/html; charset=utf-8':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.json')?'application/json; charset=utf-8':'application/javascript; charset=utf-8'}});
}
export default createStagingWorker({renderApp,asset,renderComparison});
export {StagingCollection};

// Separate synthetic-only namespace. Its writes never reach the snapshot or live backup classes.
export class StagingRehearsal {
  constructor(state){this.route=createSyntheticRoute(new SampleCore(durableDriver(state.storage)));}
  fetch(request){return this.route(request);}
}
