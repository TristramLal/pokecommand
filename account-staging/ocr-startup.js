// Injected into the private bulk scanner only. The recording stays in the tab.
function bulkAccountOcrReady(){
 if(bulkWorkerPromise)return bulkWorkerPromise;
 const options={workerPath:'/account-ocr/worker.min.js',corePath:'/account-ocr',langPath:'/account-ocr',workerBlobURL:false,cacheMethod:'none'};
 let ready;
 ready=new Promise((resolve,reject)=>{
  let settled=false;
  const failure=phase=>finish(null,new Error('The scanner could not start its text reader ('+phase+'). Keep this recording selected and tap Analyse video to retry.'));
  const timer=setTimeout(()=>failure('startup timed out'),25000);
  function finish(worker,error){
   if(settled){
    if(worker)void Promise.resolve().then(()=>worker.terminate()).catch(()=>{});
    return;
   }
   settled=true;clearTimeout(timer);
   if(error)reject(error);else resolve(worker);
  }
  // Tesseract reports some startup problems through errorHandler instead of a
  // rejected createWorker promise. Resolve either path and bound stalled loads.
  Promise.resolve().then(()=>Tesseract.createWorker('eng',1,{...options,errorHandler:()=>failure('reader initialisation')}))
   .then(worker=>finish(worker,null),()=>failure('reader initialisation'));
 });
 bulkWorkerPromise=ready;
 void ready.catch(()=>{if(bulkWorkerPromise===ready)bulkWorkerPromise=null});
 return ready;
}
