import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {ASSETS} from './bundle.mjs';
const detector=source=>vm.runInNewContext(source+'\n;BulkVideoAppraisalScanner');
const baseline=detector(readFileSync(new URL('../appraisal-scanner.js',import.meta.url),'utf8'));
const bounded=detector(ASSETS['/appraisal-scanner.js']);
function fixture(w,h,{values=[15,8,0],dim=false,drop=-1,shift=0,railShifts=null}={}){
 const pixels=new Uint8ClampedArray(w*h*4).fill(dim?143:222);
 const start=Math.round(w*.118),span=Math.round(w*.465)-start;
 [.776,.818,.86].forEach((pos,rail)=>{
  if(rail===drop)return;
  const y=Math.round(h*(pos+(railShifts?.[rail]??shift))),half=Math.ceil(h*.0045);
  for(let r=y-half;r<=y+half;r++)for(let x=0;x<span;x++){
   const fill=x<Math.round(span*values[rail]/15);
   pixels.set(fill?(dim?[143,86,67,255]:[231,135,85,255]):(dim?[82,82,84,255]:[175,175,179,255]),4*(r*w+start+x));
  }
 });
 const calls=[];
 return {calls,canvas:{width:w,height:h,getContext:()=>({getImageData(x,y,a,b){
  calls.push([x,y,a,b]);
  assert.ok(x>=0&&y>=0&&x+a<=w&&y+b<=h);
  if(x===0&&y===0&&a===w&&b===h)return {data:pixels};
  const result=new Uint8ClampedArray(a*b*4);
  for(let row=0;row<b;row++){const i=((y+row)*w+x)*4;result.set(pixels.subarray(i,i+a*4),row*a*4);}
  return {data:result};
 }})}};
}
test('cropped reads preserve exact IVs and diagnostics in portrait at every supported size',()=>{
 for(const [w,h] of [[390,844],[512,1112],[886,1920],[1170,2532]])for(const opts of [{},{dim:true,values:[6,15,10]},{values:[0,0,0]},{drop:2},{shift:-.095}]){
  const f=fixture(w,h,opts);
  assert.equal(JSON.stringify(bounded.scan(f.canvas)),JSON.stringify(baseline.scan(f.canvas)));
  const [, ,width,height]=f.calls[0];
  assert.ok(width*height<=w*h*.06);
  assert.equal(f.calls.length,2);
 }
});
test('long catch-text panels keep all three IVs on the same shifted rails',()=>{
 for(const [w,h] of [[390,844],[512,1114],[883,1920]])for(const shift of [-.025,-.05]){
  for(const options of [{values:[15,9,8]},{values:[14,15,0],dim:true}]){
   const f=fixture(w,h,{...options,shift});
   assert.equal(baseline.scan(f.canvas).reason,'Unconfirmed rails');
   const result=bounded.scan(f.canvas);
   assert.equal(result.reason,'');
   assert.deepEqual([result.atk,result.def,result.hp],options.values);
   assert.ok(f.calls[1][2]*f.calls[1][3]<=w*h*.06);
   assert.equal(f.calls.length,2);
  }
  assert.notEqual(bounded.scan(fixture(w,h,{shift,drop:2}).canvas).reason,'');
  assert.notEqual(bounded.scan(fixture(w,h,{shift,values:[0,0,0]}).canvas).reason,'');
 }
});
test('alternate layouts never assemble rails from different panel positions',()=>{
 const mixed=fixture(512,1114,{railShifts:[0,-.025,-.05]});
 assert.notEqual(bounded.scan(mixed.canvas).reason,'');
});
test('unsupported recordings allocate no rail pixel buffer',()=>{
 const f=fixture(844,390);assert.equal(bounded.scan(f.canvas).reason,'Unsupported aspect ratio');assert.equal(f.calls.length,0);
});

test('video names resolve from the shipped Pokédex even if both optional reference calls fail',()=>{
 const bulk=ASSETS['/bulk-import.js'];
 const selected=bulk.slice(bulk.indexOf('function bulkKnownSpecies('),bulk.indexOf('function bulkParseText('));
 const scan=vm.runInNewContext(selected+';bulkKnownSpecies',{data:{pokemon:[]},baseStatsDB:null,dexMap:{}});
 assert.equal(scan('CP 452\nThis Eevee was caught.'),'Eevee');
 assert.equal(scan('Pikachu\n82 / 82 HP'),'Pikachu');
 assert.equal(scan('Mewtwo'),'Mewtwo');
 assert.equal(scan('Eevee\nPikachu'),'');
 assert.equal(scan('Could be something unknown'),'');
});
