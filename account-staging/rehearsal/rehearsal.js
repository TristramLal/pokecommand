'use strict';
const get=id=>document.getElementById(id);
const [status,saved,progress,count,start,pause,resume,publish]=
 ['status','saved','progress','count','start','pause','resume','publish'].map(get);
let tag=null,state=null,batch=null,done=0,mode='loading',controller=null,epoch=0;
const lab=location.pathname==='/import-lab/';
const prefix=lab?'/import-lab/':'/rehearsal/';
const parts=Number(progress.max), edit=get('edit'), hunt=get('hunt');
const labHunt=()=>state?.metadata?.hunts?.find(h=>h.id==='import-lab-hunt');
let editRevision=null;
const alreadyPresent=()=>Boolean(state?.photos?.some(p=>p.key===(lab?'import-lab-sample-1':'full-size-sample-1')));
function setMode(next,message){
  mode=next;status.textContent=message;
  start.disabled=!tag||mode!=='ready'||alreadyPresent();
  pause.hidden=mode!=='uploading';
  resume.hidden=mode!=='paused';
  publish.hidden=mode!=='verified';
  progress.value=done;
  count.textContent=done+' of '+parts+' parts verified';
}
async function call(path,options={}){
  const headers=new Headers(options.headers??{});
  if(tag)headers.set('x-stage-account',tag);
  const r=await fetch(prefix+path,{...options,headers,cache:'no-store',redirect:'error'});
  if(!r.ok){
    const failure=await r.json();
    throw Error(failure.error??'Rehearsal request failed.');
  }
  return r;
}
function lock(){
  epoch++;controller?.abort();controller=null;batch=null;tag=null;state=null;done=0;
  saved.textContent='No saved state loaded.';
  if(edit){edit.hidden=true;editRevision=null;hunt.textContent='';}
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
  if(edit){
    const current=labHunt();
    edit.hidden=current?.name!=='Sample hunt';
    hunt.textContent=current?'Completed hunt: '+current.name+' · '+state.metadata.pokemon.length+' Pokémon · '+state.metadata.teams.length+' raid team':'';
  }
}
async function upload(){
  if(!batch)return;
  const current=batch, signal=(controller=new AbortController()).signal;
  const run=++epoch;
  setMode('uploading','Transferring the sample. Nothing has been published.');
  try{
    const pieces=current.specs.flatMap((p,i)=>p.chunks.map((_,seq)=>({i,seq,id:p.key})));
    if(pieces.length!==parts)throw Error('Unexpected fixture size.');
    while(done<parts){
      const {i,seq,id}=pieces[done];
      const payload=await (await call('fixture?i='+i+'&seq='+seq,{signal})).arrayBuffer();
      const lookup='batch/'+current.token+'/chunk?'+new URLSearchParams({id,seq});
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
if(edit)edit.onclick=async()=>{
  if(!tag||edit.disabled||!labHunt())return;
  editRevision??=state.revision;
  edit.disabled=true;
  setMode('editing','Saving the sample hunt name without rewriting photos…');
  try{
    await call('rename-sample-hunt?revision='+editRevision,{method:'POST'});
    await loadState();
    if(tag){editRevision=null;setMode('published','Sample edit saved. Photos were not rewritten.');}
  }catch(e){
    if(tag)setMode('published','No confirmed edit yet. Retry safely, or reload to see saved state. '+e.message);
  }finally{edit.disabled=false;}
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
      setMode(done===parts?'verified':'paused',done===parts?'All parts verified. Publish when ready.':
        'Unfinished sample found. Resume to continue; nothing was published.');
    }else setMode('ready','Ready to transfer the built-in sample.');

  }catch{lock();}
})();
