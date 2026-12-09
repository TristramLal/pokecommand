(function(){
 'use strict';
 const dialog=document.getElementById('stage-sample-dialog');
 const launch=document.getElementById('stage-sample-preview');
 const batchLaunch=document.getElementById('stage-batch-preview');
 const mixedLaunch=document.getElementById('stage-mixed-preview');
 const detail=document.getElementById('stage-sample-detail');
 const issues=document.getElementById('stage-sample-issues');
 const apply=document.getElementById('stage-sample-apply');
 const dismiss=document.getElementById('stage-sample-close');
 let candidate=null,busy=false,mustReload=false;
 const counts=value=>value.pokemon+' Pokémon, '+value.photos+' photo(s), '+value.hunts+' hunt(s), '+value.teams+' raid team(s)';
 function stageReadable(){
  stageAssertActive();
  if(stageSaving)throw Error('Wait for the current snapshot to finish saving.');
  if(stageDraft!==stageSaved)throw Error('Save or discard your current test changes before previewing a sample backup.');
 }
 async function makePhoto(index,batch){
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=128;
  const context=canvas.getContext('2d');
  context.fillStyle='#102239';context.fillRect(0,0,160,128);
  context.fillStyle='#fff';context.font='14px system-ui';context.fillText(batch?'Sample appraisal '+(index+1):'Sample appraisal',12,24);
  context.fillStyle='#ffb96e';[70+index,78,86].forEach((length,i)=>context.fillRect(12,46+(batch?20:24)*i,length,8));
  if(batch){
   const rows=context.createImageData(160,26);
   let seed=index+427;
   for(let i=0;i<rows.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    rows.data[i]=(seed>>>16)&255;rows.data[i+1]=(seed>>>8)&255;rows.data[i+2]=seed&255;rows.data[i+3]=255;
   }
   context.putImageData(rows,0,102);
  }
  const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!image)throw Error('Could not create the test image.');
  return image;
 }
 async function getFixture(batch){
  const prefix=batch?'staging-scan-sample':'staging-generated';
  const pokemon=Array.from({length:batch?42:1},(_,i)=>({id:batch?prefix+'-'+(i+1):prefix+'-eevee-v1',
    name:'Eevee',nickname:batch?'Sample batch '+(i+1):'Sample backup Eevee',cp:150+i,atk:10,def:11,hp:12}));
  const records={version:1,trainer:'Sample trainer (not imported)',pokemon,community:[],
    hunts:[{id:prefix+'-hunt-v1',name:batch?'Sample batch hunt':'Sample backup hunt',normal:8,shiny:1,history:[],completedAt:'2026-12-01T00:00:00Z'}]};
  const teams=[{boss:{name:'Mewtwo',kind:'Standard'},lineupName:batch?'Sample batch team':'Sample backup team',
    members:pokemon.slice(0,6).map(({id,name})=>({id,name}))}];
  const images=[];
  for(let i=0;i<pokemon.length;i++)images.push(await makePhoto(i,batch));
  const backup=await CollectionBackup.build(records,()=>images,encodeBackupPhoto,teams);
  return CollectionBackup.preview(backup.file);
 }
 function mixedFixture(){
  const names=['PNG (no MIME)','JPEG (alias)','AVIF','HEIC','WebP'];
  const pokemon=StagePhotoFixtures.map((_,i)=>({id:'staging-format-sample-'+(i+1),name:'Eevee',
    nickname:'Format test: '+names[i],cp:100+i,atk:10,def:11,hp:12}));
  return CollectionBackup.validate({format:'pokecommand-backup',version:3,
    records:{version:1,trainer:'Sample trainer',pokemon,community:[],hunts:[]},teams:[],
    photos:StagePhotoFixtures.map((p,i)=>({...p,id:pokemon[i].id}))});
 }
 async function preview(batch){
  if(busy||dialog.open)return;
  candidate=null;issues.replaceChildren();apply.hidden=true;detail.textContent='Preparing the generated sample…';
  busy=true; dialog.showModal();
  try{
   stageReadable();
   const [fixture,response]=await Promise.all([batch==='mixed'?mixedFixture():getFixture(batch),fetch('/state',{
    cache:'no-store',redirect:'error',headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)
   })]);
   if(!response.ok)throw Error('Could not read the latest snapshot. Reopen staging before trying again.');
   const state=await response.json();
   stageReadable();
   if(state.revision!==stageRevision)throw Error('Another session saved newer data. Reopen staging before previewing.');
   const unsupported=fixture.photos.filter(photo=>!StagePhotoFormat.encoded(photo.type,photo.data));
   if(unsupported.length){
    detail.textContent='This sample contains '+unsupported.length+' unsupported or mismatched photo(s). Nothing can be added; no saved data will change.';
    return;
   }
   const result=StageSampleImport.plan(state.snapshot,fixture,party=>RaidParties.keyFor('',party.boss,party.lineupName));
   const additions=Object.values(result.additions).some(Boolean);
   const proposed={revision:state.revision,snapshot:result.snapshot};
   const fits=!additions||stageBytes(JSON.stringify(proposed))<=stageSnapshotLimit;
   detail.textContent=!fits?'This sample would exceed the staging size limit. No items or existing photos will change.':
    (additions?'Will add: ':'Nothing new to add: ')+counts(result.additions)+'. Your existing entries and trainer profile stay unchanged.';
   for(const conflict of result.conflicts){
    const entry=document.createElement('li');
    entry.textContent=conflict.kind+' · '+conflict.name+': '+conflict.reason;
    issues.append(entry);
   }
   if(additions&&fits){candidate=proposed;apply.hidden=false}
  }catch(error){detail.textContent=error.message}
  finally{busy=false}
 }
 launch.addEventListener('click',()=>preview(false));
 batchLaunch.addEventListener('click',()=>preview(true));
 mixedLaunch.addEventListener('click',()=>preview('mixed'));
 apply.addEventListener('click',async()=>{
  if(busy||!candidate)return;
  try{stageReadable()}catch(error){detail.textContent=error.message;return}
  const body=JSON.stringify(candidate);
  if(candidate.revision!==stageRevision||stageBytes(body)>stageSnapshotLimit){
   detail.textContent='This would exceed the staging limit or use an old preview. Nothing was added.';
   candidate=null;apply.hidden=true;return;
  }
  busy=true; apply.disabled=true; stageImportPending=true;
  try{
   const response=await fetch('/state',{
    method:'PUT',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{'content-type':'application/json','x-stage-account':stageAccount},body
   });
   if(!response.ok)throw Error(response.status===409?'The staging snapshot or session changed. Reopen staging before trying again.':'The sample could not be added.');
   mustReload=true;
   detail.textContent='Sample added. Reload staging to view the saved items.';
   dismiss.textContent='Reload staging';
  }catch(error){detail.textContent=error.message+' Reopen staging to confirm the saved state before retrying.';mustReload=true;dismiss.textContent='Reload staging'}
  finally{busy=false;apply.hidden=true;candidate=null;if(!mustReload)stageImportPending=false}
 });
 dismiss.addEventListener('click',()=>{
  if(busy)return;
  if(mustReload){location.reload();return}
  candidate=null;dialog.close();
 });
 dialog.addEventListener('cancel',event=>{if(busy||mustReload)event.preventDefault();else candidate=null});
})();
