/* Neutral raid move comparison. Not a raid or PvP simulator. */
(function(root){
 'use strict';
 const key=value=>String(value??'').normalize('NFC').toLowerCase().replace(/[^a-z0-9♀♂]+/g,' ').trim();
 const moveKey=value=>String(value??'').normalize('NFC').toLowerCase().replace(/[^a-z0-9+]+/g,' ').trim().replace(/ +(?=\+)/g,'').replace(/^superpower$/,'super power');
 // The official form announcements verify eligibility; the pinned PvE
 // Game Master (V0404/405/466/467/469/470) supplies fallback battle stats.
 // https://pokemongo.com/news/fusion-adventure-effects-necrozma
 // https://pokemongo.com/news/fusion-adventure-effects-kyurem
 // https://pokemongo.com/news/crowned-energy-resource-zacian-zamazenta
 const signatures=[
  ['Necrozma','dusk mane','Sunsteel Strike','Steel',230,3000,-100],
  ['Necrozma','dawn wings','Moongeist Beam','Ghost',230,3000,-100],
  ['Kyurem','black','Freeze Shock','Ice',160,1500,-100],
  ['Kyurem','white','Ice Burn','Ice',90,2000,-50],
  ['Zacian','crowned sword','Behemoth Blade','Steel',200,3500,-100],
  ['Zamazenta','crowned shield','Behemoth Bash','Steel',125,1500,-50],
  // Exact Origin Forme only; official announcement and pinned PvE data.
  ['Dialga','origin','Roar Of Time','Dragon',160,2000,-100],
  ['Palkia','origin','Spacial Rend','Dragon',160,2500,-100],
 ].map(([species,form,move,type,power,duration,energy])=>({species,form,move,metric:{type,power,duration,energy},label:form==='origin'?'Adventure Effect signature':form.startsWith('crowned ')?'Crowned signature':'Fusion signature'}));
 const signatureNames=new Set(signatures.map(f=>moveKey(f.move)));
 const originSpecies=name=>['dialga','palkia'].includes(key(name));
 const originForm=(name,form)=>originSpecies(name)&&/^origin(?: form| forme)?$/.test(key(form))?'origin':key(form);
 const formSignature=record=>signatures.find(f=>key(f.species)===key(record.name)&&f.form===originForm(record.name,record.form));
 const fields=['fast','charged','eliteFast','eliteCharged'];
 function formSubject(value){
  const name=String(value??'').trim();
  const tail=name.match(/^(.+?)\s*\(([^()]+)\)$/);
  const base=tail?.[1]??name;
  const alias=signatures.find(f=>key(base)===f.form+' '+key(f.species)||f.label==='Crowned signature'&&key(base)==='crowned '+key(f.species)||f.form==='origin'&&['origin','origin form','origin forme'].flatMap(v=>[v+' '+key(f.species),key(f.species)+' '+v]).includes(key(base)));
  const species=alias?.species??base;
  const nameKey=key(species);
  const normalizeForm=value=>key(value)==='crowned'?(signatures.find(f=>f.label==='Crowned signature'&&key(f.species)===nameKey)?.form??'crowned'):originForm(species,value);
  const implied=normalizeForm(tail?.[2])||alias?.form||'';
  return {species,nameKey,implied,normalizeForm,conflict:!!alias&&implied!==alias.form};
 }
 function formChoices(name,...sources){
  const {nameKey,normalizeForm}=formSubject(name);
  const forms=new Map();
  if(!nameKey)return [];
  for(const rows of sources)if(Array.isArray(rows))for(const row of rows){
   const id=normalizeForm(row.form);
   if(key(row.name)===nameKey&&id&&!forms.has(id))forms.set(id,row.form);
  }
  return [...forms.values()];
 }
 function exactForm(pokemon,records){
  const {nameKey,implied,normalizeForm,conflict}=formSubject(pokemon?.name);
  const explicit=normalizeForm(pokemon?.form);
  const forms=Array.isArray(records)?records.filter(r=>key(r.name)===nameKey):[];
  const choices=[...new Set(forms.map(r=>r.form).filter(Boolean))];
  if(explicit&&implied&&explicit!==implied||conflict)return {record:null,choices};
  const requested=explicit||implied;
  const matches=requested?forms.filter(r=>normalizeForm(r.form)===requested):forms.length===1?forms:
   forms.filter(r=>['','normal','standard'].includes(normalizeForm(r.form)));
  return {record:matches.length===1?matches[0]:null,choices};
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
  const pool=(regular,legacy,kind,signature)=>{
   const names=new Map();
   for(const [list,tag] of [[regular,''],[legacy,'legacy'],[signature?[signature.move]:[],signature?.label]])for(const name of list){
    const id=moveKey(name);
    if(!id||names.has(id))continue;
    const metric=moveRecord(record,stats,kind,name);
    names.set(id,{name,limited:!!tag,signature:tag==='legacy'?'':tag,metric});
   }
   return [...names.values()];
  };
  const fast=pool(record.fast,record.eliteFast,'fast'),charged=pool(record.charged,record.eliteCharged,'charged',record.signature);
  const all=[];
  for(const a of fast)for(const b of charged){
   const dps=cyclePowerPerSecond(a.metric,b.metric,types);
   if(dps!==null)all.push({fast:a.name,charged:b.name,limited:a.limited||b.limited,signature:b.signature,dps});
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
 // Official Daydream Destinations availability (December 2026).
 // https://pokemongo.com/news/go-battle-league-daydream-destinations
 // Only availability is supplemented; PvE metrics and upstream labels stay unchanged.
 const daydreamMoves=[
  ["clefable",["","normal","standard"],"charged","Mystical Fire"],
  ["eelektrik",["","normal","standard"],"charged","Lunge"],
  ["eelektross",["","normal","standard"],"charged","Lunge"],
  ["flaaffy",["","normal","standard"],"fast","Thunder Shock"],
  ["eelektrik",["","normal","standard"],"fast","Volt Switch"],
  ["boltund",["","normal","standard"],"fast","Volt Switch"],
  ["electabuzz",["","normal","standard","dynamax"],"charged","Wild Charge"],
  ["golem",["alola","alolan"],"charged","Brick Break"],
  ["beartic",["","normal","standard"],"charged","Brick Break"],
  ["electabuzz",["","normal","standard","dynamax"],"charged","Cross Chop"],
  ["garganacl",["","normal","standard"],"charged","Dynamic Punch"],
  ["electabuzz",["","normal","standard","dynamax"],"fast","Karate Chop"],
  ["sudowoodo",["","normal","standard"],"fast","Low Kick"],
  ["carracosta",["","normal","standard"],"fast","Low Kick"],
  ["staraptor",["","normal","standard"],"charged","Blaze Kick"],
  ["drampa",["","normal","standard","dynamax"],"charged","Heat Wave"],
  ["boltund",["","normal","standard"],"charged","Dig"],
  ["graveler",["alola","alolan"],"charged","Earth Power"],
  ["regice",["","normal","standard","dynamax"],"charged","Ice Beam"],
  ["starmie",["","normal","standard"],"charged","Triple Axel"],
  ["flamigo",["","normal","standard"],"charged","Triple Axel"],
  ["litleo",["","normal","standard"],"charged","Swift"],
  ["pyroar",["","normal","standard","male"],"charged","Swift"],
  ["pyroar",["female"],"charged","Swift"],
  ["eelektross",["","normal","standard"],"charged","Psychic Fangs"],
  ["tyrunt",["","normal","standard"],"charged","Psychic Fangs"],
  ["boltund",["","normal","standard"],"charged","Psychic Fangs"],
  ["regirock",["","normal","standard","dynamax"],"charged","Meteor Beam"],
  ["graveler",["alola","alolan"],"charged","Rock Slide"],
  ["golem",["alola","alolan"],"charged","Rock Slide"],
  ["armaldo",["","normal","standard"],"charged","Rock Slide"],
  ["carracosta",["","normal","standard"],"charged","Rock Slide"],
  ["eelektrik",["","normal","standard"],"charged","Aqua Tail"],
  ["hariyama",["","normal","standard"],"charged","Chilling Water"],
  ["abomasnow",["","normal","standard","mega","mega abomasnow"],"charged","Chilling Water"],
  ["avalugg",["","normal","standard"],"charged","Chilling Water"],
  ["palossand",["","normal","standard"],"charged","Chilling Water"],
  ["omastar",["","normal","standard","dynamax"],"charged","Scald"],
  ["wartortle",["","normal","standard","dynamax"],"fast","Waterfall"],
 ];
 // Official Precious Paths availability (December 2025).
 // https://pokemongo.com/news/go-battle-league-precious-paths
 // Only availability is supplemented; PvE metrics and upstream labels stay unchanged.
 const preciousMoves=[
  ["ursaluna",["","normal","standard"],"fast","Smack Down"],
  ["ursaluna",["","normal","standard"],"charged","Play Rough"],
  ["gogoat",["","normal","standard"],"charged","Rock Slide"],
  ["dhelmise",["","normal","standard"],"charged","Brutal Swing"],
  ["tentacruel",["","normal","standard"],"charged","Payback"],
  ["houndstone",["","normal","standard"],"charged","Play Rough"],
  ["doublade",["","normal","standard"],"fast","Shadow Claw"],
  ["doublade",["","normal","standard"],"charged","Sacred Sword"],
  ["ludicolo",["","normal","standard"],"fast","Astonish"],
  ["samurott",["hisuian","hisui"],"charged","Sacred Sword"],
  ["kartana",["","normal","standard"],"charged","Sacred Sword"],
  ["kartana",["","normal","standard"],"fast","Fury Cutter"],
  ["blaziken",["","normal","standard","mega","mega blaziken"],"charged","Aura Sphere"],
  ["blaziken",["","normal","standard","mega","mega blaziken"],"fast","Ember"],
  ["regidrago",["","normal","standard","dynamax"],"charged","Vice Grip"],
  ["milotic",["","normal","standard","dynamax"],"charged","Aqua Tail"],
  ["lumineon",["","normal","standard"],"charged","Aqua Tail"],
  ["suicune",["","normal","standard","dynamax"],"fast","Water Gun"],
  ["hydreigon",["","normal","standard","dynamax"],"charged","Fly"],
  ["glalie",["","normal","standard","mega","mega glalie"],"fast","Powder Snow"],
  ["kyogre",["","normal","standard","primal","primal kyogre"],"charged","Avalanche"],
  ["cetitan",["","normal","standard"],"charged","Icicle Spear"],
  ["aerodactyl",["","normal","standard","mega","mega aerodactyl"],"fast","Dragon Breath"],
  ["lucario",["","normal","standard","mega","mega lucario"],"charged","Meteor Mash"],
  ["dachsbun",["","normal","standard"],"fast","Fire Fang"],
  ["ludicolo",["","normal","standard"],"charged","Weather Ball Water"],
  ["bronzong",["","normal","standard"],"charged","Weather Ball Water"],
  ["lunatone",["","normal","standard"],"charged","Weather Ball Ice"],
  ["solrock",["","normal","standard"],"charged","Weather Ball Fire"],
  ["cetitan",["","normal","standard"],"charged","Super Power"],
  ["dudunsparce",["two","two segment","two segment form"],"fast","Dragon Tail"],
  ["dudunsparce",["two","two segment","two segment form"],"charged","Body Slam"],
  ["dudunsparce",["three","three segment","three segment form"],"fast","Dragon Tail"],
  ["dudunsparce",["three","three segment","three segment form"],"charged","Body Slam"],
  ["gourgeist",["average","average size"],"fast","Incinerate"],
  ["gourgeist",["large","large size"],"fast","Incinerate"],
  ["gourgeist",["small","small size"],"fast","Incinerate"],
  ["gourgeist",["super","super size"],"fast","Incinerate"],
 ];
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
  // Precious Paths added Dragon Breath as a regular Tyranitar fast attack.
  // https://pokemongo.com/news/go-battle-league-precious-paths
  // Mega Tyranitar uses its base moves; repair stale caches without
  // duplicating or overriding an existing upstream classification.
  if(key(record.name)==='tyranitar'&&['','normal','standard','mega','mega tyranitar'].includes(key(record.form))&&
     ![...moves.fast,...moves.eliteFast].some(move=>key(move)==='dragon breath')){
   moves.fast.push('Dragon Breath');
  }
  for(const [species,forms,slot,move] of daydreamMoves){
   if(key(record.name)!==species||!forms.includes(key(record.form)))continue;
   const legacy=slot==='fast'?'eliteFast':'eliteCharged';
   if(![...moves[slot],...moves[legacy]].some(v=>key(v)===key(move)))moves[slot].push(move);
  }
  for(const [species,forms,slot,move] of preciousMoves){
   if(key(record.name)!==species||!forms.includes(key(record.form)))continue;
   const legacy=slot==='fast'?'eliteFast':'eliteCharged';
   if(![...moves[slot],...moves[legacy]].some(v=>moveKey(v)===moveKey(move)))moves[slot].push(move);
  }
  // These moves are attached to specific forms, not the regular
  // pool. Remove any upstream duplicate or cross-form entry.
  for(const field of ['charged','eliteCharged'])moves[field]=moves[field].filter(name=>!signatureNames.has(moveKey(name)));
  return {...record,...moves,signature:formSignature(record)};
 }
 // Exact base move records V0382, V0397 and V0401–V0403 in the pinned Game Master.
 // https://github.com/alexelgt/game_masters/blob/29cf966e30440e45c5565684dd4a2af1fa3a4dd2/GAME_MASTER.json
 // The PoGoAPI reference can omit these rows. A fresh explicit metric wins.
 const missingRaidMetrics={
  'fast:sand attack':{type:'Ground',power:4,energy:7,duration:500},
  'fast:metal sound':{type:'Steel',power:4,energy:6,duration:500},
  'fast:psywave':{type:'Psychic',power:4,energy:7,duration:500},
  'charged:wildbolt storm':{type:'Electric',power:150,energy:-100,duration:2500},
  'charged:mystical fire':{type:'Fire',power:60,energy:-33,duration:2000}
 };
 function moveRecord(record,stats,kind,name){
  const lookup=stats[kind]?.[name.trim().toLowerCase()]||(kind==='charged'&&moveKey(name)==='super power'?(stats.charged?.['super power']||stats.charged?.superpower):null);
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
  const missing=missingRaidMetrics[kind+':'+moveKey(name)];
  if(missing)return missing;
  const signature=kind==='charged'?formSignature(record):null;
  if(signature&&moveKey(name)===moveKey(signature.move))return signature.metric;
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
 const validTypes=['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'];
 const typesByKey=new Map(validTypes.map(type=>[type.toLowerCase(),type]));
 const typeName=value=>typesByKey.get(key(value))||'';
 const identity=p=>[key(p?.name),key(p?.form)].join('|');
 function pokemonTyping(p,previous,records){
  const picked=exactForm(p,records).record;
  const types=Array.isArray(picked?.types)?picked.types.map(typeName):[];
  if(types.length&&types.length<=2&&types.every(Boolean))return {types,source:'reference'};
  const saved=previous&&key(p?.name)&&identity(p)===identity(previous)?[previous.type1,previous.type2].map(typeName).filter(Boolean):[];
  return {types:[...new Set(saved)],source:saved.length?'saved':records?'unconfirmed form':'not downloaded'};
 }
 function attackTyping(p,previous,kind,stats,fallback){
  const name=String(p?.[kind]??'').trim().toLowerCase(),move=moveKey(name);
  if(!move)return '';
  if(move!=='hidden power'){
   // Exact named variants in the PvE Game Master (V0406/V0407). The
   // upstream names collide, so the generic cache can report Dark for Electric.
   if(kind==='charged'&&move==='aura wheel electric')return 'Electric';
   if(kind==='charged'&&move==='aura wheel dark')return 'Dark';
   if(kind==='charged'&&move==='gigaton hammer')return 'Steel';
   if(kind==='charged'&&move==='mystical fire')return 'Fire';
   const signature=kind==='charged'?signatures.find(f=>moveKey(f.move)===move):null;
   if(signature)return signature.metric.type;
   const alias=kind==='charged'&&move==='super power'?'super power':name;
   const type=typeName(stats?.[kind]?.[name]?.type)||typeName(stats?.[kind]?.[alias]?.type)||typeName(fallback?.[name])||typeName(fallback?.[alias])||typeName(missingRaidMetrics[kind+':'+move]?.type);
   if(type)return type;
  }
  // Hidden Power has no single type. Only reuse a recorded type for
  // an unchanged attack on the same Pokémon/form, never for a new selection.
  return previous&&identity(p)===identity(previous)&&move===moveKey(previous[kind])?typeName(previous[kind+'Type']):'';
 }
 const api={key,moveKey,chargedReferenceName,pokemonTyping,attackTyping,referenceMoves,formSubject,formChoices,exactForm,cyclePowerPerSecond,evaluate};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RaidMovesets=api;
})(globalThis);
