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
const transientStatus=new Set([502,503,504]);
const RETRY=Symbol('transient upstream response');
async function readExact(fetchAsset,url,expected,signal){
  const response=await fetchAsset(url,{
   method:'GET',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
   signal
  });
  if(response.redirected||(response.url&&response.url!==url)){void response.body?.cancel().catch(()=>{});return null;}
  if(response.status!==200){
   void response.body?.cancel().catch(()=>{});
   return transientStatus.has(response.status)?RETRY:null;
  }
  if(!response.body)return null;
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
// Start the existing backup early only when the primary stalls. Keep the
// original per-request budget, known URLs and exact byte/hash verification.
export function pinnedPackageReader(fetchAsset=fetch,{hedgeMs=1500,budgetMs=7000}={}){
 return async(name,expected)=>{
  if(!Object.hasOwn(members,name)||OCR_PINS[name][0]!==expected)return null;
  const requests=sources.map(()=>new AbortController());
  let hedge,startBackup,retryUsed=false;
  const read=async(index)=>{
   const controller=requests[index],deadline=setTimeout(()=>controller.abort(),budgetMs);
   try{
    const url=sources[index]+members[name];
    let bytes=await readExact(fetchAsset,url,expected,controller.signal);
    if(bytes===RETRY&&!retryUsed&&!controller.signal.aborted){
     // One retry total across both mirrors, within this mirror's first deadline.
     retryUsed=true;
     bytes=await readExact(fetchAsset,url,expected,controller.signal);
    }
    return bytes!==RETRY&&await matchesPinnedOcr(name,bytes)?bytes:null;
   }catch{return null}
   finally{clearTimeout(deadline)}
  };
  return await new Promise(resolve=>{
   let finished=false,failures=0,backupStarted=false;
   function complete(data){
    if(finished)return;
    finished=true;
    clearTimeout(hedge);
    requests.forEach(c=>c.abort());
    resolve(data);
   }
   function outcome(bytes){
    if(finished)return;
    if(bytes){complete(bytes);return;}
    if(++failures===2){complete(null);return;}
    startBackup();
   }
   startBackup=()=>{
    if(finished||backupStarted)return;
    backupStarted=true;
    clearTimeout(hedge);
    void read(1).then(outcome);
   };
   hedge=setTimeout(startBackup,hedgeMs);
   void read(0).then(outcome);
  });
 };
}
