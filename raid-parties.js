(function(root){
 'use strict';
 const partySize=6,kinds=['Standard','Shadow','Mega'];
 const clean=value=>typeof value==='string'?value.trim():'';
 const target=(name,kind)=>{
  name=clean(name);
  if(!name||name.length>180||!kinds.includes(kind))throw Error('Choose a Standard, Shadow or Mega raid boss.');
  return {name,kind};
 };
 const keyFor=(prefix,boss)=>prefix+JSON.stringify([boss.kind,boss.name.toLowerCase()]);
 function ownedById(collection){
  const map=new Map(),ambiguous=new Set();
  for(const pokemon of collection){
   if(typeof pokemon.id!=='string'||!pokemon.id.trim())continue;
   if(map.has(pokemon.id))ambiguous.add(pokemon.id);
   map.set(pokemon.id,pokemon);
  }
  for(const id of ambiguous)map.delete(id);
  return map;
 }
 function save(storage,prefix,boss,ids,collection){
  boss=target(boss.name,boss.kind);
  if(!Array.isArray(ids)||ids.length<1||ids.length>partySize||new Set(ids).size!==ids.length)throw Error('Choose between 1 and 6 different Pokémon.');
  const owned=ownedById(collection);
  const members=ids.map(id=>{
   const p=owned.get(id);
   if(!p)throw Error('A selected Pokémon is missing or ambiguous. Reopen the editor and check your team.');
   return {id,name:(clean(p.nickname)||clean(p.name)||'Pokémon').slice(0,120)};
  });
  const party={boss,members};
  storage.setItem(keyFor(prefix,boss),JSON.stringify(party));
  return party;
 }
 function list(storage,prefix){
  const parties=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);
   if(!key?.startsWith(prefix))continue;
   try{
    const party=JSON.parse(storage.getItem(key)),boss=target(party.boss.name,party.boss.kind),members=party.members;
    if(key!==keyFor(prefix,boss)||!Array.isArray(members)||!members.length||members.length>partySize||!members.every(m=>clean(m?.id)&&clean(m?.name))||new Set(members.map(m=>m.id)).size!==members.length)continue;
    parties.push({boss,members});
   }catch{}
  }
  return parties.sort((a,b)=>a.boss.name.localeCompare(b.boss.name)||a.boss.kind.localeCompare(b.boss.kind));
 }
 function remove(storage,prefix,boss){storage.removeItem(keyFor(prefix,target(boss.name,boss.kind)))}
 // Only display text leaves the app; keep free-form names on a single line.
 function lineupText(party,owned,formLabel=()=> ''){
  const line=value=>clean(value).replace(/[\s\u0085]+/gu,' ').slice(0,180);
  const members=party.members.map((m,i)=>{
   const p=owned.get(m.id);
   if(!p)return (i+1)+'. '+(line(m.name)||'Pokémon')+' (missing from collection)';
   const name=line(p.name)||line(m.name)||'Pokémon',form=line(formLabel(p)),nickname=line(p.nickname);
   const formName=form.split(' · ').at(-1);
   return (i+1)+'. '+name+
    (formName&&!name.toLowerCase().includes(formName.toLowerCase())?' ('+formName+')':'')+
    (nickname&&nickname.toLowerCase()!==name.toLowerCase()?' · '+nickname:'');
  });
  return [line(party.boss.name)+' · '+party.boss.kind+' raid lineup',...members].join('\n');
 }
 const api={partySize,target,keyFor,ownedById,save,list,remove,lineupText};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RaidParties=api;
})(globalThis);
