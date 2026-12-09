'use strict';
const get=id=>document.getElementById(id);
const [status,saved,progress,count,start,pause,resume,publish]=
 ['status','saved','progress','count','start','pause','resume','publish'].map(get);
let tag=null,state=null,batch=null,done=0,mode='loading',controller=null,epoch=0;
const alreadyPresent=()=>Boolean(state?.photos?.some(p=>p.key==='full-size-sample-1'));
function setMode(next,message){
  mode=next;status.textContent=message;
  start.disabled=!tag||mode!=='ready'||alreadyPresent();
  pause.hidden=mode!=='uploading';
  resume.hidden=mode!=='paused';
  publish.hidden=mode!=='verified';
  progress.value=done;
  count.textContent=done+' of 96 parts verified';
}
async function call(path,options={}){
  const headers=new Headers(options.headers??{});
  if(tag)headers.set('x-stage-account',tag);
  const r=await fetch('/rehearsal/'+path,{...options,headers,cache:'no-store',redirect:'error'});
  if(!r.ok){
    const failure=await r.json();
    throw Error(failure.error??'Rehearsal request failed.');
  }
  return r;
}
function lock(){
  epoch++;controller?.abort();controller=null;batch=null;tag=null;state=null;done=0;
  saved.textContent='No saved state loaded.';
  setMode('locked','Fixture sign-in changed. Reopen this page to continue.');
}
async function verify(){
  if(!tag)return;
  try{if((await (await call('session')).json()).tag!==tag)lock();}
  catch{lock();}
}
async function loadState(){
  const result=await (await call('state')).json();
  await verify();
  if(!tag)return;
  state=result;
  saved.textContent='Saved revision '+state.revision+' · '+state.photos.length+' sample photos';
}
async function upload(){
  if(!batch)return;
  const current=batch, signal=(controller=new AbortController()).signal;
  const run=++epoch;
  setMode('uploading','Transferring the sample. Nothing has been published.');
  try{
    while(done<96){
      const i=Math.floor(done/2), seq=done%2;
      const payload=await (await call('fixture?i='+i+'&seq='+seq,{signal})).arrayBuffer();
      const lookup='batch/'+current.token+'/chunk?'+new URLSearchParams({id:current.specs[i].key,seq});
      await call(lookup,{method:'PUT',signal,headers:{'content-type':'application/octet-stream'},body:payload});
      if(run!==epoch||signal.aborted)return;
      done++;setMode('uploading','Transferring the sample. Nothing has been published.');
    }
    if(run===epoch)setMode('verified','All parts verified. Publish when ready.');
  }catch(e){
    if(run!==epoch)return;
    if(String(e.message).includes('trainer changed'))lock();
    else setMode('paused','Transfer paused. Nothing was published. Resume to retry.');
  }finally{if(run===epoch)controller=null;}
}
start.onclick=async()=>{
  if(mode!=='ready'||alreadyPresent())return;
  setMode('starting','Preparing the built-in sample…');
  try{batch=await (await call('begin?revision='+state.revision,{method:'POST'})).json();done=batch.parts;await upload();}
  catch(e){if(tag)setMode('ready',e.message);}
};
pause.onclick=()=>{
  if(mode!=='uploading')return;
  epoch++;controller?.abort();controller=null;
  setMode('paused','Transfer paused. Nothing was published. Resume here or reopen the rehearsal.');
};
resume.onclick=()=>{if(mode==='paused')void upload();};
publish.onclick=async()=>{
  if(mode!=='verified'||!batch)return;
  setMode('publishing','Publishing the verified sample as one revision…');
  try{
    await call('batch/'+batch.token+'/commit',{method:'POST'});
    await loadState();
    if(tag){batch=null;setMode('published','Sample published. No duplicates were added.');}
  }catch(e){if(mode!=='locked')setMode('verified','No confirmed result yet. Retry publish safely. '+e.message);}
};
addEventListener('focus',()=>{void verify();});
(async()=>{
  try{
    tag=(await (await call('session')).json()).tag;
    await loadState();
    if(!tag)return;
    if(alreadyPresent()){setMode('ready','The sample is already present.');return;}
    const pending=(await (await call('pending')).json()).pending;
    await verify();
    if(!tag)return;
    if(pending){
      batch=pending;done=pending.parts;
      setMode(done===96?'verified':'paused',done===96?'All parts verified. Publish when ready.':
        'Unfinished sample found. Resume to continue; nothing was published.');
    }else setMode('ready','Ready to transfer the built-in sample.');

  }catch{lock();}
})();
