import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {ASSETS} from './bundle.mjs';

const publicScript=readFileSync(new URL('../bulk-import.js',import.meta.url),'utf8');
const bundledScript=ASSETS['/bulk-import.js'];
const reader=source=>source.slice(source.indexOf('function bulkParseCPLine('),source.indexOf('// Fallback accepts only exact numeric readings'));
const cp=(text='CP 3813',confidence=90)=>({text,confidence});
const good=cp(), conflict=cp('CP 3815'), blank=cp('',0);
function fixture(source){
 const context={
  document:{createElement:()=>({getContext:()=>({
   drawImage(){},putImageData(){},getImageData:()=>({data:new Uint8ClampedArray(4)})
  })})},
  bulkLog(){},bulkRecognize:async()=>{}
 };
 const release=source.includes('function bulkReleaseScratchCanvas(')?source.slice(source.indexOf('function bulkReleaseScratchCanvas('),source.indexOf('function bulkReleaseDecodedBitmap(')):'';
 const scan=vm.runInNewContext(release+'\n'+reader(source)+'\n;bulkReadCPHeader',context);
 return async (observations,video=false)=>{
  let used=0;
  context.bulkRecognize=async()=>{
   const response=observations[used++]??blank;
   if(response instanceof Error)throw response;
   return {data:response};
  };
  const value=await scan({width:720,height:1560},video);
  return {value,used};
 };
}

test('video CP stops only when the existing answer is already blank',async()=>{
 assert.match(bundledScript,/targeted=await bulkReadCPHeader\(canvas,video\)/);
 const scan=fixture(bundledScript);
 assert.deepEqual(await scan([good,conflict],true),{value:'',used:2});
 assert.deepEqual(await scan([good,blank,blank,blank,conflict],true),{value:'',used:5});
 assert.deepEqual(await scan([good,cp('CP 3815',44),blank,blank,good,new Error('synthetic failure')],true),
  {value:'3813',used:12});
 assert.deepEqual(await scan([good,cp('CP 3815',45)],true),{value:'',used:2});
 assert.deepEqual(await scan([good,cp('CP 3815',Infinity),blank,blank,good],true),
  {value:'3813',used:12});
 assert.deepEqual(await scan([good,conflict]),{value:'',used:12});
});

test('video and original CP choices match for all mixed readings across three crops',async()=>{
 const original=fixture(publicScript),candidate=fixture(bundledScript);
 const options=[good,conflict,cp('CP 3815',44),blank];
 const positions=[0,3,4,7,8,11];
 for(let k=0;k<options.length**positions.length;k++){
  let rest=k;
  const observations=Array(12).fill(blank);
  for(const i of positions){observations[i]=options[rest%options.length];rest=Math.floor(rest/options.length)}
  const incumbent=await original(observations);
  const actual=await candidate(observations,true);
  assert.equal(actual.value,incumbent.value,`sequence ${k}`);
  assert.ok(actual.used<=incumbent.used);
 }
});
