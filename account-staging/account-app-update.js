/* Account build checks never query or write the collection. Reload is explicit. */
function accountAppUpdateControls(){
 const id=document.querySelector('meta[name=pc-account-build-id]')?.content;
 const number=/^[a-f0-9]{32}$/.test(id??'')?' <small>Account build <code>'+id.slice(0,8)+'</code></small>':'';
 return '<section aria-label="App updates"><h3>App updates</h3><p class="muted">This checks the app version only. For collection changes from another device, use the Account panel.</p><p>'+number+'</p><p><button type="button" class="secondary" id="accountCheckAppUpdate">Check for app updates</button> <button type="button" id="accountApplyAppUpdate" hidden>Update app</button></p><p class="muted" id="accountAppUpdateStatus" role="status" aria-live="polite"></p></section>';
}
(()=>{
 const current=document.querySelector('meta[name=pc-account-build-id]')?.content;
 const valid=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 if(!valid(current))return;
 let pending=false;
 document.addEventListener('click',async event=>{
  const btn=event.target.closest('#accountCheckAppUpdate,#accountApplyAppUpdate');
  if(!btn)return;
  const status=document.getElementById('accountAppUpdateStatus');
  const apply=document.getElementById('accountApplyAppUpdate');
  if(!status||!apply)return;
  if(btn===apply){
   if(apply.hidden||!valid(apply.dataset.build)||apply.dataset.build===current)return;
   if(stageClosed||!stageValid||document.hidden||!navigator.onLine){
    status.textContent='Reconnect and open your account before updating.';return;
   }
   const blocked=stageSaving?'Your account is saving. Wait for confirmation, then tap Update app again.'
    :stageReadingPhoto||stageImportPending?'An import or photo is still loading. Let it finish before updating.'
    :stagePendingPhotoSave||stageSaveUnconfirmed?'Your last save wasn’t confirmed. Open Account and check your saved collection before updating.'
    :stageDraft!==stageSaved?'You have unsaved edits. Open Account and tap Save to account before updating.'
    :'';
   if(blocked){status.textContent=blocked;return;}
   window.location.reload();return;
  }
  if(pending)return;
  if(!navigator.onLine){status.textContent='You’re offline. Reconnect to check for app updates.';return;}
  pending=true;btn.disabled=true;apply.hidden=true;delete apply.dataset.build;
  status.textContent='Checking for app updates…';
  try{
   const result=await fetch('/account-app-build',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!result.ok||!result.headers.get('content-type')?.includes('application/json'))throw Error('No update response');
   const {build}=await result.json();
   if(!valid(build))throw Error('Invalid release fingerprint');
   if(!status.isConnected||!apply.isConnected)return;
   if(build===current){status.textContent='PokéCommand is up to date (account build '+current.slice(0,8)+').';return;}
   apply.dataset.build=build;apply.hidden=false;
   status.textContent='An app update is available. Account build '+current.slice(0,8)+' → '+build.slice(0,8)+'.';
  }catch{
   if(status.isConnected)status.textContent='Couldn’t check for app updates. Try again when signed in and online.';
  }finally{pending=false;if(btn.isConnected)btn.disabled=false;}
 });
})();
