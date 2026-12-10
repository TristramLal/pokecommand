(function(){
 'use strict';
 const el=id=>document.getElementById(id);
 const node=el('comparison-snapshot');
 let snapshot=JSON.parse(node.textContent), generation=0, expiryTimer;
 const expiresAt=snapshot.at+15*60*1000;
 node.remove();
 const picker=el('source');
 const account=snapshot.label;
 el('account').textContent='Signed in as: '+account;
 el('capture').textContent='Saved destination revision '+snapshot.revision+' · '+new Date(snapshot.at).toLocaleString()+
  '. If you have unsaved staging changes, this does not include them.';
 const groups={pokemon:'Pokémon',photos:'appraisal photos',hunts:'hunts',teams:'raid teams'};
 const counts=record=>Object.keys(groups).map(k=>record[k]+' '+(record[k]===1&&k!=='pokemon'?groups[k].slice(0,-1):groups[k])).join(', ');
 function clear(){
  generation++;picker.value='';el('results').hidden=true;
  for(const id of ['adds','already','conflicts','unlinked','matches'])el(id).textContent='';
 }
 function expire(){
  clearTimeout(expiryTimer);snapshot=null;clear();picker.disabled=true;el('account').textContent='';el('capture').textContent='';
  el('status').textContent='Refresh the destination snapshot before comparing.';
 }
 const current=()=>Boolean(snapshot)&&Date.now()<expiresAt;
 function checkExpiry(){
  clearTimeout(expiryTimer);
  if(!snapshot)return;
  if(!current()){expire();return}
  expiryTimer=setTimeout(checkExpiry,expiresAt-Date.now()+1);
 }
 addEventListener('focus',checkExpiry);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkExpiry()});
 checkExpiry();
 el('clear').addEventListener('click',()=>{clear();if(current())el('status').textContent='Choose the JSON you already downloaded.';else expire()});
 addEventListener('pagehide',expire);
 addEventListener('pageshow',event=>{if(event.persisted)expire()});
 picker.addEventListener('change',async()=>{
  const file=picker.files[0];clear();
  if(!current()){expire();return}
  if(!file)return;
  const token=generation;
  el('status').textContent='Comparing on this device…';
  try{
   const source=await CollectionBackup.preview(file);
   if(token!==generation)return;
   const index=await StageReadOnlyCompare.index({collection:source.records,photos:source.photos,teams:source.teams},snapshot.salt,StagePhotoFormat,true);
   if(token!==generation)return;
   if(!current()){expire();return}
   const r=StageReadOnlyCompare.compare(index,snapshot.index);
   for(const id of ['adds','already','conflicts','unlinked'])el(id).textContent=counts(r[id]);
   el('matches').textContent=r.possibleMatches+' possible repeat scan(s), still counted as additions.';
   el('results').hidden=false;
   el('status').textContent='Read-only comparison complete. No files were uploaded or changed.';
  }catch(error){if(token===generation)el('status').textContent=error?.message||'Could not compare this backup.'}
 });
})();
