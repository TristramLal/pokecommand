const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const cloud=require('../cloud-backup-core.js');
const pokemon=[{id:'fixture',name:'Synthetic Pikachu',cp:999}];
const url='https://backup.example/v1/pokemon',origin='https://test.example';
test('encrypted backups contain no readable Pokémon and fail with another key',async()=>{
 const recovery=cloud.newKey(),pair=await cloud.keys(recovery),again=await cloud.keys(recovery),wrong=await cloud.keys(cloud.newKey());
 assert.equal(pair.token,again.token);
 assert.notEqual(pair.token,recovery);
 assert.equal(await cloud.fingerprint(pair.token),createHash('sha256').update(pair.token).digest('hex'));
 const raw=await cloud.encode(pokemon,pair.aes);
 assert.doesNotMatch(Buffer.from(raw).toString(),/Pikachu|999/);
 assert.deepEqual(await cloud.decode(raw,again.aes),pokemon);
 await assert.rejects(()=>cloud.decode(raw,wrong.aes),/could not be opened/);
 raw[25]^=1;
 await assert.rejects(()=>cloud.decode(raw,pair.aes),/could not be opened/);
 await assert.rejects(()=>cloud.encode([],pair.aes),/empty collection/);
});
test('queues committed records, coalesces pending changes, and retries network failures',async()=>{
 const calls=[],states=[],checkpoints=[];
 let online=false;
 const nextTag='"'+('b'.repeat(32))+'"';
 const firstTag='"'+('a'.repeat(32))+'"';
 const queue=cloud.createBackupQueue({upload:async(p,rev)=>{
  calls.push([p,rev]);
  if(!online)throw new Error('offline');
  return {etag:nextTag};
 },checkpoint:async item=>checkpoints.push(item),notify:x=>states.push(x.state)},{etag:firstTag});
 queue.offer([]);
 await queue.flush();
 assert.equal(calls.length,0);
 queue.offer(pokemon);
 await queue.flush();
 assert.equal(states.at(-1),'retry');
 assert.equal(checkpoints.length,0);
 const next=[...pokemon,{id:'2',name:'Charizard'}];
 queue.offer(next);
 online=true;
 await queue.flush();
 assert.deepEqual(calls,[[pokemon,firstTag],[next,firstTag]]);
 assert.deepEqual(checkpoints,[{etag:nextTag,digest:createHash('sha256').update(JSON.stringify(next)).digest('hex')}]);
 assert.equal(states.at(-1),'saved');
 queue.offer(next);
 await queue.flush();
 assert.equal(calls.length,2);
});
test('holds automatic writes after another backup session wins',async()=>{
 let attempts=0,state='';
 const queue=cloud.createBackupQueue({
  upload:async()=>{attempts++;throw Object.assign(Error('Conflict'),{code:'BACKUP_CONFLICT'})},
  checkpoint:async()=>assert.fail('Never acknowledge conflicted writes'),
  notify:x=>{state=x.state},
 },{etag:null});
 queue.offer(pokemon);
 await queue.flush();
 queue.offer([...pokemon,{id:'3',name:'Bulbasaur'}]);
 await queue.flush();
 assert.equal(attempts,1);
 assert.equal(state,'conflict');
});

test('cloud transport restricts URLs and uses conditional writes',async()=>{
 const credential=await cloud.keys(cloud.newKey());
 const fetcher=async(u,opts)=>{
  assert.equal(u,url);
  assert.equal(opts.redirect,'error');
  assert.equal(opts.headers['If-None-Match'],'*');
  assert.doesNotMatch(Buffer.from(opts.body).toString(),/Synthetic Pikachu/);
  return new Response(null,{status:201,headers:{etag:'"'+('a'.repeat(32))+'"'}});
 };
 await cloud.storeRemote(url,credential,pokemon,null,fetcher);
 await assert.rejects(()=>cloud.storeRemote('http://backup.example/v1/pokemon',credential,pokemon,null,fetcher),/Invalid private/);
 await assert.rejects(()=>cloud.storeRemote(url,credential,pokemon,'wrong-etag',fetcher),/previous backup/);
});
