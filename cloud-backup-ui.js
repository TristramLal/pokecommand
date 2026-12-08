/* Optional private endpoint. Empty until this deployment has its own Worker. */
(function(root){
 'use strict';
 function createCloudControls({endpoint,copy,readLocal,addLocal}){
  if(!endpoint)return null;
  const cryptoBackup=root.PokemonCloudBackup;
  const storageName=copy+':encrypted-backup-v1';
  let stored=null,queue=null,status='Automatic backup is off.',restoreReady=null;
  let secretInput,output,buttons,readiness,dialog;
  let pendingTimer,retryTimer,retryIndex=0;
  const retryMs=[15000,45000,120000,300000];
  function paintCollection(){
   const box=root.document.getElementById('collectionCloudStatus');
   if(!box)return;
   box.hidden=!stored&&!queue;
   box.textContent=box.hidden?'':status;
  }
  function display(value){
   status=value;
   if(output?.isConnected)output.textContent=value;
   paintCollection();
  }
  function retry(session){
   clearTimeout(retryTimer);
   if(queue!==session||root.navigator.onLine===false)return;
   const delay=retryMs[Math.min(retryIndex++,retryMs.length-1)];
   retryTimer=setTimeout(()=>{if(queue===session&&!root.document.hidden)session.flush()},delay);
  }
  async function config(write){
   const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(storageName,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('config');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
   });
   try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('config',write?'readwrite':'readonly'),table=tx.objectStore('config');
    const req=write?(write.clear?table.delete('device'):table.put(write,'device')):table.get('device');
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=tx.onabort=()=>reject(tx.error||Error('Backup settings unavailable.'));
   });}finally{db.close()}
  }
  function view(){
   if(!dialog?.open)return;
   output.textContent=status;
   buttons.connect.disabled=!!queue;
   buttons.create.disabled=!!stored;
   buttons.read.disabled=!stored;
   buttons.pause.disabled=!queue;
   buttons.restore.hidden=!restoreReady;
   readiness.textContent=restoreReady
    ?restoreReady.pokemon.length+' Pokémon in the cloud backup. Add missing records without replacing local entries.'
    :'';
  }
  function enable(initial){
   stored=initial;
   const session=cryptoBackup.createBackupQueue({
    upload:(rows,etag)=>{
     if(queue!==session)throw Error('Backup is paused.');
     return cryptoBackup.storeRemote(endpoint,initial.credential,rows,etag);
    },
    checkpoint:async state=>{
     if(queue!==session)return;
     const next={...stored,...state,lastConfirmed:new Date().toISOString()};
     await config(next);
     stored=next;
    },
    notify:({state})=>{
     if(queue!==session)return;
     if(state==='saved'||state==='conflict'){retryIndex=0;clearTimeout(retryTimer);}
     if(state==='retry')retry(session);
     display(state==='saved'?'Backed up at '+new Date().toLocaleTimeString()+'.':
       state==='conflict'?'Another copy backed up newer data. Automatic backup is paused. Review the cloud copy before reconnecting.':
       state==='retry'?'Changes are not backed up yet. PokéCommand will retry when it is open and online.':'Backup pending…');
    },
   },initial);
   queue=session;
   restoreReady=null;
   display(initial.lastConfirmed?'Last confirmed backup: '+new Date(initial.lastConfirmed).toLocaleString()+'.':'Automatic backup is on.');
   view();
  }
  function committed(rows){
   if(!queue||!rows?.length)return;
   try{
    queue.offer(rows);
    clearTimeout(pendingTimer);
    pendingTimer=setTimeout(()=>queue?.flush(),650);
   }catch(error){display(error.message)}
  }
  async function setup(){
   buttons.connect.disabled=true;
   try{
    const credential=await cryptoBackup.keys(secretInput.value.trim());
    const remote=await cryptoBackup.fetchRemote(endpoint,credential);
    restoreReady=null;
    if(remote.pokemon){
     restoreReady={...remote,credential};
     display('Cloud copy found. It will not be overwritten by this copy.');
    }else{
     const newConfig={credential,etag:null};
     await config(newConfig);
     enable(newConfig);
     committed(readLocal());
    }
    secretInput.value='';
   }catch{display('Could not connect. Check your recovery key and whether this backup has been paired.');}
   finally{view();}
  }
  async function importThenConnect(){
   const found=restoreReady;
   if(!found)return;
   buttons.restore.disabled=true;
   try{
    // Never enable uploads from a blank reinstall before the user has reviewed
    // and accepted an additive local recovery.
    const added=addLocal(found.pokemon);
    const newConfig={credential:found.credential,etag:found.etag,digest:await cryptoBackup.recordDigest(readLocal())};
    await config(newConfig);
    enable(newConfig);
    display('Added '+added+' missing Pokémon. Future changes will back up on this device.');
   }catch(error){display('Cloud records were not replaced. '+error.message);}
   finally{buttons.restore.disabled=false;view();}
  }
  async function reviewRemote(){
   if(!stored)return;
   buttons.read.disabled=true;
   try{
    const remote=await cryptoBackup.fetchRemote(endpoint,stored.credential);
    restoreReady=remote.pokemon?{...remote,credential:stored.credential}:null;
    display(restoreReady?'Cloud copy read for review.':'No cloud backup has been saved yet.');
   }catch{display('Cloud backup could not be read. Existing data was not changed.');}
   finally{view();}
  }
  async function pause(){
   const prior=queue;queue=null;clearTimeout(pendingTimer);clearTimeout(retryTimer);retryIndex=0;restoreReady=null;
   try{await config({clear:true}); stored=null;display('Automatic backup is off on this device. Any cloud copy is kept.');}
   catch{queue=prior;display('Could not turn off backup settings on this device.');}
   view();
  }
  function markup(){
   return '<h3>Automatic cloud backup</h3><p>Encrypts Pokémon records on this device before sending them to private storage. Photos, hunts and teams are not uploaded. Keep the recovery key outside the app, for example in your password manager.</p>'+
    '<button type="button" class="secondary" id="cloudBackupCreate">Create a recovery key</button>'+
    '<label>Recovery key<input type="password" id="cloudBackupKey" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'+
    '<div id="cloudBackupPairing" hidden><p>Save the recovery key privately. Copy the pairing fingerprint to finish setup. Never send the recovery key.</p>'+
    '<label>New recovery key<input id="cloudBackupPrivate" readonly></label><label>Pairing fingerprint<input id="cloudBackupFingerprint" readonly></label><button type="button" class="secondary" id="cloudBackupCopyFingerprint">Copy pairing fingerprint</button></div>'+
    '<div class="row"><button type="button" id="cloudBackupConnect">Check and connect</button>'+
    ' <button type="button" class="secondary" id="cloudBackupRead">Review cloud backup</button>'+
    ' <button type="button" class="secondary" id="cloudBackupPause">Turn off on this device</button></div>'+
    '<p id="cloudBackupStatus" role="status"></p><p id="cloudBackupReady"></p><button type="button" id="cloudBackupRestore" hidden>Add missing Pokémon and connect</button>';
  }
  function attach(d){
   dialog=d;
   const find=id=>d.querySelector('#cloudBackup'+id);
   if(!find('Status'))return;
   secretInput=find('Key');output=find('Status');readiness=find('Ready');
   buttons={create:find('Create'),connect:find('Connect'),read:find('Read'),pause:find('Pause'),restore:find('Restore')};
   buttons.connect.onclick=setup;buttons.restore.onclick=importThenConnect;
   buttons.pause.onclick=pause;buttons.read.onclick=reviewRemote;
   find('CopyFingerprint').onclick=async()=>{
    const field=find('Fingerprint');if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);display('Pairing fingerprint copied. Do not share the recovery key.');}
    catch{field.focus();field.select();display('Select and copy the pairing fingerprint, not the recovery key.');}
   };
   find('Create').onclick=async()=>{
    if(!root.crypto?.subtle){display('Secure browser storage is unavailable.');return}
    if(find('Private').value){display('A key already exists in this window. Save it before closing.');return}
    const key=cryptoBackup.newKey();
    find('Private').value=key;
    find('Fingerprint').value=await cryptoBackup.fingerprint((await cryptoBackup.keys(key)).token);
    secretInput.value=key;
    find('Pairing').hidden=false;
   };
   d.addEventListener('close',()=>{
    if(!output?.isConnected)return;
    restoreReady=null;secretInput.value='';find('Private').value='';find('Fingerprint').value='';find('Pairing').hidden=true;
   },{once:true});
   view();
  }
  async function start(){
   try{const prior=await config();if(prior){enable(prior);committed(readLocal());}}
   catch{display('Automatic backup settings could not be opened. A local download is still available.');}
   root.addEventListener('online',()=>queue?.flush());
   root.document.addEventListener('visibilitychange',()=>{if(!root.document.hidden)queue?.flush();});
  }
  return {start,committed,markup,attach,paintCollection};
 }
 root.createPokémonCloudControls=createCloudControls;
})(globalThis);
