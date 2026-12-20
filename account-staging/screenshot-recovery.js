// Shared signed-in screenshot path. Preserve the original rails when valid.
function accountScreenshotAppraisal(canvas){
 const original=AppraisalScanner.scan(canvas);
 return original.reason?BulkVideoAppraisalScanner.scan(canvas):original;
}
async function accountReadBrightScreenshotCP(canvas,possible){
 const {width:w,height:h}=canvas;
 if(w/h<.40||w/h>.52||(possible&&!possible.some(x=>/^\d{4}$/.test(x))))return '';
 const samples=[];let header='';
 for(const [crop,[x,y,width,height]] of [[.397,.052,.213,.039],[.390,.052,.23,.038],[.32,.048,.30,.045]].entries()){
  const c=document.createElement('canvas'),pad=16;
  const sw=Math.round(w*width),sh=Math.round(h*height);
  c.width=sw*4+2*pad;c.height=sh*4+2*pad;
  try{
   const ctx=c.getContext('2d',{willReadFrequently:true});
   if(!ctx)return '';
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(canvas,Math.round(w*x),Math.round(h*y),sw,sh,pad,pad,sw*4,sh*4);
   const p=ctx.getImageData(pad,pad,sw*4,sh*4);
   for(let i=0;i<p.data.length;i+=4){
    const lo=Math.min(p.data[i],p.data[i+1],p.data[i+2]),hi=Math.max(p.data[i],p.data[i+1],p.data[i+2]);
    p.data[i]=p.data[i+1]=p.data[i+2]=lo>(crop===2?198:188)&&hi-lo<(crop===2?39:48)?0:255;
   }
   ctx.putImageData(p,pad,pad);
   const {data}=await bulkRecognize(c,crop===2?'CP0123456789':'0123456789','7');
   const cp=String(data.text||'').trim();
   if(crop===2){header=cp.match(/^(?:C?P\s*)?(\d{4})$/i)?.[1]||'';}
   else if(/^\d{4}$/.test(cp)&&data.confidence>=45)samples.push({crop,cp,confidence:data.confidence});
  }finally{c.width=0;c.height=0}
 }
 const cp=bulkChooseCP(samples);
 // OCR can drop the smaller CP prefix; two digit crops plus the wide header must agree.
 return cp&&header===cp&&samples.some(x=>x.confidence>=75)&&(!possible||possible.includes(cp))?cp:'';
}
async function accountRecogniseAppraisal(){
 const draft=appraisalDraft,status=document.getElementById('appraisalStatus');
 if(!draft?.file||!status||draft.reading)return;
 if(accountReaderCheckPending){status.textContent='Wait for the text-reader check to finish.';return;}
 draft.reading=true;status.textContent='Reading the appraisal screenshot…';
 let bitmap,canvas;
 const current=()=>appraisalDraft===draft&&status.isConnected&&status.closest('dialog')?.open;
 try{
  bitmap=await bulkDecodeScreenshot(draft.file);
  if(!current())return;
  const dimensions=bulkScanCanvasSize(bitmap.width,bitmap.height);
  if(!dimensions)throw Error('Invalid screenshot dimensions');
  canvas=document.createElement('canvas');canvas.width=dimensions.width;canvas.height=dimensions.height;
  canvas.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0,canvas.width,canvas.height);
  bulkReleaseDecodedBitmap(bitmap,0);bitmap=null;
  const bars=bulkScreenshotBars(bulkSafeScreenshotAppraisal(canvas,0));
  Object.assign(draft,{atk:bars.atk,def:bars.def,hp:bars.hp});
  await bulkLoadOCR();
  if(!current())return;
  await bulkEnsureReferences();
  if(!current())return;
  const raw=(await bulkOCRRegions(canvas)).map(q=>q.text||'').join('\n');
  if(!current())return;
  const parsed=await bulkResolveFields(canvas,raw,bars);
  if(!current())return;
  Object.assign(draft,{name:parsed.name,cp:parsed.cp,currentHP:parsed.currentHP,raw});
  if(parsed.name==='Persian'&&/\bDARK\b/i.test(raw))draft.form='Alola';
  const iv=bars.needsReview?'IV bars need manual review.':'IV estimates: '+[bars.atk,bars.def,bars.hp].join('/')+'.';
  status.textContent=iv+' '+(parsed.name||'Species not detected')+' · CP '+(parsed.cp||'not detected')+' · HP '+(parsed.currentHP||'not detected')+'. Tap Review and enter details to confirm.';
 }catch(e){
  if(current())status.textContent='Text recognition unavailable: '+e.message+'. You can still enter details manually in Review.';
 }finally{
  draft.reading=false;
  bulkReleaseDecodedBitmap(bitmap,0);
  if(canvas){canvas.width=0;canvas.height=0}
 }
}
