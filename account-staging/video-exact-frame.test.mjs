import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const helper=vm.runInNewContext(readFileSync(new URL('./video-exact-frame.js',import.meta.url),'utf8')+
 '\n;({bulkExactVideoFrame,bulkReadExactVideoFrame,bulkReuseExactVideoFrame})');
function bitmap(change=-1){
 const data=new Uint8ClampedArray(8*16*4);
 if(change>=0)data[change]=1;
 return {width:8,height:16,data};
}
test('only byte-exact whole frames match, including one changed digit or nickname pixel',()=>{
 assert.equal(helper.bulkExactVideoFrame(bitmap(),bitmap()),true);
 for(const offset of [0,117,511])
  assert.equal(helper.bulkExactVideoFrame(bitmap(),bitmap(offset)),false);
 assert.equal(helper.bulkExactVideoFrame(bitmap(),{...bitmap(),width:16,height:8}),false);
 assert.equal(helper.bulkExactVideoFrame(bitmap(),null),false);
 assert.equal(helper.bulkReadExactVideoFrame({}, {getImageData(){throw Error('canvas unavailable')}}),null);
});
test('reuse can only extend the current retained observation, leaving collection fields intact',()=>{
 const row={name:'Zacian',cp:'2000',maxHP:'150',atk:15,def:15,hp:15,observations:2,lastSeen:1};
 const cache={frame:bitmap(),row};
 assert.equal(helper.bulkReuseExactVideoFrame(cache,bitmap(),{...row},2),false);
 assert.equal(helper.bulkReuseExactVideoFrame(cache,bitmap(300),row,2),false);
 assert.equal(helper.bulkReuseExactVideoFrame(cache,bitmap(),row,5),false);
 assert.equal(helper.bulkReuseExactVideoFrame(cache,bitmap(),row,0),false);
 assert.equal(helper.bulkReuseExactVideoFrame(cache,bitmap(),row,2),true);
 assert.deepEqual(row,{name:'Zacian',cp:'2000',maxHP:'150',atk:15,def:15,hp:15,observations:2,lastSeen:2});
});
