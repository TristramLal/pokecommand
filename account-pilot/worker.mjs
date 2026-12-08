const noCache={
 'cache-control':'private, no-store',
 'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
 'referrer-policy':'same-origin',
 'x-content-type-options':'nosniff',
 'x-robots-tag':'noindex, nofollow'
};
const text=(value,status=200,headers={})=>new Response(value,{status,headers:{...noCache,'content-type':'text/plain; charset=utf-8',...headers}});
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const int=(s,min,max)=>{
 if(typeof s!=='string'||!/^\d+$/.test(s))return null;
 const value=Number(s);
 return Number.isSafeInteger(value)&&value>=min&&value<=max?value:null;
};

function renderPilot({profile,records}){
 const e=escapeHTML;
 const rows=records.map(r=>'<li><b>'+e(r.name)+'</b>'+(r.form?' · '+e(r.form):'')+' · CP '+e(r.cp)+'</li>').join('');
 return `<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PokéCommand · Account pilot</title>
 <style>
 *{box-sizing:border-box}body{margin:0;background:#102239;color:#f3f7ff;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
 main{max-width:44rem;margin:0 auto;padding:1rem}h1,h2{line-height:1.2}h1{margin-bottom:.5rem}h2{margin-top:0}
 section{margin-top:1.1rem;padding:1rem;background:#183651;border:1px solid #527594;border-radius:1rem}
 a{color:#a6ecff}input,button{font:inherit;min-height:2.75rem;border-radius:.4rem}input{width:100%;margin:.15rem 0 .6rem;padding:.35rem .5rem}
 button{background:#a6ecff;color:#102239;border:0;padding:.5rem .9rem;font-weight:700}ul{padding-left:1.4rem}
 </style><main>
 <h1>PokéCommand account pilot</h1><p>Signed in. This private test collection is separate from the live app. Use sample Pokémon only.</p>
 <p><a href="/cdn-cgi/access/logout">Sign out</a></p>
 <section><h2>Trainer profile</h2>
 <form method="post" action="/trainer">
 <input name="revision" value="${e(profile.revision)}" type="hidden">
 <label>Trainer name <input name="name" value="${e(profile.name)}" maxlength="48"></label>
 <label>Pokémon GO trainer level <input name="level" value="${e(profile.level)}" type="number" inputmode="numeric" min="1" max="80" step="1"></label>
 <button>Save profile</button></form></section>
 <section><h2>Private test collection</h2>
 ${rows?'<ul>'+rows+'</ul>':'<p>No test Pokémon yet.</p>'}
 <form method="post" action="/pokemon">
 <input name="id" value="${crypto.randomUUID()}" type="hidden">
 <label>Pokémon name <input name="name" maxlength="64" required></label>
 <label>Form (optional) <input name="form" maxlength="48"></label>
 <label>CP <input name="cp" type="number" inputmode="numeric" min="10" max="100000" required></label>
 <button>Add test Pokémon</button></form></section>
 </main></html>`;
}

async function form(request,expected){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded'||!request.body)return null;
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let value='',size=0;
 try{
  for(;;){
   const chunk=await reader.read();
   if(chunk.done)break;
   size+=chunk.value.byteLength;
   if(size>4096){await reader.cancel();return null}
   value+=decoder.decode(chunk.value,{stream:true});
  }
  value+=decoder.decode();
 }catch{return null}
 finally{reader.releaseLock()}
 const fields=new URLSearchParams(value);
 if([...fields.keys()].length!==expected.length||expected.some(name=>fields.getAll(name).length!==1))return null;
 return fields;
}

