(function(root){
 'use strict';
 const groups=[['pokemon','Pokémon'],['hunts','hunt']];
 const empty=()=>({version:1,trainer:'Trainer',pokemon:[],hunts:[],community:[]});
 const label=(value,fallback)=>typeof value?.name==='string'&&value.name.trim()?value.name.trim().slice(0,100):fallback;

 function equal(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
 }
 function index(entries,key,kind){
  const result=new Map();
  for(const item of entries){
   const id=key(item);
   if(typeof id!=='string'||!id.trim()||result.has(id))throw Error('Missing or duplicate '+kind+' ID. Nothing was changed.');
   result.set(id,item);
  }
  return result;
 }
 function plan(current,source,teamKey){
  if(source.version!==3||source.legacy)throw Error('Use the current sample backup format.');
  const original=current.collection??empty();
  const snapshot={...current,collection:{...original},photos:[...current.photos],teams:[...current.teams]};
  const additions={pokemon:0,hunts:0,photos:0,teams:0}, conflicts=[], blockedPokemon=new Set();
  const id=p=>p?.id;
  for(const [key,kind] of groups){
   const base=index(original[key],id,kind), incoming=index(source.records[key],id,kind);
   snapshot.collection[key]=[...original[key]];
   for(const [entryId,record] of incoming){
    if(!base.has(entryId)){snapshot.collection[key].push(record);additions[key]++;continue}
    if(equal(base.get(entryId),record))continue;
    conflicts.push({kind,name:label(record,entryId),reason:'This ID already belongs to a different saved item.'});
    if(key==='pokemon')blockedPokemon.add(entryId);
   }
  }
  // Account profile and destination community entries are intentionally untouched.
  const pokemon=index(snapshot.collection.pokemon,id,'Pokémon'), photos=index(current.photos,id,'photo');
  const incomingPokemon=index(source.records.pokemon,id,'Pokémon');
  for(const photo of source.photos){
   if(blockedPokemon.has(photo.id)||!pokemon.has(photo.id))continue;
   const existing=photos.get(photo.id);
   if(!existing){snapshot.photos.push(photo);additions.photos++;continue}
   if(existing.type!==photo.type||existing.data!==photo.data)
    conflicts.push({kind:'photo',name:label(pokemon.get(photo.id),photo.id),reason:'A different image is already saved.'});
  }
  // Keep every current team, even if it already has a missing member. Never rebind its members.
  const teams=index(current.teams,teamKey,'raid team'), incomingTeams=index(source.teams,teamKey,'raid team');
  for(const [key,team] of incomingTeams){
   const name=team.boss.name+(team.lineupName?' · '+team.lineupName:'');
   const existing=teams.get(key);
   if(existing){
    if(!equal(existing,team))conflicts.push({kind:'team',name,reason:'A different saved lineup uses this name.'});
   }else if(team.members.some(member=>blockedPokemon.has(member.id)||!incomingPokemon.has(member.id)||!pokemon.has(member.id))){
    conflicts.push({kind:'team',name,reason:'A member is missing or conflicts with a saved Pokémon.'});
   }else{snapshot.teams.push(team);additions.teams++}
  }
  return {snapshot,additions,conflicts};
 }
 const api={plan};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.StageSampleImport=api;
})(globalThis);
