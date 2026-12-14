(function(root){
 'use strict';
 const encoder=new TextEncoder();
 const limits={pokemon:300,hunts:300,teams:100,photos:300,community:300};
 const norm=v=>String(v??'').trim().toLowerCase();
 const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?
  '['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 const teamKey=x=>JSON.stringify([x.boss.kind,norm(x.boss.name),...(x.lineupName?[norm(x.lineupName.normalize('NFC').replace(/\s+/gu,' '))]:[])]);
 const appraisal=x=>norm(x.name)&&/^[1-9]\d*$/.test(norm(x.cp))&&['atk','def','hp'].every(k=>/^(?:[0-9]|1[0-5])$/.test(norm(x[k])))?
  [x.name,x.form,x.cp,x.atk,x.def,x.hp].map(norm):null;
 function validateGroup(items,key,limit){
  if(!Array.isArray(items)||items.length>limit)throw Error('One group exceeds the supported preview size.');
  const ids=new Set();
  for(const x of items){const k=key(x);if(typeof k!=='string'||!k.trim()||k.length>500||ids.has(k))
   throw Error('Missing or repeated IDs prevent a reliable comparison.');ids.add(k)}
  return ids;
 }
 const randomSalt=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
 const hex=x=>Array.from(x,v=>v.toString(16).padStart(2,'0')).join('');
 const hash=async (...parts)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(canonical(parts)))));
 async function index(snapshot,salt,photoFormat,source=false,trustedStored=false,includeExtra=false){
  const {pokemon=[],hunts=[]}=snapshot.collection??{}, teams=snapshot.teams??[], photos=snapshot.photos??[];
  const pokemonIds=validateGroup(pokemon,p=>p?.id,limits.pokemon);
  validateGroup(hunts,h=>h?.id,limits.hunts);
  validateGroup(teams,teamKey,limits.teams);
  validateGroup(photos,p=>p?.id,limits.photos);
  const id=(kind,key)=>hash(salt,kind,key);
  const rows=(kind,values,key)=>Promise.all(values.map(async x=>({id:await id(kind,key(x)),value:await hash(salt,kind,'value',x)})));
  const images=[];
  for(const p of photos){
   if(!pokemonIds.has(p.id))throw Error('A photo is not linked to a Pokémon. The preview stopped.');
   if(trustedStored&&!source&&p.data===undefined&&typeof p.sha==='string'&&/^[a-f0-9]{64}$/.test(p.sha)){
    images.push({id:await id('pokemon',p.id),value:await hash(salt,'photo',p.type,p.sha)});
    continue;
   }
   if(source && p.data.length /4*3 - (p.data.endsWith('==')?2:p.data.endsWith('=')?1:0)>8*1024*1024)
    throw Error('A photo exceeds the tested 8 MiB per-photo limit.');
   if(!photoFormat.encoded(p.type,p.data))throw Error('An appraisal photo has an unsupported or mismatched header. The preview stopped.');
   const decoded=atob(p.data), raw=new Uint8Array(decoded.length);
   for(let i=0;i<raw.length;i++)raw[i]=decoded.charCodeAt(i);
   const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)));
   images.push({id:await id('pokemon',p.id),value:await hash(salt,'photo',p.type,digest)});
  }
  const result={pokemon:await rows('pokemon',pokemon,p=>p.id),hunts:await rows('hunt',hunts,p=>p.id),
   photos:images,teams:await rows('team',teams,teamKey)};
  for(let i=0;i<pokemon.length;i++){
   const a=appraisal(pokemon[i]);
   if(a)result.pokemon[i].appraisal=await hash(salt,'appraisal',a);
  }
  for(let i=0;i<teams.length;i++){
   const m=teams[i]?.members;
   if(!Array.isArray(m)||!m.length||m.length>6||m.some(x=>typeof x?.id!=='string'||!x.id.trim())
       ||new Set(m.map(x=>x.id)).size!==m.length)throw Error('A raid team has invalid members. The preview stopped.');
   result.teams[i].members=await Promise.all(m.map(p=>id('pokemon',p.id)));
  }
  if(includeExtra){
   try{
    const community=snapshot.collection?.community??[];
    validateGroup(community,x=>x?.id,limits.community);
    if(snapshot.profile!=null&&(snapshot.profile.version!==1||typeof snapshot.profile.name!=='string'||
      snapshot.profile.name.length>48||!(snapshot.profile.level===null||
      (Number.isInteger(snapshot.profile.level)&&snapshot.profile.level>=1&&snapshot.profile.level<=80))))
     throw Error('This trainer profile is not in a supported backup format.');
    result.community=await rows('meetup',community,x=>x.id);
    result.profile=snapshot.profile==null?[]:await rows('profile',[snapshot.profile],()=>'trainer');
   }catch(error){
    if(!trustedStored||source)throw error;
    delete result.community;delete result.profile;
    result.extraUnavailable=true;
   }
  }
  return result;
 }
 function compare(incoming,destination,includeExtra=false){
  const counts=()=>({pokemon:0,photos:0,hunts:0,teams:0,...(includeExtra?{profile:0,community:0}:{})});
  const adds=counts(),already=counts(),conflicts=counts(),unlinked=counts();
  const groups=Object.fromEntries(Object.keys(adds).map(k=>[k,new Map(destination[k].map(x=>[x.id,x]))]));
  const sourceIds=new Set(incoming.pokemon.map(x=>x.id)), available=new Set(groups.pokemon.keys()), blocked=new Set();
  const oldAppraisals=new Set(destination.pokemon.map(x=>x.appraisal).filter(Boolean));
  const dangling=new Set(destination.teams.flatMap(t=>t.members).filter(k=>!available.has(k)));
  let possibleMatches=0;
  const compareRow=(k,row)=>{
   const previous=groups[k].get(row.id);
   if(previous){if(previous.value!==row.value){conflicts[k]++;return 'conflict'}already[k]++;return 'same'}
   adds[k]++;return 'new';
  };
  for(const p of incoming.pokemon){
   if(!available.has(p.id)&&dangling.has(p.id))throw Error('An existing destination team references a missing Pokémon. The preview stopped.');
   const result=compareRow('pokemon',p);
   if(result==='conflict')blocked.add(p.id);
   if(result==='new'){available.add(p.id);if(oldAppraisals.has(p.appraisal))possibleMatches++}
  }
  for(const h of incoming.hunts)compareRow('hunts',h);
  for(const p of incoming.photos){if(blocked.has(p.id)){unlinked.photos++;continue}compareRow('photos',p)}
  for(const t of incoming.teams){
   if(!groups.teams.has(t.id)&&t.members.some(k=>blocked.has(k)||!sourceIds.has(k)||!available.has(k))){unlinked.teams++;continue}
   compareRow('teams',t);
  }
  if(includeExtra){
   for(const k of ['profile','community'])for(const row of incoming[k])compareRow(k,row);
  }
  return {adds,already,conflicts,unlinked,possibleMatches};
 }
 const api={index,compare,randomSalt};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.StageReadOnlyCompare=api;
})(globalThis);
