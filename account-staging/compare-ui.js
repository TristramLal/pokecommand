(function(){
 'use strict';
 const el=id=>document.getElementById(id);
 const node=el('comparison-snapshot');
 let snapshot=JSON.parse(node.textContent), generation=0, expiryTimer, comparing=false;
 const expiresAt=snapshot.at+15*60*1000;
 node.remove();
 const picker=el('source'), includeExtra=el('include-extra');
 if(snapshot.index.extraUnavailable){
  includeExtra.disabled=true;
  el('extra-availability').hidden=false;
 }
 const account=snapshot.label;
 el('account').textContent='Signed in as: '+account;
 el('capture').textContent='Saved destination revision '+snapshot.revision+' · '+new Date(snapshot.at).toLocaleString()+
  '. If you have unsaved staging changes, this does not include them.';
 const groups={pokemon:'Pokémon',photos:'appraisal photos',hunts:'hunts',teams:'raid teams'};
 const counts=(record,extra)=>{
  const labels=extra?{...groups,profile:'trainer profiles',community:'meetups'}:groups;
  return Object.keys(labels).map(k=>record[k]+' '+(record[k]===1&&k!=='pokemon'?labels[k].slice(0,-1):labels[k])).join(', ');
 };
 function clear(){
  generation++;comparing=false;CollectionBackup.cancelBackupPassword();picker.value='';el('results').hidden=true;el('profile-status').hidden=true;el('profile-status').textContent='';
  for(const id of ['adds','already','conflicts','unlinked','matches'])el(id).textContent='';
 }
 function expire(){
  clearTimeout(expiryTimer);snapshot=null;clear();picker.disabled=true;includeExtra.disabled=true;el('account').textContent='';el('capture').textContent='';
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
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){checkExpiry();return;}
  // A native file picker can temporarily hide the page before its change event.
  // Only clear an actual comparison or one already in flight.
  if(comparing||!el('results').hidden){
   clear();
   el('status').textContent='Comparison cleared. Choose your backup again to compare.';
  }
 });
 checkExpiry();
 el('clear').addEventListener('click',()=>{clear();if(current())el('status').textContent='Choose the backup you already downloaded.';else expire()});
 addEventListener('pagehide',expire);
 addEventListener('pageshow',event=>{if(event.persisted)expire()});
 includeExtra.addEventListener('change',()=>{clear();if(current())el('status').textContent='Choose your backup again to compare these options.';else expire()});
 picker.addEventListener('change',async()=>{
  const file=picker.files[0];clear();
  if(!current()){expire();return}
  if(!file)return;
  const token=generation,extra=includeExtra.checked;
  comparing=true;
  el('status').textContent='Comparing on this device…';
  try{
   const unlocked=await CollectionBackup.unlockFile(file);
   if(token!==generation||!current())return;
   const source=await CollectionBackup.preview(unlocked);
   if(token!==generation)return;
   const index=await StageReadOnlyCompare.index({collection:source.records,photos:source.photos,teams:source.teams,profile:source.stagingProfile??null},snapshot.salt,StagePhotoFormat,true,false,extra);
   if(token!==generation)return;
   if(!current()){expire();return}
   const r=StageReadOnlyCompare.compare(index,snapshot.index,extra);
   for(const id of ['adds','already','conflicts','unlinked'])el(id).textContent=counts(r[id],extra&&id!=='unlinked');
   el('profile-status').hidden=!extra||Boolean(source.stagingProfile);
   if(!el('profile-status').hidden)el('profile-status').textContent='No trainer profile is present in this backup. The saved destination profile would stay as it is.';
   el('matches').textContent=r.possibleMatches+' possible repeat scan(s), still counted as additions.';
   el('results').hidden=false;
   el('status').textContent='Read-only comparison complete. No files were uploaded or changed.';
  }catch(error){if(token===generation)el('status').textContent=error?.message||'Could not compare this backup.'}
  finally{if(token===generation)comparing=false;}
 });
})();
