// This contains only hash-pinned public vendor bytes. It is not used for any
// account, scan, or session response, and it does not participate in routing.
import {OCR_PINS,matchesPinnedOcr} from './pinned-ocr.mjs';
const names=new Set(['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz']);

async function readSized(response,size){
 if(!response?.ok||!response.body||response.headers.get('content-length')!==String(size))return null;
 const reader=response.body.getReader(),bytes=new Uint8Array(size);let at=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return at===size?bytes:null;
   if(!(value instanceof Uint8Array)||value.byteLength>size-at){await reader.cancel();return null;}
   bytes.set(value,at);at+=value.byteLength;
  }
 }finally{reader.releaseLock();}
}

export function cacheVerifiedOcrModels(remote,origin,{cacheStorage,waitUntil}={}){
 if(typeof cacheStorage?.open!=='function'||typeof waitUntil!=='function')return remote;
 return async(name,size)=>{
  if(!names.has(name)||OCR_PINS[name][0]!==size)return null;
  // Construct from only the fixed public model pin and the validated app origin.
  // Never pass the incoming request, credentials, query string, or identity.
  const key=new Request(new URL('/__pokecmd_internal_model_cache/'+OCR_PINS[name][1],origin),{method:'GET'});
  let cache;
  try{
   cache=await cacheStorage.open('pokecmd-public-ocr-models-v1');
   const saved=await readSized(await cache.match(key),size);
   if(await matchesPinnedOcr(name,saved))return saved;
  }catch{}
  const data=await remote(name,size);
  if(!await matchesPinnedOcr(name,data))return null;
  if(cache){
   const value=new Response(data,{headers:{'content-length':String(size),'content-type':'application/octet-stream','cache-control':'public, max-age=86400, immutable'}});
   try{waitUntil(cache.put(key,value).catch(()=>{}));}catch{}
  }
  return data;
 };
}
