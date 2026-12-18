// Injected into the private bulk scanner only. The recording stays in the tab.
async function bulkAccountOcrStartupError(phase){
 // Inspect the existing session route's status only. Do not read its body,
 // follow a sign-in redirect, open a tab, or transmit details of the recording.
 try{
  const res=await fetch('/session',{method:'GET',cache:'no-store',redirect:'manual',headers:{'x-pc-scan-check':'1'},signal:AbortSignal.timeout(3500)});
  if(res.body)void res.body.cancel().catch(()=>{});
  if(res.type==='opaqueredirect'||[301,302,303,307,308,401,403].includes(res.status))
   return new Error('The scanner couldn’t verify your account sign-in. Keep your recording and sign in again before retrying.');
 }catch{}
 return new Error('The scanner stopped while '+phase+'. Keep this recording selected and tap Analyse video to retry.');
}
function bulkAccountOcrReady(){
 if(bulkWorkerPromise)return bulkWorkerPromise;
 const options={workerPath:'/account-ocr/worker.min.js',corePath:'/account-ocr',langPath:'/account-ocr',workerBlobURL:false,cacheMethod:'none'};
 let ready;
 ready=new Promise((resolve,reject)=>{
  let settled=false,phase='opening the text reader';
  const failure=()=>{
   if(settled)return;
   settled=true;
   clearTimeout(timer);
   void bulkAccountOcrStartupError(phase).then(reject);
  };
  const logger=event=>{
   if(settled)return;
   if(event?.status==='loading tesseract core')phase='opening the text reader';
   if(event?.status==='initializing tesseract')phase='starting the text reader';
   if(event?.status==='loading language traineddata')phase='loading English text recognition';
   if(event?.status==='initializing api')phase='starting text recognition';
  };
  const timer=setTimeout(failure,25000);
  // Tesseract reports some problems through errorHandler instead of a rejection.
  Promise.resolve().then(()=>Tesseract.createWorker('eng',1,{...options,logger,errorHandler:failure}))
   .then(worker=>{
    if(settled){
     void Promise.resolve().then(()=>worker.terminate()).catch(()=>{});
     return;
    }
    settled=true;clearTimeout(timer);resolve(worker);
   },failure);
 });
 bulkWorkerPromise=ready;
 void ready.catch(()=>{if(bulkWorkerPromise===ready)bulkWorkerPromise=null});
 return ready;
}

async function bulkCheckAccountTextReader(button){
 if(bulkState.busy||!button?.isConnected)return;
 const status=document.getElementById('pc-ocr-check-status');
 if(!status)return;
 button.disabled=true;
 status.textContent='Checking the text reader with a built-in sample…';
 let canvas;
 try{
  await bulkLoadOCR();
  await bulkAccountOcrReady();
  if(!status.isConnected)return;
  canvas=document.createElement('canvas');canvas.width=650;canvas.height=130;
  const g=canvas.getContext('2d');
  if(!g)throw new Error('Canvas unavailable.');
  g.fillStyle='white';g.fillRect(0,0,650,130);
  g.fillStyle='black';g.font='bold 60px sans-serif';g.fillText('CP 2451',28,85);
  const result=await bulkRecognize(canvas,'CP0123456789','7');
  if(status.isConnected)status.textContent=/\bCP\s*2451\b/i.test(result?.data?.text??'')
   ? 'Text reader passed. No recording or collection was used.'
   : 'The text reader opened, but didn’t read the built-in sample correctly.';
 }catch(error){
  if(!status.isConnected)return;
  const message=String(error?.message??'');
  status.textContent=message.startsWith('The scanner ')&&message.length<180
    ? message.split(' Keep this recording')[0]
    : 'The text reader couldn’t run the built-in sample. No recording was used.';
 }finally{
  if(canvas){canvas.width=0;canvas.height=0;}
  if(button.isConnected)button.disabled=false;
 }
}
