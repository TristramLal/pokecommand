(function(){
 'use strict';
 const dialog=document.getElementById('stage-sample-dialog');
 const launch=document.getElementById('stage-sample-preview');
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
 async function getFixture(){
  const pokemon={id:'staging-generated-eevee-v1',name:'Eevee',nickname:'Sample backup Eevee',cp:150,atk:10,def:11,hp:12};
  const records={version:1,trainer:'Sample trainer (not imported)',pokemon:[pokemon],community:[],
    hunts:[{id:'staging-generated-hunt-v1',name:'Sample backup hunt',normal:8,shiny:1,history:[],completedAt:'2026-12-01T00:00:00Z'}]};
  const teams=[{boss:{name:'Mewtwo',kind:'Standard'},lineupName:'Sample backup team',members:[{id:pokemon.id,name:pokemon.name}]}];
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=128;
  const context=canvas.getContext('2d');
  context.fillStyle='#102239';context.fillRect(0,0,160,128);
  context.fillStyle='#fff';context.font='14px system-ui';context.fillText('Sample appraisal',12,24);
  context.fillStyle='#ffb96e';[70,78,86].forEach((length,i)=>context.fillRect(12,46+24*i,length,8));
  const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!image)throw Error('Could not create the test image.');
  const backup=await CollectionBackup.build(records,()=>[image],encodeBackupPhoto,teams);
  return CollectionBackup.preview(backup.file);
 }
 launch.addEventListener('click',async()=>{
  if(busy||mustReload)return;
  candidate=null;issues.replaceChildren();apply.hidden=true;detail.textContent='Preparing the generated sample…';
  busy=true; dialog.showModal();
  try{
   stageReadable();
   const [fixture,response]=await Promise.all([getFixture(),fetch('/state',{
    cache:'no-store',redirect:'error',headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)
   })]);
   if(!response.ok)throw Error('Could not read the latest snapshot. Reopen staging before trying again.');
   const state=await response.json();
   stageReadable();
   if(state.revision!==stageRevision)throw Error('Another session saved newer data. Reopen staging before previewing.');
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
 });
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
