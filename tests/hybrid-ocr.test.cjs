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
