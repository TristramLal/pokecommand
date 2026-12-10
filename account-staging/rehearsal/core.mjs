// Local-only model of one trainer's Durable Object. No HTTP routes or deployed bindings.
import {createHash, randomUUID} from 'node:crypto';
import {Buffer} from 'node:buffer';
const MiB=1024**2;
export const CHUNK=256*1024, MAX_BATCH=24*MiB;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const reject=(why)=>{throw Error(why)};
const groups=['pokemon','hunts','teams'];
const clean=s=>typeof s==='string'&&s.length>0&&s.length<=120;
function plannedMetadata(current,addition){
  if(!addition||Object.keys(addition).sort().join(',')!=='hunts,pokemon,teams'||
    !groups.every(k=>Array.isArray(addition[k])&&current[k].length+addition[k].length<=300))
    reject('invalid metadata plan');
  for(const k of groups){
    const ids=new Set(current[k].map(p=>p.id));
    for(const row of addition[k]){
      if(!row||!clean(row.id)||ids.has(row.id))reject('conflicting '+k+' identity');
      ids.add(row.id);
    }
  }
  const pokemon=new Set([...current.pokemon,...addition.pokemon].map(p=>p.id));
  const identity=t=>JSON.stringify([t.kind,t.boss?.trim().toLowerCase(),t.lineupName?.trim().toLowerCase()]);
  const teamKeys=new Set(current.teams.map(identity));
  for(const t of addition.teams){
    if(!['Standard','Shadow','Mega'].includes(t.kind)||!clean(t.boss?.trim())||
       !clean(t.lineupName?.trim())||!Array.isArray(t.memberIds)||t.memberIds.length<1||
       t.memberIds.length>6||new Set(t.memberIds).size!==t.memberIds.length||
       !t.memberIds.every(id=>pokemon.has(id)))reject('unresolved or invalid team');
    const key=identity(t);
    if(teamKeys.has(key))reject('conflicting raid lineup name');
    teamKeys.add(key);
  }
  const plan=JSON.stringify(Object.fromEntries(groups.map(k=>[k,[...current[k],...addition[k]]])));
  if(Buffer.byteLength(plan)>CHUNK)reject('metadata exceeds size limit');
  return {pokemon,plan};
}
export function manifestPhoto(key,mime,bytes){
  const chunks=[];
  for(let offset=0;offset<bytes.length;offset+=CHUNK)chunks.push(hash(bytes.subarray(offset,offset+CHUNK)));
  return {key,mime,size:bytes.length,sha:hash(bytes),chunks};
}
export class SampleCore {
  constructor(driver){
    this.driver=driver;
    driver.init(`
      CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, metadata TEXT NOT NULL);
      INSERT OR IGNORE INTO state VALUES(1,0,'{"pokemon":[],"hunts":[],"teams":[]}');
      CREATE TABLE IF NOT EXISTS batches(token TEXT PRIMARY KEY, base INTEGER NOT NULL, manifest TEXT NOT NULL, metadata TEXT NOT NULL, expires INTEGER NOT NULL, committed INTEGER);
      CREATE TABLE IF NOT EXISTS chunks(token TEXT NOT NULL REFERENCES batches(token) ON DELETE CASCADE, p TEXT NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(token,p,n));
      CREATE TABLE IF NOT EXISTS photos(key TEXT PRIMARY KEY, token TEXT NOT NULL REFERENCES batches(token), mime TEXT NOT NULL, size INTEGER NOT NULL, sha TEXT NOT NULL);
    `);
  }
  query(sql,...args){return this.driver.query(sql,...args)}
  execute(sql,...args){return this.driver.execute(sql,...args)}
  read(){
    const {revision,metadata}=this.query('SELECT revision, metadata FROM state WHERE id=1');
    return {revision,metadata:JSON.parse(metadata),photos:[...this.driver.rows('SELECT key,mime,size,sha FROM photos ORDER BY key')].map(p=>({...p}))};
  }
  start(expected,manifest,addition,now=Date.now()){
    const current=this.read();
    if(!Number.isSafeInteger(expected)||expected!==current.revision)reject('stale revision');
    this.prune(now);
    if(this.query('SELECT COUNT(*) AS n FROM batches WHERE committed IS NULL').n>=2)reject('too many pending batches');
    if(!Array.isArray(manifest)||manifest.length<1||manifest.length>300)reject('invalid photo manifest');
    const {pokemon,plan}=plannedMetadata(current.metadata,addition);
    const existing=new Set(current.photos.map(p=>p.key));
    const ids=new Set();let total=0;
    for(const p of manifest){
      if(typeof p.key!=='string'||!p.key||p.key.length>120||ids.has(p.key)||!pokemon.has(p.key)||existing.has(p.key)||
        typeof p.mime!=='string'||p.mime.length>150||!Number.isSafeInteger(p.size)||
        p.size<1||p.size>8*MiB||!(/^[a-f0-9]{64}$/).test(p.sha)||!Array.isArray(p.chunks)||
        p.chunks.length!==Math.ceil(p.size/CHUNK)||!p.chunks.every(h=>/^[a-f0-9]{64}$/.test(h)))reject('invalid photo manifest');
      total+=p.size; ids.add(p.key);
    }
    if(total>MAX_BATCH)reject('batch exceeds 24 MiB');
    const token=randomUUID();
    this.execute('INSERT INTO batches VALUES(?,?,?,?,?,NULL)',token,expected,JSON.stringify(manifest),plan,now+3600000);
    return token;
  }
  pending(expected,manifest,now=Date.now()){
    if(expected!==this.read().revision)return null;
    const b=this.query('SELECT token FROM batches WHERE base=? AND manifest=? AND committed IS NULL AND expires>? ORDER BY rowid DESC LIMIT 1',expected,JSON.stringify(manifest),now);
    if(!b)return null;
    const accepted=new Set([...this.driver.rows('SELECT p,n FROM chunks WHERE token=?',b.token)].map(row=>JSON.stringify([row.p,row.n])));
    let parts=0;
    for(const photo of manifest){
      for(let n=0;n<photo.chunks.length;n++){
        if(!accepted.has(JSON.stringify([photo.key,n])))return {token:b.token,specs:manifest,parts};
        parts++;
      }
    }
    return {token:b.token,specs:manifest,parts};
  }
  batch(token,now){
    const b=this.query('SELECT * FROM batches WHERE token=?',token);
    if(!b||b.committed===null&&b.expires<=now)reject('unknown or expired batch');
    return b;
  }
  accept(token,key,n,bytes,now=Date.now()){
    const b=this.batch(token,now);
    if(b.committed!==null)reject('already committed');
    if(b.base!==this.read().revision)reject('stale revision');
    const p=JSON.parse(b.manifest).find(x=>x.key===key);
    if(!p||!Number.isInteger(n)||n<0||n>=p.chunks.length)reject('invalid chunk position');
    const expected=Math.min(CHUNK,p.size-n*CHUNK);
    if(!(bytes instanceof Uint8Array)||bytes.length!==expected||hash(bytes)!==p.chunks[n])reject('chunk does not match manifest');
    const result=this.execute('INSERT OR IGNORE INTO chunks VALUES(?,?,?,?)',token,key,n,bytes);
    return result.changes===1?'stored':'already stored';
  }
  commit(token,now=Date.now()){
    if(!Number.isSafeInteger(now))reject('commit accepts no new metadata');
    return this.driver.transaction(()=>{
      const b=this.batch(token,now);
      if(b.committed!==null)return b.committed;
      const current=this.read();
      if(current.revision!==b.base)reject('stale revision');
      const manifest=JSON.parse(b.manifest);
      const existing=new Set(current.photos.map(p=>p.key));
      for(const p of manifest){
        if(existing.has(p.key))reject('photo would replace existing bytes');
        const digest=createHash('sha256'); let count=0, length=0;
        for(const row of this.driver.rows('SELECT n,bytes FROM chunks WHERE token=? AND p=? ORDER BY n',token,p.key)){
          if(row.n!==count++)reject('incomplete photo');
          const bytes=new Uint8Array(row.bytes);digest.update(bytes);length+=bytes.byteLength;
        }
        if(count!==p.chunks.length||length!==p.size||digest.digest('hex')!==p.sha)reject('incomplete or inconsistent photo');
        this.execute('INSERT INTO photos VALUES(?,?,?,?,?)',p.key,token,p.mime,p.size,p.sha);
      }
      const result=this.execute('UPDATE state SET revision=revision+1,metadata=? WHERE id=1 AND revision=?',b.metadata,b.base);
      if(result.changes!==1)reject('stale revision');
      this.execute('UPDATE batches SET committed=? WHERE token=?',b.base+1,token);
      return b.base+1;
    });
  }
  // Fixed synthetic action only. No browser-supplied metadata or photo writes.
  renameLabHunt(expected){
    return this.driver.transaction(()=>{
      const current=this.read();
      const match=current.metadata.hunts.find(h=>h.id==='import-lab-hunt');
      if(match?.name==='Renamed sample hunt' && current.revision===expected+1)return current.revision;
      if(current.revision!==expected)reject('stale revision');
      if(!match||match.name!=='Sample hunt')reject('sample edit unavailable');
      const metadata={...current.metadata,hunts:current.metadata.hunts.map(h=>
        h.id===match.id?{...h,name:'Renamed sample hunt'}:h)};
      const result=this.execute('UPDATE state SET revision=revision+1,metadata=? WHERE id=1 AND revision=?',JSON.stringify(metadata),expected);
      if(result.changes!==1)reject('stale revision');
      return expected+1;
    });
  }
  getPhoto(key){
    const p=this.query('SELECT token FROM photos WHERE key=?',key);
    if(!p)return null;
    // Do not hold a SQL cursor across streaming awaits. Committed photo chunks are immutable.
    const self=this;
    return (function*(){
      for(let n=0;;n++){
        const row=self.query('SELECT bytes FROM chunks WHERE token=? AND p=? AND n=?',p.token,key,n);
        if(!row)return;
        yield {bytes:new Uint8Array(row.bytes)};
      }
    })();
  }
  prune(now=Date.now()){
    return this.execute('DELETE FROM batches WHERE committed IS NULL AND expires<=?',now).changes;
  }

}
