(function(root){
 'use strict';
 const codec=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
 const maxBytes=1024*1024;
 const hex=bytes=>[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
 const unhex=str=>Uint8Array.from(str.match(/../g),b=>parseInt(b,16));
 const format='pokecommand-cloud-pokemon-v1';
 function snapshot(records){
  if(!Array.isArray(records)||records.length>10000)throw Error('Invalid Pokémon collection.');
  const ids=new Set();
  for(const p of records){
   if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.id!=='string'||!p.id.trim()||p.id.length>180||ids.has(p.id)||
      typeof p.name!=='string'||!p.name.trim()||p.name.length>180||Object.values(p).some(x=>x!==null&&!['string','boolean','number'].includes(typeof x)))throw Error('Invalid Pokémon record.');
   ids.add(p.id);
  }
  return {format,pokemon:records};
 }
 const newKey=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
 async function keys(recoveryKey){
  if(typeof recoveryKey!=='string'||!/^[0-9a-f]{64}$/.test(recoveryKey))throw Error('Invalid recovery key.');
  const seed=await crypto.subtle.importKey('raw',unhex(recoveryKey),'HKDF',false,['deriveBits','deriveKey']);
  const domain=info=>({name:'HKDF',hash:'SHA-256',salt:codec.encode(format),info:codec.encode(info)});
  return {
   aes:await crypto.subtle.deriveKey(domain('encryption'),seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']),
   token:hex(new Uint8Array(await crypto.subtle.deriveBits(domain('authorization'),seed,256))),
  };
 }
 async function fingerprint(token){
  if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))throw Error('Invalid backup token.');
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',codec.encode(token))));
 }
 const recordDigest=async records=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',codec.encode(JSON.stringify(snapshot(records).pokemon)))));
 async function encode(records,aes){
  if(!records.length)throw Error('An empty collection cannot replace a backup.');
  const data=codec.encode(JSON.stringify(snapshot(records)));
  if(data.byteLength>maxBytes-29)throw Error('Pokémon records exceed the cloud backup limit.');
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:codec.encode(format)},aes,data));
  const wire=new Uint8Array(1+nonce.length+encrypted.length);
  wire[0]=1;wire.set(nonce,1);wire.set(encrypted,13);
  return wire;
 }
 async function decode(bytes,aes){
  if(!(bytes instanceof Uint8Array)||bytes.length<30||bytes.length>maxBytes||bytes[0]!==1)throw Error('Invalid encrypted backup.');
  let data;
  try{
   const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(1,13),additionalData:codec.encode(format)},aes,bytes.slice(13));
   data=JSON.parse(decoder.decode(raw));
  }catch{throw Error('Backup could not be opened with this recovery key.');}
  if(data?.format!==format||!Object.hasOwn(data,'pokemon'))throw Error('Unknown backup format.');
  return snapshot(data.pokemon).pokemon;
 }
 const knownTag=tag=>typeof tag==='string'&&/^"[0-9a-f]{32,64}"$/i.test(tag);
 function authURL(url){
  const end=new URL(url);
  if(end.protocol!=='https:'||end.username||end.password||end.search||end.hash||end.pathname!=='/v1/pokemon')throw Error('Invalid private backup endpoint.');
  return end.href;
 }
 async function fetchRemote(url,credential,fetcher=fetch){
  const res=await fetcher(authURL(url),{headers:{Authorization:'Bearer '+credential.token},cache:'no-store',redirect:'error'});
  if(res.status===404)return {etag:null,pokemon:null};
  const etag=res.headers.get('etag');
  if(!res.ok||!knownTag(etag)||Number(res.headers.get('Content-Length'))>maxBytes)throw Error('Could not read the remote backup.');
  return {etag,pokemon:await decode(new Uint8Array(await res.arrayBuffer()),credential.aes)};
 }
 async function storeRemote(url,credential,records,expected,fetcher=fetch){
  if(expected!==null&&!knownTag(expected))throw Error('Check the previous backup before saving.');
  const headers={Authorization:'Bearer '+credential.token,'Content-Type':'application/octet-stream'};
  headers[expected===null?'If-None-Match':'If-Match']=expected??'*';
  const res=await fetcher(authURL(url),{method:'PUT',headers,body:await encode(records,credential.aes),cache:'no-store',redirect:'error'});
  if(res.status===412)throw Object.assign(Error('A newer remote backup exists. Nothing was replaced.'),{code:'BACKUP_CONFLICT'});
  const etag=res.headers.get('etag');
  if(!res.ok||!knownTag(etag))throw Error('Could not confirm the remote backup.');
  return {etag};
 }
 // It is safe to queue only after the local collection write succeeds. The
 // underlying local collection is the retry source after a reload.
 function createBackupQueue({upload,checkpoint,notify=()=>{}},initial){
  let etag=initial.etag, last=initial.digest??null, pending=null, active=null;
  let conflict=false;
  function offer(pokemon){
   if(!pokemon.length)return;
   const serialized=JSON.stringify(snapshot(pokemon).pokemon);
   pending={serialized,pokemon:JSON.parse(serialized)};
   if(!conflict)notify({state:'pending'});
  }
  function flush(){
   if(active||conflict)return active;
   active=Promise.resolve().then(async()=>{
    while(pending){
     const item=pending;
     try{
      const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',codec.encode(item.serialized))));
      if(digest===last){if(pending===item)pending=null;continue}
      const next=await upload(item.pokemon,etag);
      etag=next.etag;
      await checkpoint({etag,digest});
      last=digest;
      if(pending===item)pending=null;
      notify({state:pending?'pending':'saved'});
     }catch(error){
      conflict=error?.code==='BACKUP_CONFLICT';
      notify({state:conflict?'conflict':'retry',error});
      break;
     }
    }
   }).finally(()=>{active=null});
   return active;
  }
  return {offer,flush};
 }
 const api={newKey,keys,fingerprint,encode,decode,fetchRemote,storeRemote,recordDigest,createBackupQueue,maxBytes};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.PokemonCloudBackup=api;
})(globalThis);
