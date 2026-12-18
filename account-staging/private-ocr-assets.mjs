// This binding is for public vendor artifacts kept behind the invite-only app.
// The application exposes no upload/delete/list operations, nor any other bucket path.
const folder='ocr-release/tesseract-5.1.1-eng-1.0.0/';
const allow=new Set(['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz']);
export function privateOcrReader(binding){
 return async (name,expected)=>{
  if(!allow.has(name)||!Number.isSafeInteger(expected)||expected<1||expected>4_000_000||typeof binding?.get!=='function')return null;
  const object=await binding.get(folder+name);
  if(!object||object.size!==expected||typeof object.arrayBuffer!=='function')return null;
  const data=await object.arrayBuffer();
  return data?.byteLength===expected?data:null;
 };
}
