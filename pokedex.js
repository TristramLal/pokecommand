/* Pokémon GO reference. Collection badges use a read-only snapshot supplied by the app. */
(function(root){
 'use strict';
 const norm=v=>String(v??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/♀/g,' f').replace(/♂/g,' m').replace(/[^a-z0-9]+/g,' ').trim();
 // Do not infer forms from moves, artwork, or an unrelated nickname.
 const formKey=v=>norm(v).replace(/\bforme?\b/g,'').replace(/\b(alolan|galarian|hisuian|paldean)\b/g,x=>({alolan:'alola',galarian:'galar',hisuian:'hisui',paldean:'paldea'})[x]).replace(/ /g,'');
 const baseAliases=new Set(['','base','normal','standard','default']);
 const variantWords=v=>new Set(String(v??'').split(/[,;|/]+/).flatMap(part=>{
  const value=norm(part);
  const tokens=value.split(' ');
  const exact=new Set(['shiny','shadow','purified','dynamax','gigantamax','lucky','legendary','favourite','favorite']);
  return tokens.every(word=>exact.has(word))?tokens:[value];
 }));
 const maxMode=value=>value.startsWith('gigantamax')||value.endsWith('gigantamax')||value.startsWith('gmax')||value.endsWith('gmax')?'gigantamax':
  value.startsWith('dynamax')||value.endsWith('dynamax')?'dynamax':'';
 const maxSubform=value=>value.replace(/^(?:gigantamax|gmax|dynamax)|(?:gigantamax|gmax|dynamax)$/g,'');
 // Max status is often a separate flag on a normal or precisely named form.
 // Match only the listed Max variant of that exact form; never fall back to
 // ordinary form ownership when the recorded Max status contradicts it.
 function exactMaxCollectionForms(p,explicit,named,prefix,flags,variants,conflict){
  const modes=[maxMode(explicit),maxMode(named),prefix,flags.has('gigantamax')?'gigantamax':flags.has('dynamax')?'dynamax':''].filter(Boolean);
  if(!modes.length)return null;
  if(conflict||modes.some(m=>m!==modes[0])||variants.has('shadow')||variants.has('purified'))return [];
  const mode=modes[0];
  const forms=[explicit,named].map(value=>baseAliases.has(value)?'':maxMode(value)?maxSubform(value):value).filter(Boolean);
  if(new Set(forms).size>1)return [];
  const subform=forms[0]||'';
  return p.forms.filter(f=>f.s!=='boss'&&f.c==='Max battle'&&maxMode(formKey(f.id))===mode&&
   (!subform||maxSubform(formKey(f.id))===subform||maxSubform(formKey(f.l))===subform));
 }
 // The bundled reference is immutable for a loaded app session.
 const collectionLookupCache=new WeakMap();
 function collectionLookup(reference){
  const prior=collectionLookupCache.get(reference);if(prior)return prior;
  const byName=new Map(reference.species.map(p=>[norm(p.name),p]));
  const byId=new Map(reference.species.map(p=>[p.n,p]));
  const aliases=new Map(),ambiguous=new Set(),specialNames=new Map(),specialAmbiguous=new Set();
  for(const p of reference.species)for(const form of p.forms){
   const n=formKey(p.name),label=formKey(form.l.split(' · ')[0]);
   const key=formKey(form.id);
   // Special-attack search must not use a numeric Dex match alone to
   // reinterpret an unfamiliar form name as the ordinary species.
   if(['listed','verified'].includes(form.s)&&form.id!==p.base&&form.c!=='Max battle'){
    for(const alias of new Set([label+n,n+label,key+n,n+key,...(label.startsWith(n)||label.endsWith(n)?[label]:[])])){
     if(specialNames.has(alias))specialAmbiguous.add(alias);
     else specialNames.set(alias,{p,form});
    }
   }
   if(!['Fusion','Crowned','Regional'].includes(form.c))continue;
   for(const alias of new Set([label+n,n+label,key+n,n+key,...(label.startsWith(n)||label.endsWith(n)?[label]:[])])){
    if(aliases.has(alias))ambiguous.add(alias);
    else aliases.set(alias,{p,form});
   }
  }
  const index={byName,byId,aliases,ambiguous,specialNames,specialAmbiguous};collectionLookupCache.set(reference,index);return index;
 }
 function collectionIndex(reference,rows){
  const {byName,byId,aliases,ambiguous}=collectionLookup(reference);
  const owned=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
   if(!row||typeof row!=='object')continue;
   const raw=String(row.name??'').trim(),maxPrefix=/^(Dynamax|Gigantamax|G-Max)\s+(.+)$/i.exec(raw);
   const parsedName=maxPrefix?maxPrefix[2]:raw;
   const subject=root.RaidMovesets?.formSubject?.(parsedName);
   const name=subject?.species||parsedName.replace(/\s*\([^()]+\)\s*$/,'');
   const nameCode=formKey(name), alias=!ambiguous.has(nameCode)?aliases.get(nameCode):null;
   const p=byName.get(norm(name))||alias?.p||byId.get(Number(row.dexNumber||row.pokedexNumber));
   if(!p)continue;
   const id=Number(row.dexNumber||row.pokedexNumber);
   if(byId.has(id)&&byId.get(id)!==p)continue;
   const formName=value=>formKey(subject?.normalizeForm?.(value)||value);
   const explicit=formName(row.form), implied=formName(subject?.implied||String(row.name??'').match(/\(([^()]+)\)\s*$/)?.[1]);
   const named=implied||alias?.form.id||'';
   const flags=variantWords(row.flags);
   const variants=new Set(['any']);
   for(const kind of ['shiny','shadow','purified'])if(flags.has(kind)||explicit===kind||named===kind)variants.add(kind);
   const max=flags.has('gigantamax')?'gigantamax':flags.has('dynamax')?'dynamax':'';
   for(const kind of ['shadow','purified'])if(variants.has('shiny')&&variants.has(kind))variants.add('shiny-'+kind);
   const a=variants.has(explicit)?'':explicit,b=variants.has(named)?'':named;
   const resolve=value=>p.forms.filter(f=>formKey(f.id)===value||formKey(f.l)===value);
   const bad=subject?.conflict||(a&&b&&a!==b&&!resolve(a).some(f=>resolve(b).includes(f)));
   const requested=a||b||max, speciesKey=formKey(p.name);
   const maxForms=exactMaxCollectionForms(p,a,b,maxPrefix?maxMode(formKey(maxPrefix[1])):'',flags,variants,subject?.conflict);
   const forms=maxForms??p.forms.filter(f=>{
    if(f.s==='boss'||bad)return false;
    // Wishiwashi's data defaults to School for battle reference. The
    // announced Party Play catch form is not confirmed; a plain record only
    // proves species ownership, not that a battle-state form was caught.
    if(baseAliases.has(requested))return p.n!==746&&f.id===p.base;
    const label=formKey(f.l),key=formKey(f.id);
    return [key,label,key+speciesKey,speciesKey+key,label+speciesKey,speciesKey+label].includes(requested)||
      (f.c==='Regional'&&formKey(f.l.split(' · ')[0])===requested);
   });
   if(!owned.has(p.n))owned.set(p.n,new Map());
   const entries=owned.get(p.n),formsToAdd=['species',...(forms.length===1?[forms[0].id]:[])];
   for(const key of formsToAdd){
    if(!entries.has(key))entries.set(key,new Set());
    for(const variant of variants)entries.get(key).add(variant);
   }
  }
  return owned;
 }
 // Only match special attacks actually recorded on a resolved exact form.
 // A move also listed in the ordinary pool is no longer special. Missing or
 // ambiguous reference evidence is not treated as a confirmed legacy attack.
 const specialMoveKey=s=>String(s??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9+]+/g,'');
 function specialAttackStatus(reference,row,kinds=['fast','charged','charged2']){
  if(!Array.isArray(reference?.species)||!row||!Array.isArray(kinds))return null;
  const lookup=collectionLookup(reference),raw=String(row.name??'').trim();
  const maxPrefix=/^(Dynamax|Gigantamax|G-Max)\s+(.+)$/i.exec(raw),parsedName=maxPrefix?maxPrefix[2]:raw;
  const subject=root.RaidMovesets?.formSubject?.(parsedName);
  if(subject?.conflict)return null;
  const name=subject?.species||parsedName.replace(/\s*\([^()]+\)\s*$/,'');
  const nameCode=formKey(name);
  let identity=row;
  if(!lookup.byName.has(norm(name))){
   const named=lookup.specialAmbiguous.has(nameCode)?null:lookup.specialNames.get(nameCode);
   if(!named||maxPrefix)return null;
   const supplied=formKey(row.form),dex=Number(row.dexNumber||row.pokedexNumber);
   if(dex&&dex!==named.p.n)return null;
   const label=formKey(named.form.l),key=formKey(named.form.id);
   if(supplied&&![label,key].includes(supplied))return null;
   // Do not mutate the collection. A recognized exact name is just a
   // temporary canonical identity for the existing ownership resolver.
   identity={...row,name:named.p.name,form:named.form.id};
  }
  const owned=collectionIndex(reference,[identity]);
  if(owned.size!==1)return null;
  const [dex,entries]=owned.entries().next().value,forms=[...entries.keys()].filter(key=>key!=='species');
  if(forms.length!==1)return null;
  for(const rawId of [row.dexNumber,row.pokedexNumber]){
   if(rawId===null||rawId===undefined||rawId==='')continue;
   if((typeof rawId!=='number'&&(typeof rawId!=='string'||!/^\d+$/.test(rawId.trim())))||Number(rawId)!==dex)return null;
  }
  const species=collectionLookup(reference).byId.get(dex),form=species?.forms.find(f=>f.id===forms[0]);
  if(!form||!['listed','verified'].includes(form.s))return null;
  const source=form.inherit?species.forms.find(f=>f.id===form.inherit):form;
  const pool=form.m||source?.m;
  const flags=entries.get(form.id);
  if(flags?.has('shadow')&&flags.has('purified'))return null;
  const whole=kinds.length===3&&kinds.includes('fast')&&kinds.includes('charged')&&kinds.includes('charged2');
  // Secondary charged attack is optional. For a general query, use it
  // if recorded; never pretend an explicit @3 query was assessed if blank.
  const slots=whole&&!String(row.charged2??'').trim()?kinds.filter(k=>k!=='charged2'):kinds;
  const statuses=slots.map(kind=>{
   if(!['fast','charged','charged2'].includes(kind))return null;
   const move=specialMoveKey(row[kind]);if(!move)return null;
   const fast=kind==='fast';
   if(!fast&&((move==='return'&&flags?.has('purified'))||(move==='frustration'&&flags?.has('shadow'))))return true;
   if(!fast&&['roaroftime','spacialrend'].includes(move))return originAdventureAttack(species,form)&&specialMoveKey(originAdventureAttack(species,form).name)===move&&!flags?.has('shadow')&&!flags?.has('purified')?true:null;
   if(!Array.isArray(pool))return null;
   const ordinary=pool[fast?0:1],legacy=pool[fast?2:3];
   if(!Array.isArray(ordinary))return null;
   if(ordinary.some(x=>specialMoveKey(x)===move))return false;
   if(Array.isArray(legacy)&&legacy.some(x=>specialMoveKey(x)===move))return true;
   if(!fast&&form.c!=='Max battle'&&specialMoveKey(signatureOf(species,form)||(!form.m?source?.x:''))===move)return true;
   return null;
  });
  return statuses.includes(true)?true:statuses.length&&statuses.every(x=>x===false)?false:null;
 }
 function hasSpecialAttack(reference,row,kinds){
  return specialAttackStatus(reference,row,kinds)===true;
 }
 // Region searches refer to the recorded form's region of origin, not
 // where it was caught. Avoid guessing when an exact identity is unresolved.
 const regionByGeneration=Object.freeze({1:'kanto',2:'johto',3:'hoenn',4:'sinnoh',5:'unova',6:'kalos',7:'alola',8:'galar',9:'paldea'});
 const searchRegions=new Set([...Object.values(regionByGeneration),'hisui']);
 // Generic Fused/Fusion is a recorded collection label, not a third
 // battle form. Region and fusion searches can resolve the shared identity
 // without changing the stored record or inventing which fusion it is.
 function fusionSearchIdentity(row){
  if(!row)return row;
  const recorded=/^(?:fused|fusion)(black|white|dawnwings|duskmane)?$/.exec(formKey(row.form));
  if(!recorded)return row;
  const name=formKey(row.name);
  for(const [species,forms] of [['kyurem',['black','white']],['necrozma',['dawnwings','duskmane']]]){
   const named=forms.find(form=>name===form+species||name===species+form);
   if(name!==species&&!named)continue;
   const explicit=recorded[1];
   if(explicit&&!forms.includes(explicit)||explicit&&named&&explicit!==named)return null;
   // Both known fused forms retain their base species and origin. The
   // temporary empty form here means eligible species, not confirmed base.
   return {...row,form:explicit||''};
  }
  return null;
 }
 function inRegion(reference,row,region){
  row=fusionSearchIdentity(row);
  if(!searchRegions.has(region)||!Array.isArray(reference?.species)||!row)return null;
  const lookup=collectionLookup(reference),raw=String(row.name??'').trim();
  const maxPrefix=/^(Dynamax|Gigantamax|G-Max)\s+(.+)$/i.exec(raw),parsedName=maxPrefix?maxPrefix[2]:raw;
  const subject=root.RaidMovesets?.formSubject?.(parsedName);
  if(subject?.conflict)return null;
  const name=subject?.species||parsedName.replace(/\s*\([^()]+\)\s*$/,'');
  const key=formKey(name);
  // These two regional species have multiple subforms, so the full
  // regional name identifies origin even when the breed/mode is unknown.
  // Resolve only exact names and compatible qualifiers, not a nickname.
  const tauros=/^paldea(?:(aqua|blaze|combat)breed)?tauros$/.exec(key);
  const darmanitan=/^galar(?:(standard|zen))?darmanitan$/.exec(key);
  if(tauros||darmanitan){
   const isTauros=!!tauros,expectedDex=isTauros?128:555,origin=isTauros?'paldea':'galar';
   const listed=lookup.byId.get(expectedDex);
   const dex=Number(row.dexNumber||row.pokedexNumber),flags=variantWords(row.flags);
   if(!listed||listed.released!=='listed'||dex&&dex!==expectedDex||maxPrefix||flags.has('dynamax')||flags.has('gigantamax'))return null;
   const variants=isTauros?['aqua','blaze','combat']:['standard','zen'];
   const evidence=[(tauros||darmanitan)[1],formKey(row.form),formKey(subject?.implied||raw.match(/\(([^()]+)\)\s*$/)?.[1])].filter(Boolean);
   const names=new Set();
   for(const value of evidence){
    if(value===origin)continue;
    const bare=value.replace(new RegExp('^'+origin),'').replace(/breed$/,'');
    if(!variants.includes(bare))return null;
    names.add(bare);
   }
   if(names.size>1)return null;
   const form=[...names][0];
   if(form&&!listed.forms.some(f=>formKey(f.id).replace(/^galarian/,'galar')===origin+form))return null;
   return region===origin;
  }
  let identity=row;
  if(!lookup.byName.has(norm(name))){
   const regional=lookup.ambiguous.has(key)?null:lookup.aliases.get(key);
   const named=regional||(lookup.specialAmbiguous.has(key)?null:lookup.specialNames.get(key));
   if(!named||maxPrefix)return null;
   const supplied=formKey(row.form),dex=Number(row.dexNumber||row.pokedexNumber);
   if(dex&&dex!==named.p.n)return null;
   if(supplied&&![formKey(named.form.l),formKey(named.form.id)].includes(supplied))return null;
   identity={...row,name:named.p.name,form:named.form.id};
  }
  // The reference's default Darmanitan is Galarian Standard, despite
  // the species originating in Unova. A generic ordinary record cannot
  // distinguish the two; only explicit regional/form or Max evidence can.
  if(lookup.byName.get(norm(name))?.n===555&&!maxPrefix){
   const recorded=formKey(row.form),implied=formKey(subject?.implied||raw.match(/\(([^()]+)\)\s*$/)?.[1]);
   const flags=variantWords(row.flags);
   if(baseAliases.has(recorded)&&baseAliases.has(implied)&&!flags.has('dynamax')&&!flags.has('gigantamax'))return null;
  }
  const owned=collectionIndex(reference,[identity]);
  if(owned.size!==1)return null;
  const [dex,entries]=owned.entries().next().value;
  const forms=[...entries.keys()].filter(k=>k!=='species');
  const species=lookup.byId.get(dex),form=species?.forms.find(f=>f.id===forms[0]);
  if(forms.length!==1||!species||species.released!=='listed'||!form||form.s==='boss')return null;
  // Meltan and Melmetal are listed separately in GO, not a known region.
  if([808,809].includes(dex))return null;
  const fkey=formKey(form.id),label=formKey(form.l),inherit=formKey(form.inherit);
  let origin=regionByGeneration[species.gen];
  if(dex>=899&&dex<=905)origin='hisui';
  if(dex===550&&fkey==='whitestriped')origin='hisui';
  if(form.c==='Regional'||form.c==='Max battle'||form.c==='Mega'||dex===555){
   const found=['alola','galar','hisui','paldea'].filter(r=>[fkey,label,inherit].some(v=>v.includes(r)));
   if(found.length>1)return null;
   if(found.length===1)origin=found[0];
   else if(form.c==='Regional')return null;
  }
  return origin?origin===region:null;
 }
 // GO's fusion search targets the base Pokémon, not its secondary
 // fusion partner. Official game announcements verify Kyurem and Necrozma;
 // current GO search reference confirms both unfused and fused forms.
 // https://pokemongo.com/news/kyurem-fusion-raid-day-2026
 // https://pokemongo.com/news/dusk-mane-dawn-wings-necrozma-fusion
 // https://db.pokemongohub.net/tools/search-strings
 function fusionStatus(reference,row){
  row=fusionSearchIdentity(row);
  if(!Array.isArray(reference?.species)||!row)return null;
  const raw=String(row.name??'').trim();
  const subject=root.RaidMovesets?.formSubject?.(raw);
  const named=subject?.species||raw.replace(/\s*\([^()]+\)\s*$/,'');
  const lookup=collectionLookup(reference);
  const knownRegion=inRegion(reference,row,'kanto');
  // Meltan and Melmetal lack a region but still have exact known identities.
  if(knownRegion===null&&!['meltan','melmetal'].includes(norm(named)))return null;
  const owned=collectionIndex(reference,[row]);
  if(owned.size!==1)return knownRegion===null?null:false;
  const [dex,entries]=owned.entries().next().value;
  if(![646,800].includes(dex)){
   if(knownRegion!==null)return false;
   const species=lookup.byId.get(dex),forms=[...entries.keys()].filter(k=>k!=='species');
   return [808,809].includes(dex)&&species?.released==='listed'&&forms.length===1?false:null;
  }
  const species=lookup.byId.get(dex),forms=[...entries.keys()].filter(k=>k!=='species');
  const form=species?.forms.find(f=>f.id===forms[0]);
  if(forms.length!==1||!form||!['listed','verified'].includes(form.s))return null;
  return form.id===species.base||form.c==='Fusion';
 }
 // A costume search is a category of the recorded Pokémon, not a
 // claim that every reference costume is currently obtainable. Only
 // explicit labels/flags or matching reference forms establish costume.
 const costumeLookupCache=new WeakMap();
 function costumeAliases(reference){
  if(costumeLookupCache.has(reference))return costumeLookupCache.get(reference);
  const aliases=new Map();
  for(const species of reference.species)for(const f of species.forms)if(f.c==='Costume'){
   const n=formKey(species.name),keys=[formKey(f.id),formKey(f.l)];
   for(const k of keys)for(const full of [k+n,n+k]){
    const entries=aliases.get(full)||[];entries.push({species,form:f});aliases.set(full,entries);
   }
  }
  costumeLookupCache.set(reference,aliases);return aliases;
 }
 function costumeStatus(reference,row){
  row=fusionSearchIdentity(row);
  if(!Array.isArray(reference?.species)||!row)return null;
  const raw=String(row.name??'').trim(),subject=root.RaidMovesets?.formSubject?.(raw);
  if(subject?.conflict)return null;
  const name=subject?.species||raw.replace(/\s*\([^()]+\)\s*$/,'');
  const lookup=collectionLookup(reference),named=lookup.byName.get(norm(name));
  const supplied=String(row.form??'').trim(),explicit=formKey(supplied);
  const implied=formKey(subject?.implied||raw.match(/\(([^()]+)\)\s*$/)?.[1]);
  const stated=String(row.flags??'').split(/[,;|]/).some(x=>norm(x)==='costume');
  const generic=explicit==='costume'||implied==='costume'||stated;
  const resolve=(species,value)=>species.forms.filter(f=>[formKey(f.id),formKey(f.l)].includes(value));
  if(!named){
   const aliases=costumeAliases(reference).get(formKey(name))||[];
   if(aliases.length){
    const species=aliases[0].species,id=Number(row.dexNumber||row.pokedexNumber);
    if(aliases.some(x=>x.species!==species)||id&&id!==species.n)return null;
    const requested=[explicit,implied].filter(v=>v&&v!=='costume');
    return requested.every(v=>aliases.some(x=>resolve(species,v).includes(x.form)))?true:null;
   }
   return inRegion(reference,row,'kanto')===null?null:false;
  }
  const id=Number(row.dexNumber||row.pokedexNumber);
  if(id&&id!==named.n||named.released!=='listed')return null;
  if(explicit&&baseAliases.has(explicit)&&implied&&!baseAliases.has(implied)&&implied!=='costume')return null;
  const requested=[explicit,implied].filter(v=>v&&v!=='costume'&&!baseAliases.has(v)&&!['shiny','shadow','purified'].includes(v));
  let forms=named.forms;
  for(const value of requested)forms=forms.filter(f=>resolve(named,value).includes(f));
  if(requested.length){
   if(!forms.length)return generic&&requested.length===1?true:null;
   if(forms.every(f=>f.c==='Costume'))return true;
   if(generic||forms.some(f=>f.c==='Costume'))return null;
   return false;
  }
  if(generic)return true;
  // A known default species or explicit ordinary form is not a costume.
  return named.forms.some(f=>f.id===named.base&&f.c!=='Costume')?false:null;
 }
 // Evolution families are connected groups of listed Pokédex species.
 // Include regional evolution links, but do not treat fusion, Mega or Max
 // transformations as evolution, or infer missing/unreleased species.
 const familyCache=new WeakMap();
 function familyReference(reference){
  if(!reference||!Array.isArray(reference.species))return null;
  if(familyCache.has(reference))return familyCache.get(reference);
  const rows=reference.species.filter(p=>p.released==='listed'&&Number.isInteger(p.n));
  const byId=new Map(rows.map(p=>[p.n,p])),byName=new Map(rows.map(p=>[norm(p.name),p.n]));
  const graph=new Map(rows.map(p=>[p.n,new Set()]));
  for(const p of rows)for(const form of p.forms||[]){
   if(!['Standard','Form','Regional','Appearance','Costume'].includes(form.c))continue;
   for(const edge of form.e||[]){
    const to=edge?.[0];
    if(!byId.has(to)||to===p.n)continue;
    graph.get(p.n).add(to);graph.get(to).add(p.n);
   }
  }
  const families=new Map();
  for(const id of byId.keys()){
   if(families.has(id))continue;
   const found=new Set([id]),queue=[id];
   for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])||[])if(!found.has(next)){found.add(next);queue.push(next);}
   for(const member of found)families.set(member,found);
  }
  const result={byId,byName,families};familyCache.set(reference,result);return result;
 }
 function inEvolutionFamily(reference,dex,query){
  const index=familyReference(reference),id=Number(dex);
  if(!index?.byId.has(id))return null;
  const name=String(query??'').trim();
  const target=/^[0-9]{1,4}$/.test(name)?Number(name):index.byName.get(norm(name));
  if(!index.families.has(target))return null;
  return index.families.get(target).has(id);
 }
 const categories=['Fusion','Crowned','Regional','Mega','Primal','Max battle','Costume','Shadow','Purified','Other forms'];
 const status={verified:'Form confirmed',listed:'Released species',reported:'Community Max roster',boss:'Boss only',unverified:'Form release unverified'};
 const weather={Sunny:['Fire','Grass','Ground'],Rain:['Water','Electric','Bug'],'Partly cloudy':['Normal','Rock'],Cloudy:['Fairy','Fighting','Poison'],Windy:['Dragon','Flying','Psychic'],Snow:['Ice','Steel'],Fog:['Dark','Ghost']};
 function defensives(typeTable,types){
  if(!types?.length||types.some(type=>!Object.hasOwn(typeTable,type)))return {weak:[],resist:[]};
  const all=Object.entries(typeTable).map(([type,against])=>({type,mult:Math.round(types.reduce((m,d)=>m*against[d],1)*10000)/10000}));
  return {weak:all.filter(x=>x.mult>1).sort((a,b)=>b.mult-a.mult||a.type.localeCompare(b.type)),
   resist:all.filter(x=>x.mult<1).sort((a,b)=>a.mult-b.mult||a.type.localeCompare(b.type))};
 }
 function cp(stats,mult,iv=15){
  if(!stats||stats.length!==3||stats.some(s=>!Number.isFinite(s)||s<=0)||typeof mult!=='number'||!Number.isFinite(mult)||mult<=0)return null;
  const [attack,defence,stamina]=stats;
  return Math.max(10,Math.floor((attack+iv)*Math.sqrt(defence+iv)*Math.sqrt(stamina+iv)*mult*mult/10));
 }
 function dataOf(species,form){
  const parent=form.inherit?species.forms.find(f=>f.id===form.inherit):null;
  return {types:form.t||parent?.t||[],stats:form.b||parent?.b,movePool:form.m||parent?.m,evolution:form.e||[],
   sharedMoves:!form.m&&!!parent?.m};
 }
 // Publisher confirms these are encounter-specific Origin attacks. The
 // July 2026 Elite TM window was temporary; never imply current availability.
 const originAdventureAttacks={483:{name:'Roar Of Time',effect:'Pause Incense, Daily Adventure Incense, Lucky Eggs and Star Pieces for six minutes with 5,000 Stardust and five Dialga Candy.'},484:{name:'Spacial Rend',effect:'Increase the wild encounter radius for ten minutes with 5,000 Stardust and five Palkia Candy.'}};
 function originAdventureAttack(p,form){return form?.id==='origin'&&Object.hasOwn(originAdventureAttacks,p?.n)?originAdventureAttacks[p.n]:null;}
 const signatureOf=(p,f)=>originAdventureAttack(p,f)?.name||f?.x;
 const keyNames=['Standard Fast Attacks','Standard Charged Attacks','Listed Elite / legacy Fast Attacks','Listed Elite / legacy Charged Attacks'];
 function attacks(entry,species,form){
  const pool=dataOf(species,form).movePool||[];
  return keyNames.map((name,i)=>{
   const kind=i%2?'charged':'fast',original=new Set(pool[i%2]||[]);
   return {name,moves:[...new Set(pool[i]||[])].filter(n=>i<2||!original.has(n)).filter(n=>specialMoveKey(n)!==specialMoveKey(signatureOf(species,form)))
    .map(name=>({name,data:entry.moves[kind+':'+name]??null}))};
  }).filter(group=>group.moves.length);
 }
 // The feed flags species only. Add exact forms only when an official source names them.
 const verifiedShadowFormReleases={
  '27:alola':['Taken Treasures (2024)','https://pokemongo.com/news/taken-treasures-team-go-rocket-takeover-2024'],
  '37:alola':['Crackling Voltage (2023)','https://pokemongo.com/news/crackling-voltage-team-go-rocket-takeover'],
  '50:alola':['Greedy Gluttons (2022)','https://pokemongo.com/news/greedy-gluttons'],
  '95:normal':['Greedy Gluttons (2022)','https://pokemongo.com/news/greedy-gluttons'],
  '177:normal':['Greedy Gluttons (2022)','https://pokemongo.com/news/greedy-gluttons'],
  '320:normal':['Greedy Gluttons (2022)','https://pokemongo.com/news/greedy-gluttons'],
  '622:normal':['Greedy Gluttons (2022)','https://pokemongo.com/news/greedy-gluttons'],
  '484:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '276:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '495:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '498:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '501:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '568:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '659:normal':['Fashion Week: Taken Over (2025)','https://pokemongo.com/news/fashion-week-taken-over-by-TGR'],
  '483:normal':['Crown Clash: Taken Over (2025)','https://pokemongo.com/news/crown-clash-tgr-2025'],
  '287:normal':['Crown Clash: Taken Over (2025)','https://pokemongo.com/news/crown-clash-tgr-2025'],
  '686:normal':['Crown Clash: Taken Over (2025)','https://pokemongo.com/news/crown-clash-tgr-2025'],
  '696:normal':['Crown Clash: Taken Over (2025)','https://pokemongo.com/news/crown-clash-tgr-2025'],
  '698:normal':['Crown Clash: Taken Over (2025)','https://pokemongo.com/news/crown-clash-tgr-2025']
 };
 const shadowFormEvidence=(p,form)=>verifiedShadowFormReleases[p.n+':'+form.id];
 function search(entry,query='',type='',category='',includeUnverified=false,onlyShiny=false,exactForms=false){
  const allTokens=norm(query).split(' ').filter(Boolean);
  const shiny=onlyShiny||allTokens.includes('shiny');
  const wantsShadow=category==='Shadow'||category==='Shadow & Purified'||(allTokens.includes('shadow')&&!allTokens.includes('rider'));
  const wantsPurified=category==='Purified'||allTokens.includes('purified');
  const variants=wantsPurified?'Purified':wantsShadow?'Shadow':'';
  const tokens=allTokens.filter(t=>t!=='shiny'&&(!variants||!['shadow','purified'].includes(t)));
  const numeric=/^0*(\d+)$/.exec(tokens.join(' '));
  const out=[];
  for(const p of entry.species){
   if(p.released!=='listed'&&!includeUnverified&&!p.forms.some(f=>shadowFormEvidence(p,f))&&!(category==='Max battle'&&p.forms.some(f=>f.s==='reported'||f.s==='verified')))continue;
   if((numeric&&Number(numeric[1])!==p.n)||(shiny&&!p.shiny))continue;
   const base=p.forms.find(f=>f.id===p.base)||p.forms[0];
   const forms=variants?p.forms.filter(f=>(p.shadow&&f===base)||shadowFormEvidence(p,f)):exactForms||category||type||tokens.length&&!numeric?p.forms:[base];
   for(const form of forms){
    if(!form||exactForms&&!['listed','verified','reported'].includes(form.s)&&!shadowFormEvidence(p,form))continue;
    if(p.released!=='listed'&&!includeUnverified&&!['verified','reported'].includes(form.s)&&!shadowFormEvidence(p,form))continue;
    if(category&&!['Shadow','Purified','Shadow & Purified'].includes(category)&&(category==='Other forms'?!['Form','Appearance'].includes(form.c):form.c!==category))continue;
    const details=dataOf(p,form);
    if(type&&!details.types.includes(type))continue;
    const descriptor=norm([p.name,form.l,form.c,form.id,...details.types,variants?'shadow purified':''].join(' '));
    if(tokens.length&&!numeric&&!tokens.every(t=>descriptor.includes(t)))continue;
    if(!exactForms&&!category&&!type&&!numeric&&tokens.length&&!variants&&tokens.every(t=>norm(p.name).includes(t))&&form!==base)continue;
    out.push({p,form,variants});
   }
  }
  return out;
 }
 const shinySources={
  changes:['Official encounter-rate changes (March 2026)','https://pokemongo.com/seasons/memories-in-motion'],
  wild:['March 2026 wild encounter observations','https://www.reddit.com/r/TheSilphRoad/comments/1rp0ld2/the_flattening_of_shiny_rates_and_future/'],
  cresselia:['Silph Research Group: Cresselia raids','https://www.reddit.com/r/TheSilphRoad/comments/btum0y/cresselia_shiny_rate/'],
  mewtwo:['Community GO Fest Mewtwo sample (2026)','https://www.reddit.com/r/TheSilphRoad/comments/1v84rgg/analysis_global_go_fest_raid_drop_rates_empirical/'],
  cd:['Silph Community Weekend observations','https://www.reddit.com/r/TheSilphRoad/comments/eauj6x/shiny_data_from_day_1_of_the_community_weekend/'],
  riolu:['Silph Research Group: Riolu Hatch Day','https://www.reddit.com/r/TheSilphRoad/comments/15dobis/riolu_hatch_day_silph_research_group/'],
  lapras:['Silph Research Group: Lapras Raid Day','https://www.reddit.com/r/TheSilphRoad/comments/bsty47/lapras_raid_day_shiny_rate/'],
  clone:['Official Clone Special Raid Day announcement','https://pokemongo.com/news/clone-special-raid-day-2026'],
  purified:['Official Shadow & Purified guide','https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1193-shadow-pokemon-purified-pokemon/'],
  chingling:['Official Chingling Hatch Day announcement','https://pokemongo.com/news/chingling-hatch-day-2026']
 };
 const shinyBenchmarks=[
  {id:'wild',label:'Ordinary wild encounters',den:512,grade:'Community benchmark',note:'A starting point for an eligible, unboosted encounter. An old “perma-boosted” label is not enough to assume a better wild rate today.',sources:['wild','changes']},
  {id:'legendary',label:'Shiny-eligible Legendary raids',den:20,grade:'Measured in multiple raid samples',note:'For regular eligible Legendary encounters. A five-star label alone does not make a boss shiny-eligible.',sources:['cresselia','mewtwo']},
  {id:'community',label:'Featured Community Day spawns',den:25,grade:'Historic community benchmark',note:'Use for the featured Pokémon during the announced boosted window, not for every spawn, evolution or hour of the event.',sources:['cd']},
  {id:'raid-day',label:'Some boosted Raid or Hatch Days',den:10,grade:'Measured for specific events',note:'A useful benchmark only when the exact encounter is boosted. Measured at Lapras Raid Day and Riolu Hatch Day, not a guarantee for other events.',sources:['lapras','riolu','clone']},
  {id:'eggs-raids',label:'Some eligible Eggs and 1–4★ raids',den:64,grade:'Lower-confidence estimate',note:'Community reports commonly use this rate after the March 2026 changes. The official announcement says odds increased compared with wild encounters, not that all pools have one fixed rate.',sources:['changes','wild']},
  {id:'shadow',label:'Shadow encounters',den:null,grade:'No single credible rate',note:'Shadow raids, Grunts, Leaders and Giovanni are separate. GO confirmed higher odds for eligible Leaders and Giovanni than for Grunts, but did not publish the numbers. Do not transfer the ordinary Legendary raid estimate to a Shadow boss.',sources:['changes']},
  {id:'research-max',label:'Research, Max Battles and special hatches',den:null,grade:'Event and encounter specific',note:'Check the exact Pokémon, form, encounter and event. “Increased chance” confirms a boost, not its size. A spotlight hour alone does not confirm a shiny boost.',sources:['chingling']}
 ];
 const shinySamples=[
  {n:150,form:'normal',label:'Mewtwo · Global GO Fest raids',year:'July 2026',hits:21,count:400,source:'mewtwo'},
  {n:488,form:'normal',label:'Cresselia · Regular Legendary raids',year:'June 2019',hits:85,count:1758,source:'cresselia'},
  {n:131,form:'normal',label:'Lapras · Boosted Raid Day',year:'May 2019',hits:298,count:3065,source:'lapras'},
  {n:447,form:'normal',label:'Riolu · Hatch Day',year:'July 2023',hits:43,count:434,source:'riolu'}
 ];
 const shinyExceptions=[
  {n:150,form:'a',label:'Armored Mewtwo · Clone Special Raid Day',note:'Shiny unavailable for the 19 December 2026 event. Regular Mewtwo observations do not apply.',source:'clone'}
 ];
 function atLeastOne(n,den){
  if(!Number.isInteger(n)||n<0||!Number.isFinite(den)||den<1)return null;
  if(n===0)return 0;
  return den===1?1:-Math.expm1(n*Math.log1p(-1/den));
 }
 function shinyInterval(hits,count){
  if(!Number.isInteger(hits)||!Number.isInteger(count)||count<=0||hits<0||hits>count)return null;
  const p=hits/count,z=1.959963984540054,z2=z*z,d=1+z2/count,centre=p+z2/(2*count);
  const radius=z*Math.sqrt(p*(1-p)/count+z2/(4*count*count));
  return [Math.max(0,(centre-radius)/d),Math.min(1,(centre+radius)/d)];
 }
 const observationFor=(n,id)=>shinySamples.filter(x=>x.n===n&&x.form===id);
 const exceptionFor=(n,id)=>shinyExceptions.find(x=>x.n===n&&x.form===id);
 // Separate battle reference; never insert these into regular moves or the TM pool.
 const glalieMegaAttack=Object.freeze({
  name:'Ice Beam+',raidPower:170,trainerPower:80,startsAt:Date.parse('2026-12-22T10:00:00+10:00'),
  source:'https://pokemongo.com/news/winter-holiday-2026',mechanic:'https://pokemongo.com/news/more-mega-updates-2026'
 });
 const falinksMegaAttack=Object.freeze({
  name:'Brick Break+',source:'https://pokemongo.com/news/more-mega-updates-2026',mechanic:'https://pokemongo.com/news/more-mega-updates-2026'
 });
 function additionalMegaAttack(p,form,now=Date.now()){
  if(form?.id!=='mega'||form?.c!=='Mega'||!Number.isFinite(now))return null;
  if(p?.n===362)return {...glalieMegaAttack,upcoming:now<glalieMegaAttack.startsAt};
  if(p?.n===870)return {...falinksMegaAttack,upcoming:false};
  return null;
 }
 function wishiwashiBattleNote(p){
  if(p?.n!==746)return null;
  return {text:'Announced Party Play debut: 19 January 2027. In Trainer Battles, School Form applies at 25% HP or higher (+1 Attack and Defense stage); below 25%, Solo Form loses those boosts. The encounter form label and catch CP are not yet confirmed. Do not treat battle states as separate required catches.',source:'https://pokemongo.com/news/gone-fishing-2027'};
 }
 const Core={norm,categories,status,weather,defensives,cp,dataOf,attacks,search,collectionIndex,hasSpecialAttack,specialAttackStatus,inEvolutionFamily,inRegion,fusionStatus,costumeStatus,wishiwashiBattleNote,shadowFormEvidence,shinyBenchmarks,shinySamples,shinyInterval,atLeastOne,observationFor,exceptionFor,additionalMegaAttack,originAdventureAttack};
 if(typeof module==='object'&&module.exports){module.exports=Core;return}
 const path=new URL('pokedex-data.json?v=1',document.currentScript.src);
 const el=(name,props,...children)=>{
  const n=document.createElement(name);for(const [k,v] of Object.entries(props||{}))k==='class'?n.className=v:k==='text'?n.textContent=v:k.startsWith('on')?n.addEventListener(k.slice(2),v):n.setAttribute(k,v);
  for(const child of children.flat())if(child!=null)n.append(child);return n;
 };
 const strong=text=>el('strong',{text});
 const button=(text,fn,cls='secondary')=>el('button',{type:'button',class:cls,text,onclick:fn});
 const paragraph=(text,cls='muted')=>el('p',{class:cls,text});
 const safeSource=url=>{try{const u=new URL(url);return u.protocol==='https:'&&['pokemongo.com','pogoapi.net','github.com','mknepprath.github.io','godex.site','www.reddit.com','scopelyexplore.helpshift.com'].includes(u.host)?u.href:''}catch{return ''}};
 const link=(text,url)=>{
  const href=safeSource(url);return href?el('a',{href,target:'_blank',rel:'noopener noreferrer',text}):null;
 };
 const option=(text,value)=>el('option',{value,text});
 const tagged=(text,kind='')=>el('span',{class:'dex-chip'+(kind?' dex-'+kind:''),text});
 const typeTag=t=>tagged(t,'type-'+norm(t));
 const heading=(text,level='h3')=>el(level,{text});
 const dexNumber=n=>'#'+String(n).padStart(4,'0');
 const formStatus=(p,f)=>shadowFormEvidence(p,f)?'Form confirmed':f.s==='boss'?status.boss:p.released==='conflicting'?'Sources disagree on release':p.released!=='listed'&&f.s!=='verified'?'Species release unverified':status[f.s];
 let bundle=null,pending=null,holder=null,found=null,detail=null,results=null,count=null,controls=null,cta=null,chosen=null,prior=null,browseScroll=0,oddsView=null,dexMode=null,visiblePane='browse',resetBrowseFilters=null,clearMatchingFilters=null;
 const filters={q:'',type:'',category:'',include:false,shiny:false,collection:'',limit:36};
 let ownership=null,readCollection=null;
 const labelFor=v=>v==='shiny-shadow'?'Shiny Shadow collected':v==='shiny-purified'?'Shiny Purified collected':v==='shiny'?'Shiny collected':v==='shadow'?'Shadow collected':v==='purified'?'Purified collected':'Collected';
 const variantFor=variants=>{
  const shiny=filters.shiny||norm(filters.q).split(' ').includes('shiny');
  return variants?(shiny?'shiny-':'')+variants.toLowerCase():shiny?'shiny':'any';
 };
 const hasCollection=(p,f,kind='any')=>ownership?.get(p.n)?.get(f?.id||'species')?.has(kind)===true;
 const collectedBadge=kind=>tagged('✓ '+labelFor(kind),'collected');
 const pct=(p,digits=2)=>new Intl.NumberFormat('en-AU',{style:'percent',maximumFractionDigits:digits}).format(p);
 const number=new Intl.NumberFormat('en-AU');
 const evidence=id=>link(...shinySources[id]);
 function sampleCard(sample){
  const range=shinyInterval(sample.hits,sample.count);
  return el('article',{class:'dex-odds-sample'},heading(sample.label,'h4'),
   el('p',{},strong(pct(sample.hits/sample.count)), ' · '+number.format(sample.hits)+' shiny / '+number.format(sample.count)+' encounters'),
   paragraph(sample.year+' · approximate 95% sample interval: '+pct(range[0])+'–'+pct(range[1])+'. Not a current rate.'),
   evidence(sample.source));
 }
 function oddsCalculator(){
  const select=el('select',{'aria-label':'Encounter estimate'},shinyBenchmarks.filter(x=>x.den).map(x=>option(x.label,x.id)));
  select.value='legendary';
  const quantity=el('input',{type:'number',inputmode:'numeric',min:'1',max:'10000',step:'1',value:'20'});
  const status=el('p',{class:'dex-odds-result',role:'status','aria-live':'polite'});
  const update=()=>{
   const model=shinyBenchmarks.find(x=>x.id===select.value),n=Number(quantity.value);
   if(!model?.den||!Number.isInteger(n)||n<1||n>10000){status.textContent='Enter a whole number from 1 to 10,000.';return;}
   const value=atLeastOne(n,model.den);
   status.replaceChildren(strong(value>.9999?'>99.99%':pct(value)), ' chance of at least one shiny in '+number.format(n)+' eligible '+(n===1?'encounter':'encounters')+'.');
  };
  select.addEventListener('change',update);quantity.addEventListener('input',update);update();
  return el('section',{class:'dex-panel dex-odds-calculator'},heading('Chance across multiple encounters'),
   el('div',{class:'dex-odds-fields'},el('label',{},'Encounter estimate',select),el('label',{},'Encounters',quantity)),
   status,paragraph('Assumes each encounter has the same odds and is independent. A dry streak does not turn the next encounter into a guarantee.'));
 }
 function oddsPage(){
  const p=el('div',{class:'dex-odds-view',hidden:''});
  p.append(el('section',{class:'dex-header dex-odds-hero'},el('p',{class:'dex-kicker',text:'FIELD GUIDE · ENCOUNTER ESTIMATES'}),
   el('h2',{tabindex:'-1',text:'Shiny odds'}),paragraph('Community estimates, not official percentages. Eligibility comes first: check the species, exact form and event. Sources reviewed 15 Dec 2026.')),
   el('section',{class:'dex-panel dex-odds-benchmarks'},heading('Planning benchmarks'),
    el('div',{class:'dex-odds-grid'},shinyBenchmarks.map(item=>el('article',{class:'dex-odds-card'},
       heading(item.label,'h4'),el('p',{class:'dex-odds-rate',text:item.den?'≈ 1 in '+number.format(item.den)+' · '+pct(1/item.den):'Rate varies'}),
       tagged(item.grade),el('details',{class:'dex-odds-proof'},el('summary',{text:'When this applies & sources'}),paragraph(item.note),el('div',{class:'dex-odds-links'},item.sources.map(evidence))))))),
   oddsCalculator(),
   el('section',{class:'dex-panel'},heading('Published encounter samples'),paragraph('These are measured outcomes for specific events, not forecasts for other bosses, forms or future rotations. Confidence intervals reflect sample size, not possible event changes.'),
    shinySamples.map(sampleCard)),
   el('section',{class:'dex-panel'},heading('Shadow, Purified and exceptions'),
     paragraph('Purifying does not roll for a new shiny. An already-shiny Shadow stays shiny when purified. Most Purified Pokémon replace Frustration with Return.'),
     evidence('purified'),paragraph('19 Dec 2026 example: Armored Mewtwo and Clone Pokémon were announced with no shiny encounter for that event. A “Raid Day” label or a shiny base species does not override this.'),
     evidence('clone')));
  return p;
 }
 function switchDexPage(page,focus=false){
  if(!holder?.isConnected)return;
  chosen=null;
  detail.hidden=true;
  found.hidden=page==='odds';
  oddsView.hidden=page!=='odds';
  for(const b of dexMode.children)b.setAttribute('aria-pressed',String(b.dataset.dexPage===page));
  visiblePane=page;
  if(focus){(page==='odds'?oddsView:found).querySelector('h2')?.focus({preventScroll:true});window.scrollTo(0,Math.max(0,holder.getBoundingClientRect().top+window.scrollY-8))}
 }
 function load(){
  if(bundle)return Promise.resolve(bundle);
  if(pending)return pending;
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),12000);
  pending=fetch(path,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Snapshot unavailable');return r.json()})
   .then(j=>{if(j.version!==1||!Array.isArray(j.species)||j.species.length<900||Object.keys(j.typeTable||{}).length!==18)throw Error('Incomplete Pokédex');return bundle=j})
   .finally(()=>{clearTimeout(timer);pending=null});
  return pending;
 }
 function art(p,f,hero=false){
  const form=f.id===p.base?'':f.id==='megax'?'Mega X':f.id==='megay'?'Mega Y':f.id==='mega'?'Mega':f.inherit?p.forms.find(x=>x.id===f.inherit)?.l||'':f.id==='primal'?'Primal':f.c==='Regional'?f.l.split(' · ')[0]:f.l;
  let src='';
  if(f.i&&/^pm[\w.]+\.png$/.test(f.i))src='https://raw.githubusercontent.com/pokemon-go-api/assets/main/Pokemon/'+f.i;
  else src=root.PokemonArtwork?.artwork({name:p.name,form:f.id.startsWith('gigantamax')?f.l:form,flags:f.id==='dynamax'?'Dynamax':''});
  const part=el('div',{class:'dex-art'+(hero?' dex-art-hero':'')},el('span',{class:'dex-art-fallback',text:dexNumber(p.n),'aria-hidden':'true'}));
  if(src)part.append(el('img',{src,alt:'',decoding:'async',loading:hero?'eager':'lazy',referrerpolicy:'no-referrer',onerror:e=>e.currentTarget.remove()}));
  return part;
 }
 function searchBar(){
  let q=el('input',{type:'search',placeholder:'Name, number, form or type',value:filters.q,autocomplete:'off'});
  let type=el('select',{'aria-label':'Type'},option('Any type',''),Object.keys(bundle.typeTable).sort().map(x=>option(x,x)));
  let category=el('select',{'aria-label':'Form category'},option('All forms',''),categories.map(x=>option(x,x)));
  let include=el('input',{type:'checkbox'}), shiny=el('input',{type:'checkbox'});
  const collection=ownership?el('select',{'aria-label':'Collection status'},option('All Pokémon',''),option('Collected','collected'),option('Missing','missing'),option('Missing exact forms','missing-forms')):null;
  if(collection)collection.value=filters.collection;
  const scope=collection?paragraph('Missing checks species by default. To check a specific form, choose a form category or search for its name.','dex-filter-note'):null;
  const showScope=()=>{
   if(!scope)return;
   scope.hidden=!['missing','missing-forms'].includes(filters.collection);
   scope.textContent=filters.collection==='missing-forms'?'Checks each documented form against My Pokémon. Owning one form does not count for another.':'Missing checks species by default. Choose Missing exact forms to check each form separately.';
  };
  showScope();
  type.value=filters.type;category.value=filters.category;include.checked=filters.include;shiny.checked=filters.shiny;
  const update=()=>{
   Object.assign(filters,{q:q.value,type:type.value,category:category.value,include:include.checked,shiny:shiny.checked,collection:collection?.value||'',limit:36});
   showScope();
   renderResults();
  };
  resetBrowseFilters=()=>{
   q.value=type.value=category.value='';
   if(collection)collection.value='';
   include.checked=shiny.checked=false;
   update();
   q.focus();
  };
  q.addEventListener('input',update);
  for(const v of [type,category,include,shiny,collection])v?.addEventListener('change',update);
  return el('div',{class:'dex-controls'},el('label',{class:'dex-q'},'Search the Pokédex',q),
   el('label',{},'Type',type),el('label',{},'Form category',category),
   collection?el('label',{class:'dex-q'},'Collection status',collection):null,scope,
   el('label',{class:'dex-check'},shiny,'Shiny recorded (species level)'),
   el('label',{class:'dex-check'},include,'Include species with unverified release'),
   paragraph('Shiny and Shadow records are species-level. Using both does not verify Shiny Shadow availability.','dex-filter-note'));
 }
 function goBack(){
  if(!holder?.isConnected)return;
  chosen=null;
  detail.hidden=true;found.hidden=false;window.scrollTo(0,browseScroll);if(prior?.isConnected)prior.focus({preventScroll:true});else controls.querySelector('input').focus({preventScroll:true});
 }
 function renderResults(){
  const exactForms=filters.collection==='missing-forms';
  const rows=search(bundle,filters.q,filters.type,filters.category,filters.include,filters.shiny,exactForms).map(row=>{
   const {p,form,variants}=row,kind=variantFor(variants);
   const explicitWishiwashiSchool=p.n===746&&norm(filters.q).split(' ').includes('school');
   const speciesRow=!exactForms&&form.id===p.base&&!filters.category&&!filters.type&&!variants&&!explicitWishiwashiSchool;
   return {...row,kind,collected:hasCollection(p,speciesRow?null:form,kind)};
  }).filter(row=>!ownership||!filters.collection||(filters.collection==='collected'?row.collected:!row.collected&&row.form.s!=='boss'));
  count.textContent=rows.length+' '+(rows.length===1?'result':'results');
  const filtered=!!(filters.q||filters.type||filters.category||filters.include||filters.shiny||filters.collection);
  clearMatchingFilters.hidden=!filtered||!rows.length;
  results.replaceChildren();
  const list=el('div',{class:'dex-grid'});
  for(const {p,form,variants,kind,collected} of rows.slice(0,filters.limit)){
   const stats=dataOf(p,form),formText=variants?(shadowFormEvidence(p,form)?variants+' '+form.l:variants+' reference (species level)'):!exactForms&&form.id===p.base?p.forms.length+' '+(p.forms.length===1?'form':'forms'):form.l;
   const pick=el('button',{type:'button',class:'dex-result','aria-label':p.name+' · '+formText+(collected?' · '+labelFor(kind):''),onclick:event=>{
     prior=event.currentTarget;browseScroll=window.scrollY;chosen={p,form,variants};
     found.hidden=true;oddsView.hidden=true;detail.hidden=false;drawDetail(true);
   }},art(p,form),el('div',{},el('div',{class:'dex-number',text:dexNumber(p.n)}),strong(p.name),
      el('div',{class:'dex-result-form',text:formText}),el('div',{class:'dex-chips'},stats.types.map(typeTag),collected?collectedBadge(kind):null)));
   list.append(pick);
  }
  results.append(rows.length?list:paragraph('No matches. Try another spelling, number or form, or clear your filters.','dex-empty'));
  cta.replaceChildren();
  if(!rows.length&&filtered){
   cta.append(button('Clear search and filters',()=>resetBrowseFilters?.()));
  }
  if(rows.length>filters.limit)cta.append(button('Show 36 more',()=>{
   const previous=filters.limit;filters.limit+=36;renderResults();results.querySelectorAll('.dex-result')[previous]?.focus({preventScroll:true});
  }));
 }
 function effectivenessSection(p,form,details){
  if(!details.types.length)return paragraph('Battle typing isn’t verified for this exact appearance.');
  const {weak,resist}=defensives(bundle.typeTable,details.types);
  const show=rows=>rows.length?el('div',{class:'dex-chips'},rows.map(x=>tagged(x.type+' ×'+x.mult,'type-'+norm(x.type)))):paragraph('None');
  const conditions=Object.entries(weather).filter(([,types])=>types.some(x=>details.types.includes(x))).map(([w])=>w);
  return el('section',{class:'dex-panel'},heading('Type matchups'),
   el('div',{class:'dex-matchups'},el('div',{},heading('Weak to','h4'),show(weak)),el('div',{},heading('Resists','h4'),show(resist))),
   paragraph('Incoming attack multipliers in Pokémon GO. '+(conditions.length?'Weather boost: '+conditions.join(', ')+'.':'')));
 }
 const sign=n=>n>0?'+'+n:String(n);
 function moveRow(name,data,types,mode){
  const meta=data?.ambiguous?null:data?.[mode],known=data?.t;
  const badges=[known?typeTag(known):null,known&&types.includes(known)?tagged('Same-type bonus'):null].filter(Boolean);
  if(!known&&(/Hidden Power|Weather Ball/.test(name)||data?.ambiguous))badges.push(tagged('Variable type'));
  return el('li',{class:'dex-move'},el('div',{},strong(name),el('div',{class:'dex-chips'},badges)),
   el('span',{class:'dex-metric',text:meta?meta[0]+' power · '+sign(meta[1])+' energy':data?.ambiguous?'Several versions; check in GO':'Stats not in source'}));
 }
 function movesSection(p,f,details){
  const panel=el('section',{class:'dex-panel'},heading('Movesets'));
  if(f.s==='boss'){panel.append(paragraph('This is an encounter-only form. The game-data move pool is not a player moveset.'));return panel}
  if(!details.movePool&&!f.g){panel.append(paragraph('No verified move data for this exact appearance.'));return panel}
  let mode='r';
  const attackContent=el('div',{}),toggle=el('div',{class:'dex-mode',role:'group','aria-label':'Move stat context'});
  const update=next=>{
   mode=next;for(const item of toggle.children)item.setAttribute('aria-pressed',String(item.dataset.mode===mode));
   attackContent.replaceChildren();
   const signature=signatureOf(p,f);
   if(signature){attackContent.append(heading('Signature move','h4'),
    el('ul',{},moveRow(signature,bundle.moves['charged:'+signature],details.types,mode)))}
   for(const group of attacks(bundle,p,f))attackContent.append(heading(group.name,'h4'),el('ul',{},group.moves.map(m=>moveRow(m.name,m.data,details.types,mode))));
   if(f.g)attackContent.append(heading('G-Max Move','h4'),el('p',{},strong(f.g[0]),' ',typeTag(f.g[1])));
  };
  for(const [k,label] of [['r','Raids & gyms'],['p','Trainer battles']]){
   const b=button(label,()=>update(k));b.dataset.mode=k;toggle.append(b);
  }
  panel.append(toggle,attackContent);
  if(details.sharedMoves)panel.append(paragraph('Regular move pools are shared with this entry’s base form.'));
  const adventure=originAdventureAttack(p,f);
  if(adventure)panel.append(paragraph(adventure.effect),paragraph('Historically a special catch move; Elite TM access was limited to an announced July 2026 event. Check current in-game availability before using a TM.'),link('Official Adventure Effect details','https://pokemongo.com/news/origin-forme-adventure-effects-dialga-palkia'),link('Official limited Elite TM window','https://pokemongo.com/news/road-of-legends-2026'));
  panel.append(paragraph('Legacy listings are not a guarantee of Elite TM availability. Check the in-game move list before using one.'));
  update('r');return panel;
 }
 function additionalMegaSection(p,form){
  const attack=additionalMegaAttack(p,form);
  if(!attack)return null;
  return el('section',{class:'dex-panel','aria-label':'Additional Mega Charged Attack'},heading('Additional Mega Charged Attack'),
   el('p',{},strong(attack.name),attack.upcoming?' · Starts 22 Dec at 10:00 am AEST':' · While Mega Evolved'),
   paragraph('Available at any Mega Level while '+p.name+' is Mega Evolved. You do not need Super Max to use it.'),
   paragraph(Number.isFinite(attack.raidPower)&&Number.isFinite(attack.trainerPower)?'Published power: '+attack.raidPower+' in Raid Battles · '+attack.trainerPower+' in Trainer Battles. Power scales with Mega Level.':'Power scales with Mega Level; exact scaled values are not listed here.'),
   paragraph('It is not a TM option and cannot be used against Gym defenders.'),
   attack.source===attack.mechanic?el('p',{},link('Official additional Mega attack details',attack.source)):
   el('p',{},link('Winter Holiday announcement',attack.source),' · ',link('How additional Mega attacks work',attack.mechanic)));
 }
 function drawDetail(focus=false){
  const {p,form,variants}=chosen, d=dataOf(p,form),options=el('select',{'aria-label':'Pokémon form'});
  for(const f of p.forms)options.append(option(f.l+' · '+formStatus(p,f),f.id));
  options.value=form.id;
  options.addEventListener('change',()=>{chosen.form=p.forms.find(f=>f.id===options.value)||form;chosen.variants=false;drawDetail(false);detail.querySelector('select')?.focus({preventScroll:true})});
  const title=el('h2',{tabindex:'-1',text:p.name});
  const head=el('section',{class:'dex-detail-top'},art(p,form,true),el('div',{},el('div',{class:'dex-number',text:dexNumber(p.n)+(p.gen?' · Gen '+p.gen:'')}),
    title,el('p',{class:'dex-form-name',text:variants&&shadowFormEvidence(p,form)?variants+' '+form.l:form.l}),el('div',{class:'dex-chips'},d.types.map(typeTag),tagged(formStatus(p,form)))));
  detail.replaceChildren(button('‹ Back to results',goBack),head,el('label',{class:'dex-form-select'},'Choose a form',options));
  if(ownership){
   const kind=variantFor(variants),has=hasCollection(p,form,kind);
   detail.append(el('section',{class:'dex-panel'},heading('Your collection'),
    has?el('div',{class:'dex-chips'},collectedBadge(kind)) :
    paragraph(hasCollection(p,null,kind)?'You have this species, but this exact form isn’t recorded.':'Not recorded in My Pokémon.'),
    kind==='any'?el('div',{class:'dex-chips'},['shiny','shadow','purified'].filter(v=>hasCollection(p,form,v)).map(collectedBadge)):null));
  }
  const battleNote=wishiwashiBattleNote(p);
  if(battleNote)detail.append(el('section',{class:'dex-panel dex-form-note'},heading('Battle forms and encounter'),paragraph(battleNote.text),link('Official Gone Fishing details',battleNote.source)));
  if(form.n||form.u)detail.append(el('section',{class:'dex-panel dex-form-note'},
    form.n?paragraph(form.n):null,form.u?link(form.s==='reported'?'Max roster source':'Official form details',form.u):null));
  if(d.stats&&form.s!=='boss'){
   const [attack,defence,stamina]=d.stats, m=bundle.cp;
   const mapped=[['Attack',attack],['Defence',defence],['Stamina',stamina],['Perfect CP · Level 40',cp(d.stats,m['40'])],['Perfect CP · Level 20',cp(d.stats,m['20'])],['Perfect CP · Level 25',cp(d.stats,m['25'])]];
   if(p.buddy)mapped.push(['Buddy candy',p.buddy+' km']);
   if(form.energy)mapped.push(['First transformation',form.energy+' Mega Energy']);
   detail.append(el('section',{class:'dex-panel'},heading('Base stats'),
    el('dl',{class:'dex-stat-grid'},mapped.map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:String(v??'—')})))),
    paragraph('CP assumes perfect IVs at the levels shown. It does not guarantee a catch or that this form can be caught at those levels.')));
  }
  detail.append(effectivenessSection(p,form,d),movesSection(p,form,d));
  const megaAttack=additionalMegaSection(p,form);if(megaAttack)detail.append(megaAttack);
  const extra=[];
  const excluded=exceptionFor(p.n,form.id),history=observationFor(p.n,form.id);
  const shinyCards=[];
  if(excluded)shinyCards.push(paragraph(excluded.note),evidence(excluded.source));
  else if(p.shiny)shinyCards.push(paragraph('Shiny recorded for this species. The exact form, costume and encounter may differ.'));
  else shinyCards.push(paragraph('No Shiny record in the species snapshot. This does not confirm that the Shiny is unavailable.'));
  for(const sample of history)shinyCards.push(sampleCard(sample));
  detail.append(el('section',{class:'dex-panel'},heading('Shiny availability'),shinyCards,button('See the shiny odds guide',()=>switchDexPage('odds',true))));
  const exactShadow=shadowFormEvidence(p,form);
  if(exactShadow)extra.push(paragraph('This exact form has been released as Shadow. It can be purified; that does not confirm a current encounter or Shiny Shadow availability.'),link(...exactShadow));
  if(p.shadow||exactShadow){
   const context=variants==='Purified'?'Purified: obtained by purifying a Shadow Pokémon. Purifying normally replaces Frustration with Return; it does not reroll whether the Pokémon is shiny.':
    variants==='Shadow'?'Shadow: starts with Frustration. A species record does not confirm every form is available or shiny-eligible.':
    exactShadow?'Shadow starts with Frustration; purifying normally replaces it with Return.':
    'Shadow and Purified are recorded at species level. Exact forms may differ. Shadow starts with Frustration; purifying normally replaces it with Return.';
   extra.push(paragraph(context),evidence('purified'));
  }
  if(d.evolution.length)extra.push(el('ul',{},d.evolution.map(row=>{
   const target=bundle.species.find(x=>x.n===row[0]),label=(target?.name||dexNumber(row[0]))+(row[1]&&row[1]!=='Normal'?' ('+row[1].replaceAll('_',' ')+')':'');
   return el('li',{},button(label,e=>{if(!target)return;chosen={p:target,form:target.forms.find(v=>norm(v.id)===norm(row[1]).replaceAll(' ',''))||target.forms.find(v=>v.id===target.base)};drawDetail(true)}),
    row[2]?' '+row[2]+' Candy':'',row[3]?' + '+row[3]:'');
  })));
  if(extra.length)detail.append(el('section',{class:'dex-panel'},heading(variants||'Other details'),extra));
  if(focus){title.focus({preventScroll:true});window.scrollTo(0,Math.max(0,holder.getBoundingClientRect().top+window.scrollY-8))}
 }
 function mount(node,options={}){
  holder=node;let attempt=node;readCollection=options.readCollection;ownership=null;
  node.replaceChildren(paragraph('Loading the GO Pokédex…','dex-empty'));
  load().then(()=>{
   if(holder!==attempt||!attempt.isConnected)return;
   chosen=null;prior=null;
   ownership=typeof readCollection==='function'?collectionIndex(bundle,readCollection()):null;
   const catalogue=bundle.species.filter(p=>p.released==='listed').length;
   controls=searchBar();count=el('p',{class:'dex-count',role:'status','aria-live':'polite'});
   clearMatchingFilters=button('Clear search and filters',()=>resetBrowseFilters?.());
   results=el('div',{});cta=el('div',{class:'dex-more'});
   found=el('div',{},el('div',{class:'dex-header'},el('p',{class:'dex-kicker',text:'FIELD GUIDE · POKÉMON GO'}),
     el('h2',{tabindex:'-1',text:'Pokédex'}),paragraph(ownership?ownership.size+' species in My Pokémon. Badges use this app’s collection, not your Pokémon GO history.':catalogue+' species listed as released. Browse forms, stats and moves without changing your collection.')),
     controls,el('div',{class:'dex-result-tools'},count,clearMatchingFilters),results,cta,el('details',{class:'dex-sources'},el('summary',{text:'Data and availability'}),
      paragraph('Snapshot: '+bundle.asOf+'. Released means documented in GO, not necessarily obtainable today. Some game-data, costume and Max forms are unverified or incomplete. This is a community reference, not the in-game Pokédex.'),
      link('PoGoAPI source data','https://pogoapi.net/documentation/'),' · ',link('Form and appearance reference','https://github.com/mknepprath/lily-dex-api'),' · ',link('Community Max roster','https://godex.site/maxdex')));
   detail=el('div',{class:'dex-detail',hidden:''});oddsView=oddsPage();
   dexMode=el('div',{class:'dex-mode dex-page-nav',role:'group','aria-label':'Pokédex views'});
   for(const [key,text] of [['browse','Browse species'],['odds','Shiny odds']]){
    const b=button(text,()=>switchDexPage(key,true));b.dataset.dexPage=key;dexMode.append(b);
   }
   node.replaceChildren(dexMode,found,oddsView,detail);renderResults();switchDexPage(visiblePane,false);
  }).catch(()=>{
   if(holder===attempt&&attempt.isConnected)attempt.replaceChildren(paragraph('Couldn’t load the Pokédex. Check your connection and try again.','dex-empty'),button('Retry',()=>{mount(attempt,options)}))
  });
 }
 root.GoPokedex={mount,load};
 root.GoPokedex.hasSpecialAttack=hasSpecialAttack;
 root.GoPokedex.specialAttackStatus=specialAttackStatus;
 root.GoPokedex.inEvolutionFamily=inEvolutionFamily;
 root.GoPokedex.inRegion=inRegion;
 root.GoPokedex.fusionStatus=fusionStatus;
 root.GoPokedex.costumeStatus=costumeStatus;
})(globalThis);
