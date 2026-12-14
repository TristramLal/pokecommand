import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{StagingCollection,createStagingWorker} from './worker.mjs';

const origin = 'https://staging.example.test';
const aud = 'staging-aud';
const identity = n => ({user_uuid: '550e8400-e29b-41d4-a716-44665544000' + n, email: 'sample'+n+'@example.test'});
const ctx = (user, audience=aud) => ({access:{aud:audience,getIdentity:async()=>user}});
const A = identity(0), B = identity(1);
function setup(){
  const stores = new Map(), names = [];
  function instance(id) {
    if (!stores.has(id)) {
      const db=new DatabaseSync(':memory:');
      stores.set(id,new StagingCollection({storage:{sql:{exec(query,...values) {
        const statement=db.prepare(query);
        if (!statement.columns().length) { statement.run(...values); return {toArray:()=>[]}; }
        const rows=statement.all(...values);
        return {toArray:()=>rows,one:()=>{assert.equal(rows.length,1);return rows[0]}};
      }}}}));
    }
    return stores.get(id);
  }
  const env={STAGING_ORIGIN:origin,STAGING_ACCESS_AUD:aud,STAGING_COLLECTIONS:{
    idFromName:id=>{names.push(id);return id},
    get:id=>({fetch:(input,init)=>instance(id).fetch(new Request(input,init))})
  }};
  const fetch = (path,user,init) => worker.fetch(new Request(origin+path,init),env,ctx(user));
  const session = async user => (await (await fetch('/session',user)).json()).account;
  const read = (user,account) => fetch('/state',user,{headers:{'x-stage-account':account}});
  const put = (user,account,value,overrides={}) => fetch('/state',user,{
    method:'PUT',headers:{'x-stage-account':account,origin,'content-type':'application/json',...overrides},body:JSON.stringify(value)
  });
  return {env,names,fetch,session,read,put};
}
const sample = (name, pokemon) => ({
  collection:{version:1,pokemon:[{id:'one',name:pokemon}],hunts:[],community:[]},
  profile:{version:1,name,level:41}, teams:[],photos:[]
});

test('signed-out, wrong service, and wrong hostname never access storage',async()=>{
  const s=setup();
  for (const context of [undefined,ctx(A,'other'),ctx(null),ctx({...A,service_token_id:'service'})])
    assert.equal((await worker.fetch(new Request(origin+'/session'),s.env,context)).status,403);
  assert.equal((await worker.fetch(new Request('https://elsewhere.test/session'),s.env,ctx(A))).status,503);
  assert.equal((await worker.fetch(new Request(origin+'/session'),{...s.env,STAGING_ACCESS_AUD:''},ctx(A))).status,503);
  assert.deepEqual(s.names,[]);
});

test('same browser account switch cannot read or save the previous account state',async()=>{
  const s=setup(), a=await s.session(A), b=await s.session(B);
  assert.match(a,/^[a-f0-9]{64}$/); assert.notEqual(a,b);
  assert.equal((await s.put(A,a,{revision:0,snapshot:sample('Trainer A','Pikachu')})).status,200);
  const cross=(await s.read(B,a)); assert.equal(cross.status,409);
  assert.equal((await s.put(B,a,{revision:0,snapshot:sample('Trainer A','Pikachu')})).status,409);
  assert.deepEqual(await (await s.read(B,b)).json(),{revision:0,snapshot:{profile:null,collection:null,teams:[],photos:[]}});
  assert.equal((await s.put(B,b,{revision:0,snapshot:sample('Trainer B','Bulbasaur')})).status,200);
  for (const [user,tag,name,pokemon] of [[A,a,'Trainer A','Pikachu'],[B,b,'Trainer B','Bulbasaur']]) {
    const response=await s.read(user,tag);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(await response.json(),{revision:1,snapshot:sample(name,pokemon)});
  }
  assert.ok(s.names.every(name=>name.startsWith('full-stage:v1:')));
});

