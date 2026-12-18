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

// Share useful timing evidence without filenames, account or OCR text,
// URLs, images, or exception strings that may contain private input.
function bulkAccountScanSummary(log){
 const stages=new Set(['guide-opened','video-selected','scan-start','video-metadata','frame','frame-merged',
  'candidate-kept','scan-summary','scan-finished','scan-error','video-frame-error','ocr-error','ocr-worker-recovery']);
 const events=Array.isArray(log)?log.filter(e=>e&&stages.has(e.stage)).slice(-1200):[];
 let duration=null,last=null,checks=0,results=0,frameErrors=0,readerErrors=0,outcome='Waiting';
 const seconds=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=21600?Math.round(value):null;
 const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=100000?value:0;
 for(const e of events){
  if(e.stage==='scan-start'){last=null;duration=null;checks=0;results=0;frameErrors=0;readerErrors=0;outcome='Started';}
  if(e.stage==='video-metadata'){duration=seconds(e.duration);outcome='Reading video';}
  const time=seconds(e.seconds);
  if(time!==null&&['frame','frame-merged','candidate-kept','video-frame-error','ocr-error'].includes(e.stage))last=Math.max(last??0,time);
  if(e.stage==='frame')checks++;
  if(e.stage==='candidate-kept')results++;
  if(e.stage==='video-frame-error')frameErrors++;
  if(e.stage==='ocr-error'||e.stage==='ocr-worker-recovery')readerErrors++;
  if(e.stage==='scan-summary'){checks=count(e.ocrAttempts);results=count(e.candidates);}
  if(e.stage==='scan-error')outcome='Stopped';
  if(e.stage==='scan-finished')outcome='Finished';
 }
 return ['PokéCommand scanner summary (no recording or personal details)','Status: '+outcome,
  'Recording length: '+(duration===null?'not read':duration+'s'),
  'Last sampled position: '+(last===null?'not reached':last+'s'),
  'Text checks: '+checks,'Review candidates: '+results,'Video read errors: '+frameErrors,'Text-reader errors: '+readerErrors].join('\n');
}
async function bulkShowAccountScanSummary(button){
 const box=document.getElementById('pc-ocr-summary');
 if(!box||!button?.isConnected)return;
 box.hidden=false;
 const build=document.querySelector('meta[name=pc-account-build-id]')?.content;
 box.value=bulkAccountScanSummary(bulkState.logs)+(/^[a-f0-9]{32}$/.test(build??'')?'\nAccount build: '+build.slice(0,8):'');
 box.focus();box.select();
 try{await navigator.clipboard.writeText(box.value);if(button.isConnected)button.textContent='Scanner summary copied';}
 catch{if(button.isConnected)button.textContent='Select scanner summary';}
}

function bulkAccountVideoRange(duration,from='',to=''){
 const number=(value,fallback)=>{
  const typed=String(value??'').trim();
  if(!typed)return fallback;
  if(!/^\d{1,5}(?:[.,]\d{1,2})?$/.test(typed))throw new Error('Enter the scan times in seconds, such as 45 or 90');
  return Number(typed.replace(',','.'));
 };
 const start=number(from,0),wantedEnd=number(to,duration);
 if(!Number.isFinite(duration)||duration<=0||start>=duration||wantedEnd>duration||wantedEnd<=start)
  throw new Error('Choose a start and end within this recording, with the end after the start');
 const end=Math.min(wantedEnd,start+360);
 return {start,end,capped:end<wantedEnd};
}