export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(!env.ACCOUNT_ORIGIN||!env.ACCESS_AUD||url.origin!==env.ACCOUNT_ORIGIN)
   return text('Account pilot is not available on this address.',503);
  if(ctx?.access?.aud!==env.ACCESS_AUD)return text('Sign-in is required.',403);
  try{
   const user=await ctx.access.getIdentity();
   if(!user||typeof user.user_uuid!=='string'||!uuid.test(user.user_uuid)||!user.email||user.service_token_status||user.service_token_id)
    return text('A signed-in trainer is required.',403);
   // The trusted Access identity is the only source of the account partition.
   const store=env.PILOT_COLLECTIONS.get(env.PILOT_COLLECTIONS.idFromName('pilot:v1:'+user.user_uuid.toLowerCase()));
   if(request.method==='GET'&&url.pathname==='/'){
    const state=await store.fetch('https://pilot-storage/state');
    if(!state.ok)return text('Could not load this account.',503);
    return text(renderPilot(await state.json()),200,{'content-type':'text/html; charset=utf-8'});
   }
   if(request.method!=='POST'||!['/trainer','/pokemon'].includes(url.pathname))return text('Not found.',404);
   if(request.headers.get('origin')!==env.ACCOUNT_ORIGIN)return text('This change must come from the account pilot.',403);
   const profile=url.pathname==='/trainer';
   const fields=await form(request,profile?['name','level','revision']:['name','form','cp','id']);
   if(!fields)return text('Invalid form. Return to the account pilot and try again.',400);
   const name=fields.get('name').trim();
   let data;
   if(profile){
    const rawLevel=fields.get('level'),level=rawLevel===''?null:int(rawLevel,1,80),revision=int(fields.get('revision'),0,Number.MAX_SAFE_INTEGER-1);
    if(name.length>48||(rawLevel!==''&&level===null)||revision===null)return text('Check the trainer name and level.',400);
    data={name,level,revision};
   }else{
    const id=fields.get('id'),formName=fields.get('form').trim(),cp=int(fields.get('cp'),10,100000);
    if(!uuid.test(id)||!name||name.length>64||formName.length>48||cp===null)return text('Check the Pokémon name, form and CP.',400);
    data={id,name,form:formName,cp};
   }
   const saved=await store.fetch('https://pilot-storage'+url.pathname,{method:'POST',body:JSON.stringify(data)});
   if(saved.status===409)return text('Another tab changed this account or the test collection is full. Go back and reload before trying again.',409);
   if(!saved.ok)return text('Could not save this change.',503);
   return text(null,303,{location:'/'});
  }catch{
   return text('Account pilot temporarily unavailable.',503);
  }
 }
};

export class PilotCollection {
 constructor(state){
  this.sql=state.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, level INTEGER, revision INTEGER NOT NULL)');
  this.sql.exec('INSERT OR IGNORE INTO profile VALUES (1, ?, NULL, 0)','');
  this.sql.exec('CREATE TABLE IF NOT EXISTS pokemon (id TEXT PRIMARY KEY, name TEXT NOT NULL, form TEXT NOT NULL, cp INTEGER NOT NULL)');
 }
 async fetch(request){
  const route=new URL(request.url).pathname;
  if(request.method==='GET'&&route==='/state')
   return Response.json({profile:this.sql.exec('SELECT name, level, revision FROM profile WHERE id=1').one(),
    records:this.sql.exec('SELECT name, form, cp FROM pokemon ORDER BY rowid DESC').toArray()});
  if(request.method!=='POST'||!['/trainer','/pokemon'].includes(route))return new Response(null,{status:404});
  const item=await request.json();
  if(route==='/trainer'){
   const updated=this.sql.exec('UPDATE profile SET name=?, level=?, revision=revision+1 WHERE id=1 AND revision=? RETURNING revision',item.name,item.level,item.revision).toArray();
   return new Response(null,{status:updated.length?204:409});
  }
  // Retry of the same form is harmless; existing test entries are never overwritten.
  const existing=this.sql.exec('SELECT 1 FROM pokemon WHERE id=?',item.id).toArray();
  if(existing.length)return new Response(null,{status:204});
  const saved=this.sql.exec('INSERT INTO pokemon (id,name,form,cp) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM pokemon)<300 RETURNING id',item.id,item.name,item.form,item.cp).toArray();
  return new Response(null,{status:saved.length?204:409});
 }
}