test('stale saves, cross-origin writes, and oversized requests preserve the saved snapshot',async()=>{
  const s=setup(), a=await s.session(A), snapshot=sample('Trainer A','Pikachu');
  const initial={revision:0,snapshot};
  assert.equal((await s.put(A,a,initial)).status,200);
  assert.equal((await s.put(A,a,{revision:0,snapshot:sample('Stale','Mew')})).status,409);
  assert.equal((await s.put(A,a,{revision:1,snapshot},{origin:'https://elsewhere.test'})).status,403);
  assert.equal((await s.put(A,a,{revision:1,snapshot:{...snapshot,photos:[{id:'unassociated',type:'image/png',data:'aGVs'}]}})).status,400);
  assert.equal((await s.put(A,a,{revision:1,snapshot:{...snapshot,collection:{...snapshot.collection,large:'x'.repeat(1025*1024)}}})).status,413);
  assert.deepEqual(await (await s.read(A,a)).json(),{revision:1,snapshot});
});

test('staging shell omits photo data, and interrupted writes are invisible before a successful retry',async()=>{
  const s=setup(), a=await s.session(A), b=await s.session(B);
  const photo={id:'one',type:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT0YAAAAASUVORK5CYII='};
  const snapshot={...sample('Trainer A','Pikachu'),photos:[photo]};
  assert.equal((await s.put(A,a,{revision:0,snapshot})).status,200);
  const next={revision:1,snapshot:{...snapshot,profile:{...snapshot.profile,level:42}}};
  let sent=false;
  const body=new ReadableStream({pull(stream){
    if(sent)stream.error(Error('fixture disconnect'));
    else{sent=true;stream.enqueue(new TextEncoder().encode(JSON.stringify(next).slice(0,25)))}
  }});
  const broken=await s.fetch('/state',A,{method:'PUT',duplex:'half',
    headers:{'x-stage-account':a,origin,'content-type':'application/json'},body});
  assert.equal(broken.status,400);
  assert.deepEqual(await (await s.read(A,a)).json(),{revision:1,snapshot});
  const web=createStagingWorker({renderApp:(account,data)=>Response.json({account,...data})});
  const boot=await (await web.fetch(new Request(origin+'/'),s.env,ctx(A))).json();
  assert.deepEqual(boot.snapshot.photos,[{id:'one',type:'image/png'}]);
  const image=(user,account,revision)=>s.fetch('/photo?id=one&revision='+revision,user,{headers:{'x-stage-account':account}});
  const response=await image(A,a,1);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),Buffer.from(photo.data,'base64'));
  assert.equal((await image(B,a,1)).status,409);
  assert.equal((await image(B,b,0)).status,404);
  assert.equal((await s.put(A,a,next)).status,200);
  assert.equal((await image(A,a,1)).status,409);
  assert.deepEqual(await (await s.read(A,a)).json(),{revision:2,snapshot:next.snapshot});
  assert.equal((await s.put(A,a,next)).status,409);
});

test('mixed originals survive exact-byte readback with safe canonical photo content types',async()=>{
  const {default: fixtures}=await import('./photo-fixtures.js');
  const expected=['image/png','image/jpeg','image/avif','image/heic','image/webp'];
  const s=setup(), a=await s.session(A);
  const photos=fixtures.map((p,i)=>({...p,id:'format-'+i}));
  const snapshot={...sample('Trainer A','Pikachu'),photos};
  snapshot.collection.pokemon=photos.map(p=>({id:p.id,name:'Eevee'}));
  assert.equal((await s.put(A,a,{revision:0,snapshot})).status,200);
  const exact=await (await s.read(A,a)).json();
  assert.deepEqual(exact,{revision:1,snapshot});
  for(const [i,photo] of photos.entries()){
    const res=await s.fetch('/photo?id='+photo.id+'&revision=1',A,{headers:{'x-stage-account':a}});
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type'),expected[i]);
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),Buffer.from(photo.data,'base64'));
  }
  for(const type of ['image/jpeg','image/svg+xml']){
    const mismatched=photos.map(p=>p.id===photos[0].id?{...p,type}:p);
    assert.equal((await s.put(A,a,{revision:1,snapshot:{...snapshot,photos:mismatched}})).status,400);
    assert.deepEqual(await (await s.read(A,a)).json(),exact);
  }
});

