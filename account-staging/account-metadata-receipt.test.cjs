const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/client.js','utf8');
const ctx=vm.createContext({});vm.runInContext(source.slice(source.indexOf('function stageMatchMetadataReceipt('),source.indexOf('async function stageCheckMetadataReceipt(')),ctx);
const snapshot={collection:{version:1,trainer:'Synthetic',pokemon:[{id:'a',name:'Eevee',cp:123}],hunts:[],community:[]},profile:null,teams:[],photos:[]};
const receipt={account:'synthetic-account',revision:3,draft:2,snapshot:JSON.stringify(snapshot),photos:[{id:'a',type:'image/png'}]};
const boot={account:receipt.account,revision:4,chunked:true,snapshot:{...snapshot,photos:[{id:'a',type:'image/png'}]}};
const match=(value)=>ctx.stageMatchMetadataReceipt(receipt,value);
test('metadata receipt confirmation requires exact account, next revision and stored snapshot plus original photo identities',()=>{
 assert.equal(match(boot),true);
 for(const changed of [null,{}, {...boot,account:'other'}, {...boot,chunked:false}, {...boot,revision:3}, {...boot,revision:5}, {...boot,snapshot:null}, {...boot,snapshot:{...boot.snapshot,photos:[]}}, {...boot,snapshot:{...boot.snapshot,photos:[{id:'a',type:'image/jpeg'}]}}, {...boot,snapshot:{...boot.snapshot,photos:[{id:'b',type:'image/png'}]}}, {...boot,snapshot:{...boot.snapshot,collection:{...snapshot.collection,pokemon:[{id:'a',name:'Eevee',cp:124}]}}}, {...boot,snapshot:{...boot.snapshot,teams:[{id:'another'}]}}, {...boot,snapshot:{...boot.snapshot,profile:{name:'another'}}}])assert.equal(match(changed),false);
 const two={...receipt,photos:[{id:'a',type:'image/png'},{id:'b',type:'image/jpeg'}]};
 assert.equal(ctx.stageMatchMetadataReceipt(two,{...boot,snapshot:{...boot.snapshot,photos:[{id:'a',type:'image/png'},{id:'a',type:'image/png'}]}}),false);
 assert.equal(ctx.stageMatchMetadataReceipt(two,{...boot,snapshot:{...boot.snapshot,photos:[{id:'b',type:'image/jpeg'},{id:'a',type:'image/png'}]}}),true);
});
