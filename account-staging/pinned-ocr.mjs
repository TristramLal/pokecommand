// Candidate OCR asset transport. No user/upload bytes or request headers reach storage.
const prefix='/account-ocr/';
export const OCR_PINS=Object.freeze({
 'tesseract.min.js':[66695,'a8e29918d098b2b06e1012bdaeffb4aec0445c5d5654709023e0bd1f442a80e8'],
 'worker.min.js':[123724,'aca1229639fc9907d86f96e825955a2b7c5716d17f3bc3acd71f9c7ab66181fc'],
 'tesseract-core-lstm.wasm.js':[3938277,'8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa'],
 'tesseract-core-simd-lstm.wasm.js':[3938657,'ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf'],
 'eng.traineddata.gz':[2952873,'45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91']
});
const common={'cache-control':'private, no-store','x-content-type-options':'nosniff',
 'cross-origin-resource-policy':'same-origin','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow',
 'content-security-policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; frame-ancestors 'none'"};
const reply=(status,body=null,headers={})=>new Response(body,{status,headers:{...common,...headers}});
export async function servePinnedOcr(request,readBytes){
 const url=new URL(request.url);
 if(!url.pathname.startsWith(prefix))return null;
 const asset=url.pathname.slice(prefix.length);
 if(request.method!=='GET'||url.search||url.hash||!Object.hasOwn(OCR_PINS,asset))return reply(404);
 const [size]=OCR_PINS[asset];
 if(typeof readBytes!=='function')return reply(503);
 try{
  const data=await readBytes(asset,size);
  if(!await matchesPinnedOcr(asset,data))return reply(503);
  return reply(200,data,{'content-type':asset.endsWith('.gz')?'application/gzip':'text/javascript; charset=utf-8','content-length':String(size)});
 }catch{return reply(503)}
}

export async function matchesPinnedOcr(name,data){
 if(!Object.hasOwn(OCR_PINS,name)||!data)return false;
 const [size,hash]=OCR_PINS[name];
 if(data.byteLength!==size)return false;
 const got=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
 return got===hash;
}
export function bundledOcrReader(assets,remote){
 return async(name,expected)=>{
  if(Object.hasOwn(assets,name))return typeof Uint8Array.fromBase64==='function'?
   Uint8Array.fromBase64(assets[name]):Uint8Array.from(atob(assets[name]),x=>x.charCodeAt(0));
  return typeof remote==='function'?remote(name,expected):null;
 };
}
