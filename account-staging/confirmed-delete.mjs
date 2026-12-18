// The public metadata validator and the signed-in account guard must run first.
// This storage step accepts only explicit deletion of existing, photo-linked records.
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'The appraisal deletion was not confirmed. Nothing was saved.');
const maxBytes=768*1024;
export function confirmedDeletePlan(current,stored,proposed,confirmed){
 if(!Array.isArray(confirmed)||!confirmed.length||confirmed.length>300||
    confirmed.some(id=>typeof id!=='string'||!id||id.length>200)||new Set(confirmed).size!==confirmed.length||
    !Array.isArray(proposed?.collection?.pokemon)||!Array.isArray(proposed?.photos)||proposed.photos.length)throw bad();
 const oldIds=new Set(current.collection?.pokemon.map(record=>record.id)??[]);
 const newIds=new Set(proposed.collection.pokemon.map(record=>record.id));
 const linked=new Set([...stored,...current.photos].map(photo=>photo.id));
 const detached=[...linked].filter(id=>!newIds.has(id));
 const requested=new Set(confirmed);
 if(confirmed.some(id=>!oldIds.has(id)||!linked.has(id)||newIds.has(id))||
    detached.length!==requested.size||detached.some(id=>!requested.has(id)))throw bad();
 return {next:{...proposed,photos:current.photos.filter(photo=>!requested.has(photo.id))},retire:stored.filter(photo=>requested.has(photo.id)).map(photo=>photo.id)};
}
export function writeConfirmedDelete(importer,revision,proposed,confirmed){
 return importer.storage.transactionSync(()=>{
  const current=importer.current();
  if(current.revision!==revision)throw fail(409,'Another session saved newer data. Nothing was deleted.');
  const {next,retire}=confirmedDeletePlan(current.snapshot,importer.photoRows(),proposed,confirmed);
  const serialized=JSON.stringify(next);
  if(new TextEncoder().encode(serialized).length>maxBytes)throw fail(413,'Collection metadata exceeds the account limit. Nothing was saved.');
  for(const id of retire){
   const photo=importer.one('SELECT token FROM stage_import_photo WHERE id=?',id);
   if(!photo)throw bad();
   // Same lifecycle as a replaced photo: immediately detach, retain bytes
   // briefly for in-flight reads, then let the existing storage alarm prune.
   importer.sql.exec('INSERT INTO stage_photo_retired VALUES(?,?,?)',photo.token,id,Date.now()+3600000);
   importer.sql.exec('DELETE FROM stage_import_photo WHERE id=?',id);
  }
  const updated=importer.one('UPDATE staging_v1 SET revision=revision+1,snapshot=? WHERE id=1 AND revision=? RETURNING revision',serialized,revision);
  if(!updated)throw fail(409,'Another session saved newer data. Nothing was deleted.');
  return updated;
 });
}

export const confirmedDeleteHeader='x-pc-confirmed-delete';
export function readConfirmedDeleteHeader(value){
 if(typeof value!=='string'||!value||value.length>6000)throw bad();
 const ids=JSON.parse(decodeURIComponent(value));
 if(!Array.isArray(ids)||!ids.length||ids.length>300||
    ids.some(id=>typeof id!=='string'||!id||id.length>200)||new Set(ids).size!==ids.length)throw bad();
 return ids;
}
export async function serveConfirmedDelete(request,importer){
 const u=new URL(request.url);
 if(u.origin!=='https://staging-storage'||u.pathname!=='/confirmed-delete')return null;
 const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; frame-ancestors 'none'"};
 if(request.method!=='PUT'||u.search||!importer?.originalsOnly)return Response.json({error:'Not found.'},{status:404,headers});
 try{
  const ids=readConfirmedDeleteHeader(request.headers.get(confirmedDeleteHeader));
  const {revision,snapshot}=await request.json();
  if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)throw bad();
  const result=writeConfirmedDelete(importer,revision,snapshot,ids);
  // Cleanup is best effort after commit: inability to wake an alarm must never
  // report an already committed deletion as failed.
  try{await importer.scheduleCleanup()}catch{}
  return Response.json(result,{headers});
 }catch(e){
  return Response.json({error:e.status?e.message:'Could not verify the deletion. Check the saved account before retrying.'},{status:e.status??500,headers});
 }
}
