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
 function recordIds(records){
  return [...new Set(records.pokemon.map(p=>p.id).filter(validId))];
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
  if(!legacy&&(value.format!==format||value.version!==1))throw Error('This backup format is not supported.');
  const records=legacy?value:value.records,photos=legacy?[]:value.photos;
  checkRecords(records);
  if(!Array.isArray(photos)||photos.length>records.pokemon.length)throw Error('The photo list in this backup is invalid.');
  const ids=new Set(recordIds(records)),seen=new Set();
  let bytes=0;
  for(const photo of photos){
   if(!object(photo)||!ids.has(photo.id)||seen.has(photo.id)||typeof photo.type!=='string'||photo.type.length>150||/[^ -~]/.test(photo.type))throw Error('The photo list in this backup is invalid.');
   seen.add(photo.id);
   bytes+=byteLength(photo.data);
   if(bytes>maxPhotos)throw Error('Backup photos exceed the supported size limit.');
  }
  return {legacy,records,photos,counts:{pokemon:records.pokemon.length,hunts:records.hunts.length,community:records.community.length,photos:seen.size}};
 }
 async function preview(file){
  if(file.size>maxFile)throw Error('This backup exceeds the 36 MB preview limit.');
  let parsed;
  try{parsed=JSON.parse(await file.text());}catch{throw Error('This is not a readable JSON backup.');}
  return validate(parsed);
 }
 async function build(records,readPhotos,encode){
  checkRecords(records);
  const ids=recordIds(records),saved=ids.length?await readPhotos(ids):[];
  if(!Array.isArray(saved)||saved.length!==ids.length)throw Error('Could not read the saved photos.');
  let bytes=0;
  for(const blob of saved){
   if(blob===undefined)continue;
   if(!blob||typeof blob.size!=='number'||blob.size<=0)throw Error('A saved photo could not be read.');
   bytes+=blob.size;
   if(bytes>maxPhotos)throw Error('Saved photos exceed the 24 MB limit. You can still export records only.');
  }
  const photos=[];
  for(let i=0;i<saved.length;i++)if(saved[i])photos.push({id:ids[i],type:saved[i].type,data:await encode(saved[i])});
  const envelope={format,version:1,records,photos};
  validate(envelope);
  const file=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  if(file.size>maxFile)throw Error('The backup exceeds the 36 MB limit. You can still export records only.');
  return {file,photoCount:photos.length};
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
  const envelope={format,version:1,records,photos:[...photos.values()]};
  const {counts}=validate(envelope);
  const file=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  if(file.size>maxFile)throw Error('The combined backup exceeds the 36 MB download limit.');
  return {file,counts,conflicts};
 }
 const api={build,preview,validate,combine};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CollectionBackup=api;
})(globalThis);
