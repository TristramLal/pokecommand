const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../bulk-import.js'),'utf8');
const start=source.indexOf('function bulkParseCPLine('),end=source.indexOf('async function bulkReadCPHeader(',start);
const ctx=vm.createContext({});vm.runInContext(source.slice(start,end),ctx);
assert.equal(ctx.bulkParseCPLine('CP 239'),'239');
assert.equal(ctx.bulkParseCPLine('CP 39'),'39');
assert.equal(ctx.bulkParseCPLine('HP 90'),'');
assert.equal(ctx.bulkParseCPLine('CP 9'),'');
assert.equal(ctx.bulkChooseCP([{cp:'239',confidence:90},{cp:'239',confidence:80},{cp:'39',confidence:95}]),'239');
assert.equal(ctx.bulkChooseCP([{cp:'239',confidence:90},{cp:'39',confidence:95}]),'');
console.log('Hybrid OCR parser and consensus tests passed');

const hpStart=source.indexOf('function bulkParseHP('),hpEnd=source.indexOf('async function bulkResolveFields(',hpStart);
vm.runInContext(source.slice(hpStart,hpEnd),ctx);
assert.equal(ctx.bulkParseHP('65 / 90 HP').maxHP,'90');
assert.equal(ctx.bulkParseHP('65 / 90 HP').currentHP,'65');
assert.equal(ctx.bulkParseHP('95 / 90 HP').maxHP,'');

vm.runInContext(source.slice(source.indexOf('function bulkMergeFrame('),source.indexOf('function bulkKey(')),ctx);
const a={name:'Munna',cp:'186',currentHP:'65',maxHP:'65',atk:4,def:2,hp:5,lastSeen:1};
assert.equal(ctx.bulkMergeFrame(a,{...a,cp:''},3),true);
assert.equal(a.observations,2);
assert.equal(ctx.bulkMergeFrame(a,{...a,cp:'329'},4),false);
assert.equal(ctx.bulkMergeFrame(a,{...a,def:0},4),false);
assert.equal(ctx.bulkMergeFrame(a,{name:'Munna',cp:'186'},4),false);
assert.equal(ctx.bulkMergeFrame(a,{...a},9),false);

const scanner=vm.createContext({});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../appraisal-scanner.js'),'utf8')+'\nthis.scan=AppraisalScanner.scan;',scanner);
function fixture(ivs,dim=1){
 const width=500,height=1100,p=new Uint8ClampedArray(width*height*4);
 function pixel(x,y,c){let i=(y*width+x)*4;p[i]=c[0]*dim;p[i+1]=c[1]*dim;p[i+2]=c[2]*dim;p[i+3]=255}
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixel(x,y,[250,250,250]);
 if(ivs)for(let k=0;k<3;k++){
 const y=Math.round(height*[.776,.818,.86][k]),x0=Math.round(width*.118),x1=Math.round(width*.465);
 for(let yy=y-3;yy<=y+3;yy++)for(let x=x0;x<x1;x++)pixel(x,yy,x-x0<Math.round((x1-x0)*ivs[k]/15)?[232,169,90]:[205,205,205]);
 }
 return {width,height,getContext:()=>({getImageData:()=>({data:p})})};
}
for(const dim of [1,.65])for(const ivs of [[7,0,8],[15,15,15],[1,14,5]]){
 const result=scanner.scan(fixture(ivs,dim));
 assert.equal(result.reason,'');
 assert.deepEqual([result.atk,result.def,result.hp],ivs);
}
assert.notEqual(scanner.scan(fixture(null)).reason,'');
assert.notEqual(scanner.scan(fixture([0,0,0])).reason,'');
console.log('Synthetic appraisal rail tests passed');

ctx.data={pokemon:[{name:'Salamence',nickname:'Tristram'}]};ctx.baseStatsDB={records:[]};ctx.dexMap={Salamence:373,Munna:517};
vm.runInContext(source.slice(source.indexOf('function bulkKnownSpecies('),source.indexOf('async function bulkOCRRegions(')),ctx);
assert.equal(ctx.bulkKnownSpecies('Tristram\nThis Salamence was caught on 7/22/2025'),'Salamence');
assert.equal(ctx.bulkKnownSpecies('Munna\nThis Salamence was caught on 7/22/2025'),'Salamence');
assert.equal(ctx.bulkKnownSpecies('Munna\nSalamence'),'');
assert.equal(ctx.bulkParseText('Munna\nCP 186\n65 / 65 HP').cp,'186');

async function testResolver(){
 ctx.bulkReadCPHeader=async()=> '239';
 ctx.bulkLog=()=>{};
 ctx.calculateIVMatches=()=>({matches:[12]});
 vm.runInContext(source.slice(source.indexOf('async function bulkResolveFields('),source.indexOf('function bulkMergeFrame(')),ctx);
 const bars={atk:7,def:0,hp:8};
 let p=await ctx.bulkResolveFields(null,'Munna\nCP 39\n65 / 90 HP',bars);
 assert.equal(p.cp,'239');
 assert.equal(p.maxHP,'90');
 assert.match(p.validation,/Conflicting CP readings/);
 assert.match(p.validation,/stats match level 12/);
 ctx.calculateIVMatches=()=>({matches:[]});
 p=await ctx.bulkResolveFields(null,'Munna\nCP 39\n65 / 90 HP',bars);
 assert.match(p.validation,/Conflicting CP readings/);
 assert.match(p.validation,/stats conflict/);
 ctx.bulkReadCPHeader=async()=>{throw Error('OCR unavailable')};
 p=await ctx.bulkResolveFields(null,'Munna\nCP 186\n65 / 90 HP',bars);
 assert.equal(p.cp,'186');
 assert.match(p.validation,/requires review/);
}
testResolver().then(()=>console.log('Field resolver integration tests passed')).catch(e=>{console.error(e);process.exitCode=1});
