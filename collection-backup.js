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
  if(stagingProfile!==undefined) envelope.stagingProfile=stagingProfile;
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
 async function combine(primaryFile,secondaryFile){
  if(primaryFile.size+secondaryFile.size>48*1024*1024)throw Error('Choose two backups totaling 48 MB or less.');
  const primary=await preview(primaryFile),secondary=await preview(secondaryFile);
  const records={...primary.records},photos=new Map(primary.photos.map(p=>[p.id,p]));
  const conflicts=[],conflictingPokemon=new Set();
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
  const {counts}=validate(envelope);
  const file=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  if(file.size>maxFile)throw Error('The combined backup exceeds the 36 MB download limit.');
  return {file,counts,conflicts,omittedTeams};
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
 const api={legacySnapshot,build,preview,validate,combine,planPokemonRecovery,previewIndex,searchPreview};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CollectionBackup=api;
})(globalThis);
