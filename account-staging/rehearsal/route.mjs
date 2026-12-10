// Internal synthetic rehearsal handler. Public authorization remains in the staging Worker.
import {Buffer} from 'node:buffer';
import {CHUNK} from './core.mjs';
import {fixtureChunk,importLabChunk} from './fixture.mjs';
import {REHEARSAL_SPEC,IMPORT_LAB_SPEC} from '../bundle.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const privacy={'cache-control':'private, no-store','x-content-type-options':'nosniff',
 'content-security-policy':"default-src 'none'; frame-ancestors 'none'"};
const json=(body,status=200)=>Response.json(body,{status,headers:privacy});
const deny=(status,error)=>json({error},status);
const safeInteger=s=>/^(0|[1-9]\d{0,15})$/.test(s??'')&&Number.isSafeInteger(Number(s));
export const readLimit=async request=>{
  const declared=request.headers.get('content-length');
  if(declared!==null&&(!safeInteger(declared)||Number(declared)>CHUNK))return null;
  if(!request.body)return null;
  const reader=request.body.getReader(), pieces=[];
  let length=0, timer, ended=false;
  try{
    const result=await Promise.race([(async()=>{
      for(;;){
        const chunk=await reader.read();
        if(chunk.done){ended=true;return length?Buffer.concat(pieces,length):null;}
        length+=chunk.value.byteLength;
        if(length>CHUNK)return null;
        pieces.push(chunk.value);
      }
    })(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),5000)})]);
    return result;
  }catch{return null;}
  finally{clearTimeout(timer);if(ended)reader.releaseLock();else void reader.cancel().catch(()=>{});}
};
export async function isEmpty(request){
 const length=request.headers.get('content-length');
 if(length!==null&&length!=='0')return false;
 if(!request.body)return true;
 const reader=request.body.getReader();let timer;
 try{
  return await Promise.race([
   (async()=>{for(;;){const {done,value}=await reader.read();if(done)return true;if(value.byteLength)return false;}})(),
   new Promise(resolve=>{timer=setTimeout(()=>resolve(false),2000)})
  ]);
 }catch{return false;}finally{clearTimeout(timer);void reader.cancel().catch(()=>{});}
}
export function createSyntheticRoute(store){
  return async function route(request){
    const url=new URL(request.url),method=request.method, lab=url.pathname.startsWith('/import-lab/');
    const path=lab?'/rehearsal/'+url.pathname.slice('/import-lab/'.length):url.pathname;
    const {specs,addition}=lab?IMPORT_LAB_SPEC:REHEARSAL_SPEC;
    if(url.origin!=='https://rehearsal-storage'||!path.startsWith('/rehearsal/'))return deny(404,'Fixture path unavailable.');
    try{
      if(method==='GET'&&path==='/rehearsal/state')return json(store.read());
      if(method==='GET'&&path==='/rehearsal/pending'){
        return json({pending:store.pending(store.read().revision,specs)});
      }
      if(method==='POST'&&path==='/rehearsal/begin'){
        const revision=url.searchParams.get('revision');
        if(!safeInteger(revision)||!await isEmpty(request))return deny(400,'Only the built-in sample and its preview revision are accepted.');
        const pending=store.pending(Number(revision),specs);
        if(pending)return json(pending);
        const token=store.start(Number(revision),specs,addition);
        return json({token,specs,parts:0},201);
      }
      if(method==='GET'&&path==='/rehearsal/fixture'){
        const id=url.searchParams.get('i'),seq=url.searchParams.get('seq');
        if(!safeInteger(id)||Number(id)>=specs.length||!safeInteger(seq)||Number(seq)>=specs[Number(id)].chunks.length)return deny(404,'Fixture part unavailable.');
        return new Response((lab?importLabChunk:fixtureChunk)(Number(id),Number(seq)),{headers:{...privacy,'content-type':'application/octet-stream'}});
      }
      const batch=/^\/rehearsal\/batch\/([a-f0-9-]{36})\/(chunk|commit)$/.exec(path);
      if(batch&&UUID.test(batch[1])){
        if(method==='POST'&&batch[2]==='commit'){
          if(!await isEmpty(request))return deny(400,'Commit accepts only the reviewed sample token.');
          return json({revision:store.commit(batch[1])});
        }
        if(method==='PUT'&&batch[2]==='chunk'){
          const id=url.searchParams.get('id'),seq=url.searchParams.get('seq');
          if(!id||!specs.some(p=>p.key===id)||!safeInteger(seq)||
            request.headers.get('content-type')!=='application/octet-stream')return deny(400,'Invalid fixture piece.');
          const data=await readLimit(request);
          if(!data)return deny(400,'Incomplete or oversized fixture piece.');
          return json({result:store.accept(batch[1],id,Number(seq),data)});
        }
      }
      if(lab&&method==='POST'&&path==='/rehearsal/rename-sample-hunt'){
        const revision=url.searchParams.get('revision');
        if(!safeInteger(revision)||!await isEmpty(request))return deny(400,'Only the built-in edit is accepted.');
        return json({revision:store.renameLabHunt(Number(revision))});
      }
      if(method==='GET'&&path==='/rehearsal/photo'){
        const key=url.searchParams.get('id'),revision=url.searchParams.get('revision'), current=store.read();
        if(!safeInteger(revision)||Number(revision)!==current.revision)return deny(409,'Open the current revision before reading photos.');
        const entry=current.photos.find(p=>p.key===key);
        if(!entry)return deny(404,'This sample photo has not been published.');
        const rows=store.getPhoto(key);
        const body=new ReadableStream({
          pull(controller){const row=rows.next();if(row.done)controller.close();else controller.enqueue(row.value.bytes);},
          cancel(){rows.return();}
        });
        return new Response(body,{headers:{...privacy,'content-length':String(entry.size),'content-type':'image/heic'}});
      }
      return deny(404,'Rehearsal path unavailable.');
    }catch(e){
      if(/stale revision/i.test(e.message))return deny(409,'The saved collection changed.');
      if(/unknown or expired batch/i.test(e.message))return deny(404,'The fixture token is unavailable.');
      if(/incomplete|chunk does not match|too many pending/i.test(e.message))return deny(409,'The fixture is incomplete or not a match.');
      return deny(400,'The rehearsal step was not accepted.');
    }
  }
}
