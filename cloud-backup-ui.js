/* Optional private endpoint. Empty until this deployment has its own Worker. */
(function(root){
 'use strict';
 function createCloudControls({endpoint,copy,readLocal,addLocal}){
  if(!endpoint)return null;
  const cryptoBackup=root.PokemonCloudBackup;
  const storageName=copy+':encrypted-backup-v1';
  let stored=null,queue=null,status='Automatic backup is off.',restoreReady=null;
  let secretInput,output,buttons,readiness,dialog;
  let pendingTimer,retryTimer,retryIndex=0,writeTail=Promise.resolve();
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
  function persist(value){
   const write=writeTail.then(()=>config(value));
   writeTail=write.catch(()=>{});
   return write;
  }
  function clearKeyFields(){
   if(!dialog?.open)return;
   const find=id=>dialog.querySelector('#cloudBackup'+id);
   const key=find('Private');
   if(!key)return;
   for(const id of ['Key','Private','Fingerprint','ReplacementKey'])find(id).value='';
   key.type='password';
   find('Reveal').textContent='Show recovery key';
   find('Pairing').hidden=true;
  }
  function view(){
   if(!dialog?.open)return;
   output.textContent=status;
   buttons.connect.disabled=!!queue;
   buttons.create.disabled=!!stored;
   buttons.replacement.hidden=!stored;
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
     await persist(next);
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
     await persist(newConfig);
     enable(newConfig);
     committed(readLocal());
    }
    clearKeyFields();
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
    await persist(newConfig);
    enable(newConfig);
    clearKeyFields();
    display('Added '+added+' missing Pokémon. Future changes will back up on this device.');
   }catch(error){display('Cloud records were not replaced. '+error.message);}
   finally{buttons.restore.disabled=false;view();}
  }
  async function replaceKey(input){
   const prior=queue,old=stored;
   if(!prior||!old)return;
   buttons.switchKey.disabled=true;
   try{
    const rows=readLocal();
    if(!rows.length)throw Error('No saved Pokémon in this copy to back up.');
    const credential=await cryptoBackup.keys(input.value.trim());
    if(credential.token===old.credential.token)throw Error('Enter the new replacement key, not your current key.');
    const wanted=await cryptoBackup.recordDigest(rows);
    let remote=await cryptoBackup.fetchRemote(endpoint,credential);
    if(remote.pokemon===null){
     await cryptoBackup.storeRemote(endpoint,credential,rows,null);
     remote=await cryptoBackup.fetchRemote(endpoint,credential);
    }
    if(!remote.pokemon||await cryptoBackup.recordDigest(remote.pokemon)!==wanted)
     throw Error('The new vault has a different backup. Your original backup remains connected.');
    if(await cryptoBackup.recordDigest(readLocal())!==wanted)
     throw Error('Your collection changed before verification finished. Your current backup is still connected.');
    if(queue!==prior)throw Error('The backup setup changed in this window. Check your current backup status.');
    queue=null;clearTimeout(pendingTimer);clearTimeout(retryTimer);
    const next={credential,etag:remote.etag,digest:wanted,lastConfirmed:new Date().toISOString()};
    try{await persist(next)}catch(error){queue=prior;throw error}
    enable(next);
    clearKeyFields();
    display('Replacement key active. Backed up and verified at '+new Date().toLocaleTimeString()+'.');
   }catch(error){
    display('Could not replace the key. The original backup was not deleted. '+error.message);
   }finally{buttons.switchKey.disabled=false;view();}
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
   try{await persist({clear:true}); stored=null;display('Automatic backup is off on this device. Any cloud copy is kept.');}
   catch{queue=prior;display('Could not turn off backup settings on this device.');}
   view();
  }
  function markup(){
   return '<h3>Automatic cloud backup</h3><p>Encrypts Pokémon records on this device before sending them to private storage. Photos, hunts and teams are not uploaded. Keep the recovery key outside the app, for example in your password manager.</p>'+
    '<button type="button" class="secondary" id="cloudBackupCreate">Create a recovery key</button>'+
    '<label>Recovery key<input type="password" id="cloudBackupKey" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'+
    '<div id="cloudBackupPairing" hidden><p>Save the recovery key privately. Copy the pairing fingerprint to finish setup. Never send the recovery key.</p>'+
    '<label>New recovery key<input type="password" id="cloudBackupPrivate" readonly></label><div class="row"><button type="button" class="secondary" id="cloudBackupReveal">Show recovery key</button><button type="button" class="secondary" id="cloudBackupCopyKey">Copy recovery key</button></div><label>Pairing fingerprint<input id="cloudBackupFingerprint" readonly></label><button type="button" class="secondary" id="cloudBackupCopyFingerprint">Copy pairing fingerprint</button></div>'+
    '<div class="row"><button type="button" id="cloudBackupConnect">Check and connect</button>'+
    ' <button type="button" class="secondary" id="cloudBackupRead">Review cloud backup</button>'+
    ' <button type="button" class="secondary" id="cloudBackupPause">Turn off on this device</button></div>'+
    '<details id="cloudBackupReplacement" hidden><summary>Replace recovery key</summary><p>The old backup stays connected until a backup made with the replacement key is verified.</p>'+
    '<button type="button" class="secondary" id="cloudBackupCreateReplacement">Create replacement key</button>'+
    '<label>Replacement recovery key<input type="password" id="cloudBackupReplacementKey" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'+
    '<button type="button" class="secondary" id="cloudBackupSwitchKey">Verify backup and switch keys</button></details>'+
    '<p id="cloudBackupStatus" role="status"></p><p id="cloudBackupReady"></p><button type="button" id="cloudBackupRestore" hidden>Add missing Pokémon and connect</button>';
  }
  function attach(d){
   dialog=d;
   const find=id=>d.querySelector('#cloudBackup'+id);
   if(!find('Status'))return;
   secretInput=find('Key');output=find('Status');readiness=find('Ready');
   buttons={create:find('Create'),replacement:find('Replacement'),switchKey:find('SwitchKey'),connect:find('Connect'),read:find('Read'),pause:find('Pause'),restore:find('Restore')};
   buttons.connect.onclick=setup;buttons.restore.onclick=importThenConnect;
   buttons.pause.onclick=pause;buttons.read.onclick=reviewRemote;
   find('CopyFingerprint').onclick=async()=>{
    const field=find('Fingerprint');if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);display('Pairing fingerprint copied. Do not share the recovery key.');}
    catch{field.focus();field.select();display('Select and copy the pairing fingerprint, not the recovery key.');}
   };
   buttons.switchKey.onclick=()=>replaceKey(find('ReplacementKey'));
   find('Reveal').onclick=()=>{
    const field=find('Private');
    if(!field.value)return;
    field.type=field.type==='password'?'text':'password';
    find('Reveal').textContent=field.type==='password'?'Show recovery key':'Hide recovery key';
   };
   find('CopyKey').onclick=async()=>{
    const field=find('Private');if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);display('Recovery key copied. Save it privately; never send it in chat.');}
    catch{display('Could not copy. Reveal the key only when you are ready to save it privately.');}
   };
   const makeKey=async target=>{
    if(!root.crypto?.subtle){display('Secure browser storage is unavailable.');return}
    if(find('Private').value){display('A key already exists in this window. Save it before closing.');return}
    const key=cryptoBackup.newKey();
    find('Private').value=key;
    find('Fingerprint').value=await cryptoBackup.fingerprint((await cryptoBackup.keys(key)).token);
    target.value=key;
    find('Private').type='password';
    find('Pairing').hidden=false;
   };
   find('Create').onclick=()=>makeKey(secretInput);
   find('CreateReplacement').onclick=()=>makeKey(find('ReplacementKey'));
   d.addEventListener('close',()=>{
    if(!output?.isConnected)return;
    restoreReady=null;secretInput.value='';find('Private').value='';find('Fingerprint').value='';find('ReplacementKey').value='';find('Pairing').hidden=true;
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
