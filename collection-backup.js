/* Local backup envelope: separate from the existing collection and photo storage formats. */
(function(root){
 'use strict';
 const format='pokecommand-backup';
 const maxFile=36*1024*1024,maxPhotos=24*1024*1024;
 const keys=['pokemon','hunts','community'];
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const validId=id=>typeof id==='string'&&id.length>0;
 function checkRecords(records){
  if(!object(records)||!keys.every(k=>Array.isArray(records[k])&&records[k].every(object)))throw Error('This file does not contain a valid PokéCommand collection.');
 }
 // Newer saved bytes take precedence over a stale tab. If the saved revision
 // did not change, keep the legacy export usable as a recovery copy of the tab.
 function legacySnapshot({saved,loaded,records,readable,stale}){
  const useSaved=stale||saved!==loaded;
  if(useSaved&&saved===null)throw Error('The saved collection is no longer available. Nothing was downloaded.');
  if(!useSaved&&!readable)throw Error('The saved collection could not be read. Nothing was downloaded.');
  const snapshot=useSaved?JSON.parse(saved):records;
  checkRecords(snapshot);
  return {records:snapshot,useSaved};
 }
 function recordIds(records){
  return [...new Set(records.pokemon.map(p=>p.id).filter(validId))];
 }
 // Match the raid lineup storage identity, including its unchanged key for default teams.
 function teamKey(team){
  return JSON.stringify([team.boss.kind,team.boss.name.trim().toLowerCase(),...(team.lineupName?[team.lineupName.toLowerCase()]:[])]);
 }
 function checkTeams(teams,version){
  if(!Array.isArray(teams))throw Error('The saved raid team list is invalid.');
  const seen=new Set();
  for(const team of teams){
   const boss=team?.boss,members=team?.members;
   if(!object(team)||!object(boss)||typeof boss.name!=='string'||!boss.name.trim()||boss.name.length>180||
      !['Standard','Shadow','Mega'].includes(boss.kind)||!Array.isArray(members)||members.length<1||members.length>6||
      !members.every(m=>object(m)&&validId(m.id)&&m.id.trim()&&typeof m.name==='string'&&m.name.trim())||
      new Set(members.map(m=>m.id)).size!==members.length)throw Error('A saved raid team in this backup is invalid.');
   if(Object.hasOwn(team,'lineupName')){
    const name=team.lineupName;
    if(version<3||typeof name!=='string'||!name||name.length>48||name.toLowerCase()==='default'||
       name!==name.trim().normalize('NFC').replace(/\s+/gu,' ')||/[\u0000-\u001f\u007f-\u009f]/u.test(name)){
     throw Error('A saved raid lineup name in this backup is invalid.');
    }
   }
   const key=teamKey(team);
   if(seen.has(key))throw Error('This backup contains duplicate saved raid teams for a boss, raid type, and lineup name.');
   seen.add(key);
  }
 }
 function unresolvedTeams(records,teams){
  const ids=new Set(),duplicateIds=new Set();
  for(const p of records.pokemon){if(ids.has(p.id))duplicateIds.add(p.id);else ids.add(p.id);}
  return teams.filter(team=>team.members.some(m=>!ids.has(m.id)||duplicateIds.has(m.id))).length;
 }
 function envelopeFor(records,photos,teams){
  const version=teams===undefined?1:Array.isArray(teams)&&teams.some(t=>t&&Object.hasOwn(t,'lineupName'))?3:2;
  return version===1?{format,version,records,photos}:{format,version,records,photos,teams};
 }
 function byteLength(value){
  if(typeof value!=='string'||!value.length||value.length%4!==0||/[^A-Za-z0-9+/=]/.test(value))throw Error('A photo in this backup is damaged.');
  const padding=value.endsWith('==')?2:value.endsWith('=')?1:0;
  if(value.indexOf('=')!== (padding?value.length-padding:-1))throw Error('A photo in this backup is damaged.');
  return value.length/4*3-padding;
 }
 function validate(value){
  if(!object(value))throw Error('This file does not contain a valid PokéCommand collection.');
  const legacy=value.format===undefined;
  if(!legacy&&(value.format!==format||![1,2,3].includes(value.version)||(value.version===1&&Object.hasOwn(value,'teams'))))throw Error('This backup format is not supported.');
  const version=legacy?0:value.version;
  const records=legacy?value:value.records,photos=legacy?[]:value.photos,teams=version>=2?value.teams:[];
  checkRecords(records);
  checkTeams(teams,version);
  if(!Array.isArray(photos)||photos.length>records.pokemon.length)throw Error('The photo list in this backup is invalid.');
  const ids=new Set(recordIds(records)),seen=new Set();
  let bytes=0;
  for(const photo of photos){
   if(!object(photo)||!ids.has(photo.id)||seen.has(photo.id)||typeof photo.type!=='string'||photo.type.length>150||/[^ -~]/.test(photo.type))throw Error('The photo list in this backup is invalid.');
   seen.add(photo.id);
   bytes+=byteLength(photo.data);
   if(bytes>maxPhotos)throw Error('Backup photos exceed the supported size limit.');
  }
  return {legacy,version,records,photos,teams,unresolvedTeams:unresolvedTeams(records,teams),
   ...(legacy||!Object.hasOwn(value,'stagingProfile')?{}:{stagingProfile:value.stagingProfile}),
   counts:{pokemon:records.pokemon.length,hunts:records.hunts.length,community:records.community.length,photos:seen.size,teams:teams.length}};
 }
 async function preview(file){
  if(file.size>maxFile)throw Error('This backup exceeds the 36 MB preview limit.');
  let parsed;
  try{parsed=JSON.parse(await file.text());}catch{throw Error('This is not a readable JSON backup.');}
  return validate(parsed);
 }
 async function build(records,readPhotos,encode,teams,stagingProfile){
  checkRecords(records);
  const ids=recordIds(records),saved=ids.length?await readPhotos(ids):[];
  if(!Array.isArray(saved)||saved.length!==ids.length)throw Error('Could not read the saved photos.');
  let bytes=0;
  for(const blob of saved){
   if(blob===undefined)continue;
   if(!blob||typeof blob.size!=='number'||blob.size<=0)throw Error('A saved photo could not be read.');
   bytes+=blob.size;
   if(bytes>maxPhotos)throw Error('Saved photos exceed the 24 MB limit. Try preparing a backup without photos.');
  }
  const photos=[];
  for(let i=0;i<saved.length;i++)if(saved[i])photos.push({id:ids[i],type:saved[i].type,data:await encode(saved[i])});
  const envelope=envelopeFor(records,photos,teams);
  const recoveryProfile=combineTrainerProfile(stagingProfile,'Account backup');
  if(recoveryProfile)envelope.stagingProfile=recoveryProfile;
  const checked=validate(envelope);
  const file=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  if(file.size>maxFile)throw Error('The backup exceeds the 36 MB limit. Try preparing a backup without photos.');
  return {file,photoCount:photos.length,teamCount:checked.teams.length,unresolvedTeams:checked.unresolvedTeams};
 }
 // Compare parsed JSON without depending on object key order or JavaScript recursion depth.
 function equalJson(a,b){
  const pending=[[a,b]];
  while(pending.length){
   [a,b]=pending.pop();
   if(a===b)continue;
   if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
   const aa=Object.keys(a),bb=Object.keys(b);
   if(aa.length!==bb.length)return false;
   for(const k of aa){if(!Object.hasOwn(b,k))return false;pending.push([a[k],b[k]])}
  }
  return true;
 }
 function indexRecords(list,source,kind){
  const result=new Map();
  for(const entry of list){
   if(!validId(entry.id)||!entry.id.trim())throw Error(source+' has a '+kind+' entry with no ID. It cannot be combined safely.');
   if(result.has(entry.id))throw Error(source+' has repeated '+kind+' IDs. It cannot be combined safely.');
   result.set(entry.id,entry);
  }
  return result;
 }
 // Recovery is additive and Pokémon-only. Never replace same-ID records or
 // alter photos, team keys, hunts or other data from a backup preview.
 function planPokemonRecovery(current,source){
  checkRecords(current);checkRecords(source);
  const existing=new Set(recordIds(current));
  const incoming=indexRecords(source.pokemon,'Backup','Pokémon');
  const add=[];
  let skipped=0;
  for(const [id,entry] of incoming){
   if(existing.has(id)){skipped++;continue}
   if(id.length>180||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>180||
      Object.values(entry).some(v=>v!==null&&!['number','string','boolean'].includes(typeof v))){
    throw Error('A Pokémon record in this backup is not safe to add.');
   }
   add.push(entry);
  }
  return {add,skipped};
 }
 function combineTrainerProfile(profile,source){
  if(profile==null)return null;
  if(!object(profile)||Object.keys(profile).sort().join(',')!=='level,name,version'||
     profile.version!==1||typeof profile.name!=='string'||profile.name.length>48||
     !(profile.level===null||Number.isInteger(profile.level)&&profile.level>=1&&profile.level<=80)){
   throw Error(source+' has an unreadable trainer profile. Keep the originals; no combined file was created.');
  }
  return profile.name.trim()||profile.level!==null?profile:null;
 }
 async function combine(primaryFile,secondaryFile){
  if(primaryFile.size+secondaryFile.size>48*1024*1024)throw Error('Choose two backups totaling 48 MB or less.');
  const primary=await preview(primaryFile),secondary=await preview(secondaryFile);
  const records={...primary.records},photos=new Map(primary.photos.map(p=>[p.id,p]));
  const conflicts=[],conflictingPokemon=new Set();
  const primaryProfile=combineTrainerProfile(primary.stagingProfile,'Primary backup');
  const secondProfile=combineTrainerProfile(secondary.stagingProfile,'Second backup');
  const profileSource=primaryProfile?'primary':secondProfile?'secondary':null;
  if(primaryProfile&&secondProfile&&!equalJson(primaryProfile,secondProfile)){
   conflicts.push({kind:'trainer profile',primary:'Primary trainer name and level kept',secondary:'different trainer details'});
  }
  const label=(record,id)=>typeof record.name==='string'&&record.name.trim()?record.name.trim().slice(0,120):id.slice(0,120);
  for(const [key,kind] of [['pokemon','Pokémon'],['hunts','hunt'],['community','community']]){
   const original=indexRecords(primary.records[key],'Primary backup',kind),incoming=indexRecords(secondary.records[key],'Second backup',kind);
   records[key]=[...original.values()];
   for(const [id,entry] of incoming){
    if(!original.has(id)){records[key].push(entry);continue;}
    const kept=original.get(id);
    if(equalJson(kept,entry))continue;
    conflicts.push({kind,primary:label(kept,id),secondary:label(entry,id)});
    if(key==='pokemon')conflictingPokemon.add(id);
   }
  }
  const winners=new Map(records.pokemon.map(r=>[r.id,r]));
  for(const photo of secondary.photos){
   if(conflictingPokemon.has(photo.id))continue;
   const existing=photos.get(photo.id);
   if(!existing)photos.set(photo.id,photo);
   else if(existing.type!==photo.type||existing.data!==photo.data){
    const name=label(winners.get(photo.id),photo.id);
    conflicts.push({kind:'photo',primary:name,secondary:name});
   }
  }
  const teams=new Map(),omittedTeams=[];
  for(const [source,isSecondary] of [[primary,false],[secondary,true]]){
   const ownIds=new Set(recordIds(source.records));
   for(const team of source.teams){
    const name=team.boss.name+' · '+team.boss.kind+(team.lineupName?' · '+team.lineupName:'');
    const sourceName=isSecondary?'Second backup':'Primary backup';
    if(team.members.some(m=>!ownIds.has(m.id))){
     omittedTeams.push({name,source:sourceName,reason:'a member is missing from that backup'});continue;
    }
    if(isSecondary&&team.members.some(m=>conflictingPokemon.has(m.id))){
     omittedTeams.push({name,source:sourceName,reason:'a member’s Pokémon ID belongs to a different record in the primary backup'});continue;
    }
    const key=teamKey(team),kept=teams.get(key);
    if(!kept)teams.set(key,team);
    else if(!equalJson(kept.members.map(m=>m.id),team.members.map(m=>m.id))){
     conflicts.push({kind:'raid team',primary:kept.boss.name+' · '+kept.boss.kind+(kept.lineupName?' · '+kept.lineupName:''),secondary:name});
    }
   }
  }
  const hasTeamsFormat=primary.version>=2||secondary.version>=2;
  const envelope=envelopeFor(records,[...photos.values()],hasTeamsFormat?[...teams.values()]:undefined);
  if(profileSource)envelope.stagingProfile=primaryProfile||secondProfile;
  const {counts}=validate(envelope);
  const file=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  if(file.size>maxFile)throw Error('The combined backup exceeds the 36 MB download limit.');
  return {file,counts,conflicts,omittedTeams,profileSource};
 }
 // Project only display text and photo availability; never expose image bytes or URLs to the viewer.
 function previewIndex(backup){
  const readable=(value,max=120)=>typeof value==='string'?value.trim().slice(0,max):'';
  const photoIds=new Set(backup.photos.map(p=>p.id)),recordsById=new Map(),duplicates=new Set();
  for(const p of backup.records.pokemon){
   if(!validId(p.id))continue;
   if(recordsById.has(p.id))duplicates.add(p.id);else recordsById.set(p.id,p);
  }
  const pokemon=backup.records.pokemon.map(p=>{
   const name=readable(p.name)||'Unnamed Pokémon',nickname=readable(p.nickname),form=readable(p.form);
   const cp=Number(p.cp),hasPhoto=photoIds.has(p.id),ambiguous=duplicates.has(p.id);
   const photo=hasPhoto?(ambiguous?'Photo ID is ambiguous':'Photo included'):backup.legacy?'Photos not supported by this file':'No photo included';
   return {name,nickname,form,cp:Number.isSafeInteger(cp)&&cp>0?cp:null,photo};
  });
  const teams=backup.teams.map(t=>({name:t.boss.name,kind:t.boss.kind,lineupName:t.lineupName||'Default',
   members:t.members.map(m=>{
    const ambiguous=duplicates.has(m.id),record=recordsById.get(m.id);
    const name=readable(record?.name),nickname=readable(record?.nickname),form=readable(record?.form);
    const label=ambiguous||!record?readable(m.name)||'Unnamed member':[name||readable(m.name)||'Unnamed member',nickname,form].filter(Boolean).join(' · ');
    return {label,issue:ambiguous?'Ambiguous Pokémon ID':record?'':'Not in this backup'};
   }),
  }));
  return {pokemon,teams};
 }
 function searchPreview(index,query){
  const terms=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches=parts=>{const text=parts.join(' ').toLowerCase();return terms.every(term=>text.includes(term));};
  return {
   pokemon:index.pokemon.filter(p=>matches([p.name,p.nickname,p.form])),
   teams:index.teams.filter(t=>matches([t.name,t.kind,t.lineupName,...t.members.map(m=>m.label)])),
  };
 }
 // Password-protected portable files. Format v1 fixes the algorithm and work factor
 // so a file never supplies executable settings or unbounded key work.
 const protectedPrefix='PCBACKUP';
 const protectedMagic=new TextEncoder().encode(protectedPrefix+'1\n');
 const saltLength=16, ivLength=12, tagLength=16, rounds=600000;
 const headerLength=protectedMagic.length+saltLength+ivLength;
 const backupAccept='.json,application/json,.pcbackup,application/octet-stream';
 const protectionAvailable=()=>Boolean(root.crypto?.subtle?.deriveKey&&root.crypto?.getRandomValues);
 const aborted=()=>Object.assign(Error('Cancelled. Nothing was changed.'),{code:'BACKUP_CANCELLED'});
 function passwordOK(password,creating=false){
  if(typeof password!=='string'||password.length>256||!password.trim())throw Error('Enter the backup password.');
  if(creating&&[...password].length<12)throw Error('Use at least 12 characters for your backup password.');
  return password;
 }
 async function protectedKind(file){
  const bytes=new Uint8Array(await file.slice(0,protectedMagic.length).arrayBuffer());
  const matches=(prefix)=>Array.from(prefix).every((byte,i)=>bytes[i]===byte);
  return matches(protectedMagic)?1:matches(protectedMagic.slice(0,protectedPrefix.length))?-1:0;
 }
 async function deriveBackupKey(password,salt,usage){
  if(!protectionAvailable())throw Error('Password protection needs a secure, supported browser.');
  const bytes=new TextEncoder().encode(password);
  let seed;
  try{seed=await root.crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey'])}
  finally{bytes.fill(0)}
  return root.crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:rounds,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,[usage]);
 }
 async function protect(file,password){
  passwordOK(password,true);
  if(!file||typeof file.arrayBuffer!=='function'||!file.size||file.size>maxFile)throw Error('This backup exceeds the supported size.');
  if(!protectionAvailable())throw Error('Password protection needs a secure, supported browser.');
  const salt=root.crypto.getRandomValues(new Uint8Array(saltLength)),iv=root.crypto.getRandomValues(new Uint8Array(ivLength));
  const header=new Uint8Array(headerLength);
  header.set(protectedMagic);header.set(salt,protectedMagic.length);header.set(iv,protectedMagic.length+saltLength);
  const key=await deriveBackupKey(password,salt,'encrypt'),clear=await file.arrayBuffer();
  try{
   const cipher=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,clear);
   return new Blob([header,cipher],{type:'application/octet-stream'});
  }finally{new Uint8Array(clear).fill(0)}
 }
 async function unprotect(file,password){
  if(await protectedKind(file)!==1)throw Error('This protected backup format is not supported.');
  if(file.size<=headerLength+tagLength||file.size>headerLength+tagLength+maxFile)throw Error('This protected backup is damaged or too large.');
  passwordOK(password);
  const bytes=new Uint8Array(await file.arrayBuffer()),header=bytes.subarray(0,headerLength);
  const salt=header.subarray(protectedMagic.length,protectedMagic.length+saltLength);
  const iv=header.subarray(protectedMagic.length+saltLength);
  const key=await deriveBackupKey(password,salt,'decrypt');
  let clear;
  try{clear=await root.crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:header,tagLength:128},key,bytes.subarray(headerLength))}
  catch{throw Error('Wrong password or the backup has been damaged. Nothing was changed.')}
  try{return new Blob([clear],{type:'application/json'})}
  finally{new Uint8Array(clear).fill(0)}
 }
 let passwordPrompt=null;
 function askBackupPassword(download=false){
  if(passwordPrompt)return Promise.resolve(null);
  const available=protectionAvailable();
  if(!download&&!available)return Promise.reject(Error('Password protection needs a secure, supported browser.'));
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return Promise.reject(Error('Update your browser to open protected backups.'));
  dialog.className='backup-password-dialog';
  dialog.setAttribute('aria-labelledby','backupPasswordHeading');
  dialog.innerHTML='<form><h2 id="backupPasswordHeading">'+(download?'Protect this backup':'Unlock this backup')+'</h2>'+
   (download?'<p>Choose a backup password of at least 12 characters. It isn’t your sign-in password. Save it somewhere safe: it can’t be recovered.</p>':'<p>Enter the password you chose when downloading this backup. Nothing is uploaded.</p>')+
   '<label>Backup password<input name="password" type="password" autocomplete="'+(download?'new-password':'off')+'" maxlength="256" required></label>'+
   (download?'<label>Confirm backup password<input name="confirm" type="password" autocomplete="new-password" maxlength="256" required></label>':'')+
   '<p class="backup-password-status" role="status"></p><div class="row"><button type="submit">'+(download?'Protect backup':'Unlock backup')+'</button><button type="button" class="secondary" data-backup-cancel>Cancel</button></div>'+
   (download?'<fieldset><legend>Plain JSON instead</legend><label class="backup-plain-choice"><input type="checkbox" data-backup-plain-confirm> I understand anyone with the file can read it.</label><button type="button" class="secondary" data-backup-plain disabled>Use plain JSON</button></fieldset>':'')+
   '</form>';
  document.body.append(dialog);
  passwordPrompt=dialog;
  return new Promise(resolve=>{
   const form=dialog.querySelector('form'),password=form.elements.namedItem('password'),confirmation=form.elements.namedItem('confirm');
   let outcome=null;
   dialog.addEventListener('close',()=>{
    password.value='';if(confirmation)confirmation.value='';
    passwordPrompt=null;dialog.remove();resolve(outcome);
   },{once:true});
   dialog.querySelector('[data-backup-cancel]').onclick=()=>dialog.close();
   if(download){
    const check=dialog.querySelector('[data-backup-plain-confirm]'),button=dialog.querySelector('[data-backup-plain]');
    check.onchange=()=>{button.disabled=!check.checked};
    button.onclick=()=>{if(check.checked){outcome={password:null};dialog.close()}};
   }
   if(!available){
    password.disabled=true;if(confirmation)confirmation.disabled=true;
    form.querySelector('[type=submit]').disabled=true;
    dialog.querySelector('.backup-password-status').textContent='This browser can only make an explicitly approved plain JSON backup.';
   }
   form.onsubmit=e=>{
    e.preventDefault();
    try{
     passwordOK(password.value,download);
     if(download&&password.value!==confirmation.value)throw Error('The passwords don’t match.');
     outcome={password:password.value};dialog.close();
    }catch(error){dialog.querySelector('.backup-password-status').textContent=error.message}
   };
   try{dialog.showModal()}catch{passwordPrompt=null;dialog.remove();resolve(null);return}
   dialog.querySelector('[data-backup-cancel]').focus({preventScroll:true});
  });
 }
 function cancelBackupPassword(){if(passwordPrompt?.open)passwordPrompt.close()}
 async function unlockFile(file){
  const kind=await protectedKind(file);
  if(kind===0)return file;
  if(kind<0)throw Error('This protected backup format is not supported.');
  const request=await askBackupPassword();
  if(!request)throw aborted();
  return unprotect(file,request.password);
 }
 async function formatDownload(file,choice,base){
  return choice.password===null?{file,name:base+'.json'}:
   {file:await protect(file,choice.password),name:base+'.pcbackup'};
 }
 const api={legacySnapshot,build,preview,validate,combine,planPokemonRecovery,previewIndex,searchPreview,backupAccept,protectedKind,protect,unprotect,askBackupPassword,cancelBackupPassword,unlockFile,formatDownload};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CollectionBackup=api;
})(globalThis);
