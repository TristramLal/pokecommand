// The files in this binding are public upstream dependencies, not account data.
// The external route still reaches the Worker first, with the existing invite gate.
import {OCR_PINS,matchesPinnedOcr} from './pinned-ocr.mjs';
export const staticOcrFiles=Object.freeze([
 'tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz'
]);
export const staticOcrPrefix='/__ocr_release_assets/';
export function workerStaticOcrReader(binding,fallback){
 return async(name,expected)=>{
  if(!staticOcrFiles.includes(name)||OCR_PINS[name][0]!==expected)return null;
  if(typeof binding?.fetch==='function'){
   try{
    // Construct a fresh request; never forward account headers, cookies or user files.
    const r=await binding.fetch(new Request('https://ocr-assets.invalid'+staticOcrPrefix+name));
    if(r.ok&&!r.redirected){
     const bytes=await r.arrayBuffer();
     if(await matchesPinnedOcr(name,bytes))return bytes;
    }
   }catch{}
  }
  return typeof fallback==='function'?fallback(name,expected):null;
 };
}
