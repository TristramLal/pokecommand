/* PokéCommand local video appraisal importer — v0.10.0 */
let bulkState={file:null,rows:[],busy:false,cancel:false,videoUrl:null,logs:[]};
function bulkLog(stage,details={}){bulkState.logs.push({time:new Date().toISOString(),stage,...details});if(bulkState.logs.length>1200)bulkState.logs.shift()}
function bulkDiagnosticsVersion(){return document.querySelector('meta[name="pokecommand-build"]')?.content||'unknown'}
function bulkDownloadLogs(){let payload={app:'PokéCommand',version:bulkDiagnosticsVersion(),created:new Date().toISOString(),file:{name:bulkState.file?.name,size:bulkState.file?.size},events:bulkState.logs};let blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='pokecommand-ocr-debug-'+Date.now()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)}
function bulkLogButton(){return '<button type="button" class="secondary" onclick="bulkDownloadLogs()">⬇ Export OCR diagnostic logs</button>'}
const BULK_DIAG_ENDPOINT='https://pokecommand-diagnostics.tristram-b30.workers.dev/';
const BULK_TURNSTILE_SITE_KEY='0x4AAAAAAGIMd12eVBssR0IZ';
let bulkTurnstilePromise=null;
function bulkLoadTurnstile(){
 if(window.turnstile)return Promise.resolve();
 if(bulkTurnstilePromise)return bulkTurnstilePromise;
 bulkTurnstilePromise=new Promise((resolve,reject)=>{
  let script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  script.onload=resolve;script.onerror=()=>reject(Error('Turnstile unavailable'));document.head.appendChild(script)
 });return bulkTurnstilePromise
}
async function bulkTurnstileToken(){
 await bulkLoadTurnstile();
 let holder=document.getElementById('bulkTurnstile');
 if(!holder)throw Error('Verification container missing');
 holder.style.display='block';
 return await new Promise((resolve,reject)=>{
  let done=false,timer=setTimeout(()=>{if(!done){done=true;reject(Error('Verification timed out'))}},60000);
  try{window.turnstile.render(holder,{sitekey:BULK_TURNSTILE_SITE_KEY,appearance:'interaction-only',callback:token=>{if(!done){done=true;clearTimeout(timer);resolve(token)}},'error-callback':()=>{if(!done){done=true;clearTimeout(timer);reject(Error('Verification failed'))}}})}catch(e){clearTimeout(timer);reject(e)}
 })
}
async function bulkAutoReport(){
 const guide=document.getElementById('bulkResults'),source=bulkState.file,imageFiles=bulkState.imageFiles;
 const current=()=>!bulkState.cancel&&!!guide&&document.getElementById('modal')?.open&&
  document.getElementById('bulkResults')===guide&&bulkState.file===source&&bulkState.imageFiles===imageFiles;
 if(!current())return;
 let indicator=document.getElementById('bulkDiagStatus');
 if(indicator)indicator.textContent='Sending anonymised diagnostic report…';else bulkStatus('Sending anonymised diagnostic report…');
 try{
  let token=await bulkTurnstileToken();
  if(!current())return;
  let events=bulkState.logs.filter(e=>e.stage==='frame'||e.stage==='image-frame'||e.stage==='scan-error'||e.stage==='scan-finished'||e.stage==='video-metadata'||e.stage==='scan-summary'||e.stage==='detail-result'||e.stage==='detail-matched'||e.stage==='detail-provisional').sort((a,b)=>Number(b.stage==='scan-summary')-Number(a.stage==='scan-summary')).slice(0,120).map(e=>({time:e.time,stage:e.stage,frame:e.frame,seconds:e.seconds,error:e.error||e.barError||(e.stage==='scan-summary'?'Candidates: '+e.candidates+'; OCR attempts: '+e.ocrAttempts+'; Detail checks: '+(e.detailAttempts||0)+'; Attribute candidates: '+(e.attributeSummary||'none'):e.stage==='frame'||e.stage==='image-frame'?'IVs: '+[e.bars?.atk,e.bars?.def,e.bars?.hp].join('/')+'; '+(e.parsed?.validation||'')+'; Suggested flags: '+(e.parsed?.flags||'none')+(e.parsed?.cp?'':'; maxHP='+String(e.parsed?.maxHP||'missing')+'; possible='+JSON.stringify(e.parsed?.possibleCP??null)+'; readings='+JSON.stringify(e.parsed?.cpReadings||[])+'; fallback='+String(e.parsed?.fallbackTrace||'not run')) :undefined),parsed:e.parsed?{...e.parsed,atk:e.bars?.atk,def:e.bars?.def,hp:e.bars?.hp}:undefined,accepted:e.accepted,bars:e.bars,summary:e.stage==='scan-summary'?{samples:e.samples,ocrAttempts:e.ocrAttempts,skippedMotion:e.skippedMotion,candidates:e.candidates}:undefined,regions:e.regions?.map(r=>({region:r.region,confidence:r.confidence,error:r.error}))}));
  let response=await fetch(BULK_DIAG_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:bulkDiagnosticsVersion(),turnstileToken:token,events})});
  if(!response.ok)throw Error('Server returned '+response.status);
  if(!current())return;
  if(indicator)indicator.textContent='Diagnostic report sent securely.';else bulkStatus('Diagnostic report sent securely.');
 }catch(e){if(!current())return;if(indicator)indicator.textContent='Automatic diagnostics not sent: '+e.message+'. Your scan results remain on this device.';else bulkStatus('Automatic diagnostics not sent: '+e.message)}
}
function bulkStatus(message){let e=document.getElementById('bulkVideoStatus');if(e)e.textContent=message}
function bulkCancelGuide(root,reason){
 if(!bulkState.cancel&&reason)bulkLog(reason);
 bulkState.cancel=true;
 root?.querySelectorAll?.('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());
 // The confirmed review is closed; don't retain the original video,
 // selected screenshot FileList, or up to 100 captured frame blobs
 // until the user opens another scanner. A running decoder owns its
 // local resources and will release them in its own finally block.
 bulkState.file=null;bulkState.imageFiles=[];bulkState.rows=[];
 if(typeof bulkPendingConfirmation!=='undefined')bulkPendingConfirmation=null;
 const dialog=root?.closest?.('dialog');
 dialog?.querySelectorAll?.('input[type="file"]').forEach(input=>input.value='');
 root?.replaceChildren?.();
}
function bulkBindGuideDialog(dialog,root){
 if(!root)return;
 function nativeCancel(){
  if(dialog.querySelector('#bulkResults')===root)bulkCancelGuide(root,'dialog-dismissed');
 }
 dialog.addEventListener('cancel',nativeCancel);
 dialog.addEventListener('close',()=>{
  dialog.removeEventListener('cancel',nativeCancel);
  if(!dialog.open&&dialog.querySelector('#bulkResults')===root)bulkCancelGuide(root,bulkState.busy?'dialog-closed-during-analysis':'');
 },{once:true});
}
function bulkGuide(){
 let d=document.getElementById('modal');const oldRoot=d.querySelector('#bulkResults');if(oldRoot)bulkCancelGuide(oldRoot);bulkState.cancel=true;bulkState.file=null;bulkState.imageFiles=[];bulkState.rows=[];bulkState.logs=[];bulkLog('guide-opened');
 d.innerHTML='<h2>🎥 Bulk appraisal importer</h2><p class="notice">Record Pokémon GO with iPhone Screen Recording. Keep Appraise open, swipe one Pokémon at a time and pause 2–3 seconds on each. Recordings are processed locally; original videos and frames are not uploaded. Anonymised recognition diagnostics are automatically submitted to private storage after scanning (verification may be required).</p><details><summary>How to record on iPhone</summary><ol><li>Open Control Centre (swipe down from the top-right).</li><li>Tap Screen Recording (circle icon), then wait 3 seconds. Add it in Control Centre if missing.</li><li>Switch to Pokémon GO, open a Pokémon and tap Appraise.</li><li>Swipe between Pokémon while keeping Appraise open, pausing 2–3 seconds each.</li><li>Stop recording using Control Centre. Return here and select the saved video.</li></ol></details><label>Or select appraisal screenshots<input type="file" id="bulkImageFiles" accept="image/*" multiple onchange="bulkChooseImages(this)"></label><button type="button" class="secondary" id="bulkAnalyseImages" disabled onclick="bulkAnalyseImages()">Analyse screenshots</button><label>Choose screen recording from Photos<input type="file" id="bulkVideoFile" accept="video/*" onchange="bulkChoose(this)"></label><p class="muted" id="bulkVideoStatus">Choose a video to begin.</p><div class="row"><button type="button" id="bulkAnalyse" disabled onclick="bulkAnalyse()">Analyse video</button><button type="button" class="secondary" id="bulkCancel" onclick="bulkStop()">Cancel / close</button></div><p id="bulkDiagStatus" class="notice" role="status" aria-live="polite">Diagnostic reporting will start after analysis.</p><div id="bulkTurnstile"></div><div id="bulkResults"></div>';
 bulkBindGuideDialog(d,d.querySelector('#bulkResults'));
 d.showModal()
}
function bulkIsVideoFile(file){
 if(!file)return false;
 const type=String(file.type||'').toLowerCase().trim();
 // Accept only supported screen recordings, not arbitrary video/* types.
 if(type)return /^(?:video\/(?:mp4|quicktime|x-m4v|m4v|webm|mov))$/.test(type);
 // iOS recordings may omit their MIME type; use the supported file extension.
 return /\.(?:mov|mp4|m4v|webm)$/i.test(String(file.name||''));
}
function bulkChoose(input){
 if(bulkState.busy){bulkStatus('A scan is running. Finish or cancel before selecting another recording.');return}
 const file=input?.files?.[0];
 // Switching importer modes must invalidate the previously selected images.
 bulkState.imageFiles=[];
 const imageButton=document.getElementById('bulkAnalyseImages');
 if(imageButton)imageButton.disabled=true;
 const scanButton=document.getElementById('bulkAnalyse');
 const results=document.getElementById('bulkResults');
 if(!bulkIsVideoFile(file)){
  bulkState.file=null;bulkState.rows=[];bulkState.cancel=false;
  if(scanButton)scanButton.disabled=true;
  if(results){results.querySelectorAll?.('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());results.innerHTML='';}
  bulkLog('video-selection-rejected',{name:String(file?.name||''),type:String(file?.type||'')});
  bulkStatus('Choose an MP4, MOV, M4V or WebM screen recording.');
  return;
 }
 bulkState.file=file;bulkState.rows=[];bulkState.cancel=false;
 bulkLog('video-selected',{name:file.name,size:file.size,type:file.type});
 if(scanButton)scanButton.disabled=false;
 if(results){results.querySelectorAll?.('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());results.innerHTML='';}
 bulkStatus('Ready: '+file.name+' ('+(file.size/1048576).toFixed(1)+' MB). Tap Analyse video.')
}
function bulkScanCanvasSize(width,height){
 const w=Number(width),h=Number(height);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
 const scale=Math.min(1,1080/w,1920/h);
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}
function bulkIsScreenshotFile(file){
 if(!file)return false;
 const type=String(file.type||'').toLowerCase().trim();
 // Only static formats supported by the screenshot decoder are eligible.
 // Reject SVG, GIF, TIFF and other image/* types instead of analysing the wrong frame.
 if(type)return /^(?:image\/(?:png|jpeg|jpg|pjpeg|webp|heic|heif|avif)|image\/x-png)$/.test(type);
 // iOS exports and imported files can omit their MIME type entirely.
 return /\.(?:png|jpe?g|webp|heic|heif|avif)$/i.test(String(file.name||''));
}
async function bulkDecodeBitmapWithTimeout(file){
 return new Promise((resolve,reject)=>{
  let finished=false;
  const timer=setTimeout(()=>{finished=true;reject(Error('Bitmap decoding timed out'))},15000);
  Promise.resolve().then(()=>createImageBitmap(file)).then(bitmap=>{
   if(finished){
    // A timed-out decode may finish after the fallback has already succeeded.
    // Never let a failing close() become an unhandled rejection or disrupt later files.
    if(bitmap&&typeof bitmap.close==='function'){
     try{bitmap.close()}catch(e){bulkLog('image-late-bitmap-cleanup-error',{error:String(e?.message||e)})}
    }
    return
   }
   finished=true;clearTimeout(timer);resolve(bitmap);
  },error=>{
   if(finished)return;
   finished=true;clearTimeout(timer);reject(error);
  });
 });
}
async function bulkDecodeScreenshot(file){
 if(typeof createImageBitmap==='function'){
  try{return await bulkDecodeBitmapWithTimeout(file)}
  catch(e){bulkLog('image-decoder-fallback',{error:String(e?.message||e)})}
 }
 // A browser image element can decode formats unsupported by createImageBitmap.
 const url=URL.createObjectURL(file);
 return await new Promise((resolve,reject)=>{
  let img=null,timer=null,cleaned=false;
  function cleanup(){
   if(cleaned)return;
   cleaned=true;
   clearTimeout(timer);
   if(img){img.onload=null;img.onerror=null}
   URL.revokeObjectURL(url);
  }
  try{
   img=new Image();
   timer=setTimeout(()=>{cleanup();reject(Error('Screenshot decoding timed out. Try PNG or JPEG.'))},15000);
   img.onload=()=>{cleanup();resolve(img)};
   img.onerror=()=>{cleanup();reject(Error('Cannot decode screenshot. Try PNG or JPEG.'))};
   img.src=url;
  }catch(e){cleanup();reject(e)}
 });
}
function bulkChooseImages(input){
 if(bulkState.busy){bulkStatus('A scan is running. Finish or cancel before selecting another screenshot batch.');return}
 const files=[...(input?.files||[])];
 const accepted=files.filter(bulkIsScreenshotFile);
 const rejected=files.length-accepted.length;
 // Switching importer modes must invalidate the previously selected video.
 bulkState.file=null;
 const videoButton=document.getElementById('bulkAnalyse');
 if(videoButton)videoButton.disabled=true;
 bulkState.imageFiles=accepted;
 bulkState.rows=[];
 bulkState.cancel=false;
 const button=document.getElementById('bulkAnalyseImages');
 const results=document.getElementById('bulkResults');
 if(button)button.disabled=accepted.length===0;
 if(results){results.querySelectorAll?.('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());results.innerHTML='';}
 bulkLog('image-selection',{count:accepted.length,rejected});
 if(!accepted.length){bulkStatus('No supported screenshots selected. Choose PNG, JPEG, HEIC, HEIF, WebP or AVIF images.');return}
 bulkStatus(accepted.length+' screenshots selected'+(rejected?' ('+rejected+' unsupported file(s) skipped)':'')+'. Tap Analyse screenshots.');
}
function bulkReleaseDecodedBitmap(bitmap,index){
 if(!bitmap||typeof bitmap.close!=='function')return;
 try{bitmap.close()}catch(e){bulkLog('image-bitmap-release-error',{index,error:String(e?.message||e)})}
}
function bulkSafeScreenshotAppraisal(canvas,index){
 try{return AppraisalScanner.scan(canvas)}
 catch(e){
  const error=String(e?.message||e);
  bulkLog('image-appraisal-error',{index,error});
  return {reason:'Appraisal bar detection failed',diagnostic:{error}};
 }
}
function bulkScreenshotHasOCRText(regions){
 return Array.isArray(regions)&&regions.some(region=>typeof region?.text==='string'&&region.text.trim().length>0);
}
function bulkScreenshotHasCandidate(parsed,bars){
 // OCR can recognise unrelated UI labels without identifying a Pokémon.
 // Preserve partial results (including a valid bar-only appraisal) for review.
 const readable=parsed&&['name','cp','currentHP','maxHP'].some(key=>String(parsed[key]??'').trim()!=='');
 return Boolean(readable||(!bars?.needsReview&&bulkValidAppraisalBars(bars)));
}
async function bulkAnalyseImages(){
 if(bulkState.busy||!bulkState.imageFiles?.length)return;
 const files=[...bulkState.imageFiles],state=bulkState;
 state.busy=true;state.cancel=false;state.rows=[];
 bulkLog('image-scan-start',{count:files.length});
 let failures=0;
 const scanButton=document.getElementById('bulkAnalyseImages');
 if(scanButton)scanButton.disabled=true;
 try{
  await bulkLoadOCR();
  if(state.cancel)return;
  await bulkEnsureReferences();
  if(state.cancel)return;
  for(let i=0;i<files.length;i++){
   if(state.cancel)break;
   const file=files[i];
   let bitmap=null;
   try{
    bitmap=await bulkDecodeScreenshot(file);
    if(state.cancel)break;
    const dimensions=bulkScanCanvasSize(bitmap.width,bitmap.height);
    if(!dimensions)throw Error('Invalid screenshot dimensions');
    const canvas=document.createElement('canvas');canvas.width=dimensions.width;canvas.height=dimensions.height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)throw Error('Canvas unavailable');
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bulkReleaseDecodedBitmap(bitmap,i);bitmap=null;
    // A failed bar detector must not discard otherwise readable name/CP/HP OCR.
    // Keep all IVs blank and require manual review instead.
    const result=bulkSafeScreenshotAppraisal(canvas,i);
    const bars=bulkScreenshotBars(result);
    const regions=await bulkOCRRegions(canvas);
    if(state.cancel)break;
    // Even when general OCR regions fail, targeted CP recognition may still
    // produce a reviewable partial result. Reject only after that attempt.
    const raw=regions.map(q=>q.text||'').join('\n');
    const parsed=await bulkResolveFields(canvas,raw,bars);
    if(state.cancel)break;
    if(!bulkScreenshotHasCandidate(parsed,bars)){
     if(!bulkScreenshotHasOCRText(regions)&&bars.needsReview)throw Error('No readable screenshot text or valid appraisal bars');
     throw Error('No recognisable Pokémon details in screenshot OCR');
    }
    if(bars.needsReview)parsed.validation='Appraisal IVs uncertain; verify manually. '+(parsed.validation||'');
    state.rows.push({...parsed,atk:bars.atk,def:bars.def,hp:bars.hp,time:i,blob:file,raw,include:false});
    bulkLog('image-frame',{index:i,parsed,barError:result.reason,diagnostic:result.diagnostic,bars:{atk:bars.atk,def:bars.def,hp:bars.hp},needsReview:bars.needsReview});
   }catch(e){
    if(state.cancel)break;
    failures++;
    bulkLog('image-error',{index:i,error:String(e?.message||e)});
   }finally{
    bulkReleaseDecodedBitmap(bitmap,i);
   }
   bulkStatus('Analysed '+(i+1)+' / '+files.length+' screenshots'+(failures?' · '+failures+' unreadable':''));
  }
  if(state.cancel){bulkLog('image-scan-cancelled',{recognised:state.rows.length,failures});return}
  bulkLog('image-scan-summary',{count:files.length,candidates:state.rows.length,failures});
  bulkReview();
  if(failures)bulkStatus('Finished with '+failures+' unreadable screenshot(s). Review '+state.rows.length+' results; no Pokémon have been imported.');
  else bulkStatus('Screenshot scan finished. Review '+state.rows.length+' results before importing.');
  void bulkAutoReport();
 }catch(e){
  if(!state.cancel){bulkLog('image-error',{error:e.message,candidates:state.rows.length});if(state.rows.length){bulkReview();bulkStatus('Screenshot analysis stopped: '+e.message+'. Review '+state.rows.length+' previously recognised candidate(s); no Pokémon were imported.')}else bulkStatus('Screenshot analysis failed: '+e.message)}
 }finally{
  state.busy=false;
  if(scanButton)scanButton.disabled=false;
 }
}
function bulkStop(){bulkLog('user-closed');bulkCancelGuide(document.getElementById('bulkResults'));const d=document.getElementById('modal');if(d.open)d.close()}
let bulkOCRLibraryPromise=null;
function bulkLoadOCR(){
 if(window.Tesseract)return Promise.resolve();
 if(bulkOCRLibraryPromise)return bulkOCRLibraryPromise;
 const pending=new Promise((resolve,reject)=>{
  const el=document.createElement('script');
  el.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  let settled=false,timer=null;
  function finish(error){
   if(settled)return;
   settled=true;clearTimeout(timer);
   el.onload=null;el.onerror=null;
   if(error){el.remove();reject(error)}
   else resolve();
  }
  el.onload=()=>{
   finish(window.Tesseract?null:Error('OCR library loaded without a recognizer. Retry the import.'));
  };
  el.onerror=()=>finish(Error('OCR library could not load. Check your connection and retry.'));
  timer=setTimeout(()=>finish(Error('OCR library download timed out. Check your connection and retry.')),15000);
  try{document.head.appendChild(el)}
  catch(e){finish(e)}
 });
 bulkOCRLibraryPromise=pending;
 // Reset after both success and failure; the next call checks window.Tesseract.
 void pending.then(()=>{if(bulkOCRLibraryPromise===pending)bulkOCRLibraryPromise=null},
                    ()=>{if(bulkOCRLibraryPromise===pending)bulkOCRLibraryPromise=null});
 return pending;
}
function bulkVideoReady(video,event){
 return new Promise((resolve,reject)=>{
  // iOS can complete metadata loading before a consumer attaches its listener.
  // Avoid waiting for an event that browsers do not dispatch a second time.
  if(video.error){reject(Error('Unable to decode video. Try an MP4 recording.'));return}
  if((event==='loadedmetadata'&&video.readyState>=1)||(event==='loadeddata'&&video.readyState>=2)){resolve();return}
  let timer=null;
  function cleanup(){clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',fail)}
  function ok(){cleanup();resolve()}
  function fail(){cleanup();reject(Error('Unable to decode video. Try an MP4 recording.'))}
  video.addEventListener(event,ok,{once:true});
  video.addEventListener('error',fail,{once:true});
  timer=setTimeout(()=>{cleanup();reject(Error('Video timed out while '+event))},15000);
  // Cover a metadata transition between initial check and registration.
  if((event==='loadedmetadata'&&video.readyState>=1)||(event==='loadeddata'&&video.readyState>=2))ok();
 })
}
// Seeking to the current decoded frame may not dispatch 'seeked' (notably on iOS).
function bulkSeekFrame(video,target){
 return new Promise((resolve,reject)=>{
  // A decoded frame is not usable if the media element already reports an error.
  if(video.error){reject(Error('Unable to seek video frame. Try an MP4 recording.'));return}
  if(!Number.isFinite(target)||target<0){reject(Error('Invalid video frame timestamp'));return}
  if(video.readyState>=2&&Math.abs(video.currentTime-target)<.001){resolve();return}
  let timer=null,settled=false;
  function cleanup(){clearTimeout(timer);video.removeEventListener('seeked',done);video.removeEventListener('error',failed)}
  function finish(error){
   if(settled)return;
   settled=true;cleanup();
   if(error)reject(error);else resolve();
  }
  function done(){
   if(video.error){finish(Error('Unable to seek video frame. Try an MP4 recording.'));return}
   finish();
  }
  function failed(){finish(Error('Unable to seek video frame. Try an MP4 recording.'))}
  video.addEventListener('seeked',done);
  video.addEventListener('error',failed);
  timer=setTimeout(()=>finish(Error('Video timed out while seeking')),15000);
  try{video.currentTime=target}catch(e){finish(e)}
 });
}
async function bulkSampleVideoFrame(video,canvas,ctx,probe,probeCtx,target){
 await bulkSeekFrame(video,target);
 ctx.drawImage(video,0,0,canvas.width,canvas.height);
 probeCtx.drawImage(canvas,0,0,probe.width,probe.height);
 return probeCtx.getImageData(0,0,probe.width,probe.height).data;
}
function bulkKnownSpecies(raw){
 // Pokémon names can contain punctuation that OCR omits (Mr. Mime, Farfetch'd).
 // Fold missing or decomposed accents (Flabébé) without losing gender symbols.
 // Normalise reference names and screenshot text identically.
 const normalize=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9♀♂]+/g,' ').replace(/\s+/g,' ').trim();
 const names=new Map(),add=(name,species,overwrite=false)=>{
  const key=normalize(name);
  if(key&&species&&(overwrite||!names.has(key)))names.set(key,species);
 };
 for(const p of data.pokemon){if(p.name)add(p.name,p.name,true);if(p.nickname&&p.name)add(p.nickname,p.name)}
 for(const r of baseStatsDB?.records||[])if(r.name)add(r.name,r.name);
 for(const name of Object.keys(dexMap))add(name,name);
 const hits=[],caught=[];
 for(const rawLine of String(raw||'').split(/\n/)){
  const normalized=normalize(rawLine);
  if(!normalized)continue;
  const match=normalized.match(/^this (.+?) was caught\b/);
  if(match&&names.has(match[1]))caught.push(names.get(match[1]));
  if(names.has(normalized))hits.push(names.get(normalized));
  // Whole-name boundaries keep Mew separate from Mewtwo.
  const padded=' '+normalized+' ';
  for(const [key,species] of names){
   if(padded.includes(' your '+key+' ')||padded.includes(' the '+key+' '))hits.push(species);
  }
 }
 if(caught.length)return new Set(caught).size===1?caught[0]:'';
 return [...new Set(hits)].length===1?hits[0]:''
}
function bulkParseText(raw){
 const text=String(raw||'');
 const cpLines=text.match(/(?:^|\n)\s*C\s*P\s*[:.]?\s*(?:[0-9]{1,2}[, ][0-9]{3}|[0-9][0-9,]*)\s*(?=\n|$)/gi)||[];
 const cpValues=[...new Set(cpLines.map(line=>bulkParseCPLine(line.trim())).filter(Boolean))];
 // Multiple OCR crops may disagree. Never silently use the first HP reading.
 const hpReadings=[...text.matchAll(/\b(?:(\d{1,4})\s*\/\s*(\d{1,4})\s*HP|HP\s*[:.]?\s*(\d{1,4})\s*\/\s*(\d{1,4}))\b/gi)];
 // Normalise leading zeros so independently read identical HP values agree.
 // Reject invalid observations and any genuine disagreement; never guess.
 const hpPairs=new Set(hpReadings.map(m=>{
  const current=Number(m[1]??m[3]),max=Number(m[2]??m[4]);
  return max>=10&&current<=max?current+'/'+max:'invalid';
 }));
 const agreed=hpPairs.size===1&&hpReadings.length&& !hpPairs.has('invalid');
 const currentHP=agreed?String(Number(hpReadings[0][1]??hpReadings[0][3])):'';
 return {name:bulkKnownSpecies(text),cp:cpValues.length===1?cpValues[0]:'',currentHP}
}
async function bulkOCRRegions(canvas){
 const w=canvas.width,h=canvas.height;
 const regions=[['full',0,0,w,h],['header',0,Math.round(h*.035),w,Math.round(h*.27)],['appraisal',0,Math.round(h*.48),w,Math.round(h*.45)]],out=[];
 for(const [label,x,y,cw,ch] of regions){
  try{
   if(!Number.isFinite(cw)||!Number.isFinite(ch)||cw<=0||ch<=0)throw Error('Invalid OCR crop dimensions');
   const c=document.createElement('canvas');
   c.width=Math.max(1,Math.min(1200,Math.round(cw*1.5)));
   c.height=Math.max(1,Math.round(ch*c.width/cw));
   const ctx=c.getContext('2d');
   if(!ctx)throw Error('OCR crop canvas unavailable');
   ctx.fillStyle='#fff';
   ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(canvas,x,y,cw,ch,0,0,c.width,c.height);
   const result=await bulkRecognize(c);
   out.push({region:label,text:result?.data?.text||'',confidence:result?.data?.confidence});
  }catch(e){out.push({region:label,error:String(e?.message||e)})}
 }
 return out
}
// Hybrid OCR: dedicated single-line CP recognition and reusable worker.
// Approach informed by nneonneo/pogo-iv-reader and Keremunce/pogo-inventory-ai.
let bulkWorkerPromise=null;
// The Tesseract worker has mutable OCR parameters. Serialize scans so one
// image cannot change another image's whitelist or page segmentation mode.
let bulkRecognitionQueue=Promise.resolve();
function bulkRecognize(canvas,whitelist='',psm='6'){
 const pending=bulkRecognitionQueue.then(()=>bulkRecognizeExclusive(canvas,whitelist,psm));
 bulkRecognitionQueue=pending.catch(()=>{});
 return pending;
}
async function bulkRecognizeExclusive(canvas,whitelist='',psm='6'){
 for(let attempt=0;attempt<2;attempt++){
  let activePromise=bulkWorkerPromise;
  if(!activePromise){
   activePromise=Promise.resolve().then(()=>Tesseract.createWorker('eng',1));
   bulkWorkerPromise=activePromise;
  }
  let worker;
  try{
   worker=await activePromise;
   await worker.setParameters({tessedit_char_whitelist:whitelist,tessedit_pageseg_mode:psm});
   return await worker.recognize(canvas);
  }catch(e){
   if(bulkWorkerPromise===activePromise)bulkWorkerPromise=null;
   if(worker){try{await worker.terminate()}catch(ignored){}}
   bulkLog('ocr-worker-recovery',{attempt:attempt+1,error:String(e?.message||e)});
   if(attempt===1)throw e;
  }
 }
}
function bulkParseCPLine(raw){
 const m=String(raw||'').trim().match(/^C\s*P\s*[:.]?\s*([0-9]{2,5}|[0-9]{1,2}[, ][0-9]{3})\s*$/i);
 if(!m)return '';
 const n=Number(m[1].replace(/[, ]/g,''));
 return Number.isInteger(n)&&n>=10&&n<=99999?String(n):'';
}
function bulkChooseCP(samples){
 // Different thresholds on one crop are correlated: only independent crops may agree.
 const byCrop=new Map();
 for(const sample of samples){
  if(!sample||!Number.isInteger(sample.crop)||!sample.cp||!Number.isFinite(sample.confidence)||sample.confidence<45)continue;
  if(!byCrop.has(sample.crop))byCrop.set(sample.crop,new Set());
  byCrop.get(sample.crop).add(String(sample.cp));
 }
 const unambiguous=[];
 for(const readings of byCrop.values()){
  // Any contradictory reading makes this crop unreliable; do not outvote it.
  if(readings.size>1)return '';
  if(readings.size===1)unambiguous.push([...readings][0]);
 }
 if(unambiguous.length<2)return '';
 // Dissent from another crop is a conflict, not confirmation.
 return new Set(unambiguous).size===1?unambiguous[0]:'';
}
async function bulkReadCPHeader(canvas){
 const w=canvas.width,h=canvas.height,samples=[];
 for(const [crop,[rx,ry,rw,rh]] of [[.20,.025,.60,.105],[.10,.015,.80,.145],[.25,.045,.50,.065]].entries()){
  try{
  const c=document.createElement('canvas'),cw=Math.round(w*rw),ch=Math.round(h*rh);
  c.width=cw*3;c.height=ch*3;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(canvas,Math.round(w*rx),Math.round(h*ry),cw,ch,0,0,c.width,c.height);
  const original=ctx.getImageData(0,0,c.width,c.height);
  for(const threshold of [null,145,190,230]){
   try{
    ctx.putImageData(original,0,0);
    if(threshold!==null){
     const image=ctx.getImageData(0,0,c.width,c.height);
     for(let i=0;i<image.data.length;i+=4){
      const g=.299*image.data[i]+.587*image.data[i+1]+.114*image.data[i+2];
      image.data[i]=image.data[i+1]=image.data[i+2]=g>=threshold?0:255;
     }
     ctx.putImageData(image,0,0);
    }
    const {data}=await bulkRecognize(c,'CP0123456789,','7');
    samples.push({cp:bulkParseCPLine(data.text),confidence:data.confidence||0,crop});
   }catch(e){bulkLog('cp-header-threshold-error',{crop,threshold,error:String(e?.message||e)})}
  }
  }catch(e){bulkLog('cp-header-crop-error',{crop,error:String(e?.message||e)})}
 }
 return bulkChooseCP(samples);
}
// Fallback accepts only exact numeric readings consistent with reference stats.
function bulkChooseFallback(samples,possible,allowUnanimous=false){
 if(allowUnanimous&&samples.length===3&&new Set(samples.map(s=>s.crop)).size===3){
  const values=samples.map(s=>String(s.text||'').trim().match(/^(?:C\s*P\s*)?([0-9]{2,5})$/i)?.[1]);
  if(values[0]&&values.every(v=>v===values[0])&&possible.includes(values[0]))return values[0];
 }
 const votes=new Map();
 for(const sample of samples){
  const m=String(sample.text||'').trim().match(/^(?:C\s*P\s*)?([0-9]{2,5})$/i);
  if(!m||sample.confidence<55||!possible.includes(m[1]))continue;
  if(!votes.has(m[1]))votes.set(m[1],new Set());
  votes.get(m[1]).add(sample.crop);
 }
 if(votes.size!==1)return '';
 const [cp,crops]=[...votes][0];return crops.size>=2?cp:'';
}
async function bulkReadCPFallback(canvas,possible,trace=[]){
 const samples=[],w=canvas.width,h=canvas.height;
 for(const [i,rect] of [[0,[.28,.025,.44,.10]],[1,[.20,.035,.60,.085]],[2,[.32,.045,.36,.065]]]){
  try{
   const [x,y,rw,rh]=rect,c=document.createElement('canvas');
   c.width=Math.round(w*rw*4);c.height=Math.round(h*rh*4);
   const ctx=c.getContext('2d',{willReadFrequently:true});
   if(!ctx)throw Error('CP fallback canvas unavailable');
   ctx.drawImage(canvas,w*x,h*y,w*rw,h*rh,0,0,c.width,c.height);
   const original=ctx.getImageData(0,0,c.width,c.height);
   for(const threshold of [175,215,245]){
    try{
     ctx.putImageData(original,0,0);
     const im=ctx.getImageData(0,0,c.width,c.height);
     for(let p=0;p<im.data.length;p+=4){const v=Math.min(im.data[p],im.data[p+1],im.data[p+2])>=threshold?0:255;im.data[p]=im.data[p+1]=im.data[p+2]=v}
     ctx.putImageData(im,0,0);
     const {data}=await bulkRecognize(c,'0123456789','7');
     samples.push({text:data.text,confidence:data.confidence||0,crop:i});
    }catch(e){bulkLog('cp-fallback-threshold-error',{crop:i,threshold,error:String(e?.message||e)})}
   }
  }catch(e){bulkLog('cp-fallback-crop-error',{crop:i,error:String(e?.message||e)})}
 }
 trace.push(...samples.map(x=>String(x.text||'').replace(/[^0-9CP]/gi,'').slice(0,8)+':'+Math.round(x.confidence)));return bulkChooseFallback(samples,possible);
}
async function bulkReadCPTight(canvas,possible,trace=[]){
 const samples=[],w=canvas.width,h=canvas.height;
 for(const [i,rect] of [[0,[.35,.057,.24,.033]],[1,[.34,.056,.25,.035]],[2,[.36,.058,.23,.032]]]){
  try{
  const [x,y,rw,rh]=rect,c=document.createElement('canvas');
  c.width=Math.round(w*rw*4);c.height=Math.round(h*rh*4);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(canvas,w*x,h*y,w*rw,h*rh,0,0,c.width,c.height);
  const im=ctx.getImageData(0,0,c.width,c.height);
  for(let p=0;p<im.data.length;p+=4){
   const r=im.data[p],g=im.data[p+1],b=im.data[p+2];
   const v=g>105&&Math.max(r,g,b)-Math.min(r,g,b)<55?0:255;
   im.data[p]=im.data[p+1]=im.data[p+2]=v;
  }
  ctx.putImageData(im,0,0);
  const {data}=await bulkRecognize(c,'CP0123456789','7');
  samples.push({text:String(data.text||'').trim().replace(/^[CP]{1,2}(?=\d)/i,''),confidence:data.confidence||0,crop:i});
  }catch(e){bulkLog('cp-tight-crop-error',{crop:i,error:String(e?.message||e)})}
 }
 trace.push(...samples.map(x=>String(x.text||'').replace(/[^0-9CP]/gi,'').slice(0,8)+':'+Math.round(x.confidence)));return bulkChooseFallback(samples,possible,true);
}
// HP is a pair: never use current HP as maximum HP for a damaged Pokémon.
function bulkParseHP(raw){
 const readings=[...String(raw||'').matchAll(/\b(?:(\d{1,4})\s*\/\s*(\d{1,4})\s*HP|HP\s*[:.]?\s*(\d{1,4})\s*\/\s*(\d{1,4}))\b/gi)];
 const values=new Set(readings.map(m=>{
  const current=Number(m[1]??m[3]),max=Number(m[2]??m[4]);
  return max>=10&&current<=max?current+'/'+max:'invalid';
 }));
 if(values.size!==1||values.has('invalid'))return {currentHP:'',maxHP:''};
 const [currentHP,maxHP]=[...values][0].split('/');
 return {currentHP,maxHP};
}
async function bulkEnsureReferences(){
 try{await ensureCPM()}catch(e){bulkLog('validation-unavailable',{error:e.message})}
 if(!baseStatsDB?.records?.length)try{
 const response=await fetch('https://pogoapi.net/api/v1/pokemon_stats.json');
 if(!response.ok)throw Error('Base stats HTTP '+response.status);
 const raw=await response.json();
 const records=raw.filter(x=>typeof (x.pokemon_name??x.name)==='string'&&[x.base_attack,x.base_defense,x.base_stamina].every(v=>Number.isInteger(Number(v))&&Number(v)>0&&Number(v)<1000)).map(x=>({name:x.pokemon_name??x.name,form:String(x.form??''),attack:Number(x.base_attack),defense:Number(x.base_defense),stamina:Number(x.base_stamina)}));
 if(records.length<500)throw Error('Incomplete base stats');
 baseStatsDB={records,fetchedAt:new Date().toISOString(),source:'PoGoAPI pokemon_stats.json'};
 }catch(e){bulkLog('validation-unavailable',{error:e.message})}
}
function bulkPossibleCP(parsed,bars){
 if(!parsed.name||!parsed.maxHP||!['atk','def','hp'].every(k=>bars[k]!==''&&bars[k]!=null))return null;
 if(!cpmDB?.records?.length)return null;
 const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const resolved=resolvedBaseStats(parsed);
 const matching=(baseStatsDB?.records||[]).filter(x=>norm(x.name)===norm(parsed.name)&&(!parsed.form||norm(x.form)===norm(parsed.form)));
 const rows=matching.length?matching:resolved.source==='reference'?[resolved]:[];
 if(!rows.length)return null;
 const values=new Set(),forms=new Map();
 for(const b of rows)for(const row of cpmDB.records){const c=row.multiplier;if(Math.max(10,Math.floor((b.stamina+Number(bars.hp))*c))!==Number(parsed.maxHP))continue;
 const cp=String(Math.max(10,Math.floor((b.attack+Number(bars.atk))*Math.sqrt(b.defense+Number(bars.def))*Math.sqrt(b.stamina+Number(bars.hp))*c*c/10)));
 values.add(cp);if(!forms.has(cp))forms.set(cp,new Set());forms.get(cp).add(b.form||'Normal');
 }
 if(rows.length>1)parsed.formCandidates=Object.fromEntries([...forms].map(([cp,f])=>[cp,[...f]]));
 return [...values];
}
function bulkAttributeSuggestions(raw){
 const lines=String(raw||'').split(/\r?\n/).map(x=>x.trim().toLowerCase());
 const flags=[];
 if(lines.some(x=>/^lucky pok[eé]mon$/.test(x)))flags.push('Lucky');
 if(lines.some(x=>/^purify$/.test(x)))flags.push('Shadow');
 if(lines.some(x=>/^dynamax$/.test(x)))flags.push('Dynamax');
 if(lines.some(x=>/^gigantamax$/.test(x)))flags.push('Gigantamax');
 return flags.filter(x=>x!=='Dynamax'||!flags.includes('Gigantamax')).join(', ');
}
function bulkFavourite(canvas){
 if(!canvas||canvas.width/canvas.height<.40||canvas.width/canvas.height>.52)return false;
 const w=canvas.width,h=canvas.height,x=Math.round(w*.89),y=Math.round(h*.075),cw=Math.max(1,Math.round(w*.03)),ch=Math.max(1,Math.round(h*.01));
 const p=canvas.getContext('2d').getImageData(x,y,cw,ch).data;
 let gold=0;
 for(let i=0;i<p.length;i+=4){const [r,g,b]=[p[i],p[i+1],p[i+2]];if(r>130&&g>95&&r-g>15&&g-b>75)gold++}
 return gold/(p.length/4)>.85;
}
async function bulkResolveFields(canvas,raw,bars,{video=false}={}){
 const parsed=bulkParseText(raw);Object.assign(parsed,bulkParseHP(raw));parsed.flags=bulkAttributeSuggestions(raw);try{if(bulkFavourite(canvas))parsed.flags=[parsed.flags,'Favourite'].filter(Boolean).join(', ')}catch(e){bulkLog('attribute-visual-error',{error:e.message})}
 const general=parsed.cp;let targeted='';
 try{targeted=await bulkReadCPHeader(canvas)}catch(e){bulkLog('cp-ocr-error',{error:e.message})}
 const readings=[...new Set([targeted,general].filter(Boolean))];
 let possible=null;try{possible=bulkPossibleCP(parsed,bars)}catch(e){bulkLog('validation-unavailable',{error:e.message})}
 const supported=possible?readings.filter(v=>possible.includes(v)):[];
 if(!supported.length&&possible?.length>1){try{const trace=[];const fallback=await bulkReadCPTight(canvas,possible,trace)||await bulkReadCPFallback(canvas,possible,trace);parsed.fallbackTrace=trace.join('|').slice(0,220);if(fallback){supported.push(fallback);readings.push(fallback)}}catch(e){bulkLog('cp-fallback-error',{error:e.message})}}
 if(video&&!readings.length&&!supported.length&&possible?.length>1){
  const cp=await bulkReadDimVideoCP(canvas,possible);
  if(cp){supported.push(cp);readings.push(cp)}
 }
 parsed.cp='';parsed.validation='CP unresolved';
 if(supported.length===1){parsed.cp=supported[0];parsed.validation='OCR supported by HP and IVs'}
 else if(!readings.length&&possible?.length===1){parsed.cp=possible[0];parsed.validation='CP inferred; verify screenshot'}
 else if(possible===null&&readings.length===1){parsed.cp=readings[0];parsed.validation='Provisional OCR; reference unavailable'}
 else if(readings.length){parsed.validation='CP conflict or ambiguous: '+readings.join(' / ')}
 if(parsed.formCandidates&&parsed.cp){const forms=parsed.formCandidates[parsed.cp]||[];parsed.validation+='; '+(forms.length===1?'Compatible form: '+forms[0]:'Form ambiguous: '+forms.join(' / '));}
 parsed.cpReadings=readings;parsed.possibleCP=possible;
 return parsed;
}
// Screen recordings can leave the white CP text dimmed under the appraisal overlay.
async function bulkReadDimVideoCP(canvas,possible){
 const {width:w,height:h}=canvas,samples=[],lineReadings=new Set();
 // Four-digit values start farther left. Only widen the digit crops if
 // every stat-compatible value has four digits, so a clipped number
 // cannot turn into a shorter, otherwise valid candidate.
 const fourDigits=possible.length>0&&possible.every(cp=>/^\d{4}$/.test(cp));
 const digitCrops=fourDigits?[[.40,.055,.23,.033],[.405,.056,.23,.034]]:[[.42,.057,.19,.029],[.425,.056,.20,.032]];
 const crops=[[.33,.055,.32,.034],...digitCrops];
 for(const [crop,[x,y,width,height]] of crops.entries()){
  try{
   const c=document.createElement('canvas'),pad=12;
   const cw=Math.round(w*width*4),ch=Math.round(h*height*4);
   if(cw<1||ch<1)continue;
   c.width=cw+2*pad;c.height=ch+2*pad;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(canvas,w*x,h*y,w*width,h*height,pad,pad,cw,ch);
   const original=ctx.getImageData(pad,pad,cw,ch);
   for(const threshold of crop===0?[150,161,171]:[161,181]){
    const im=ctx.createImageData(cw,ch);
    for(let i=0;i<im.data.length;i+=4){
     const light=.299*original.data[i]+.587*original.data[i+1]+.114*original.data[i+2];
     im.data[i]=im.data[i+1]=im.data[i+2]=light>=threshold?0:255;im.data[i+3]=255;
    }
    ctx.putImageData(im,pad,pad);
    const {data}=await bulkRecognize(c,crop===0?'CP0123456789':'0123456789','7');
    const line=String(data.text||'').trim();
    if(crop===0){
     // The full line can lose its CP prefix. In four-digit mode, use
     // the number only to corroborate two separate, confident digit crops.
     const cp=bulkParseCPLine(line)||(fourDigits?line.match(/^(?:[CP]\s*)?(\d{4})$/i)?.[1]:'');
     if(cp)lineReadings.add(cp);
    }else if(/^\d{2,5}$/.test(line)&&data.confidence>=(fourDigits?65:55)){
     samples.push({cp:line,confidence:data.confidence,crop});
    }
   }
  }catch(e){bulkLog('cp-video-dim-crop-error',{crop,error:String(e?.message||e)})}
 }
 const cp=bulkChooseCP(samples);
 return lineReadings.size===1&&lineReadings.has(cp)&&possible.includes(cp)?cp:'';
}
function bulkMergeFrame(previous,row,t){
 if(!previous||!row.name||previous.name!==row.name||t-previous.lastSeen>=4)return false;
 const known=v=>v!==''&&v!=null;
 const same=k=>known(previous[k])&&known(row[k])&&String(previous[k])===String(row[k]);
 const fields=['cp','currentHP','maxHP','atk','def','hp'];
 const ivMatch=['atk','def','hp'].every(same);
 const hpMatch=same('maxHP')||same('currentHP');
 if(!ivMatch||!hpMatch)return false;
 if(['currentHP','maxHP'].some(k=>known(previous[k])&&known(row[k])&&!same(k)))return false;
 const supported=x=>String(x.validation||'').startsWith('OCR supported');
 const quality=x=> (supported(x)?100:0)+(known(x.cp)?10:0)+(known(x.maxHP)?5:0)+(Number(x.frameQuality)||0);
 const preferFrame=quality(row)>quality(previous);
 if(known(previous.cp)&&known(row.cp)&&!same('cp')){
  if(supported(previous)&&supported(row))return false;
  if(supported(row)){previous.cp=row.cp;previous.validation=row.validation;if(preferFrame){previous.blob=row.blob;previous.time=row.time;previous.frameQuality=row.frameQuality}}
  else if(!supported(previous)){previous.cp='';previous.validation='Conflicting CP observations; review required'}
 }
 if(!known(previous.cp)&&supported(row)&&known(row.cp)){previous.cp=row.cp;previous.validation=row.validation;if(preferFrame){previous.blob=row.blob;previous.time=row.time;previous.frameQuality=row.frameQuality}}
 for(const k of fields)if(!known(previous[k])&&known(row[k])&&!(k==='cp'&&previous.validation==='Conflicting CP observations; review required'))previous[k]=row[k];
 if(supported(row)&&same('cp')){previous.validation=row.validation;if(preferFrame){previous.blob=row.blob;previous.time=row.time;previous.frameQuality=row.frameQuality};previous.formCandidates=row.formCandidates}
 const evidence=[...new Set([...(previous.cpReadings||[]),...(row.cpReadings||[])])];
 previous.cpReadings=evidence;
 if(!supported(previous)&&evidence.length&&previous.cp&&evidence.some(v=>String(v)!==String(previous.cp))){
  previous.cp='';previous.validation='Conflicting OCR evidence; review required';
 }
 if(previous.flags||row.flags){
  const flags=new Set([previous.flags,row.flags].flatMap(v=>String(v||'').split(',').map(x=>x.trim()).filter(Boolean)));
  if(flags.has('Gigantamax'))flags.delete('Dynamax');
  previous.flags=[...flags].join(', ');
 }
 if(row.detailAttributeSuggestion)previous.detailAttributeSuggestion=[...new Set([previous.detailAttributeSuggestion,row.detailAttributeSuggestion].filter(Boolean))].join(', ');
 if(preferFrame){previous.blob=row.blob;previous.time=row.time;previous.frameQuality=row.frameQuality}
 previous.lastSeen=t;previous.observations=(previous.observations||1)+1;
 return true;
}
function bulkKey(row){return [String(row.name||'').toLowerCase(),row.cp].join('|')}
function bulkFileFromCanvas(canvas){
 return new Promise((resolve,reject)=>{
  let settled=false,timer=null;
  function finish(error,blob){
   if(settled)return;
   settled=true;clearTimeout(timer);
   if(error)reject(error);else resolve(blob);
  }
  timer=setTimeout(()=>finish(Error('Frame capture timed out')),10000);
  try{
   canvas.toBlob(blob=>blob?finish(null,blob):finish(Error('Could not capture frame')),'image/jpeg',.86);
  }catch(e){finish(e)}
 });
}
async function bulkTryCaptureFrame(canvas,frame,seconds){
 try{return await bulkFileFromCanvas(canvas)}
 catch(e){
  bulkLog('frame-capture-error',{frame,seconds,error:String(e?.message||e)});
  return null;
 }
}
function bulkValidAppraisalBars(bars){
 return ['atk','def','hp'].every(key=>{
  const value=bars?.[key];
  if(value===''||value===null||value===undefined)return false;
  const n=Number(value);
  return Number.isInteger(n)&&n>=0&&n<=15;
 });
}
function bulkScreenshotBars(result){
 const valid=!result?.reason&&bulkValidAppraisalBars(result);
 return {atk:valid?Number(result.atk):'',def:valid?Number(result.def):'',hp:valid?Number(result.hp):'',needsReview:!valid};
}
function bulkBarStability(previous,count,current){return current&&current===previous?count+1:0}
function bulkMatchDetail(detail,row,t){
 return !!(detail&&row&&t>=detail.time&&t-detail.time<=8&&detail.name&&detail.name===row.name&&detail.cp&&row.cp&&String(detail.cp)===String(row.cp)&&detail.maxHP&&row.maxHP&&String(detail.maxHP)===String(row.maxHP));
}
function bulkShouldReadFrame(t,lastOCR,barStable,segmentRow){
 if(barStable<6)return false;
 if(barStable===6)return true;
 // A missing result is unresolved, even if the previous Pokémon was verified.
 const unresolved=!segmentRow?.cp||!segmentRow.maxHP||!String(segmentRow.validation||'').startsWith('OCR supported');
 return t-lastOCR>=(unresolved?.7:2.2);
}
function bulkCleanupVideo(video,url,state){
 for(const [step,run] of [
  ['pause',()=>video.pause()],
  ['remove-source',()=>video.removeAttribute('src')],
  ['load-reset',()=>video.load()],
  ['detach-video',()=>video.remove?.()],
  ['release-url',()=>{if(url)URL.revokeObjectURL(url)}]
 ]){
  try{run()}catch(e){bulkLog('video-cleanup-error',{step,error:String(e?.message||e)})}
 }
 state.videoUrl=null;
 state.busy=false;
 const button=document.getElementById('bulkAnalyse');
 if(button)button.disabled=!state.file;
}
function bulkVideoFrameFailureStreak(previous,failed){
 // A successful seek/draw resets the streak; transient errors remain recoverable.
 return failed?Math.min(8,Math.max(0,Number(previous)||0)+1):0;
}
async function bulkAnalyse(){
 if(bulkState.busy||!bulkState.file)return;
 let state=bulkState;state.busy=true;state.cancel=false;state.rows=[];bulkLog('scan-start',{filename:state.file.name});
 let button=document.getElementById('bulkAnalyse');if(button)button.disabled=true;
 let video=document.createElement('video');video.preload='auto';video.muted=true;video.playsInline=true;
 let url=null;
 try{
  url=URL.createObjectURL(state.file);state.videoUrl=url;
  // WebKit can report a ready seek but draw blank pixels from a detached decoder.
  // Keep this tiny, silent, non-interactive element in the open scanner until cleanup.
  video.setAttribute('aria-hidden','true');video.tabIndex=-1;
  Object.assign(video.style,{position:'fixed',left:'1px',bottom:'1px',width:'2px',height:'2px',opacity:'.01',pointerEvents:'none'});
  (document.getElementById('modal')||document.body).append(video);
  bulkStatus('Loading OCR engine…');await bulkLoadOCR();
  if(state.cancel)return;
  await bulkEnsureReferences();
  if(state.cancel)return;
  let ready=bulkVideoReady(video,'loadedmetadata');video.src=url;video.load();await ready;
  if(state.cancel)return;
  if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('Video duration unavailable');bulkLog('video-metadata',{duration:video.duration,width:video.videoWidth,height:video.videoHeight});
  // Examine the video densely, but run expensive OCR only when the picture settles.
  const interval=.1,count=Math.min(3600,Math.ceil(video.duration/interval));
  if(video.duration>360)bulkStatus('Long recording: scanning the first six minutes. Split longer recordings.');
  let canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Canvas unavailable');
  const videoDimensions=bulkScanCanvasSize(video.videoWidth,video.videoHeight);
  if(!videoDimensions)throw Error('Could not read valid video dimensions');
  canvas.width=videoDimensions.width;canvas.height=videoDimensions.height;
  let probe=document.createElement('canvas');probe.width=32;probe.height=56;
  let probeCtx=probe.getContext('2d',{willReadFrequently:true});
  if(!probeCtx)throw Error('Video motion canvas unavailable');
  let failedFrames=0,previousPixels=null,stableFrames=0,previousBars='',barStable=0,lastOCR=-10,lastKey='',lastAt=-10,ocrAttempts=0,skippedMotion=0,lastDetailOCR=-10,detail=null,detailAttempts=0,segmentRow=null;
  for(let i=0;i<count;i++){
   if(state.cancel)return;
   let t=Math.min(video.duration-.05,i*interval+.1);
   if(t<0)continue;
   let pixels;
   try{pixels=await bulkSampleVideoFrame(video,canvas,ctx,probe,probeCtx,t)}
   catch(e){
    if(state.cancel)return;
    bulkLog('video-frame-error',{frame:i,seconds:t,error:String(e?.message||e)});
    previousPixels=null;stableFrames=0;previousBars='';barStable=0;segmentRow=null;
    failedFrames=bulkVideoFrameFailureStreak(failedFrames,true);
    if(failedFrames>=8)throw Error('Video decoding failed on eight consecutive frames. Try another MP4/MOV export or a shorter recording.');
    continue;
   }
   if(state.cancel)return;
   failedFrames=bulkVideoFrameFailureStreak(failedFrames,false);
   let change=0;
   if(previousPixels){for(let p=0;p<pixels.length;p+=16){change+=Math.abs(pixels[p]-previousPixels[p])+Math.abs(pixels[p+1]-previousPixels[p+1])+Math.abs(pixels[p+2]-previousPixels[p+2])}change/=Math.ceil(pixels.length/16)*3}
   let still=previousPixels&&change<10;
   stableFrames=still?stableFrames+1:0;
   previousPixels=new Uint8ClampedArray(pixels);
   bulkStatus('Checking video '+Math.round(t)+'s / '+Math.round(Math.min(video.duration,360))+'s · '+state.rows.length+' recognised · '+ocrAttempts+' OCR checks');
   if(stableFrames<1){previousBars='';barStable=0;segmentRow=null;skippedMotion++;continue}
   // Check the appraisal rails on every sampled frame, not just OCR frames.
   let bars={atk:'',def:'',hp:''},barError='';
   try{const result=BulkVideoAppraisalScanner.scan(canvas);if(result.reason)barError=result.reason+' '+JSON.stringify(result.diagnostic);else bars={atk:result.atk,def:result.def,hp:result.hp}}catch(e){barError=e.message}
   const signature=barError?'':[bars.atk,bars.def,bars.hp].join('/');
   if(signature!==previousBars)segmentRow=null;
   barStable=bulkBarStability(previousBars,barStable,signature);
   previousBars=signature;
   if(!signature){
    if(t-lastDetailOCR>=1.2&&stableFrames>=6){
     lastDetailOCR=t;detailAttempts++;
     try{
      const {data}=await bulkRecognize(canvas);
      if(state.cancel)return;
      let raw=String(data.text||'');
      if(/\b(?:POWER\s+UP|EVOLVE|PURIFY|NEW\s+ATTACK)\b/i.test(raw)&&!/\bwas caught\b/i.test(raw)){
       const w=canvas.width,h=canvas.height;
       const crop=document.createElement('canvas');crop.width=w*2;crop.height=Math.round(h*.25*2);
       crop.getContext('2d').drawImage(canvas,0,Math.round(h*.40),w,Math.round(h*.25),0,0,crop.width,crop.height);
       const extra=await bulkRecognize(crop);
       if(state.cancel)return;
       raw+='\n'+String(extra.data.text||'');
      }
      if(/\b(?:POWER\s+UP|EVOLVE|PURIFY|NEW\s+ATTACK)\b/i.test(raw)&&!/\bwas caught\b/i.test(raw)){
       const p=bulkParseText(raw);Object.assign(p,bulkParseHP(raw));
       if(!p.cp)p.cp=await bulkReadCPHeader(canvas);
       if(state.cancel)return;
       bulkLog('detail-result',{seconds:t,error:'Species:'+Boolean(p.name)+'; CP:'+Boolean(p.cp)+'; HP:'+Boolean(p.maxHP)+'; Flags:'+bulkAttributeSuggestions(raw)});
       if(p.name&&p.maxHP){p.time=t;p.flags=bulkAttributeSuggestions(raw);if(bulkFavourite(canvas))p.flags=[p.flags,'Favourite'].filter(Boolean).join(', ');detail=p}
       else detail=null;
      }else detail=null;
     }catch(e){detail=null;bulkLog('detail-ocr-error',{error:e.message})}
    }
    skippedMotion++;continue;
   }
   if(barStable<6){skippedMotion++;continue}
   if(!bulkShouldReadFrame(t,lastOCR,barStable,segmentRow))continue;
   lastOCR=t;ocrAttempts++;
   let raw='',regions=[];
   try{regions=await bulkOCRRegions(canvas);raw=regions.map(x=>x.text||'').join('\n')}catch(e){bulkLog('ocr-error',{frame:i,seconds:t,error:e.message});continue}
   if(state.cancel)return;
   let parsed;
   try{parsed=await bulkResolveFields(canvas,raw,bars,{video:true})}
   catch(e){bulkLog('frame-resolve-error',{frame:i,seconds:t,error:String(e?.message||e)});continue}
   if(state.cancel)return;
   let confident=!!parsed.name&&bulkValidAppraisalBars(bars);
   bulkLog('frame',{frame:i,seconds:t,stable:true,change:+change.toFixed(2),accepted:confident,barError,bars,parsed,regions:regions.map(x=>({region:x.region,confidence:x.confidence,error:x.error,text:(x.text||'').slice(0,1400)}))});
   if(!confident)continue;
   // Only retain a JPEG after OCR has recognised a valid candidate.
   let blob=await bulkTryCaptureFrame(canvas,i,t);
   if(state.cancel)return;
   if(!blob)continue;
   let row={...parsed,...bars,time:t,blob,raw,include:false,frameQuality:Math.max(0,Math.min(4,4-change/3))};
   if(bulkMatchDetail(detail,row,t)){
    row.flags=[...new Set([row.flags,detail.flags].flatMap(v=>String(v||'').split(',').map(x=>x.trim()).filter(Boolean)))].join(', ');
    bulkLog('detail-matched',{seconds:t});detail=null;
   }
   if(detail&&!detail.cp&&detail.name===row.name&&String(detail.maxHP)===String(row.maxHP)&&t>=detail.time&&t-detail.time<=2&&String(row.validation||'').startsWith('OCR supported')&&detail.flags){
    row.detailAttributeSuggestion=detail.flags;
    bulkLog('detail-provisional',{seconds:t,error:'Unconfirmed attribute suggestion: '+detail.flags});
    detail=null;
   }
   // Only a retained row can make this appraisal's OCR less frequent.
   if(!segmentRow||String(row.validation||'').startsWith('OCR supported'))segmentRow=row;
   let previous=state.rows[state.rows.length-1];
   if(bulkMergeFrame(previous,row,t)){
    bulkLog('frame-merged',{seconds:t,observations:previous.observations,cpRecovered:!!row.cp});
    continue;
   }
   row.observations=1;
   row.lastSeen=t;
   state.rows.push(row);bulkLog('candidate-kept',{frame:i,seconds:t,name:row.name,cp:row.cp,ivs:[row.atk,row.def,row.hp]});
   if(state.rows.length>=100)break
  }
  bulkLog('scan-summary',{samples:count,ocrAttempts,skippedMotion,candidates:state.rows.length,detailAttempts,attributeSummary:['Favourite','Shadow','Shiny','Lucky','Purified','Dynamax','Gigantamax'].map(flag=>flag+':'+state.rows.filter(p=>String(p.flags||'').split(',').map(x=>x.trim()).includes(flag)).length).join('|')+'; CP resolved:'+state.rows.filter(p=>p.cp).length+'; CP supported:'+state.rows.filter(p=>String(p.validation||'').startsWith('OCR supported')).length});
  bulkLog('scan-finished',{frames:count,candidates:state.rows.length});bulkStatus('Scan finished: '+state.rows.length+' possible Pokémon. Select and correct entries before importing.');
  bulkReview();void bulkAutoReport()
 }catch(e){if(state.cancel)return;bulkLog('scan-error',{error:e.message,candidates:state.rows.length});if(state.rows.length){bulkReview();bulkStatus('Video scan stopped: '+e.message+'. '+state.rows.length+' previously recognised candidate(s) are available for manual review; no Pokémon were imported.')}else bulkStatus('Video analysis stopped: '+e.message);void bulkAutoReport()}finally{
  bulkCleanupVideo(video,url,state);
 }
}
function bulkReview(){
 let root=document.getElementById('bulkResults');if(!root)return;
 root.querySelectorAll?.('.bulk-frame').forEach(img=>img.bulkReleaseUrl?.());
 let rows=bulkState.rows;
 if(!rows.length){root.innerHTML='<p class="notice">No Pokémon names or appraisal bars were recognised. Try a clearer recording.</p>';return}
 root.innerHTML='<h3>Review '+rows.length+' candidates</h3><p class="notice">Recognition is experimental. Names, CP and IVs may be incorrect or blank. All entries are unchecked until you review them. Review each frame before importing. Confirm the form and every suggested flag visually. Text-based suggestions are experimental; add missing Shadow, Shiny, Purified or other flags manually. No existing Pokémon will be overwritten.</p>'+
 '<div class="row"><button type="button" onclick="bulkSelectReview(true)">Select all ready</button><button type="button" class="secondary" onclick="bulkSelectReview(false)">Clear selection</button></div><p id="bulkSelectionStatus" class="muted" role="status"></p>'+
 rows.map((p,i)=>'<div class="bulk-row"><label><input type="checkbox" data-bulk-include="'+i+'" '+(p.include?'checked':'')+'> Import this Pokémon</label><small>Frame at '+p.time.toFixed(1)+'s · '+(p.observations||1)+' observation(s)</small><p>'+esc((p.validation||'Not mathematically verified')+(p.cpReadings?.length?' · Observed CP: '+p.cpReadings.join(' / '):''))+'</p>'+(p.detailAttributeSuggestion?'<p class="notice">Unconfirmed normal-screen suggestion: '+esc(p.detailAttributeSuggestion)+'. Verify visually before entering flags.</p>':'')+'<div class="bulk-grid">'+
 [['name','Species','text'],['form','Form (confirm visually)','text'],['flags','Flags (e.g. Shadow, Shiny)','text'],['cp','CP','number'],['currentHP','Current HP','number'],['maxHP','Maximum HP','number'],['atk','Attack IV','number'],['def','Defence IV','number'],['hp','HP IV','number']].map(([key,label,type])=>'<label>'+label+'<input data-bulk-row="'+i+'" data-bulk-field="'+key+'" type="'+type+'" '+(key==='atk'||key==='def'||key==='hp'?'min="0" max="15"':'')+' value="'+esc(p[key]??(key==='form'&&p.formCandidates?.[p.cp]?.length===1?p.formCandidates[p.cp][0]:''))+'"></label>').join('')+'</div><button class="secondary" type="button" onclick="bulkFramePreview('+i+')">View captured frame</button></div>').join('')+
 '<div class="row"><button type="button" onclick="bulkCommit()">Import selected Pokémon</button><button type="button" class="secondary" onclick="bulkStop()">Cancel</button></div>';
 if(typeof mountScanFormPicker==='function')for(let i=0;i<rows.length;i++){
  const locate=field=>root.querySelector('[data-bulk-row="'+i+'"][data-bulk-field="'+field+'"]');
  mountScanFormPicker(locate('name'),locate('form'),'bulkScanFormPicker-'+i);
 }
}
function bulkFramePreview(i){
 const p=bulkState.rows[i];
 if(!p?.blob)return;
 const row=document.querySelector('[data-bulk-include="'+i+'"]')?.closest('.bulk-row');
 if(!row)return;
 const old=row.querySelector('.bulk-frame');
 if(old){
  if(typeof old.bulkReleaseUrl==='function')old.bulkReleaseUrl();
  old.remove();
  return;
 }
 const img=document.createElement('img');
 img.className='bulk-frame';
 img.alt='Captured Pokémon appraisal frame';
 img.style.cssText='width:100%;max-height:550px;object-fit:contain;margin-top:10px;border-radius:10px';
 let url;
 try{url=URL.createObjectURL(p.blob)}
 catch(e){bulkLog('frame-preview-error',{error:String(e?.message||e)});return}
 let released=false;
 img.bulkReleaseUrl=()=>{
  if(released)return;
  released=true;
  img.onload=null;img.onerror=null;
  URL.revokeObjectURL(url);
 };
 img.onload=()=>img.bulkReleaseUrl();
 img.onerror=()=>{
  img.bulkReleaseUrl();
  img.remove();
  bulkLog('frame-preview-error',{error:'Captured image could not be displayed'});
 };
 row.appendChild(img);
 try{img.src=url}
 catch(e){
  img.bulkReleaseUrl();
  img.remove();
  bulkLog('frame-preview-error',{error:String(e?.message||e)});
 }
}
function bulkDuplicateKey(p){
 const norm=v=>String(v??'').trim().toLowerCase();
 if(!p.name||!p.cp||['atk','def','hp'].some(k=>norm(p[k])===''))return '';
 return ['name','form','cp','atk','def','hp'].map(k=>norm(p[k])).join('|');
}
function bulkDuplicateSummary(selected,collection){
 const existing=new Set(collection.map(bulkDuplicateKey).filter(Boolean)),seen=new Set();
 let existingMatches=0,batchMatches=0;
 for(const p of selected){
  const key=bulkDuplicateKey(p);
  if(!key)continue;
  if(existing.has(key))existingMatches++;
  if(seen.has(key))batchMatches++;
  seen.add(key);
 }
 return {existingMatches,batchMatches,total:existingMatches+batchMatches};
}
function bulkValidImportInteger(value,min,max){
 const raw=String(value??'');
 if(!/^\d+$/.test(raw))return false;
 const n=Number(raw);
 return Number.isSafeInteger(n)&&n>=min&&n<=max;
}
async function bulkCommit(){
 let root=document.getElementById('bulkResults');if(!root||bulkState.busy)return;
 let rows=[],errors=[],seenSourceRows=new Set();
 for(let box of root.querySelectorAll('[data-bulk-include]:checked')){
  let i=Number(box.dataset.bulkInclude);
  if(!Number.isSafeInteger(i)||i<0||!bulkState.rows[i]?.blob){errors.push('Selected review row is unavailable. Analyse the files again.');continue}
  if(seenSourceRows.has(i)){errors.push('Row '+(i+1)+': review selection is duplicated. Refresh the review and try again.');continue}
  seenSourceRows.add(i);
  const candidate=bulkReadReviewRow(root,i);
  if(candidate.error){errors.push(candidate.error);continue}
  rows.push(candidate)
 }
 if(errors.length){alert(errors.join('\n'));return}
 if(!rows.length){alert('Select at least one complete Pokémon.');return}
 const duplicates=bulkDuplicateSummary(rows.map(row=>row.p),data.pokemon);
 const duplicateMessage=duplicates.total?'\n\nPossible matching Pokémon: '+duplicates.existingMatches+' already in your collection; '+duplicates.batchMatches+' repeated within this batch. Matching stats do not prove two Pokémon are the same. No entries will be automatically removed.':'';
 if(!confirm('Add '+rows.length+' Pokémon to your collection? Existing entries will remain unchanged.'+duplicateMessage))return;
 if(typeof collectionCanWrite==='function'&&!collectionCanWrite())return;
 bulkLog('import-confirmed',{count:rows.length});
 const committedReview=bulkState.rows;
 bulkState.busy=true;
 try{
  const initialLength=data.pokemon.length;
  const added=rows.map(({p})=>({id:uid(),...p,fast:'',charged:'',dexNumber:dexMap[p.name.toLowerCase()]||''}));
  data.pokemon.push(...added);
  let persisted=false;
  try{persisted=save()===true}catch(e){
   bulkLog('import-save-error',{error:String(e?.message||e)});
  }
  if(!persisted){
   // Never report success or leave unsaved additions in the live collection.
   data.pokemon.length=initialLength;
   render();
   bulkLog('import-rolled-back',{count:added.length});
   if(typeof collectionStale==='undefined'||!collectionStale)alert('Import not saved. Your existing collection is unchanged. Free browser storage or export a backup, then retry.');
   return;
  }
  let photoFailures=0;
  for(let i=0;i<added.length;i++){
   try{await savePokemonPhoto(added[i].id,rows[i].frame)}
   catch(e){photoFailures++;bulkLog('import-photo-error',{index:i,error:String(e?.message||e)})}
  }
  // A native dialog close event can be queued or consumed after a prior
  // review is reopened. Once the record/photo path succeeds, release this
  // exact review synchronously rather than relying on that event.
  if(bulkState.rows===committedReview)bulkCancelGuide(root,'import-completed');
  document.getElementById('modal').close();
  alert('Imported '+added.length+' Pokémon.'+(photoFailures?' '+photoFailures+' appraisal image(s) could not be saved.':'')+' Review their details in your collection.');
 }finally{bulkState.busy=false}
}


function bulkReadReviewRow(root,i){
 const frame=bulkState.rows[i]?.blob;
 if(!Number.isSafeInteger(i)||i<0||!frame)return {error:'Selected review row is unavailable. Analyse the files again.'};
 const inputs=root.querySelectorAll('[data-bulk-row="'+i+'"]'),p={};
 const expected=['name','cp','atk','def','hp','currentHP','maxHP','form','flags'],seen=new Set();
 const err=message=>({error:'Row '+(i+1)+': '+message});
 for(const el of inputs){
  const field=el.dataset.bulkField;
  if(!expected.includes(field)||seen.has(field)||typeof el.value!=='string')return err('review fields are missing or duplicated. Analyse the files again.');
  seen.add(field);p[field]=el.value.trim();
 }
 if(expected.some(field=>!seen.has(field)))return err('review fields are missing or duplicated. Analyse the files again.');
 if(!p.name||!bulkValidImportInteger(p.cp,10,99999))return err('valid name and CP required');
 if(['atk','def','hp'].some(k=>!bulkValidImportInteger(p[k],0,15)))return err('all three IVs must be 0–15');
 if(p.currentHP!==''&&!bulkValidImportInteger(p.currentHP,0,9999))return err('invalid current HP');
 if(p.currentHP!==''&&p.maxHP==='')return err('maximum HP required when current HP is provided');
 if(p.maxHP!==''&&(!bulkValidImportInteger(p.maxHP,10,9999)||(p.currentHP!==''&&+p.currentHP>+p.maxHP)))return err('invalid maximum HP');
 return {p,frame};
}

function bulkSelectReview(select){
 const root=document.getElementById('bulkResults');
 if(!root||bulkState.busy)return;
 const boxes=root.querySelectorAll('[data-bulk-include]');
 let selected=0;
 for(const box of boxes){
  const i=Number(box.dataset.bulkInclude);
  box.checked=select===true&&!bulkReadReviewRow(root,i).error;
  if(box.checked)selected++;
 }
 const status=document.getElementById('bulkSelectionStatus');
 if(status){
  const skipped=boxes.length-selected;
  status.textContent=select===true?'Selected '+selected+' ready '+(selected===1?'entry.':'entries.')+(skipped?' Left '+skipped+' unchecked for review.':''):'Selection cleared.';
 }
}
