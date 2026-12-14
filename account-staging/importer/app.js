'use strict';
const g=id=>document.getElementById(id), size=256*1024;
const file=g('file'), status=g('status'), report=g('report'), prepare=g('prepare'), publish=g('publish'), cancel=g('cancel');
const includeRecovery=g('include-recovery');
const prefix='/private-import/';
let account, previewOnly=false, epoch=0, current=null, busy=false;
const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
async function request(path,options={}){
 const headers=new Headers(options.headers??{});
 if(account)headers.set('x-stage-account',account);
 const res=await fetch(path,{...options,headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
 const data=await res.json();
 if(!res.ok)throw Error(data.error??'Staging could not complete that step.');
 return data;
}
const send=(path,body)=>request(prefix+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const still=index=>index===epoch;
function sizeLabel(bytes){
 const mib=bytes/(1024*1024);
 return (bytes&&mib<.01?'less than 0.01':Number(mib.toFixed(2)))+' MiB';
}
function display({counts,names,photoCapacity},include){
 const capacity=g('photo-capacity');
 capacity.hidden=!photoCapacity;
 if(photoCapacity){
  const {savedBytes,newBytes,limitBytes}=photoCapacity;
  capacity.textContent='Original photo storage: '+sizeLabel(savedBytes)+' already saved, '+sizeLabel(newBytes)+
   ' would be added. '+sizeLabel(limitBytes-savedBytes-newBytes)+' would remain after import. This preview saves nothing.';
 }
 const labels={pokemon:'Pokémon',photos:'photos',hunts:'hunts',teams:'raid teams',...(include?{profile:'trainer profiles',community:'meetups'}:{})};
 g('recovery-note').textContent=include?'A saved trainer profile and existing meetups are never overwritten.':'Trainer profile and meetup details were not sent or compared.';
 g('counts').replaceChildren();g('names').replaceChildren();
 for(const [field,label] of Object.entries({added:'Would add',kept:'Already present and kept',conflict:'Conflicts kept as-is',skipped:'Skipped because links could not be resolved'})){
  const p=document.createElement('p');p.textContent=label+': '+Object.keys(labels).map(k=>counts[field][k]+' '+labels[k]).join(', ');g('counts').append(p);
 }
 for(const k of Object.keys(labels))if(names[k].length){
  const details=document.createElement('details'), summary=document.createElement('summary'), list=document.createElement('ul');
  summary.textContent='Show '+names[k].length+' '+labels[k]+' to add';
  for(const name of names[k]){const li=document.createElement('li');li.textContent=name;list.append(li);}
  details.append(summary,list);g('names').append(details);
 }
 report.hidden=false;
}
includeRecovery.onchange=()=>{
 ++epoch;current=null;file.value='';report.hidden=prepare.hidden=publish.hidden=cancel.hidden=true;
 status.textContent='Choose your backup to review these settings.';
};
file.onchange=async()=>{
 const n=++epoch;current=null;report.hidden=prepare.hidden=publish.hidden=cancel.hidden=true;
 const backup=file.files[0],include=includeRecovery.checked;if(!backup)return;
 status.textContent='Checking the backup against private staging…';
 try{
  const source=await CollectionBackup.preview(backup);
  const photos=[], blobs=new Map();
  for(const p of source.photos){
   if(!still(n))return;
   if(p.data.length>Math.ceil((8*1024*1024)/3)*4)throw Error('A photo exceeds the 8 MiB per-photo limit.');
   const bytes=Uint8Array.from(atob(p.data),c=>c.charCodeAt(0));
   if(!StagePhotoFormat.inspect(p.type,bytes.subarray(0,StagePhotoFormat.headerBytes)))throw Error('An original photo has an unsupported or damaged header. Nothing was sent.');
   const chunks=[];
   for(let i=0;i<bytes.length;i+=size)chunks.push(await hex(bytes.subarray(i,i+size)));
   photos.push({id:p.id,type:p.type,size:bytes.length,sha:await hex(bytes),chunks});blobs.set(p.id,new Blob([bytes]));
  }
  const {revision}=await request(prefix+'revision');
  if(!still(n))return;
  const body={revision,source:{records:{pokemon:source.records.pokemon,hunts:source.records.hunts,community:include?source.records.community:[]},teams:source.teams,photos,
    ...(include?{recoverProfileAndMeetups:true,profile:source.stagingProfile??null}:{})}};
  const result=await send('preview',body);
  if(!still(n))return;
  current={body:{...body,review:result.review},blobs};
  display(result,include);
  const hasAdditions=Object.values(result.counts.added).some(Boolean);
  prepare.hidden=previewOnly||!hasAdditions;
  status.textContent=!hasAdditions?'Nothing new to add.':previewOnly?'Preview ready. Saving is disabled. Nothing was added.':'Preview ready. Nothing was saved.';
 }catch(e){if(still(n))status.textContent=e.message;}
};
prepare.onclick=async()=>{
 if(busy||!current)return;
 const run=current;busy=prepare.disabled=file.disabled=includeRecovery.disabled=true;
 publish.hidden=true;
 try{
  const {token,photoIds}=await send('begin',run.body);
  run.token=token;cancel.hidden=false;let index=0;
  for(const id of photoIds){
   const blob=run.blobs.get(id);
   if(!blob)throw Error('The reviewed photo is no longer available.');
   status.textContent='Preparing original photo '+(++index)+' of '+photoIds.length+'… Nothing is published.';
   for(let offset=0;offset<blob.size;offset+=size){
    const query=new URLSearchParams({id,n:offset/size});
    await request(prefix+'batch/'+token+'/part?'+query,{method:'POST',headers:{'content-type':'application/octet-stream'},body:blob.slice(offset,offset+size)});
   }
  }
  prepare.hidden=true;publish.hidden=false;
  status.textContent='Prepared and not yet saved to the collection. Confirm to add the reviewed items.';
 }catch(e){status.textContent=e.message+' Retry preparation or choose the backup again.';}
 finally{busy=prepare.disabled=false;file.disabled=includeRecovery.disabled=Boolean(run.token);}
};
publish.onclick=async()=>{
 if(busy||!current?.token)return;
 busy=publish.disabled=file.disabled=includeRecovery.disabled=true;
 try{
  const {revision}=await request(prefix+'batch/'+current.token+'/publish',{method:'POST'});
  status.textContent='Added to private staging. Saved revision '+revision+'. The live app was not changed.';
  current=null;prepare.hidden=publish.hidden=cancel.hidden=true;
 }catch(e){status.textContent=e.message+' A retry will not duplicate saved items.';}
 finally{busy=publish.disabled=false;file.disabled=includeRecovery.disabled=Boolean(current?.token);}
};
cancel.onclick=async()=>{
 if(busy||!current?.token)return;
 busy=cancel.disabled=true;
 try{
  await request(prefix+'batch/'+current.token+'/cancel',{method:'POST'});
  current=null;
  file.value='';file.disabled=includeRecovery.disabled=false;report.hidden=prepare.hidden=publish.hidden=cancel.hidden=true;
  status.textContent='Pending import discarded. The saved collection was not changed.';
 }catch(e){status.textContent=e.message;}
 finally{busy=cancel.disabled=false;}
};
(async()=>{try{({account}=await request('/session'));({previewOnly}=await request(prefix+'revision'));file.disabled=includeRecovery.disabled=false;
if(previewOnly)g('privacy').textContent='Preview only. This sends collection details to your private staging account for comparison. Photo bytes stay on this device. Saving is disabled.';
status.textContent='Select a backup to preview it.';}catch{status.textContent='The importer is unavailable. Reopen private staging.';}})();