test('synthetic rehearsal uses a separate trusted staging namespace and forwards no client context',async()=>{
  const s=setup(), calls=[];
  s.env.STAGING_REHEARSAL={
    idFromName:name=>{calls.push(name);return name},
    get:name=>({fetch:(url,init)=>{
      calls.push({name,url,headers:Object.fromEntries(init.headers)});
      return Response.json({synthetic:true});
    }})
  };
  const res=await s.fetch('/rehearsal/session',A);
  assert.equal(res.status,200);
  const {tag}=await res.json();
  const regular=await s.session(A);
  assert.notEqual(tag,regular);
  assert.equal((await s.fetch('/rehearsal/state',A,{headers:{'x-stage-account':regular}})).status,409);
  assert.equal((await s.fetch('/rehearsal/state',B,{headers:{'x-stage-account':tag}})).status,409);
  assert.equal((await s.fetch('/rehearsal/begin?revision=0',A,{method:'POST',headers:{
    'x-stage-account':tag,origin:'https://unrelated.example.test'
  }})).status,403);
  assert.equal(calls.length,0);
  const state=await s.fetch('/rehearsal/state',A,{headers:{
    'x-stage-account':tag,cookie:'fixture=sample','x-client-claimed-account':'other'
  }});
  assert.equal(state.status,200);
  assert.equal(s.names.length,0); // Existing snapshot store was never opened.
  assert.equal(calls[0],'full-stage:synthetic-rehearsal:v1:'+A.user_uuid);
  assert.deepEqual(calls[1],{name:calls[0],url:'https://rehearsal-storage/rehearsal/state',headers:{}});
});

test('import lab is private and chooses separate sample-only storage',async()=>{
  const s=setup(), calls=[];
  s.env.STAGING_REHEARSAL={
    idFromName:name=>name,
    get:name=>({fetch:(url)=>{calls.push({name,url});return Response.json({fixture:true});}})
  };
  const lab='/import-lab/';
  for(const path of [lab,lab+'rehearsal.js',lab+'session'])
    assert.equal((await worker.fetch(new Request(origin+path),s.env)).status,403);
  const {tag:a}=await (await s.fetch(lab+'session',A)).json();
  const {tag:b}=await (await s.fetch(lab+'session',B)).json();
  const {tag:old}=await (await s.fetch('/rehearsal/session',A)).json();
  assert.equal(new Set([a,b,old,await s.session(A)]).size,4);
  const call=(path, tag, user=A, other={})=>s.fetch(path,user,{...other,headers:{'x-stage-account':tag,...other.headers}});
  assert.equal((await call(lab+'state',a,B)).status,409);
  assert.equal((await call(lab+'state',old)).status,409);
  assert.equal((await call('/rehearsal/state',a)).status,409);
  assert.equal((await call(lab+'rename-sample-hunt?revision=1',a,A,{method:'POST',headers:{origin:'https://elsewhere.test'}})).status,403);
  assert.equal(calls.length,0);
  assert.equal((await call(lab+'state',a)).status,200);
  assert.deepEqual(calls,[{name:'full-stage:synthetic-import-lab:v1:'+A.user_uuid,url:'https://rehearsal-storage/import-lab/state'}]);
  assert.deepEqual(s.names,[]);
});

