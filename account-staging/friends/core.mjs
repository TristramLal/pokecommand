// Pure consent model. The authenticated caller is provided by the server, never the client.
// The adapter must commit mutations in one transaction. Names are displayed only as text.
const LIMIT=100;
const alphabet=/^[0-9A-F]{20}$/;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const pair=(a,b)=>JSON.stringify([a,b].sort());
export function newState(){return {profiles:new Map(),codes:new Map(),relations:new Map(),blocks:new Map()};}
export function friendCode(value){
 return typeof value==='string'&&value.length<=40?value.trim().replace(/[ -]/g,'').toUpperCase():'';
}
function newCode(random){
 return Array.from(random(new Uint8Array(10)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}
function displayName(value){
 if(typeof value!=='string'||value.length>64)fail(400,'Choose a display name between 2 and 24 characters.');
 const name=value.normalize('NFKC').trim().replace(/ +/g,' ');
 if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{1,23}$/u.test(name))
  fail(400,'Choose a display name between 2 and 24 characters, not an email address.');
 return name;
}
export function applyFriends(state,actor,command,{random=buf=>crypto.getRandomValues(buf),id=()=>crypto.randomUUID()}={}){
 if(typeof actor!=='string'||!actor)fail(401,'Sign in to use Friends.');
 const action=command?.action;
 const mine=()=>state.profiles.get(actor);
 const own=()=>[...state.relations.values()].filter(r=>r.from===actor||r.to===actor);
 const nameOf=key=>state.profiles.get(key)?.name??'PokéCommand trainer';
 const list=()=>({profile:mine()?{name:mine().name,code:mine().code}:null,
  rows:own().map(r=>({id:r.id,name:nameOf(r.from===actor?r.to:r.from),
   state:r.accepted?'friend':r.from===actor?'outgoing':'incoming'})),
  blocked:mine()?[...state.blocks.values()].filter(r=>r.by===actor).map(r=>({id:r.id,name:nameOf(r.target)})):[]});
 const issue=()=>{
  let code;
  for(let i=0;i<6;i++){code=newCode(random);if(alphabet.test(code)&&!state.codes.has(code))return code;}
  fail(503,'Could not make a friend code. Try again.');
 };
 if(action==='list')return list();
 if(action==='enable'){
  const name=displayName(command.name);
  const profile=mine();
  if(profile)profile.name=name;
  else{const code=issue();state.profiles.set(actor,{name,code});state.codes.set(code,actor);}
  return list();
 }
 if(!mine())fail(403,'Set up your Friends profile first.');
 if(action==='rotate'){
  const profile=mine(),code=issue();
  state.codes.delete(profile.code);profile.code=code;state.codes.set(code,actor);return list();
 }
 if(action==='disable'){
  state.codes.delete(mine().code);state.profiles.delete(actor);
  for(const r of own())state.relations.delete(pair(r.from,r.to));
  return list();
 }
 if(action==='request'){
  const code=friendCode(command.code),to=alphabet.test(code)?state.codes.get(code):null;
  if(!to||to===actor||state.blocks.has(pair(actor,to)))fail(404,'Could not send a request to that code.');
  const k=pair(actor,to);
  if(state.relations.has(k))return list();
  if(own().length>=LIMIT||[...state.relations.values()].filter(r=>r.from===to||r.to===to).length>=LIMIT)
   fail(409,'Could not send another request right now.');
  state.relations.set(k,{id:id(),from:actor,to,accepted:false});return list();
 }
 if(action==='unblock'){
  const entry=[...state.blocks].find(([,r])=>r.by===actor&&r.id===command.id);
  if(!entry)fail(404,'Blocked trainer not found.');
  state.blocks.delete(entry[0]);return list();
 }
 const relation=own().find(r=>r.id===command?.id);
 if(!relation)fail(404,'Friend or request not found.');
 const key=pair(relation.from,relation.to);
 if(action==='accept'&&!relation.accepted&&relation.to===actor) relation.accepted=true;
 else if(action==='decline'&&!relation.accepted&&relation.to===actor)state.relations.delete(key);
 else if(action==='cancel'&&!relation.accepted&&relation.from===actor)state.relations.delete(key);
 else if(action==='remove'&&relation.accepted)state.relations.delete(key);
 else if(action==='block'){state.blocks.set(key,{id:id(),by:actor,target:relation.from===actor?relation.to:relation.from});state.relations.delete(key);}
 else fail(409,'That action is not available.');
 return list();
}
