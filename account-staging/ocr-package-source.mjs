// A no-bucket release variant: download only fixed public package members.
// Browser routes still require an invite and verify every byte against sealed pins.
import {matchesPinnedOcr,OCR_PINS} from './pinned-ocr.mjs';
const sources=['https://cdn.jsdelivr.net/npm/','https://unpkg.com/'];
const members=Object.freeze({
 'tesseract.min.js':'tesseract.js@5.1.1/dist/tesseract.min.js',
 'worker.min.js':'tesseract.js@5.1.1/dist/worker.min.js',
 'tesseract-core-lstm.wasm.js':'tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js',
 'tesseract-core-simd-lstm.wasm.js':'tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js',
 'eng.traineddata.gz':'@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz'
});
async function readExact(fetchAsset,url,expected){
  const response=await fetchAsset(url,{
   method:'GET',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
   signal:AbortSignal.timeout(7000)
  });
  if(response.status!==200||response.redirected||(response.url&&response.url!==url)||!response.body)return null;
  const reader=response.body.getReader(),bytes=new Uint8Array(expected);
  let cursor=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)return cursor===expected?bytes:null;
    if(!(value instanceof Uint8Array)||value.byteLength>bytes.byteLength-cursor){await reader.cancel();return null}
    bytes.set(value,cursor);cursor+=value.byteLength;
   }
  }finally{reader.releaseLock()}
}
export function packageUrls(name){return Object.hasOwn(members,name)?sources.map(base=>base+members[name]):[];}
export function pinnedPackageReader(fetchAsset=fetch){
 return async(name,expected)=>{
  if(!Object.hasOwn(members,name)||OCR_PINS[name][0]!==expected)return null;
  for(const url of packageUrls(name)){
   try{
    const bytes=await readExact(fetchAsset,url,expected);
    if(await matchesPinnedOcr(name,bytes))return bytes;
   }catch{}
  }
  return null;
 };
}