test('actual importer is disabled by default, and account/origin checks precede storage',async()=>{
  const s=setup(), a=await s.session(A);
  assert.equal((await s.fetch('/private-import/',A)).status,404);
  assert.equal((await s.fetch('/private-import/preview',A,{method:'POST',headers:{origin,'x-stage-account':a}})).status,404);
  s.env.STAGING_IMPORT_ENABLED='true';
  s.env.STAGING_IMPORT_EMAIL=A.email;
  assert.equal((await s.fetch('/private-import/revision',B,{headers:{'x-stage-account':a}})).status,403);
  assert.equal((await s.fetch('/private-import/begin',A,{method:'POST',headers:{'x-stage-account':a,origin:'https://other.example'}})).status,403);
  assert.deepEqual(s.names,[]);
  assert.equal((await s.fetch('/private-import/revision',A,{headers:{'x-stage-account':a}})).status,200);
});

test('private plan keeps mismatches, profile and community and refuses ambiguous records',async()=>{
 const {planImport,hash}=await import('./importer/plan.mjs');
 const source={records:{pokemon:[{id:'one',name:'Pikachu'},{id:'two',name:'Eevee'}],hunts:[],community:[{id:'outside'}]},
  teams:[{boss:{kind:'Standard',name:'Mewtwo'},members:[{id:'one',name:'Pikachu'}]}],
  photos:[{id:'one',type:'image/png',size:1,sha:hash('a'),chunks:[hash('a')]}]};
 const current=sample('Saved profile','Bulbasaur');
 current.collection.community=[{id:'existing'}];
 const p=planImport(current,[],source);
 assert.deepEqual(p.added.pokemon,[source.records.pokemon[1]]);
 assert.equal(p.counts.conflict.pokemon,1);
 assert.equal(p.counts.skipped.photos,1);
 assert.equal(p.counts.skipped.teams,1);
 assert.deepEqual(p.next.profile,current.profile);
 assert.deepEqual(p.next.collection.community,current.collection.community);
 assert.throws(()=>planImport(current,[],{...source,records:{...source.records,pokemon:[source.records.pokemon[0],source.records.pokemon[0]]}}),/ambiguous/);
});

test('preview-only account cannot prepare, upload, cancel or publish any batch',async()=>{
  const s=setup(), a=await s.session(A);
  s.env.STAGING_IMPORT_ENABLED='preview';
  s.env.STAGING_IMPORT_EMAIL=A.email;
  const headers={'x-stage-account':a,origin,'content-type':'application/json'};
  const gate=await s.fetch('/private-import/revision',A,{headers});
  assert.deepEqual(await gate.json(),{revision:0,previewOnly:true});
  const n=s.names.length;
  for(const path of ['begin','batch/550e8400-e29b-41d4-a716-446655440000/part','batch/550e8400-e29b-41d4-a716-446655440000/cancel','batch/550e8400-e29b-41d4-a716-446655440000/publish']){
   const res=await s.fetch('/private-import/'+path,A,{headers,method:'POST',body:'{}'});
   assert.equal(res.status,403);
  }
  assert.equal(s.names.length,n);
  const {review,counts}=await (await s.fetch('/private-import/preview',A,{headers,method:'POST',body:JSON.stringify({
   revision:0,source:{records:{pokemon:[{id:'one',name:'Pikachu'}],hunts:[],community:[]},teams:[],photos:[]}
  })})).json();
  assert.equal(counts.added.pokemon,1);
  assert.match(review,/^[a-f0-9]{64}$/);
  assert.equal((await (await s.read(A,a)).json()).revision,0);
});

