const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('./compare-core.js'), formats=require('./photo-format.js');
const samples=require('./rehearsal/photo-fixtures.cjs');
const salt='generated-testing-salt';
const mon=(id,cp)=>({id,name:'Eevee',cp,atk:0,def:5,hp:15,form:''});
const team=(name,id)=>({boss:{kind:'Standard',name:'Mewtwo'},lineupName:name,members:[{id,name:'Sample'}]});
const snap=(pokemon,photos=[],teams=[],hunts=[])=>({collection:{pokemon,hunts,community:[{name:'Never returned'}]},photos,teams,profile:{name:'Never returned'}});
test('exact record order independence, true conflicts, photo guards and possible matches',async()=>{
 const old=snap([mon('a',100),mon('b',220),mon('c',300)],
  [{...samples[0],id:'a'},{...samples[0],id:'b'}],[team('Saved','a')]);
 const incoming=snap([Object.fromEntries(Object.entries(mon('a',100)).reverse()),mon('b',200),mon('different',300)],
  [{...samples[0],id:'a'},{...samples[1],id:'b'},{...samples[2],id:'different'}],
  [team('New','b'),team('New 2','different')],[{id:'hunt'}]);
 const a=await core.index(old,salt,formats), b=await core.index(incoming,salt,formats,true);
 assert.deepEqual(core.compare(b,a),{adds:{pokemon:1,photos:1,hunts:1,teams:1},already:{pokemon:1,photos:1,hunts:0,teams:0},
  conflicts:{pokemon:1,photos:0,hunts:0,teams:0},unlinked:{pokemon:0,photos:1,hunts:0,teams:1},possibleMatches:1});
 assert.notEqual((await core.index(old,'different-salt',formats)).pokemon[0].id,a.pokemon[0].id);
 assert.doesNotMatch(JSON.stringify(a),/Eevee|Never returned|300/gu);
});
test('a 44-photo source retains original-byte fingerprints at backup scale',async()=>{
 const pokemon=Array.from({length:47},(_,i)=>mon('fixture-'+i,100+i));
 const source=Buffer.from(samples[3].data,'base64');
 const photos=pokemon.slice(0,44).map((p,i)=>{
  const bytes=Buffer.alloc(230000+i,i);
  source.copy(bytes);bytes.writeUInt32BE(bytes.length-source.length,source.length);
  bytes.write('free',source.length+4);
  return {type:'image/heif',data:bytes.toString('base64'),id:p.id};
 });
 const index=await core.index(snap(pokemon,photos),salt,formats,true);
 assert.equal(new Set(index.photos.map(p=>p.value)).size,44);
 const compare=core.compare(index,await core.index(snap([]),salt,formats));
 assert.deepEqual(compare.adds,{pokemon:47,photos:44,hunts:0,teams:0});
});
test('ambiguous source, bad image and a destination dangling team fail safely',async()=>{
 await assert.rejects(core.index(snap([mon('same',1),mon('same',2)]),salt,formats),/repeated IDs/);
 await assert.rejects(core.index(snap([mon('p',1)],[{...samples[1],type:'image/png',id:'p'}]),salt,formats,true),/unsupported/);
 const dst=await core.index(snap([],[],[team('Dangling','p')]),salt,formats);
 const src=await core.index(snap([mon('p',1)]),salt,formats,true);
 assert.throws(()=>core.compare(src,dst),/existing destination team/);
});
test('extended migration comparison is opt-in and older malformed destination extras do not break other groups',async()=>{
 const old=snap([mon('a',100)]);
 const destination=await core.index(old,salt,formats,false,true,true);
 assert.equal(destination.extraUnavailable,true);
 assert.deepEqual(core.compare(await core.index(snap([mon('b',130)]),salt,formats,true),destination).adds,{pokemon:1,photos:0,hunts:0,teams:0});
 await assert.rejects(core.index(old,salt,formats,true,false,true),/Missing or repeated IDs/);
});
