const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/bulk-import.js','utf8');
const ctx=vm.createContext({bulkParseText:()=>({name:'Test',cp:'391'}),bulkParseHP:()=>({maxHP:'76'}),bulkReadCPHeader:async()=> '415',bulkLog:()=>{}});
vm.runInContext(s.slice(s.indexOf('async function bulkResolveFields('),s.indexOf('function bulkMergeFrame(')),ctx);
(async()=>{
ctx.bulkPossibleCP=()=>['415'];let p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'415');
ctx.bulkPossibleCP=()=>['391','415'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
ctx.bulkPossibleCP=()=>['400'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
ctx.bulkParseText=()=>({name:'Test',cp:''});ctx.bulkReadCPHeader=async()=>'';p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'400');assert.match(p.validation,/inferred/);
ctx.bulkPossibleCP=()=>['400','401'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
console.log('Beta CP decision tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