test('ordinary chunked photo saves are same-origin and account-bound even while backup importing is preview-only',async()=>{
 const s=setup(),a=await s.session(A);
 s.env.STAGING_IMPORT_ENABLED='preview';s.env.STAGING_IMPORT_EMAIL=A.email;
 const headers={'x-stage-account':a,origin,'content-type':'application/json'};
 assert.equal((await s.fetch('/photo-save/begin',B,{method:'POST',headers,body:'{}'})).status,409);
 assert.equal((await s.fetch('/photo-save/begin',A,{method:'POST',headers:{...headers,origin:'https://elsewhere.test'},body:'{}'})).status,403);
 assert.equal((await s.fetch('/saved-revision',B,{headers})).status,409);
 assert.deepEqual(s.names,[]);
 assert.equal((await s.fetch('/photo-save/begin',A,{method:'POST',headers,body:'{}'})).status,400);
 assert.deepEqual(await (await s.fetch('/saved-revision',A,{headers})).json(),{revision:0});
});

test('photo edits replace only selected originals and reject detached, oversized, or ambiguous links',async()=>{
 const {planPhotoEdit,hash,PART_LIMIT}=await import('./importer/plan.mjs');
 const current=sample('Trainer','Pikachu');
 current.collection.pokemon.push({id:'two',name:'Eevee'},{id:'three',name:'Mew'});
 current.photos.push({id:'two',type:'image/png',data:'Ym9keQ=='});
 const stored=[{id:'one',size:20000,type:'image/heic'}];
 const next={...current,photos:[]};
 const photo=id=>({id,type:'image/png',size:4,sha:hash('body'),chunks:[hash('body')]});
 assert.deepEqual(planPhotoEdit(current,stored,next,[photo('two'),photo('three')]),{
  next,changed:[photo('two'),photo('three')]
 });
 assert.deepEqual(planPhotoEdit(current,stored,next,[photo('one')]).next.photos,current.photos);
 assert.throws(()=>planPhotoEdit(current,stored,next,[photo('unknown')]),/appraisal/);
 assert.throws(()=>planPhotoEdit(current,stored,next,[photo('two'),photo('two')]),/ambiguous/);
 assert.throws(()=>planPhotoEdit(current,stored,next,[{...photo('one'),size:PART_LIMIT+1}]),/too large/);
 assert.throws(()=>planPhotoEdit(current,stored,{...next,collection:{...next.collection,pokemon:next.collection.pokemon.slice(1)}},[photo('three')]),/detach/);
});

test('the private account photo limit admits exactly 24 MiB and counts replacements only once',async()=>{
 const {planPhotoEdit,hash,PART_LIMIT,RAW_LIMIT,CHUNK}=await import('./importer/plan.mjs');
 const current=sample('Sample Trainer','Pikachu');
 for(const id of ['two','three','four'])current.collection.pokemon.push({id,name:'Eevee'});
 const proposed=structuredClone(current);
 const checksum=hash('synthetic descriptor fixture');
 const photo=(id,size)=>({id,type:'image/png',size,sha:checksum,chunks:Array(Math.ceil(size/CHUNK)).fill(checksum)});
 const three=['one','two','three'].map(id=>photo(id,PART_LIMIT));
 assert.equal(three.reduce((sum,p)=>sum+p.size,0),RAW_LIMIT);
 assert.equal(planPhotoEdit(current,[],proposed,three,{allowFirst:true}).changed.length,3);
 assert.throws(()=>planPhotoEdit(current,[],proposed,[...three,photo('four',1)],{allowFirst:true}),/24 MiB limit\. Your last saved collection is unchanged/);
 const stored=three.map(({chunks,...row})=>row);
 const original=structuredClone(stored);
 assert.equal(planPhotoEdit(current,stored,proposed,[photo('one',PART_LIMIT)],{allowFirst:true}).changed[0].size,PART_LIMIT);
 assert.throws(()=>planPhotoEdit(current,stored,proposed,[photo('four',1)],{allowFirst:true}),/exceed/);
 const result=planPhotoEdit(current,stored,proposed,[photo('one',PART_LIMIT-1),photo('four',1)],{allowFirst:true});
 assert.deepEqual(result.changed.map(p=>[p.id,p.size]),[['one',PART_LIMIT-1],['four',1]]);
 assert.deepEqual(stored,original);
 assert.deepEqual(current,proposed);
});
