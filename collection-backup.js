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
 const api={build,preview,validate};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CollectionBackup=api;
})(globalThis);
