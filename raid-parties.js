(function(root){
 'use strict';
 const partySize=6,kinds=['Standard','Shadow','Mega'];
 const clean=value=>typeof value==='string'?value.trim():'';
 const target=(name,kind)=>{
  name=clean(name);
  if(!name||name.length>180||!kinds.includes(kind))throw Error('Choose a Standard, Shadow or Mega raid boss.');
  return {name,kind};
 };
 const maxLineupName=48;
 function normalizeLineupName(value){
  const name=clean(value).normalize('NFC').replace(/\s+/gu,' ');
  if(!name||name.length>maxLineupName||name.toLowerCase()==='default'||/[\u0000-\u001f\u007f-\u009f]/u.test(name)){
   throw Error('Enter a lineup name up to '+maxLineupName+' characters. Default is reserved.');
  }
  return name;
 }
 const keyFor=(prefix,boss,lineupName)=>prefix+JSON.stringify([
  boss.kind,boss.name.toLowerCase(),...(lineupName===undefined?[]:[normalizeLineupName(lineupName).toLowerCase()])
 ]);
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
 function save(storage,prefix,boss,ids,collection,lineupName,createOnly=false){
  boss=target(boss.name,boss.kind);
  if(!Array.isArray(ids)||ids.length<1||ids.length>partySize||new Set(ids).size!==ids.length)throw Error('Choose between 1 and 6 different Pokémon.');
  const owned=ownedById(collection);
  const members=ids.map(id=>{
   const p=owned.get(id);
   if(!p)throw Error('A selected Pokémon is missing or ambiguous. Reopen the editor and check your team.');
   return {id,name:(clean(p.nickname)||clean(p.name)||'Pokémon').slice(0,120)};
  });
  if(lineupName!==undefined)lineupName=normalizeLineupName(lineupName);
  const party=lineupName===undefined?{boss,members}:{boss,members,lineupName};
  const key=keyFor(prefix,boss,lineupName);
  if(createOnly&&storage.getItem(key)!=null)throw Object.assign(Error('A lineup with that name already exists for this boss and raid type.'),{code:'LINEUP_EXISTS'});
  storage.setItem(key,JSON.stringify(party));
  return party;
 }
 function list(storage,prefix){
  const parties=[];
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i);
   if(!key?.startsWith(prefix))continue;
   try{
    const party=JSON.parse(storage.getItem(key)),boss=target(party.boss.name,party.boss.kind),members=party.members;
    const lineupName=Object.hasOwn(party,'lineupName')?normalizeLineupName(party.lineupName):undefined;
    if(key!==keyFor(prefix,boss,lineupName)||!Array.isArray(members)||!members.length||members.length>partySize||!members.every(m=>clean(m?.id)&&clean(m?.name))||new Set(members.map(m=>m.id)).size!==members.length)continue;
    parties.push(lineupName===undefined?{boss,members}:{boss,members,lineupName});
   }catch{}
  }
  return parties.sort((a,b)=>a.boss.name.localeCompare(b.boss.name)||a.boss.kind.localeCompare(b.boss.kind)||
   (a.lineupName||'').localeCompare(b.lineupName||''));
 }
 function remove(storage,prefix,boss,lineupName){storage.removeItem(keyFor(prefix,target(boss.name,boss.kind),lineupName))}
 function searchLineups(parties,owned,query){
  // Keyboard-friendly matching without changing the displayed or saved names.
  const searchable=value=>clean(value).normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1')
   .normalize('NFC').replace(/[‘’]/gu,"'").toLowerCase();
  const terms=searchable(query).split(/\s+/u).filter(Boolean);
  if(!terms.length)return parties;
  return parties.filter(party=>{
   const fields=[party.boss.name,party.boss.kind,party.lineupName||'Default'];
   for(const member of party.members){
    const pokemon=owned.get(member.id);
    if(pokemon)fields.push(pokemon.name,pokemon.nickname,pokemon.form);
    else fields.push(member.name);
   }
   const haystack=fields.map(searchable).join(' ');
   return terms.every(term=>haystack.includes(term));
  });
 }
 // Reorder a draft without mutating the existing lineup or changing its membership.
 function moveMember(ids,index,direction){
  const next=index+direction;
  if(!Number.isInteger(index)||index<0||index>=ids.length||
     (direction!==-1&&direction!==1)||next<0||next>=ids.length)return ids;
  const ordered=[...ids];
  [ordered[index],ordered[next]]=[ordered[next],ordered[index]];
  return ordered;
 }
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
  return [line(party.boss.name)+' · '+party.boss.kind+' raid lineup'+(party.lineupName?' ('+line(party.lineupName)+')':''),...members].join('\n');
 }
 const positive=(value,max)=>/^[0-9]+$/.test(String(value??''))&&Number(value)>0&&Number(value)<=max?Number(value):null;
 // Keep the existing counter order; typing and CP are fallback signals, not confirmed damage.
 function recommendRaidLineup(ranked,weaknesses,doubleWeaknesses){
  const weak=new Set(weaknesses),doubles=new Set(doubleWeaknesses);
  const candidates=ranked.map(p=>{
   const type=p.typing?.types?.filter(t=>weak.has(t)).sort((a,b)=>Number(doubles.has(b))-Number(doubles.has(a)))[0];
   const cp=positive(p.cp,99999)||0;
   const kind=p.counter?.group==='Counters'?'moves':type?'type':cp?'cp':null;
   return {p,kind,type,cp,edge:type?(doubles.has(type)?2:1):0};
  });
  const backups=candidates.filter(x=>x.kind==='type'||x.kind==='cp').sort((a,b)=>b.edge-a.edge||b.cp-a.cp);
  const lineup=[],seen=new Set();
  for(const {p,kind,type} of [...candidates.filter(x=>x.kind==='moves'),...backups]){
   if(!clean(p.id)||seen.has(p.id))continue;
   seen.add(p.id);lineup.push({p,kind,type});
   if(lineup.length===partySize)break;
  }
  return lineup;
 }
 // Pokémon GO evaluates comma alternatives before '&'. Put each
 // species' permitted CPs in their own clause so CPs can't swap species.
 function goCounterSearch(top,resolveDex){
  if(!top.length||top.length>partySize)return null;
  const species=new Map(),loose=new Set();
  for(const p of top){
   const dex=positive(resolveDex(p),9999),cp=positive(p.cp,99999);
   if(!dex){
    if(!cp)return {text:'',reason:'One of the suggested Pokémon needs a Pokédex number or CP before it can be included.'};
    loose.add('cp'+cp);continue;
   }
   const token=String(dex),row=species.get(token)??{cps:new Set(),wide:false};
   if(cp)row.cps.add('cp'+cp);else row.wide=true;
   species.set(token,row);
  }
  const all=[...species.keys(),...loose];
  const clauses=[all.join(',')];
  for(const [token,row] of species)if(!row.wide){
   if(all.length===1)clauses.push([...row.cps].join(','));
   else clauses.push([...new Set([...all.filter(key=>key!==token),...row.cps])].join(','));
  }
  return {text:clauses.join('&'),broad:loose.size>0||[...species.values()].some(row=>row.wide)};
 }
 function savedGoSearch(party,owned,resolveDex){
  const ids=Array.isArray(party?.members)?party.members.map(member=>member?.id):[];
  if(!ids.length||ids.length>partySize||ids.some(id=>!clean(id))||new Set(ids).size!==ids.length)
   return {text:'',reason:'Open this lineup and check its saved members before copying a search.'};
  const team=ids.map(id=>owned.get(id));
  if(team.some(p=>!p))return {text:'',reason:'Open this lineup and replace missing Pokémon before copying a search.'};
  return goCounterSearch(team,resolveDex);
 }
 const api={partySize,maxLineupName,normalizeLineupName,target,keyFor,ownedById,save,list,remove,searchLineups,moveMember,lineupText,recommendRaidLineup,goCounterSearch,savedGoSearch};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RaidParties=api;
})(globalThis);
