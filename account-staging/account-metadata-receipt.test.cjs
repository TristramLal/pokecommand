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
test('automatic metadata receipt verification is read only, deferred when unsafe, and attempted once per receipt',()=>{
 let checks=0;
 const receipt={revision:3,draft:2},stageCheckSaved={disabled:false};
 const ctxt=vm.createContext({
  stageAutoReceiptPending:receipt,stageMetadataReceipt:receipt,stageSaveUnconfirmed:true,stageNewerSave:false,
  stageClosed:false,stageValid:true,stageSaving:false,stageCheckingReceipt:false,stageReadingPhoto:0,stagePendingPhotoSave:null,stageImportPending:false,
  document:{hidden:false,getElementById:()=>({textContent:''})},navigator:{onLine:true},stageCheckSaved,
  stageCheckMetadataReceipt:()=>{checks++;return Promise.resolve()}
 });
 vm.runInContext(source.slice(source.indexOf('function stageMaybeConfirmAutomaticReceipt('),source.indexOf('async function stageCheckMetadataReceipt(')),ctxt);
 const attempt=()=>ctxt.stageMaybeConfirmAutomaticReceipt();
 for(const [object,key,value,restore] of [[ctxt.navigator,'onLine',false,true],[ctxt.document,'hidden',true,false],[ctxt,'stageValid',false,true],[ctxt,'stageSaving',true,false],[ctxt,'stageCheckingReceipt',true,false],[stageCheckSaved,'disabled',true,false],[ctxt,'stageReadingPhoto',1,0],[ctxt,'stagePendingPhotoSave',{},null],[ctxt,'stageImportPending',true,false]]){
  object[key]=value;assert.equal(attempt(),false,key);assert.equal(ctxt.stageAutoReceiptPending,receipt);assert.equal(checks,0);object[key]=restore;
 }
 assert.equal(attempt(),true);assert.equal(checks,1);assert.equal(ctxt.stageAutoReceiptPending,null);
 assert.equal(attempt(),false);assert.equal(checks,1);
 for(const key of ['stageClosed','stageNewerSave']){
  ctxt.stageAutoReceiptPending=receipt;ctxt[key]=true;assert.equal(attempt(),false);assert.equal(ctxt.stageAutoReceiptPending,null);ctxt[key]=false;
 }
 ctxt.stageAutoReceiptPending=receipt;ctxt.stageMetadataReceipt={revision:4};assert.equal(attempt(),false);assert.equal(checks,1);
});

test('confirmed photo deletion receipt expects only retained photo identities and snapshots the exact removed identifiers',()=>{
 const draft={collection:{version:1,trainer:'Sample',pokemon:[{id:'keep',name:'Pikachu'}],hunts:[],community:[]},profile:null,teams:[],photos:[]};
 const ctxt=vm.createContext({stageAccount:'sample-account',stageRevision:10,stageRemoteIds:new Set(['remove','keep']),
  stageRemoteTypes:new Map([['remove','image/png'],['keep','image/jpeg']]),stageConfirmedPhotoDeletions:new Set(['remove','other-no-photo'])});
 vm.runInContext(source.slice(source.indexOf('function stageCreateMetadataReceipt('),source.indexOf('function stageMaybeConfirmAutomaticReceipt(')),ctxt);
 const r=ctxt.stageCreateMetadataReceipt(3,draft,new Set(['keep']));
 assert.deepEqual(JSON.parse(JSON.stringify(r.photos)),[{id:'keep',type:'image/jpeg'}]);
 assert.deepEqual(JSON.parse(JSON.stringify(r.confirmedRemoved)),['remove','other-no-photo']);
 const exact={account:'sample-account',revision:11,chunked:true,snapshot:{...draft,photos:[{id:'keep',type:'image/jpeg'}]}};
 assert.equal(ctxt.stageMatchMetadataReceipt(r,exact),true);
 assert.equal(ctxt.stageMatchMetadataReceipt(r,{...exact,snapshot:{...exact.snapshot,photos:[{id:'remove',type:'image/png'},{id:'keep',type:'image/jpeg'}]}}),false);
 assert.equal(ctxt.stageMatchMetadataReceipt(r,{...exact,snapshot:{...exact.snapshot,photos:[]}}),false);
 assert.equal(ctxt.stageMatchMetadataReceipt(r,{...exact,revision:12}),false);
});
