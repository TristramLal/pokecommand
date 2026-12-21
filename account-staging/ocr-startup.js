// Injected into the private bulk scanner only. The recording stays in the tab.
function bulkAccountOcrReady(mode='video'){
 if(bulkWorkerPromise)return bulkWorkerPromise;
 const retry=mode==='screenshots'?'Keep these screenshots selected and tap Analyse screenshots':'Keep this recording selected and tap Analyse video';
 const options={workerPath:'/account-ocr/worker.min.js',corePath:'/account-ocr',langPath:'/account-ocr',workerBlobURL:false,cacheMethod:'none'};
 let ready;
 ready=new Promise((resolve,reject)=>{
  let settled=false,phase='starting the scanner worker';
  const stages={
   'loading tesseract core':'loading the scanner engine',
   'initializing tesseract':'starting the scanner engine',
   'loading language traineddata':'loading the English model',
   'initializing api':'starting text recognition'
  };
  const logger=progress=>{
   if(!settled&&Object.hasOwn(stages,progress?.status))phase=stages[progress.status];
  };
  const failure=timedOut=>finish(null,new Error('The scanner could not start its text reader ('+phase+(timedOut?'; timed out':'')+'). Nothing was imported. '+retry+' to try again.'));
  const timer=setTimeout(()=>failure(true),25000);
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
  Promise.resolve().then(()=>Tesseract.createWorker('eng',1,{...options,logger,errorHandler:()=>failure(false)}))
   .then(worker=>finish(worker,null),()=>failure(false));
 });
 bulkWorkerPromise=ready;
 void ready.catch(()=>{if(bulkWorkerPromise===ready)bulkWorkerPromise=null});
 return ready;
}

// A file-free probe for the same worker used by video. Nothing is uploaded or saved.
let accountReaderCheckPending=false;
function addAccountReaderCheck(dialog){
 const block=document.createElement('details');
 block.innerHTML='<summary>Scanner check</summary><p>Test whether the text reader starts. No recording or screenshot needed.</p><button class="secondary" type="button">Check text reader</button><p class="muted" role="status" aria-live="polite"></p>';
 const button=block.querySelector('button'),status=block.querySelector('[role=status]');
 dialog.querySelector('#bulkResults')?.before(block);
 button.addEventListener('click',async()=>{
  if(bulkState.busy||accountReaderCheckPending){status.textContent='Wait for the current scan or check to finish.';return;}
  accountReaderCheckPending=true;button.disabled=true;status.textContent='Checking the text reader…';
  try{
   try{await bulkLoadOCR();}catch{status.textContent='The scanner could not load its text-reader script.';return;}
   try{await bulkAccountOcrReady();}catch(error){
    status.textContent=/^The scanner could not start its text reader \((?:starting the scanner worker|loading the scanner engine|starting the scanner engine|loading the English model|starting text recognition)(?:; timed out)?\)\./.exec(error?.message??'')?.[0]??'The scanner could not start its text reader.';
    return;
   }
   status.textContent='The text reader started. No files were used.';
  }finally{accountReaderCheckPending=false;button.disabled=false;}
 });
}
