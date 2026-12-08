/* Neutral raid move comparison. Not a raid or PvP simulator. */
(function(root){
 'use strict';
 const key=value=>String(value??'').normalize('NFC').toLowerCase().replace(/[^a-z0-9♀♂]+/g,' ').trim();
 const moveKey=value=>String(value??'').normalize('NFC').toLowerCase().replace(/[^a-z0-9+]+/g,' ').trim().replace(/ +(?=\+)/g,'');
 const fields=['fast','charged','eliteFast','eliteCharged'];
 function exactForm(pokemon,records){
  const name=String(pokemon?.name??'').trim();
  const tail=name.match(/^(.+?)\s*\(([^()]+)\)$/);
  const explicit=key(pokemon?.form),embedded=key(tail?.[2]);
  const forms=Array.isArray(records)?records.filter(r=>key(r.name)===key(tail?.[1]??name)): [];
  const opts=forms.map(r=>r.form).filter(Boolean);
  if(explicit&&embedded&&explicit!==embedded)return {record:null,choices:opts};
  const requested=explicit||embedded;
  const matches=requested?forms.filter(r=>key(r.form)===requested):forms.length===1?forms:
   forms.filter(r=>['','normal','standard'].includes(key(r.form)));
  return {record:matches.length===1?matches[0]:null,choices:[...new Set(opts)]};
 }
 function usable(move,kind){
  return move&&typeof move.type==='string'&&move.type.trim()&&Number.isFinite(move.power)&&move.power>=0&&
   Number.isFinite(move.duration)&&move.duration>0&&Number.isInteger(move.energy)&&
   (kind==='fast'?move.energy>0&&move.energy<=100:move.energy<0&&move.energy>=-100);
 }
 function cyclePowerPerSecond(fast,charged,types){
  if(!usable(fast,'fast')||!usable(charged,'charged')||!types?.length)return null;
  const sameType=new Set(types.map(key));
  const hit=move=>move.power*(sameType.has(key(move.type))?1.2:1);
  const fastPower=hit(fast),chargedPower=hit(charged);
  const cost=-charged.energy;
  let energy=0,totalPower=0,totalMs=0;
  const visited=new Map();
  // A state has only 101 possible energy values. The first repeated state
  // completes the steady-state cycle; discard startup energy accumulation.
  while(!visited.has(energy)){
   visited.set(energy,[totalPower,totalMs]);
   if(energy>=cost){
    energy-=cost;totalPower+=chargedPower;totalMs+=charged.duration;
   }else{
    energy=Math.min(100,energy+fast.energy);totalPower+=fastPower;totalMs+=fast.duration;
   }
  }
  const [initialPower,initialMs]=visited.get(energy);
  return (totalPower-initialPower)*1000/(totalMs-initialMs);
 }
 function evaluate({pokemon,species,types,stats}){
  const selection=exactForm(pokemon,species);
  if(!species||!stats)return {status:'reference',choices:selection.choices};
  if(!selection.record)return {status:'form',choices:selection.choices};
  const record=referenceMoves(selection.record);
  if(!types?.length)return {status:'types',choices:selection.choices};
  const pool=(regular,legacy,kind)=>{
   const names=new Map();
   for(const [list,limited] of [[regular,false],[legacy,true]])for(const name of list){
    const id=moveKey(name);
    if(!id||names.has(id))continue;
    const metric=moveRecord(record,stats,kind,name);
    names.set(id,{name,limited,metric});
   }
   return [...names.values()];
  };
  const fast=pool(record.fast,record.eliteFast,'fast'),charged=pool(record.charged,record.eliteCharged,'charged');
  const all=[];
  for(const a of fast)for(const b of charged){
   const dps=cyclePowerPerSecond(a.metric,b.metric,types);
   if(dps!==null)all.push({fast:a.name,charged:b.name,limited:a.limited||b.limited,dps});
  }
  all.sort((a,b)=>b.dps-a.dps||a.fast.localeCompare(b.fast)||a.charged.localeCompare(b.charged));
  const benchmark=all.find(pair=>!pair.limited);
  const complete=fast.some(a=>!a.limited)&&charged.some(a=>!a.limited)&&
   fast.every(a=>a.limited||usable(a.metric,'fast'))&&charged.every(a=>a.limited||usable(a.metric,'charged'));
  if(!complete||!(benchmark?.dps>0))return {status:'data',choices:selection.choices};
  const pairs=all.map(p=>({...p,percent:Math.round(1000*p.dps/benchmark.dps)/10}));
  const selected=pairs.find(p=>moveKey(p.fast)===moveKey(pokemon.fast)&&moveKey(p.charged)===moveKey(pokemon.charged));
  return {status:'ready',choices:selection.choices,record,fast,charged,pairs,benchmark,selected};
 }
 // Narrow, verified supplement for source lag; never reclassify a move that
 // the current species reference explicitly lists as regular.
 // Source: https://pokemongo.com/news/communityday-april-2026-tinkatink
 // Game Master V0959_POKEMON_TINKATON and V0494_MOVE_GIGATON_HAMMER:
 // https://github.com/alexelgt/game_masters/blob/29cf966e30440e45c5565684dd4a2af1fa3a4dd2/GAME_MASTER.json
 function referenceMoves(record){
  const good=list=>Array.isArray(list)?list.filter(x=>typeof x==='string'&&key(x)):[];
  const moves=Object.fromEntries(fields.map(field=>[field,good(record[field])]));
  if(key(record.name)==='tinkaton'&&['','normal','standard'].includes(key(record.form))&&
     ![...moves.charged,...moves.eliteCharged].some(move=>key(move)==='gigaton hammer')){
   moves.eliteCharged.push('Gigaton Hammer');
  }
  return {...record,...moves};
 }
 function moveRecord(record,stats,kind,name){
  const lookup=stats[kind]?.[name.trim().toLowerCase()];
  // PoGoAPI gives the base, +, and ++ records the same name. Old caches
  // retain the last row. Repair only the known Apex fingerprints; use a
  // fresh canonical base row unchanged. See V0335/V0358 and V0360–V0363
  // in the pinned Game Master above and https://pokemongo.com/news/apex-reveal.
  if(kind==='charged'&&lookup&&lookup.energy===-100){
   const id=moveKey(name);
   if(id==='aeroblast'&&lookup.type==='Flying'&&lookup.duration===3500&&[200,225].includes(lookup.power))return {...lookup,power:180};
   if(id==='sacred fire'&&lookup.type==='Fire'&&lookup.duration===2500&&[135,155].includes(lookup.power))return {...lookup,power:120};
  }
  if(lookup)return lookup;
  if(kind==='charged'&&key(record.name)==='tinkaton'&&key(name)==='gigaton hammer'){
   // Pokémon GO's April 2026 announcement verifies Tinkaton and 300 raid power.
   // The raid Game Master record verifies Steel, -100 energy, and 3000 ms.
   return {type:'Steel',power:300,energy:-100,duration:3000};
  }
 }
 // Decode the distinct Apex IDs when refreshing the reference cache.
 const chargedReferenceName=(name,id)=>{
  if(moveKey(name)==='aeroblast')return ({360:'Aeroblast+',361:'Aeroblast++'})[id]??name;
  if(moveKey(name)==='sacred fire')return ({362:'Sacred Fire+',363:'Sacred Fire++'})[id]??name;
  return name;
 };
 const api={key,moveKey,chargedReferenceName,referenceMoves,exactForm,cyclePowerPerSecond,evaluate};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RaidMovesets=api;
})(globalThis);
