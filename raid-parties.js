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
 // Rank useful species from the bundled exact-form PvE move reference.
 // At a common level, compare attack-weighted cyclic power with STAB and
 // known weaknesses. This is only a shortlist, not battle DPS or survival.
 function goSimilarCounterSearch(ref,weaknesses,doubleWeaknesses=[],limit=30){
  if(!Array.isArray(ref?.species)||!ref?.moves||!ref?.typeTable||!Array.isArray(weaknesses)||!Array.isArray(doubleWeaknesses))return null;
  const types=Object.keys(ref.typeTable),canonical=v=>types.find(t=>t.toLowerCase()===String(v).trim().toLowerCase());
  const weak=new Set(weaknesses.map(canonical).filter(Boolean)),doubles=new Set(doubleWeaknesses.map(canonical).filter(t=>weak.has(t)));
  if(!weak.size)return null;
  const max=Number.isSafeInteger(limit)?Math.max(1,Math.min(30,limit)):30;
  const eligible=new Map(),metricCache=new Map();
  const metric=(kind,name)=>{const id=kind+':'+name;if(!metricCache.has(id))metricCache.set(id,soloMove(ref,name,kind));return metricCache.get(id);};
  const eligibleMove=n=>typeof n==='string'&&n.length<=80&&!/[,;:&|!@]/.test(n)&&n.trim();
  // GO displays a single Weather Ball name for its typed variants. Preserve
  // the typed reference when scoring; the generated search is deliberately broad.
  const token=n=>n.replace(/^Weather Ball (Fire|Ice|Rock|Water|Normal)$/i,'Weather Ball').replace(/^Aura Wheel (Electric|Dark)$/i,'Aura Wheel').replace(/^Lock On$/i,'Lock-On').replace(/^Mud Slap$/i,'Mud-Slap').replace(/^Power Up Punch$/i,'Power-Up Punch');
  const power=(fast,charged,own)=>{
   // Continuous-energy cycle approximation. Fast count uses the energy cost;
   // no incoming damage energy, buffs, weather, dodging or survival modelling.
   const count=-charged.energy/fast.energy;
   const hit=m=>m.power*(own.includes(m.type)?1.2:1)*(doubles.has(m.type)?2.56:weak.has(m.type)?1.6:1);
   return (count*hit(fast)+hit(charged))/(count*fast.seconds+charged.seconds);
  };
  for(const species of ref.species){
   if(!Number.isInteger(species.n)||species.n<=0||!Array.isArray(species.forms))continue;
   let pairs=[];
   for(const form of species.forms){
    if(!['listed','verified'].includes(form.s)||form.s!=='verified'&&species.released!=='listed'||['Max battle','Costume'].includes(form.c))continue;
    const parent=form.inherit?species.forms.find(f=>f.id===form.inherit):null;
    const own=form.t||parent?.t,stats=form.b||parent?.b,pool=form.m||parent?.m;
    if(!Array.isArray(own)||!own.length||!Number.isFinite(stats?.[0])||stats[0]<=0||!Array.isArray(pool))continue;
    const fast=[...new Set([...(pool[0]||[]),...(pool[2]||[])])].filter(eligibleMove);
    const charged=[...new Set([...(pool[1]||[]),...(pool[3]||[]),...(form.x?[form.x]:[])])].filter(eligibleMove);
    for(const f of fast){const fm=metric('fast',f);if(!fm)continue;for(const c of charged){const cm=metric('charged',c);if(!cm||!weak.has(fm.type)&&!weak.has(cm.type))continue;
     const score=stats[0]*power(fm,cm,own);if(Number.isFinite(score)&&score>0)pairs.push({fast:token(f),charged:token(c),score,form:form.l,
      fastDisplay:f,chargedDisplay:c,limited:!(pool[0]||[]).includes(f)||!(pool[1]||[]).includes(c)});
    }}
   }
   pairs.sort((a,b)=>b.score-a.score||a.fast.localeCompare(b.fast)||a.charged.localeCompare(b.charged));
   if(!pairs.length)continue;
   const seen=new Set(),best=pairs[0].score,selected=pairs.filter(p=>{const key=p.fast+'|'+p.charged;if(p.score<best*.85||seen.has(key))return false;seen.add(key);return true;}).slice(0,4);
   eligible.set(species.n,{dex:species.n,name:species.name,score:best,pairs:selected});
  }
  const shortlist=[...eligible.values()].sort((a,b)=>b.score-a.score||a.dex-b.dex).slice(0,max);
  if(!shortlist.length)return null;
  const fast=[...new Set(shortlist.flatMap(r=>r.pairs.map(p=>p.fast)))],charged=[...new Set(shortlist.flatMap(r=>r.pairs.map(p=>p.charged)))];
  // OR within each clause; all clauses required. Species and forms can share
  // attacks, so in-game results need a final form/moveset check.
  const text=[shortlist.map(r=>r.dex).join(','),fast.map(n=>'@1'+n).join(','),charged.map(n=>'@'+n).join(',')].join('&');
  if(text.length>8192)return null;
  return {text,count:shortlist.length,shortlist,broad:true};
 }
 function savedGoSearch(party,owned,resolveDex){
  const ids=Array.isArray(party?.members)?party.members.map(member=>member?.id):[];
  if(!ids.length||ids.length>partySize||ids.some(id=>!clean(id))||new Set(ids).size!==ids.length)
   return {text:'',reason:'Open this lineup and check its saved members before copying a search.'};
  const team=ids.map(id=>owned.get(id));
  if(team.some(p=>!p))return {text:'',reason:'Open this lineup and replace missing Pokémon before copying a search.'};
  return goCounterSearch(team,resolveDex);
 }
 // Ordinary raid profiles only. Special bosses can use different HP/phase rules.
 // Calibration: https://db.pokemongohub.net/methodology (Raid boss stats).
 const soloTiers={1:[600,180,.5974],3:[3600,180,.73],5:[15000,300,.79]};
 const soloPresets={'Cresselia':5,'Darkrai':5};
 const soloKey=s=>String(s??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 // Preserve distinct move suffixes (e.g. Apex +/++), unlike form identifiers.
 const soloMoveKey=s=>String(s??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9+]+/g,'');
 function soloProfile(plan){
  if(!plan||plan.kind!=='Standard'||plan.special===true||/elite|super mega|shadow|primal|ex raid|clone|exception/i.test([plan.title,plan.name,plan.url].join(' ')))return null;
  const tier=plan.manual?soloPresets[plan.name]:plan.tier;
  return Object.hasOwn(soloTiers,tier)?soloTiers[tier]:null;
 }
 function soloForm(ref,row){
  const name=String(row.name??'').trim();
  const match=name.match(/^(.+?)\s*\(([^()]+)\)$/);
  const named=soloKey(match?.[2]),raw=soloKey(row.form);
  const aliases=v=>v==='crowned'?(soloKey(match?.[1]||name)==='zacian'?'crownedsword':soloKey(match?.[1]||name)==='zamazenta'?'crownedshield':v):v;
  const explicit=['shiny','shadow','purified','normal','standard','base','default','fused','fusion'].includes(raw)?'':aliases(raw);
  const species=ref.species.find(s=>soloKey(s.name)===soloKey(match?.[1]||name));
  if(!species)return null;
  const find=v=>species.forms.find(f=>[soloKey(f.id),soloKey(f.l)].includes(v));
  const implied=['shiny','shadow','purified','normal','standard'].includes(named)?'':aliases(named);
  if(explicit&&implied&&find(explicit)!==find(implied))return null;
  if(['fused','fusion'].includes(raw)&&!implied)return null;
  const form=explicit||implied?find(explicit||implied):species.forms.find(f=>f.id===species.base);
  const base=form?.inherit?species.forms.find(f=>f.id===form.inherit):form;
  if(!form||!base?.b||!base?.t?.length||form.s==='boss')return null;
  return {stats:form.b||base.b,types:form.t||base.t,pool:form.m||base.m,signature:form.x||(!form.m?base.x:undefined)};
 }
 function soloMove(ref,name,kind){
  if(!soloMoveKey(name)||soloMoveKey(name)==='hiddenpower')return null;
  const move=ref.moves[kind+':'+name]||Object.entries(ref.moves).find(([k])=>k.startsWith(kind+':')&&soloMoveKey(k.slice(kind.length+1))===soloMoveKey(name))?.[1];
  if(!Array.isArray(move?.r)||!ref.typeTable[move.t])return null;
  const [power,energy,ms]=move.r;
  if(!Number.isFinite(power)||power<0||!Number.isInteger(energy)||!Number.isFinite(ms)||ms<100||
     (kind==='fast'?(energy<=0||energy>100):(energy>=0||energy< -100)))return null;
  return {type:move.t,power,energy,seconds:ms/1000};
 }
 const soloVariants=row=>[...String(row.flags??'').split(/[,;|]/).map(soloKey),
  soloKey(row.form),soloKey(String(row.name??'').match(/\(([^()]+)\)$/)?.[1])];
 // The exact-form bundled Pokédex contains standard, Elite and verified
 // signature attacks, including official seasonal supplements. An absent row
 // is unverified, not proof of an impossible move; never rewrite the team.
 function soloUnverifiedAttacks(form,row){
  if(!form)return [];
  const pool=form.pool||[],variants=soloVariants(row),keys=list=>(Array.isArray(list)?list:[]).map(soloMoveKey);
  const fast=new Set([...keys(pool[0]),...keys(pool[2])]),charged=new Set([...keys(pool[1]),...keys(pool[3])]);
  if(form.signature)charged.add(soloMoveKey(form.signature));
  if(variants.includes('shadow')&&!variants.includes('purified'))charged.add('frustration');
  if(variants.includes('purified')&&!variants.includes('shadow'))charged.add('return');
  return [['fast',fast],['charged',charged]].filter(([kind,listed])=>soloMoveKey(row[kind])&&!listed.has(soloMoveKey(row[kind])))
   .map(([kind])=>({kind,move:row[kind]}));
 }
 function soloAttacker(ref,row){
  const form=soloForm(ref,row),fast=soloMove(ref,row.fast,'fast'),charged=soloMove(ref,row.charged,'charged');
  const cp=Number(row.cp);
  if(!form||!fast||!charged||!Number.isInteger(cp)||cp<=10)return null;
  const variants=soloVariants(row),shadow=variants.includes('shadow');
  if(shadow&&variants.includes('purified'))return null;
  let approximateIV=false;
  const [a,d,h]=form.stats.map((v,i)=>{
   const val=String(row[['atk','def','hp'][i]]??'').trim(),n=Number(val);
   if(!val||!Number.isInteger(n)||n<0||n>15){approximateIV=true;return v+7}
   return v+n;
  });
  // Invert the CP formula rather than guessing the Pokémon's level. Half a
  // CP accounts for integer display rounding. No Trainer level is used.
  const mult=Math.sqrt((cp+.5)*10/(a*Math.sqrt(d*h)));
  if(!Number.isFinite(mult)||mult<.09||mult>.88)return null;
  return {types:form.types,attack:a*mult*(shadow?1.2:1),defence:d*mult/(shadow?1.2:1),hp:Math.floor(h*mult),fast,charged,approximateIV};
 }
 function soloHit(ref,attacker,target,move){
  const effect=target.types.reduce((v,type)=>v*(ref.typeTable[move.type]?.[type]??1),1);
  return Math.floor(.5*move.power*attacker.attack/target.defence*effect*(attacker.types.includes(move.type)?1.2:1))+1;
 }
 function soloCycle(ref,attacker,target,idle=0){
  const fast=attacker.fast,charged=attacker.charged,fastHit=soloHit(ref,attacker,target,fast),chargeHit=soloHit(ref,attacker,target,charged);
  const states=new Map();let energy=0,damage=0,seconds=0;
  while(!states.has(energy)){
   states.set(energy,[damage,seconds]);
   if(energy>=-charged.energy){energy+=charged.energy;seconds+=charged.seconds+idle;damage+=chargeHit}
   else{energy=Math.min(100,energy+fast.energy);seconds+=fast.seconds+idle;damage+=fastHit}
  }
  const [oldDamage,oldSeconds]=states.get(energy);
  return (damage-oldDamage)/(seconds-oldSeconds);
 }
 function soloWindow(ref,party,boss,seconds,limit){
  let time=seconds-2,damage=0;
  for(let i=0;time>0&&damage<limit;i=(i+1)%party.length){
   const p=party[i],survival=p.hp/soloCycle(ref,boss,p,2),active=Math.min(time,survival);
   let energy=0,clock=0;
   const fastHit=soloHit(ref,p,boss,p.fast),chargeHit=soloHit(ref,p,boss,p.charged);
   // Each new Pokémon starts empty. Ignore energy from taking damage;
   // a move that cannot finish before the faint or buzzer contributes zero.
   while(damage<limit){
    const charged=energy>=-p.charged.energy,m=charged?p.charged:p.fast;
    if(clock+m.seconds>active)break;
    clock+=m.seconds;energy=Math.min(100,energy+m.energy);
    damage+=charged?chargeHit:fastHit;
   }
   time-=active+(i===party.length-1?15:1);
  }
  return Math.min(100,100*damage/limit);
 }
 function soloRaidEstimate(ref,plan,lineup){
  const tier=soloProfile(plan);
  if(!tier)return {status:'unsupported'};
  if(!lineup?.length)return {status:'empty'};
  if(!Array.isArray(ref?.species)||!ref?.moves||!ref?.typeTable)return {status:'reference'};
  const form=soloForm(ref,{name:plan.name});
  if(!form?.pool)return {status:'boss'};
  const fast=(form.pool[0]||[]).map(m=>soloMove(ref,m,'fast')).filter(Boolean);
  const charged=(form.pool[1]||[]).map(m=>soloMove(ref,m,'charged')).filter(Boolean);
  if(!fast.length||!charged.length)return {status:'boss'};
  const entries=lineup.map(p=>{
   const attacks=soloUnverifiedAttacks(soloForm(ref,p),p);
   return [p,attacks.length?null:soloAttacker(ref,p),attacks];
  });
  const missing=entries.filter(([,model])=>!model).map(([p])=>p);
  if(missing.length)return {status:'team',missing,unverifiedAttacks:entries.flatMap(([pokemon,,attacks])=>attacks.map(a=>({pokemon,...a})))};
  const party=entries.map(([,model])=>model),[hp,seconds,bossMultiplier]=tier;
  const [baseAttack,baseDefence]=form.stats;
  const boss={types:form.types,attack:(baseAttack+15)*bossMultiplier,defence:(baseDefence+15)*bossMultiplier};
  const results=fast.flatMap(f=>charged.map(c=>soloWindow(ref,party,{...boss,fast:f,charged:c},seconds,hp)));
  return {status:'ready',low:Math.min(...results),high:Math.max(...results),hp,seconds,
   approximateIV:party.some(p=>p.approximateIV),size:party.length};
 }
 const api={partySize,maxLineupName,normalizeLineupName,target,keyFor,ownedById,save,list,remove,searchLineups,moveMember,lineupText,recommendRaidLineup,goCounterSearch,goSimilarCounterSearch,savedGoSearch,soloRaidEstimate};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RaidParties=api;
})(globalThis);
