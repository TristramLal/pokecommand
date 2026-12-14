import test from 'node:test';
import assert from 'node:assert/strict';
import {planImport} from './plan.mjs';

const records={pokemon:[],hunts:[],community:[]};
const blank={collection:null,profile:null,teams:[],photos:[]};
const profile={version:1,name:'Sample Trainer',level:31};
const meetup={id:'sample-1',name:'Sample meetup',place:'Sample park',date:'2027-01-02T14:00',notes:''};
const source={records:{...records,community:[meetup]},teams:[],photos:[],profile,recoverProfileAndMeetups:true};

test('legacy preview preserves its previous scope and shape',()=>{
 const {next,counts}=planImport(blank,[],{...source,recoverProfileAndMeetups:false});
 assert.equal(next.profile,null);
 assert.deepEqual(next.collection.community,[]);
 assert.equal(counts.notComparedCommunity,1);
 assert.equal('profile' in counts.added,false);
});
test('additive recovery fills a clean destination and retry makes no additions',()=>{
 const result=planImport(blank,[],source);
 assert.deepEqual(result.next.profile,profile);
 assert.deepEqual(result.next.collection.community,[meetup]);
 assert.equal(result.counts.added.profile,1);
 assert.equal(result.counts.added.community,1);
 const retry=planImport(result.next,[],source);
 assert.ok(Object.values(retry.counts.added).every(n=>n===0));
 assert.equal(retry.counts.kept.profile,1);
 assert.equal(retry.counts.kept.community,1);
 assert.deepEqual(retry.next,result.next);
});
test('existing profile and same-ID meetup conflicts are kept, missing meetups still add',()=>{
 const saved={...blank,profile:{...profile,level:40},collection:{...records,community:[{...meetup,notes:'Keep me'}]}};
 const missing={...meetup,id:'sample-2'};
 const {next,counts}=planImport(saved,[],{...source,records:{...source.records,community:[meetup,missing]}});
 assert.deepEqual(next.profile,saved.profile);
 assert.deepEqual(next.collection.community,[saved.collection.community[0],missing]);
 assert.equal(counts.conflict.profile,1);
 assert.equal(counts.conflict.community,1);
 assert.equal(counts.added.community,1);
 assert.equal(saved.collection.community.length,1);
});
test('missing profile does not clear a destination and invalid inputs fail closed',()=>{
 const saved={...blank,profile};
 assert.deepEqual(planImport(saved,[],{...source,profile:null}).next.profile,profile);
 assert.throws(()=>planImport(saved,[],{...source,profile:{...profile,level:81}}),/invalid/);
 for(const community of [[meetup,meetup],[{...meetup,id:'bad id'}],[{...meetup,extra:true}]]){
  assert.throws(()=>planImport(saved,[],{...source,records:{...source.records,community}}));
 }
 assert.deepEqual(saved.profile,profile);
});

test('staging file preserves recovery fields without changing legacy files',async()=>{
 const {default:Backup}=await import('../../collection-backup.js');
 const plain=await Backup.build(source.records,()=>[],()=>{},[]);
 assert.equal(Object.hasOwn(await Backup.preview(plain.file),'stagingProfile'),false);
 const exported=await Backup.build(source.records,()=>[],()=>{},[],profile);
 const checked=await Backup.preview(exported.file);
 assert.deepEqual(checked.records.community,[meetup]);
 assert.deepEqual(checked.stagingProfile,profile);
 const restored=planImport(blank,[],{...source,records:checked.records,profile:checked.stagingProfile});
 assert.deepEqual(restored.next.collection.community,[meetup]);
 assert.deepEqual(restored.next.profile,profile);
});

test('preview counts only new original bytes and rejects insufficient photo storage without writing',()=>{
 const mib=1024*1024,sha='a'.repeat(64);
 const photo=(id,size)=>({id,size,type:'image/png',sha,chunks:Array(Math.ceil(size/(256*1024))).fill(sha)});
 const mons=['old-a','old-b','old-c','new'].map(id=>({id,name:'Eevee'}));
 const previous={...blank,collection:{...records,pokemon:mons.slice(0,3)}};
 const saved=[photo('old-a',8*mib),photo('old-b',8*mib),photo('old-c',6*mib)];
 const add=(size)=>({...source,records:{...records,pokemon:[mons[0],mons[3]]},photos:[saved[0],photo('new',size)]});
 const exact=planImport(previous,saved,add(2*mib));
 assert.deepEqual(exact.photoCapacity,{savedBytes:22*mib,newBytes:2*mib,limitBytes:24*mib});
 assert.equal(exact.counts.kept.photos,1);
 assert.throws(()=>planImport(previous,saved,add(2*mib+1)),/backup would exceed the 24 MiB staging limit/);
 assert.deepEqual(previous.collection.pokemon,mons.slice(0,3));
});
