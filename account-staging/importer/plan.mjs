import {Buffer} from "node:buffer";
import {createHash} from 'node:crypto';
import PhotoFormat from '../photo-format.js';
import Backup from '../../collection-backup.js';

export const CHUNK=256*1024, RAW_LIMIT=24*1024*1024, PART_LIMIT=8*1024*1024;
export const hash=v=>createHash('sha256').update(v).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&x.length<=120&&x.trim()===x&&x.length>0;
const eq=(a,b)=>a===b||Boolean(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&
 Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&eq(a[k],b[k])));
const key=t=>JSON.stringify([t.boss.kind,t.boss.name.trim().toLowerCase(),...(t.lineupName?[t.lineupName.toLowerCase()]:[])]);
const idx=(rows,select)=>{
 const m=new Map();for(const r of rows){const k=select(r);if(!id(k)&&select!==key||m.has(k))throw Error('Missing or ambiguous IDs. Nothing was changed.');m.set(k,r);}
 return m;
};
function safeDepth(v,depth=0){
 if(!v||typeof v!=='object')return;
 if(depth>=16)throw Error('Backup metadata is too deeply nested.');
 for(const [k,x] of Object.entries(v)){
  if(k==='__proto__'||k==='constructor'||k==='prototype')throw Error('Unsupported backup metadata.');
  safeDepth(x,depth+1);
 }
}
// Recovery is explicitly opt-in. Legacy previews retain their original scope.
function addRecovery(original,snapshot,records,profile,next,added,kept,conflict){
 const validMeetup=m=>typeof m.id==='string'&&/^[A-Za-z0-9_.-]{1,120}$/.test(m.id)&&
  Object.keys(m).sort().join(',')==='date,id,name,notes,place'&&
  [['name',180],['date',40],['place',300],['notes',4000]].every(([k,max])=>typeof m[k]==='string'&&m[k].length<=max);
 if(records.community.length>300||!records.community.every(validMeetup))throw Error('A meetup is invalid or exceeds the staging limit.');
 const saved=idx(original.community,m=>m.id);
 next.collection.community=[...original.community];
 for(const [id,meetup] of idx(records.community,m=>m.id)){
  if(!saved.has(id)){next.collection.community.push(meetup);added.community.push(meetup);}
  else if(eq(saved.get(id),meetup))kept.community++;
  else conflict.community++;
 }
 if(next.collection.community.length>300)throw Error('The meetups exceed the staging entry limit.');
 if(profile===undefined||profile===null)return;
 if(!profile||Object.keys(profile).sort().join(',')!=='level,name,version'||profile.version!==1||
    typeof profile.name!=='string'||profile.name.length>48||
    !(profile.level===null||(Number.isInteger(profile.level)&&profile.level>=1&&profile.level<=80)))
  throw Error('The trainer profile is invalid.');
 if(snapshot.profile===null){next.profile=profile;added.profile.push(profile);}
 else if(eq(snapshot.profile,profile))kept.profile++;
 else conflict.profile++;
}
const fresh=()=>({version:1,trainer:'Trainer',pokemon:[],hunts:[],community:[]});
export function planImport(snapshot, storedPhotos, value){
 safeDepth(value);
 if(!value||!Array.isArray(value.photos)||value.photos.length>300)throw Error('Invalid photo list.');
 const {records,teams}=Backup.validate({format:'pokecommand-backup',version:3,records:value.records,teams:value.teams,photos:[]});
 if(records.pokemon.length>300||records.hunts.length>300||teams.length>100)throw Error('Backup exceeds the staging entry limit.');
 const original=snapshot.collection??fresh();
 const next={...snapshot,collection:{...original,pokemon:[...original.pokemon],hunts:[...original.hunts]},teams:[...snapshot.teams]};
 const added={pokemon:[],hunts:[],photos:[],teams:[]}, kept={pokemon:0,hunts:0,photos:0,teams:0}, conflict={...kept}, skipped={...kept};
 if(value.recoverProfileAndMeetups===true){
  for(const k of ['community','profile']){added[k]=[];kept[k]=conflict[k]=skipped[k]=0;}
  addRecovery(original,snapshot,records,value.profile,next,added,kept,conflict);
 }
 const blocked=new Set();
 for(const k of ['pokemon','hunts']){
  const saved=idx(original[k],p=>p.id), incoming=idx(records[k],p=>p.id);
  for(const [id,p] of incoming){
   if(!saved.has(id)){
    if(k==='pokemon'&&(typeof p.name!=='string'||!p.name.trim()||p.name.length>180))throw Error('A Pokémon name is invalid.');
    next.collection[k].push(p);added[k].push(p);
   }else if(eq(saved.get(id),p))kept[k]++;
   else{conflict[k]++;if(k==='pokemon')blocked.add(id);}
  }
 }
 const sourceIds=new Set(records.pokemon.map(p=>p.id)), linked=new Set(next.collection.pokemon.map(p=>p.id));
 const old=idx([...snapshot.photos.map(p=>({id:p.id,type:p.type,sha:hash(Buffer.from(p.data,'base64'))})),...storedPhotos],p=>p.id);
 const totalCap=[...storedPhotos].reduce((sum,p)=>sum+p.size,0)+snapshot.photos.reduce((sum,p)=>sum+Buffer.from(p.data,'base64').length,0);
 let total=0,newBytes=0;
 for(const [id,p] of idx(value.photos,p=>p?.id)){
  if(!sourceIds.has(id)||!Number.isSafeInteger(p.size)||p.size<1||p.size>PART_LIMIT||!digest(p.sha)||
    typeof p.type!=='string'||!/^[ -~]{0,150}$/.test(p.type)||!Array.isArray(p.chunks)||p.chunks.length!==Math.ceil(p.size/CHUNK)||!p.chunks.every(digest))
   throw Error('A linked photo is missing or exceeds the supported size.');
  total+=p.size;
  if(blocked.has(id)||!linked.has(id))skipped.photos++;
  else if(old.has(id)){if(old.get(id).type===p.type&&old.get(id).sha===p.sha)kept.photos++;else conflict.photos++;}
  else{added.photos.push({id,type:p.type,size:p.size,sha:p.sha,chunks:p.chunks});newBytes+=p.size;}
 }
 const oldTeams=idx(snapshot.teams,key);
 const dangling=new Set(snapshot.teams.flatMap(t=>t.members).map(m=>m.id).filter(x=>!original.pokemon.some(p=>p.id===x)));
 if(added.pokemon.some(p=>dangling.has(p.id)))throw Error('An existing lineup links to a missing Pokémon. Nothing was changed.');
 for(const t of teams){
  const k=key(t);
  if(oldTeams.has(k)){if(eq(oldTeams.get(k),t))kept.teams++;else conflict.teams++;}
  else if(t.members.some(m=>!sourceIds.has(m.id)||blocked.has(m.id)||!linked.has(m.id)))skipped.teams++;
  else{next.teams.push(t);added.teams.push(t);}
 }
 if(total>RAW_LIMIT)throw Error('The backup originals exceed the 24 MiB staging limit. Nothing was added.');
 if(totalCap+newBytes>RAW_LIMIT)throw Error('The backup would exceed the 24 MiB staging limit with the originals already saved here. Nothing was added. Keep your full backup; you can preview a separate photo-free copy.');
 if(next.collection.pokemon.length>300||next.collection.hunts.length>300||next.teams.length>100||
    old.size+added.photos.length>300||
    Buffer.byteLength(JSON.stringify({...next,photos:[]}))>768*1024||Buffer.byteLength(JSON.stringify(next))>2*1024*1024)throw Error('The backup and destination together exceed the staging limit.');
 return {next,added,photoCapacity:{savedBytes:totalCap,newBytes,limitBytes:RAW_LIMIT},counts:{added:Object.fromEntries(Object.entries(added).map(([k,v])=>[k,v.length])),
  kept,conflict,skipped,notComparedCommunity:value.recoverProfileAndMeetups===true?0:records.community.length}};
}
export function planPhotoEdit(snapshot, stored, proposed, photos) {
 safeDepth(proposed);
 const linked=new Set(proposed.collection?.pokemon.map(x=>x.id)??[]);
 if(!stored.length||linked.size!==proposed.collection?.pokemon.length||
    ![...stored,...snapshot.photos].every(p=>linked.has(p.id))||
    !Array.isArray(photos)||!photos.length||photos.length>300)
  throw Error('This save would detach an appraisal or has invalid Pokémon links.');
 const old=idx([...snapshot.photos,...stored],p=>p.id);
 const changed=[...idx(photos,p=>p?.id)].map(([id,p])=>{
  if(!linked.has(id)||!Number.isSafeInteger(p.size)||p.size<1||p.size>PART_LIMIT||!digest(p.sha)||
     typeof p.type!=='string'||!/^[ -~]{0,150}$/.test(p.type)||!Array.isArray(p.chunks)||
     p.chunks.length!==Math.ceil(p.size/CHUNK)||!p.chunks.every(digest))
   throw Error('An appraisal is missing, unsupported, or too large.');
  return {id,type:p.type,size:p.size,sha:p.sha,chunks:p.chunks};
 });
 const replacements=new Set(changed.map(p=>p.id));
 const next={...proposed,photos:snapshot.photos.filter(p=>!replacements.has(p.id))};
 const retained=stored.filter(p=>!replacements.has(p.id)).reduce((n,p)=>n+p.size,0)+
  next.photos.reduce((n,p)=>n+Buffer.from(p.data,'base64').length,0);
 if(retained+changed.reduce((n,p)=>n+p.size,0)>RAW_LIMIT||new Set([...old.keys(),...replacements]).size>300||
    Buffer.byteLength(JSON.stringify({...next,photos:[]}))>768*1024||Buffer.byteLength(JSON.stringify(next))>2*1024*1024)
  throw Error('The saved photos or collection would exceed the staging limit.');
 return {next,changed};
}
export function mimeOf(photo,first){
 return PhotoFormat.inspect(photo.type,first.subarray(0,PhotoFormat.headerBytes));
}
