import {randomUUID,createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {CHUNK,hash,mimeOf,planImport,planPhotoEdit} from './plan.mjs';

const HOUR=3600000;
const base=x=>Number.isSafeInteger(x)&&x>=0;
const fail=(status,message)=>Object.assign(Error(message),{status});
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export class ImportStore {
 constructor(storage,{originalsOnly=false}={}){
  this.originalsOnly=originalsOnly;
  this.storage=storage;
  this.sql=storage.sql;
  // initialise only on importer use; regular read/write lazily inspects any existing sidecar
 }
 init(){
  for(const ddl of [
   'CREATE TABLE IF NOT EXISTS stage_import_batch (token TEXT PRIMARY KEY, base INTEGER NOT NULL, fingerprint TEXT NOT NULL, next TEXT NOT NULL, photos TEXT NOT NULL, expires INTEGER NOT NULL, published INTEGER)',
   'CREATE TABLE IF NOT EXISTS stage_import_part (token TEXT NOT NULL REFERENCES stage_import_batch(token) ON DELETE CASCADE, id TEXT NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(token,id,n))',
   'CREATE TABLE IF NOT EXISTS stage_import_photo (id TEXT PRIMARY KEY, token TEXT NOT NULL REFERENCES stage_import_batch(token), type TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS stage_photo_retired (token TEXT NOT NULL, id TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(token,id))'
  ]) this.sql.exec(ddl);
 }
 one(q,...a){return this.sql.exec(q,...a).toArray()[0]}
 rows(q,...a){return this.sql.exec(q,...a).toArray()}
 photoRows(){
  if(!this.one("SELECT name FROM sqlite_master WHERE type='table' AND name='stage_import_photo'"))return [];
  return this.rows('SELECT id,type,mime,size,sha FROM stage_import_photo ORDER BY id');
 }
 bytes(id){
  const p=this.one('SELECT * FROM stage_import_photo WHERE id=?',id);
  if(!p)return null;
  const query=this.one.bind(this);
  let n=0;
  return {p,body:new ReadableStream({pull(c){
   const chunk=query('SELECT bytes FROM stage_import_part WHERE token=? AND id=? AND n=?',p.token,p.id,n++);
   if(!chunk)c.close();else c.enqueue(new Uint8Array(chunk.bytes));
  }})};
 }
 current(){
  const r=this.one('SELECT revision,snapshot FROM staging_v1 WHERE id=1');
  return {revision:r.revision,snapshot:JSON.parse(r.snapshot)};
 }
 plan(body){
  if(!base(body?.revision)||!body?.source)throw fail(400,'Invalid import preview.');
  const now=this.current();
  if(body.revision!==now.revision)throw fail(409,'Staging changed. Refresh and check again.');
  const result=planImport(now.snapshot,this.photoRows(),body.source);
  return {...result, fingerprint:hash(JSON.stringify([body.revision,body.source]))};
 }
 begin(body){
  this.init();
  return this.storage.transactionSync(()=>{
   const {next,added,fingerprint}=this.plan(body);
   if(body.review!==fingerprint)throw fail(409,'Open and review the current preview first.');
   if(!Object.values(added).some(x=>x.length))throw fail(409,'Nothing new to add.');
   const now=Date.now();
   this.prune(now);
   const pending=this.one('SELECT token,fingerprint FROM stage_import_batch WHERE base=? AND published IS NULL',body.revision);
   if(pending?.fingerprint===fingerprint)return {token:pending.token,photoIds:added.photos.map(p=>p.id)};
   if(pending)throw fail(409,'Another import is already pending for this revision. Try again after it expires.');
   if(this.one('SELECT COUNT(*) AS n FROM stage_import_batch WHERE published IS NULL').n>=2)throw fail(409,'An earlier unfinished import is still expiring.');
   const token=randomUUID();
   this.sql.exec('INSERT INTO stage_import_batch VALUES(?,?,?,?,?,?,NULL)',token,body.revision,fingerprint,JSON.stringify(next),JSON.stringify(added.photos),now+HOUR);
   return {token,photoIds:added.photos.map(p=>p.id)};
  });
 }
 beginPhotoEdit(body){
  this.init();
  return this.storage.transactionSync(()=>{
   const now=Date.now();
   const fingerprint='edit:'+hash(JSON.stringify(body));
   const earlier=this.one('SELECT token,published FROM stage_import_batch WHERE base=? AND fingerprint=?',body.revision,fingerprint);
   if(earlier?.published!=null)return {token:earlier.token,revision:earlier.published};
   const current=this.current();
   if(body.revision!==current.revision)throw fail(409,'Another session saved newer data. Reload staging before trying again.');
   this.prune(now);
   const {next,changed}=planPhotoEdit(current.snapshot,this.photoRows(),body.snapshot,body.photos,{allowFirst:this.originalsOnly});
   const pending=this.one('SELECT token,fingerprint FROM stage_import_batch WHERE base=? AND published IS NULL',body.revision);
   if(pending?.fingerprint===fingerprint)return {token:pending.token};
   if(pending)throw fail(409,'Another save is pending. Retry that save or wait for it to expire.');
   if(this.one('SELECT COUNT(*) AS n FROM stage_import_batch WHERE published IS NULL').n>=2)
    throw fail(409,'An earlier unfinished save is still expiring.');
   const token=randomUUID();
   this.sql.exec('INSERT INTO stage_import_batch VALUES(?,?,?,?,?,?,NULL)',token,body.revision,fingerprint,JSON.stringify(next),JSON.stringify(changed),now+HOUR);
   return {token};
  });
 }
 assertPhotoBatch(token,edit){
  const row=this.batch(token);
  if(row.fingerprint.startsWith('edit:')!==edit)throw fail(404,'That save is not available here.');
 }
 prune(now=Date.now()){
  // Keep a previous original briefly for photo reads already in progress.
  this.sql.exec('DELETE FROM stage_import_part WHERE EXISTS (SELECT 1 FROM stage_photo_retired r WHERE r.token=stage_import_part.token AND r.id=stage_import_part.id AND r.expires<=?)',now);
  this.sql.exec('DELETE FROM stage_photo_retired WHERE expires<=?',now);
  this.sql.exec("DELETE FROM stage_import_batch WHERE published IS NOT NULL AND expires<=? AND NOT EXISTS (SELECT 1 FROM stage_import_part p WHERE p.token=stage_import_batch.token) AND NOT EXISTS (SELECT 1 FROM stage_import_photo f WHERE f.token=stage_import_batch.token)",now);
  this.sql.exec('DELETE FROM stage_import_part WHERE token IN (SELECT token FROM stage_import_batch WHERE published IS NULL AND expires<=?)',now);
  this.sql.exec('DELETE FROM stage_import_batch WHERE published IS NULL AND expires<=?',now);
 }
 async scheduleCleanup(){
  if(typeof this.storage.setAlarm!=='function')return;
  const deadline=this.one('SELECT MIN(expires) AS earliest FROM (SELECT expires FROM stage_import_batch WHERE published IS NULL UNION ALL SELECT expires FROM stage_photo_retired)')?.earliest;
  if(deadline!==null&&deadline!==undefined)await this.storage.setAlarm(deadline);
 }
 async cleanup(){
  this.init();
  this.storage.transactionSync(()=>this.prune());
  await this.scheduleCleanup();
 }
 batch(token){
  const row=this.one('SELECT * FROM stage_import_batch WHERE token=?',token);
  if(!row||(row.published===null&&row.expires<=Date.now()))throw fail(404,'This import is no longer available.');
  return row;
 }
 cancel(token,edit=false){
  return this.storage.transactionSync(()=>{
   const row=this.one('SELECT published,fingerprint FROM stage_import_batch WHERE token=?',token);
   if(!row)return {cancelled:true};
   if(row.fingerprint.startsWith('edit:')!==edit)throw fail(404,'That save is not available here.');
   if(row.published!==null)throw fail(409,'This import was already published. Refresh to see it.');
   this.sql.exec('DELETE FROM stage_import_part WHERE token=?',token);
   this.sql.exec('DELETE FROM stage_import_batch WHERE token=?',token);
   return {cancelled:true};
  });
 }
 part(token,id,n,bytes){
  const b=this.batch(token), current=this.current();
  if(b.published!==null||b.base!==current.revision)throw fail(409,'The destination changed. Start with a new review.');
  const p=JSON.parse(b.photos).find(x=>x.id===id);
  if(!p||!base(n)||n>=p.chunks.length||bytes.length!==Math.min(CHUNK,p.size-n*CHUNK)||hash(bytes)!==p.chunks[n])
   throw fail(400,'Photo bytes did not match the reviewed backup.');
  if(n===0&&!mimeOf(p,bytes))throw fail(415,'Unsupported photo format. Nothing was published.');
  const blob=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  this.sql.exec('INSERT OR IGNORE INTO stage_import_part VALUES(?,?,?,?)',token,id,n,blob);
  return {ok:true};
 }
 publish(token){
  return this.storage.transactionSync(()=>{
   const b=this.batch(token), current=this.current();
   if(b.published!==null)return {revision:b.published};
   if(b.base!==current.revision)throw fail(409,'The destination changed. Start with a new review.');
   for(const p of JSON.parse(b.photos)){
    const seen=createHash('sha256');
    let bytes=0,mime=null;
    for(let n=0;n<p.chunks.length;n++){
     const row=this.one('SELECT bytes FROM stage_import_part WHERE token=? AND id=? AND n=?',token,p.id,n);
     if(!row)throw fail(409,'The upload is incomplete. No items were added.');
     const chunk=Buffer.from(row.bytes);
     if(n===0)mime=mimeOf(p,chunk);
     seen.update(chunk);bytes+=chunk.length;
    }
    if(!mime||bytes!==p.size||seen.digest('hex')!==p.sha)throw fail(400,'Photo verification failed. No items were added.');
    if(b.fingerprint.startsWith('edit:')){
     const prior=this.one('SELECT token FROM stage_import_photo WHERE id=?',p.id);
     if(prior){
      this.sql.exec('INSERT INTO stage_photo_retired VALUES(?,?,?)',prior.token,p.id,Date.now()+HOUR);
      this.sql.exec('DELETE FROM stage_import_photo WHERE id=?',p.id);
     }
    }
    this.sql.exec('INSERT INTO stage_import_photo VALUES(?,?,?,?,?,?)',p.id,token,p.type,mime,p.size,p.sha);
   }
   const updated=this.one('UPDATE staging_v1 SET revision=revision+1,snapshot=? WHERE id=1 AND revision=? RETURNING revision',b.next,b.base);
   if(!updated)throw fail(409,'The destination changed. Start with a new review.');
   this.sql.exec('UPDATE stage_import_batch SET published=? WHERE token=?',updated.revision,token);
   // A successful records-only import does not retain an extra copy of the metadata.
   this.sql.exec("UPDATE stage_import_batch SET next='',photos='[]' WHERE token=?",token);
   return updated;
  });
 }
 edit(revision, proposed){
  return this.storage.transactionSync(()=>{
   const current=this.current();
   if(current.revision!==revision)throw fail(409,'A newer staging copy was saved. Reload before retrying.');
   const refs=this.photoRows();
   if(!refs.length&&!this.originalsOnly)throw fail(409,'Reload the staging collection before editing.');
   if(!proposed||!exact(proposed.photos,[])||(!proposed.collection&&!this.originalsOnly)||
      ![...refs,...current.snapshot.photos].every(p=>proposed.collection?.pokemon.some(x=>x.id===p.id)))
     throw fail(400,'This edit would detach a saved photo. Nothing was saved.');
   const serialized=JSON.stringify({...proposed,photos:current.snapshot.photos});
   if(this.originalsOnly&&Buffer.byteLength(serialized)>768*1024)throw fail(413,'Collection metadata exceeds the account beta limit. Nothing was saved.');
   const updated=this.one('UPDATE staging_v1 SET revision=revision+1,snapshot=? WHERE id=1 AND revision=? RETURNING revision',
    serialized,revision);
   if(!updated)throw fail(409,'Reload before retrying.');
   return updated;
  });
 }
}
