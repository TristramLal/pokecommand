const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(__dirname+'/bulk-import.js','utf8');
const bulkCleanupSource=s.slice(s.indexOf('function bulkCancelGuide('),s.indexOf('function bulkBindGuideDialog('));
const ctx=vm.createContext({bulkParseText:()=>({name:'Test',cp:'391'}),bulkParseHP:()=>({maxHP:'76'}),bulkReadCPHeader:async()=> '415',bulkLog:()=>{}});
vm.runInContext(s.slice(s.indexOf('function bulkAttributeSuggestions('),s.indexOf('function bulkMergeFrame(')),ctx);
(async()=>{
ctx.bulkPossibleCP=()=>['415'];let p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'415');
ctx.bulkPossibleCP=()=>['391','415'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
ctx.bulkPossibleCP=()=>['400'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
ctx.bulkParseText=()=>({name:'Test',cp:''});ctx.bulkReadCPHeader=async()=>'';p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'400');assert.match(p.validation,/inferred/);
ctx.bulkPossibleCP=()=>['400','401'];p=await ctx.bulkResolveFields(null,'',{});assert.equal(p.cp,'');
console.log('Beta CP decision tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});

vm.runInContext(s.slice(s.indexOf('function bulkMergeFrame('),s.indexOf('function bulkKey(')),ctx);
const make=(cp,validation)=>({name:'greavard',cp,currentHP:'76',maxHP:'76',atk:13,def:11,hp:11,lastSeen:1,validation});
let prev=make('391','CP inferred');assert.equal(ctx.bulkMergeFrame(prev,make('415','OCR supported by HP and IVs'),2),true);assert.equal(prev.cp,'415');
prev=make('391','OCR supported by HP and IVs');assert.equal(ctx.bulkMergeFrame(prev,make('415','OCR supported by HP and IVs'),2),false);
prev=make('','CP unresolved');assert.equal(ctx.bulkMergeFrame(prev,make('415','OCR supported by HP and IVs'),2),true);assert.equal(prev.cp,'415');
prev=make('391','CP inferred');assert.equal(ctx.bulkMergeFrame(prev,{...make('415','OCR supported'),atk:6},2),false);
console.log('Stable observation merge tests passed');

vm.runInContext(s.slice(s.indexOf('function bulkBarStability('),s.indexOf('async function bulkAnalyse(){')),ctx);
let signature='',count=0;const accepted=[];
for(const next of ['4/5/10','4/11/10','4/14/10','4/14/10','4/14/10','','6/11/11','13/11/11','13/11/11','13/11/11']){count=ctx.bulkBarStability(signature,count,next);signature=next;if(count===2)accepted.push(next)}
assert.deepEqual(accepted,['4/14/10','13/11/11']);
console.log('Animated appraisal stability regression passed');

vm.runInContext(s.slice(s.indexOf('function bulkChooseFallback('),s.indexOf('async function bulkReadCPFallback(')),ctx);
const sample=(text,crop)=>({text,crop,confidence:80});
assert.equal(ctx.bulkChooseFallback([sample('400',0),sample('400',1)],['400','410']),'400');
assert.equal(ctx.bulkChooseFallback([sample('400',0),sample('400',0)],['400','410']),'');
assert.equal(ctx.bulkChooseFallback([sample('400',0),sample('410',1)],['400','410']),'');
assert.equal(ctx.bulkChooseFallback([sample('999',0),sample('999',1)],['400','410']),'');
console.log('Constrained CP fallback checks passed');

const zero=(text,crop)=>({text,crop,confidence:0});
const ralts=[zero('414',0),zero('414',1),zero('414',2)];
assert.equal(ctx.bulkChooseFallback(ralts,['411','414','417'],true),'414');
assert.equal(ctx.bulkChooseFallback(ralts,['411','417'],true),'');
assert.equal(ctx.bulkChooseFallback(ralts,['411','414','417']),'');
assert.equal(ctx.bulkChooseFallback([zero('414',0),zero('414',1),zero('417',2)],['414','417'],true),'');
assert.equal(ctx.bulkChooseFallback([zero('414',0),zero('414',1)],['414','417'],true),'');
assert.equal(ctx.bulkChooseFallback([zero('400',0),zero('400',1),zero('400',2)],['400','403','407'],true),'400');

prev=make('391','CP inferred');assert.equal(ctx.bulkMergeFrame(prev,make('415','CP inferred'),2),true);assert.equal(prev.cp,'');assert.equal(ctx.bulkMergeFrame(prev,make('415','OCR supported by HP and IVs'),3),true);assert.equal(prev.cp,'415');assert.match(prev.validation,/^OCR supported/);

const formCtx=vm.createContext({resolvedBaseStats:()=>({source:'ambiguous form'}),baseStatsDB:{records:[{name:'Tornadus',form:'Incarnate',attack:266,defense:164,stamina:188},{name:'Tornadus',form:'Therian',attack:238,defense:189,stamina:188}]},cpmDB:{records:[{multiplier:0.59740001}]}});
vm.runInContext(s.slice(s.indexOf('function bulkPossibleCP('),s.indexOf('async function bulkResolveFields(')),formCtx);
const tornado={name:'tornadus',maxHP:'120'};const candidates=formCtx.bulkPossibleCP(tornado,{atk:15,def:6,hp:13});assert.ok(candidates.includes('1853'));assert.deepEqual(Array.from(tornado.formCandidates['1853']),['Incarnate']);assert.equal(tornado.form,undefined);

const shadowFrame={name:'tornadus',cp:'',currentHP:'116',maxHP:'116',atk:13,def:10,hp:7,lastSeen:32.9,validation:'CP unresolved'};
assert.equal(ctx.bulkMergeFrame(shadowFrame,{...shadowFrame,cp:'1834',validation:'OCR supported by HP and IVs; Compatible form: Incarnate',formCandidates:{1834:['Incarnate']}},34.9),true);
assert.equal(shadowFrame.cp,'1834');assert.equal(shadowFrame.formCandidates['1834'][0],'Incarnate');

vm.runInContext(s.slice(s.indexOf('function bulkAttributeSuggestions('),s.indexOf('async function bulkResolveFields(')),ctx);
assert.equal(ctx.bulkAttributeSuggestions('Lucky Pokémon\nPURIFY'),'Lucky, Shadow');
assert.equal(ctx.bulkAttributeSuggestions('Caught Shiny\nShadow Tornadus\nLucky tag'),'');
assert.equal(ctx.bulkAttributeSuggestions('Dynamax\nGigantamax'),'Gigantamax');

let attr= {...make('415','OCR supported'),flags:'Shadow'};
assert.equal(ctx.bulkMergeFrame(attr,{...make('415','OCR supported'),flags:'Lucky'},2),true);assert.equal(attr.flags,'Shadow, Lucky');
assert.equal(ctx.bulkMergeFrame(attr,{...make('415','OCR supported'),flags:''},3),true);assert.equal(attr.flags,'Shadow, Lucky');
assert.equal(ctx.bulkMergeFrame(attr,{...make('415','OCR supported'),atk:6,flags:'Shiny'},3.5),false);assert.equal(attr.flags,'Shadow, Lucky');
let maxAttr={...make('415','OCR supported'),flags:'Dynamax'};assert.equal(ctx.bulkMergeFrame(maxAttr,{...make('415','OCR supported'),flags:'Gigantamax'},2),true);assert.equal(maxAttr.flags,'Gigantamax');

const starCanvas=(rgb)=>({width:512,height:1112,getContext:()=>({getImageData:()=>({data:Uint8ClampedArray.from([...rgb,255])})})});
assert.equal(ctx.bulkFavourite(starCanvas([183,147,17])),true);
assert.equal(ctx.bulkFavourite(starCanvas([188,188,188])),false);
assert.equal(ctx.bulkFavourite(null),false);

const d={name:'mankey',cp:'461',maxHP:'71',time:10};
assert.equal(ctx.bulkMatchDetail(d,d,12),true);
assert.equal(ctx.bulkMatchDetail(d,{...d,cp:'462'},12),false);
assert.equal(ctx.bulkMatchDetail(d,{...d,maxHP:'72'},12),false);
assert.equal(ctx.bulkMatchDetail(d,d,19),false);
assert.equal(ctx.bulkMatchDetail(d,{...d,cp:''},12),false);

let conflict={...make('','CP conflict'),cpReadings:['3937']};
assert.equal(ctx.bulkMergeFrame(conflict,{...make('3047','CP inferred'),cpReadings:[]},2),true);assert.equal(conflict.cp,'');assert.equal(conflict.cpReadings[0],'3937');
assert.equal(ctx.bulkMergeFrame(conflict,{...make('3937','OCR supported'),cpReadings:['3937']},3),true);assert.equal(conflict.cp,'3937');

const formsFixture=vm.createContext({resolvedBaseStats:()=>({source:'reference',name:'Example',form:'Normal',attack:200,defense:150,stamina:200}),baseStatsDB:{records:[{name:'Example',form:'Normal',attack:200,defense:150,stamina:200},{name:'Example',form:'Alternate',attack:300,defense:150,stamina:200}]},cpmDB:{records:[{multiplier:.6}]}});
vm.runInContext(s.slice(s.indexOf('function bulkPossibleCP('),s.indexOf('function bulkAttributeSuggestions(')),formsFixture);
const multi={name:'Example',maxHP:'120'};assert.equal(formsFixture.bulkPossibleCP(multi,{atk:0,def:0,hp:0}).length,2);assert.ok(Object.values(multi.formCandidates).some(f=>f.includes('Alternate')));
assert.equal(formsFixture.bulkPossibleCP({...multi,form:'Normal'},{atk:0,def:0,hp:0}).length,1);

assert.equal(ctx.bulkShouldReadFrame(2,1,7,{cp:'3047',maxHP:'189',validation:'CP inferred'}),true);
assert.equal(ctx.bulkShouldReadFrame(2,1,7,{cp:'3047',maxHP:'189',validation:'OCR supported'}),false);
assert.equal(ctx.bulkShouldReadFrame(2,1,5,{cp:''}),false);
assert.equal(ctx.bulkShouldReadFrame(2,1.9,6,null),true);

// Preview selection must preserve the best capture and its timestamp.
let preview={...make('415','OCR supported'),blob:'clear',time:1,frameQuality:4};
assert.equal(ctx.bulkMergeFrame(preview,{...make('415','OCR supported'),blob:'moving',time:2,frameQuality:1},2),true);
assert.equal(preview.blob,'clear');assert.equal(preview.time,1);
assert.equal(ctx.bulkMergeFrame(preview,{...make('415','OCR supported'),blob:'equal',time:3,frameQuality:4},3),true);
assert.equal(preview.blob,'clear');
let weak={...make('415','CP inferred'),blob:'weak',time:1,frameQuality:4};
assert.equal(ctx.bulkMergeFrame(weak,{...make('415','OCR supported'),blob:'verified',time:2,frameQuality:1,detailAttributeSuggestion:'Gigantamax'},2),true);
assert.equal(weak.blob,'verified');assert.equal(weak.time,2);assert.equal(weak.detailAttributeSuggestion,'Gigantamax');assert.ok(!weak.flags);
console.log('Preview ranking and provisional attribute regression passed');

const duplicateCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkDuplicateKey('),s.indexOf('async function bulkCommit(')),duplicateCtx);
const original=[{name:'Tornadus',form:'Incarnate',cp:'1853',atk:15,def:6,hp:13}];
const selected=[
 {...original[0]},
 {...original[0]},
 {name:'Tornadus',form:'Therian',cp:'1853',atk:15,def:6,hp:13},
 {name:'Tornadus',form:'Incarnate',cp:'',atk:15,def:6,hp:13}
];
const warnings=duplicateCtx.bulkDuplicateSummary(selected,original);
assert.equal(warnings.existingMatches,2);
assert.equal(warnings.batchMatches,1);
assert.equal(warnings.total,3);
assert.equal(selected.length,4);
console.log('Non-destructive duplicate warning checks passed');

const cpCtx=vm.createContext({});
vm.runInContext(
 s.slice(s.indexOf('function bulkParseCPLine('),s.indexOf('function bulkChooseCP(')),
 cpCtx
);
for(const [input,expected] of [
 ['CP 415','415'],['C P 3,937','3937'],['CP 10000','10000'],
 ['CP 1,234','1234'],['CP 1 234','1234'],['C P 3 937','3937'],['CP 1,23',''],['CP 1 23',''],['CP 12 34',''],['CP 3 93 7',''],['CP 3,93,7',''],
 ['CP 123,',''],['CP ,415',''],['CP 9',''],['CP 999999',''],
 ['CP 0',''],['CP 123abc',''],['CP 1,234,567','']
])assert.equal(cpCtx.bulkParseCPLine(input),expected,'CP parser: '+input);
console.log('Strict CP OCR parsing checks passed');

const generalCtx=vm.createContext({bulkKnownSpecies:()=> 'Example'});
vm.runInContext(
 s.slice(s.indexOf('function bulkParseText('),s.indexOf('async function bulkOCRRegions('))+
 '\n'+s.slice(s.indexOf('function bulkParseCPLine('),s.indexOf('function bulkChooseCP(')),
 generalCtx
);
for(const [raw,expected] of [
 ['CP 415\n76 / 76 HP','415'],
 ['C P 3,937\nAppraise','3937'],['C P 3 937\nAppraise','3937'],['CP 1 234\n76 / 76 HP','1234'],
 ['CP 415\nCP 415','415'],
 ['CP 415\nCP 416',''],
 ['CP 3,93,7',''],
 ['CP 999999',''],
 ['Nice CP 415',''],
 ['CP 415 extra',''],
 ['CP 415\n76 / 76 HP\nCP 416','']
])assert.equal(generalCtx.bulkParseText(raw).cp,expected,'General OCR: '+raw);
assert.equal(generalCtx.bulkParseText('CP 415\n76 / 76 HP').currentHP,'76');
console.log('General OCR CP ambiguity regression passed');

for(const [raw,expected] of [
 ['76 / 76 HP','76'],
  ['HP 76 / 76','76'],['HP: 76 / 76','76'],['HP. 076 / 076','76'],['HP 076 / 076','76'],['HP: 76 / 76\n76 / 76 HP','76'],['HP: 76 / 76\nHP: 75 / 76',''],['76 / 76 HP\nHP 76 / 76','76'],['HP 76 / 76\nHP 75 / 76',''],
 ['76 / 76 HP\n76 / 76 HP','76'],
 ['076 / 076 HP','76'],
 ['076 / 076 HP\n76 / 76 HP','76'],
 ['0076 / 0076 HP\n76 / 76 HP','76'],
 ['076 / 077 HP\n76 / 77 HP','76'],
 ['076 / 076 HP\n75 / 76 HP',''],
 ['076 / 076 HP\n76 / 077 HP',''],
 ['076 / 076 HP\n90 / 80 HP',''],
 ['0000 / 0076 HP\n0 / 76 HP','0'],
 ['76 / 76 HP\n75 / 76 HP',''],
 ['76 / 76 HP\n76 / 77 HP',''],
 ['90 / 80 HP',''],
 ['76 / 0 HP',''],
 ['76 / 76 HP\nHP unreadable','76'],
 ['No HP reading','']
])assert.equal(generalCtx.bulkParseText(raw).currentHP,expected,'Conflicting HP OCR: '+raw);


const voteCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkChooseCP('),s.indexOf('async function bulkReadCPHeader(')),voteCtx);
const vote=(crop,cp,confidence=85)=>({crop,cp,confidence});
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(0,'415'),vote(0,'415')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'415')]),'415');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(0,'416'),vote(1,'415')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'415'),vote(2,'416')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'416')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415',44),vote(1,'415')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'415'),vote(2,'416'),vote(2,'416')]),'');
console.log('Independent crop OCR voting regression passed');

assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'415'),vote(2,'415')]),'415');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(0,'416'),vote(1,'415'),vote(2,'415')]),'');
assert.equal(voteCtx.bulkChooseCP([vote(0,'415'),vote(1,'415',44),vote(2,'415')]),'415');
console.log('Conservative contradictory-crop OCR regression passed');

const barCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkValidAppraisalBars('),s.indexOf('function bulkBarStability(')),barCtx);
assert.equal(barCtx.bulkValidAppraisalBars({atk:0,def:15,hp:8}),true);
assert.equal(barCtx.bulkValidAppraisalBars({atk:'0',def:'15',hp:'8'}),true);
for(const invalid of [
 {atk:'',def:10,hp:10},{atk:null,def:10,hp:10},
 {atk:-1,def:10,hp:10},{atk:16,def:10,hp:10},
 {atk:10.5,def:10,hp:10},{atk:'NaN',def:10,hp:10},
 {atk:10,def:10},{atk:10,def:10,hp:Infinity}
])assert.equal(barCtx.bulkValidAppraisalBars(invalid),false,'Reject invalid IV bars: '+JSON.stringify(invalid));
console.log('Appraisal IV validation regression passed');

const screenshotCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkValidAppraisalBars('),s.indexOf('function bulkBarStability(')),screenshotCtx);
assert.equal(JSON.stringify(screenshotCtx.bulkScreenshotBars({atk:0,def:15,hp:8})),JSON.stringify({atk:0,def:15,hp:8,needsReview:false}));
assert.equal(screenshotCtx.bulkScreenshotBars({atk:'7',def:'8',hp:'9'}).needsReview,false);
for(const sample of [
 {atk:'',def:10,hp:10},{atk:16,def:10,hp:10},
 {atk:10,def:-1,hp:10},{atk:10,def:10,hp:'?'},
 {atk:10,def:10,hp:10,reason:'Bar detection uncertain'},
 null
]){
 const result=screenshotCtx.bulkScreenshotBars(sample);
 assert.equal(result.needsReview,true,'Screenshot must require review: '+JSON.stringify(sample));
 assert.equal(result.atk,'');assert.equal(result.def,'');assert.equal(result.hp,'');
}
console.log('Screenshot appraisal uncertainty regression passed');

const sizeCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkScanCanvasSize('),s.indexOf('function bulkChooseImages(')),sizeCtx);
function sized(w,h){const d=sizeCtx.bulkScanCanvasSize(w,h);return d?JSON.parse(JSON.stringify(d)):null}
assert.deepEqual(sized(1080,1920),{width:1080,height:1920});
assert.deepEqual(sized(2160,3840),{width:1080,height:1920});
assert.deepEqual(sized(4000,3000),{width:1080,height:810});
assert.deepEqual(sized(640,480),{width:640,height:480});
assert.deepEqual(sized(1,1),{width:1,height:1});
assert.equal(sized(0,100),null);
assert.equal(sized(100,Infinity),null);
assert.equal(sized(NaN,100),null);
console.log('Screenshot memory bounds regression passed');

const sourceIndex=s.indexOf("async function bulkAnalyse(){");
const videoEnd=s.indexOf('function bulkReview(){',sourceIndex);
const videoScannerSource=s.slice(sourceIndex,videoEnd);
assert.match(videoScannerSource,/catch\(e\)\{if\(state\.cancel\)return;bulkLog\('scan-error'/);
assert.match(videoScannerSource,/bulkReview\(\);bulkStatus\('Video scan stopped/);
assert.match(videoScannerSource,/no Pokémon were imported/);
const screenshotScannerSource=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
assert.match(screenshotScannerSource,/if\(state\.rows\.length\)\{bulkReview\(\)/);
assert.match(screenshotScannerSource,/context\.drawImage\(bitmap,0,0,canvas\.width,canvas\.height\)/);
console.log('Partial import recovery regression passed');

(async()=>{
 const workerSource=s.slice(s.indexOf('let bulkWorkerPromise=null;'),s.indexOf('function bulkParseCPLine('));
 const events=[];
 let creates=0,terminates=0,logs=[];
 const fixture=vm.createContext({
  Tesseract:{createWorker:async()=>{
   creates++;
   const id=creates;
   return {setParameters:async()=>{},recognize:async()=>{events.push('recognize-'+id);if(id===1)throw Error('OCR engine stopped');return {data:{text:'CP 415'}}},terminate:async()=>{terminates++}};
  }},
  bulkLog:(stage,info)=>logs.push({stage,info})
 });
 vm.runInContext(workerSource,fixture);
 const recovered=await fixture.bulkRecognize({},'CP0123456789','7');
 assert.equal(recovered.data.text,'CP 415');
 assert.equal(creates,2);
 assert.equal(terminates,1);
 assert.equal(logs.length,1);
 await fixture.bulkRecognize({});
 assert.equal(creates,2,'Healthy OCR worker is reused after recovery');
 assert.equal(events.at(-1),'recognize-2');

 let created=0;
 const startupFixture=vm.createContext({
  Tesseract:{createWorker:async()=>{
   created++;
   if(created===1)throw Error('Startup failed');
   return {setParameters:async()=>{},recognize:async()=>({data:{text:'ready'}}),terminate:async()=>{}};
  }},
  bulkLog:()=>{}
 });
 vm.runInContext(workerSource,startupFixture);
 assert.equal((await startupFixture.bulkRecognize({})).data.text,'ready');
 assert.equal(created,2);

 let exhausted=0;
 const failingFixture=vm.createContext({
  Tesseract:{createWorker:async()=>{exhausted++;return {setParameters:async()=>{},recognize:async()=>{throw Error('OCR unavailable')},terminate:async()=>{}}}},
  bulkLog:()=>{}
 });
 vm.runInContext(workerSource,failingFixture);
 await assert.rejects(failingFixture.bulkRecognize({}),/OCR unavailable/);
 assert.equal(exhausted,2,'Recovery is bounded to one retry');
 console.log('OCR worker restart and bounded recovery regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const workerSource=s.slice(s.indexOf('let bulkWorkerPromise=null;'),s.indexOf('function bulkParseCPLine('));
 const timeline=[];
 let configured='',active=0,maxActive=0,created=0;
 const fixture=vm.createContext({
  Tesseract:{createWorker:async()=>{
   created++;
   return {
    setParameters:async params=>{configured=params.tessedit_char_whitelist;},
    recognize:async canvas=>{
     active++;maxActive=Math.max(maxActive,active);
     timeline.push('start:'+canvas.id+':'+configured);
     await new Promise(resolve=>setImmediate(resolve));
     const observed=configured;
     timeline.push('end:'+canvas.id+':'+observed);
     active--;
     return {data:{text:observed}};
    },
    terminate:async()=>{}
   };
  }},
  bulkLog:()=>{},setImmediate
 });
 vm.runInContext(workerSource,fixture);
 const requests=[
  fixture.bulkRecognize({id:1},'CP0123456789','7'),
  fixture.bulkRecognize({id:2},'ABCDEFGHI','6'),
  fixture.bulkRecognize({id:3},'0123456789','7')
 ];
 const responses=await Promise.all(requests);
 assert.deepEqual(responses.map(x=>x.data.text),['CP0123456789','ABCDEFGHI','0123456789']);
 assert.equal(maxActive,1,'Only one OCR call can use the mutable worker at a time');
 assert.equal(created,1,'Concurrent requests reuse the same worker');
 assert.deepEqual(timeline,['start:1:CP0123456789','end:1:CP0123456789','start:2:ABCDEFGHI','end:2:ABCDEFGHI','start:3:0123456789','end:3:0123456789']);
 console.log('Concurrent OCR parameter isolation regression passed');

 let calls=0;
 const recoverFixture=vm.createContext({
  Tesseract:{createWorker:async()=>({
   setParameters:async()=>{},
   recognize:async()=>{calls++;if(calls<=2)throw Error('Temporary OCR failure');return {data:{text:'recovered'}};},
   terminate:async()=>{}
  })},bulkLog:()=>{}
 });
 vm.runInContext(workerSource,recoverFixture);
 const first=recoverFixture.bulkRecognize({});
 const second=recoverFixture.bulkRecognize({});
 await assert.rejects(first,/Temporary OCR failure/);
 assert.equal((await second).data.text,'recovered','Failure must not poison queued OCR scans');
 console.log('OCR queue failure recovery regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const loaderSource=s.slice(s.indexOf('let bulkOCRLibraryPromise=null;'),s.indexOf('function bulkVideoReady('));
 const scripts=[];
 const win={};
 const fixture=vm.createContext({
  window:win,setTimeout,clearTimeout,
  document:{
   createElement:()=>({remove(){this.removed=true}}),
   head:{appendChild:script=>{scripts.push(script)}}
  }
 });
 vm.runInContext(loaderSource,fixture);
 const one=fixture.bulkLoadOCR(),two=fixture.bulkLoadOCR();
 assert.equal(one,two,'Simultaneous imports must share one library load');
 assert.equal(scripts.length,1,'Only one OCR script can be inserted');
 scripts[0].onerror();
 await assert.rejects(one,/could not load/);
 await assert.rejects(two,/could not load/);
 assert.equal(scripts[0].removed,true,'Failed script must be removed');
 const retry=fixture.bulkLoadOCR();
 assert.equal(scripts.length,2,'A failed OCR load must be retryable');
 win.Tesseract={createWorker:()=>{}};
 scripts[1].onload();
 await retry;
 await fixture.bulkLoadOCR();
 assert.equal(scripts.length,2,'Loaded OCR engine must not be downloaded again');

 const brokenScripts=[];
 const missingFixture=vm.createContext({
  window:{},setTimeout,clearTimeout,
  document:{
   createElement:()=>({remove(){this.removed=true}}),
   head:{appendChild:x=>brokenScripts.push(x)}
  }
 });
 vm.runInContext(loaderSource,missingFixture);
 const missing=missingFixture.bulkLoadOCR();
 brokenScripts[0].onload();
 await assert.rejects(missing,/without a recognizer/);
 assert.equal(brokenScripts[0].removed,true);
 const another=missingFixture.bulkLoadOCR();
 assert.equal(brokenScripts.length,2);
 brokenScripts[1].onerror();
 await assert.rejects(another,/could not load/);

 const timedScripts=[],timers=new Map(),cleared=[];
 let nextTimer=0;
 const timedFixture=vm.createContext({
  window:{},
  setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id},
  clearTimeout:id=>{cleared.push(id);timers.delete(id)},
  document:{
   createElement:()=>({remove(){this.removed=true}}),
   head:{appendChild:script=>timedScripts.push(script)}
  }
 });
 vm.runInContext(loaderSource,timedFixture);
 const stalled=timedFixture.bulkLoadOCR();
 const sameStalled=timedFixture.bulkLoadOCR();
 assert.equal(stalled,sameStalled,'Stalled OCR download should remain single-flight');
 assert.equal(timedScripts.length,1);
 assert.equal(timers.size,1,'OCR load must have a timeout');
 const lateLoad=timedScripts[0].onload,lateError=timedScripts[0].onerror;
 [...timers.values()][0]();
 await assert.rejects(stalled,/download timed out/);
 assert.equal(timedScripts[0].removed,true,'Timed-out script must be removed');
 assert.equal(timedScripts[0].onload,null,'Timed-out script must detach load callback');
 assert.equal(timedScripts[0].onerror,null,'Timed-out script must detach error callback');
 assert.equal(timers.size,0,'Timeout must be cleared after settlement');
 lateLoad();lateError();
 const afterTimeout=timedFixture.bulkLoadOCR();
 assert.equal(timedScripts.length,2,'Timeout must allow an OCR library retry');
 timedScripts[1].onerror();
 await assert.rejects(afterTimeout,/could not load/);
 assert.equal(timers.size,0,'Failed retry must clear timeout');
 console.log('OCR library load concurrency and retry regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 assert.match(html,/function save\(\)\{\s*try\{writeCollection\(\)\}/);
 assert.match(html,/function save\(\)[\s\S]*?render\(\);return false\}[\s\S]*?render\(\);return true;/);
 const importSource=s.slice(s.indexOf('function bulkValidImportInteger('));
 const alerts=[];
 const root={
  querySelectorAll(selector){
   if(selector==='[data-bulk-include]:checked')return [{dataset:{bulkInclude:'0'}}];
   if(selector==='[data-bulk-row="0"]')return [
    ['name','Testmon'],['cp','415'],['atk','15'],['def','14'],['hp','13'],
    ['currentHP','70'],['maxHP','70'],['form',''],['flags','']
   ].map(([field,value])=>({dataset:{bulkField:field},value}));
   return [];
  }
 };
 function fixture(persisted,photosFail=false){
  const existing={id:'original',name:'Existing Pokémon'};
  const model={pokemon:[existing]};
  const messages=[],logs=[];let photos=0,renders=0,closed=0;
  const sandbox=vm.createContext({
   document:{getElementById:id=>id==='bulkResults'?root:{close:()=>{closed++}}},
   bulkState:{busy:false,rows:[{blob:{name:'appraisal.png'}}]},
   bulkDuplicateSummary:()=>({total:0}),data:model,
   confirm:()=>true,alert:m=>messages.push(m),bulkLog:(type,details)=>logs.push({type,details}),
   uid:()=> 'new-1',dexMap:{testmon:123},save:()=>persisted,
   render:()=>{renders++},savePokemonPhoto:async()=>{photos++;if(photosFail)throw Error('Quota exceeded')},
   console:{warn:()=>{}}
  });
  vm.runInContext(bulkCleanupSource+importSource,sandbox);
  return {sandbox,model,messages,logs,get photos(){return photos},get renders(){return renders},get closed(){return closed}};
 }
 const failed=fixture(false);
 await failed.sandbox.bulkCommit();
 assert.equal(failed.model.pokemon.length,1,'Failed storage must not leave unsaved Pokémon in memory');
 assert.equal(failed.model.pokemon[0].id,'original');
 assert.equal(failed.photos,0,'Do not store orphan photos when collection persistence fails');
 assert.equal(failed.closed,0,'Keep review open so the user can retry');
 assert.equal(failed.sandbox.bulkState.busy,false);
 assert.equal(failed.sandbox.bulkState.rows.length,1,'Failed save retains the original review');
 assert.ok(failed.logs.some(x=>x.type==='import-rolled-back'));
 assert.match(failed.messages.join(' '),/collection is unchanged/);
 const ok=fixture(true);
 await ok.sandbox.bulkCommit();
 assert.equal(ok.model.pokemon.length,2);
 assert.equal(ok.photos,1);
 assert.equal(ok.closed,1);
 assert.equal(ok.sandbox.bulkState.busy,false);
 assert.equal(ok.sandbox.bulkState.rows.length,0,'Confirmed import clears review without native close event');
 assert.match(ok.messages.join(' '),/Imported 1 Pokémon/);
 const photoError=fixture(true,true);
 await photoError.sandbox.bulkCommit();
 assert.equal(photoError.model.pokemon.length,2,'Photo storage failures must not undo a persisted Pokémon');
 assert.equal(photoError.closed,1);
 assert.match(photoError.messages.join(' '),/image\(s\) could not be saved/);
 console.log('Atomic collection import and photo failure regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

const importNumberCtx=vm.createContext({});
vm.runInContext(s.slice(s.indexOf('function bulkValidImportInteger('),s.indexOf('async function bulkCommit(){')),importNumberCtx);
for(const [value,min,max] of [['415',10,99999],['000415',10,99999],['0',0,15],['15',0,15],['9999',0,9999]])
 assert.equal(importNumberCtx.bulkValidImportInteger(value,min,max),true,'Should accept '+value);
for(const [value,min,max] of [['1e3',10,99999],['0x10',10,99999],['+415',10,99999],['15.0',0,15],['-1',0,15],['',0,15],[' 15',0,15],['15 ',0,15],['Infinity',0,9999],['1,000',10,99999],['9',10,99999],['100000',10,99999],['16',0,15],['9007199254740992',0,9999999999999999]])
 assert.equal(importNumberCtx.bulkValidImportInteger(value,min,max),false,'Should reject '+value);
console.log('Strict bulk import numeric regression passed');

(async()=>{
 const source=s.slice(s.indexOf('function bulkValidImportInteger('));
 const cases=[
  {field:'cp',value:'1e3',expected:'valid name and CP'},
  {field:'cp',value:'0x20',expected:'valid name and CP'},
  {field:'atk',value:'1e1',expected:'all three IVs'},
  {field:'def',value:'16',expected:'all three IVs'},
  {field:'currentHP',value:'1e2',expected:'invalid current HP'},
  {field:'maxHP',value:'10000',expected:'invalid maximum HP'},
  {field:'maxHP',value:'',expected:'maximum HP required'},
  {field:'currentHP',value:'99',expected:'invalid maximum HP'}
 ];
 for(const check of cases){
  const fields={name:'Testmon',cp:'415',atk:'10',def:'10',hp:'10',currentHP:'70',maxHP:'70',form:'',flags:''};
  fields[check.field]=check.value;
  let saves=0,confirmations=0;
  const root={querySelectorAll(selector){
   if(selector==='[data-bulk-include]:checked')return [{dataset:{bulkInclude:'0'}}];
   if(selector==='[data-bulk-row="0"]')return Object.entries(fields).map(([key,value])=>({dataset:{bulkField:key},value}));
   return [];
  }};
  const messages=[],model={pokemon:[{id:'existing'}]};
  const sandbox=vm.createContext({
   document:{getElementById:id=>id==='bulkResults'?root:{close:()=>{}}},
   bulkState:{busy:false,rows:[{blob:{}}]},bulkDuplicateSummary:()=>({total:0}),data:model,
   confirm:()=>{confirmations++;return true},alert:m=>messages.push(m),
   bulkLog:()=>{},uid:()=> 'new',dexMap:{testmon:1},save:()=>{saves++;return true},
   render:()=>{},savePokemonPhoto:async()=>{}
  });
  vm.runInContext(source,sandbox);
  await sandbox.bulkCommit();
  assert.equal(confirmations,0,'Invalid '+check.field+' must not prompt to import');
  assert.equal(saves,0,'Invalid '+check.field+' must not reach persistent storage');
  assert.equal(model.pokemon.length,1,'Invalid '+check.field+' must not modify collection');
  assert.match(messages.join(' '),new RegExp(check.expected));
 }
 console.log('Invalid imports cannot modify collection regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const decoderSource=s.slice(s.indexOf('function bulkIsScreenshotFile('),s.indexOf('async function bulkAnalyseImages('));
 const mimeCtx=vm.createContext({bulkState:{},bulkStatus:()=>{},bulkLog:()=>{},document:{getElementById:()=>null}});
 vm.runInContext(decoderSource,mimeCtx);
 const accepted=[
  {name:'scan.png',type:'image/png'}, {name:'photo.HEIC',type:''},
  {name:'photo.heif',type:''}, {name:'scan.avif',type:''},
  {name:'scan.jpeg',type:''},
  {name:'image.jpeg',type:'image/jpeg'}, {name:'image.png',type:'image/x-png'},
  {name:'image.jpg',type:'image/jpg'}, {name:'image.webp',type:'image/webp'},
  {name:'image.heif',type:'image/heif'}, {name:'image.avif',type:'image/avif'}
 ];
 const rejected=[
  {name:'recording.mp4',type:'video/mp4'}, {name:'scan.png',type:'video/mp4'},
  {name:'notes.txt',type:''},{name:'recording.mov',type:''},
  {name:'animated.gif',type:'image/gif'}, {name:'vector.svg',type:'image/svg+xml'},
  {name:'scan.tiff',type:'image/tiff'}, {name:'scan.png',type:'image/gif'},
  {name:'vector.svg',type:''}, {name:'animated.gif',type:''},
  {name:'scan.png',type:'application/pdf'},null
 ];
 for(const file of accepted)assert.equal(mimeCtx.bulkIsScreenshotFile(file),true,'Accept '+file.name);
 for(const file of rejected)assert.equal(mimeCtx.bulkIsScreenshotFile(file),false,'Reject '+file?.name);
 mimeCtx.bulkChooseImages({files:[...accepted,...rejected]});
 assert.equal(mimeCtx.bulkState.imageFiles.length,accepted.length);
 console.log('MIME-less screenshot selection regression passed');

 let decoded=0;
 const fast=vm.createContext({
  createImageBitmap:async()=>{decoded++;return {width:1080,height:1920,close(){}}},
  setTimeout,clearTimeout,
  bulkLog:()=>{}
 });
 vm.runInContext(decoderSource,fast);
 const direct=await fast.bulkDecodeScreenshot({name:'a.png'});
 assert.equal(direct.width,1080);assert.equal(decoded,1);

 function fallbackContext(bitmapBehavior){
  const urls=[],images=[],logs=[],timers=[];
  let id=0;
  const context={
   URL:{createObjectURL:()=>{const url='blob:sample-'+(++id);urls.push(['create',url]);return url},
        revokeObjectURL:url=>urls.push(['revoke',url])},
   Image:function(){
    const image={width:500,height:900};
    Object.defineProperty(image,'src',{set(value){image.url=value;images.push(image)}});
    return image;
   },
   bulkLog:(name,payload)=>logs.push({name,payload}),
   setTimeout:fn=>{timers.push(fn);return timers.length},
   clearTimeout:()=>{}
  };
  if(bitmapBehavior==='reject')context.createImageBitmap=async()=>{throw Error('Unsupported decoder')};
  else if(bitmapBehavior==='accept')context.createImageBitmap=async()=>({width:100,height:200});
  const sandbox=vm.createContext(context);
  vm.runInContext(decoderSource,sandbox);
  return {sandbox,urls,images,logs,timers};
 }
 const fallback=fallbackContext('reject');
 const pending=fallback.sandbox.bulkDecodeScreenshot({name:'test.HEIC'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(fallback.images.length,1,'Failed bitmap decoding must try browser image');
 fallback.images[0].onload();
 const image=await pending;
 assert.equal(image.height,900);
 assert.equal(fallback.logs[0].name,'image-decoder-fallback');
 assert.deepEqual(fallback.urls.map(x=>x[0]),['create','revoke']);

 const noBitmap=fallbackContext('absent');
 const noBitmapPromise=noBitmap.sandbox.bulkDecodeScreenshot({name:'test.png'});
 assert.equal(noBitmap.images.length,1);
 noBitmap.images[0].onload();
 await noBitmapPromise;
 assert.deepEqual(noBitmap.urls.map(x=>x[0]),['create','revoke']);

 const broken=fallbackContext('reject');
 const failure=broken.sandbox.bulkDecodeScreenshot({name:'broken.png'});
 await new Promise(resolve=>setImmediate(resolve));
 broken.images[0].onerror();
 await assert.rejects(failure,/Cannot decode screenshot/);
 assert.deepEqual(broken.urls.map(x=>x[0]),['create','revoke']);

 const stalled=fallbackContext('absent');
 const stalledPromise=stalled.sandbox.bulkDecodeScreenshot({name:'stuck.png'});
 assert.equal(stalled.timers.length,1,'Fallback must register a decode timeout');
 stalled.timers[0]();
 await assert.rejects(stalledPromise,/Screenshot decoding timed out/);
 assert.equal(stalled.images[0].onload,null,'Timeout must remove image callbacks');
 assert.equal(stalled.images[0].onerror,null,'Timeout must remove error callbacks');
 assert.deepEqual(stalled.urls.map(x=>x[0]),['create','revoke'],'Timeout must release image URL');
 const lateCallback=stalled.images[0].onload;
 assert.equal(lateCallback,null,'Late decode event cannot re-resolve a timed-out image');

 const throwing=vm.createContext({
  URL:{createObjectURL:()=> 'blob:bad',revokeObjectURL:url=>{throwing.revoked=url}},
  Image:function(){throw Error('Cannot create image')},
  setTimeout:()=>1,clearTimeout:()=>{},bulkLog:()=>{}
 });
 vm.runInContext(decoderSource,throwing);
 await assert.rejects(throwing.bulkDecodeScreenshot({name:'broken.png'}),/Cannot create image/);
 assert.equal(throwing.revoked,'blob:bad','Image construction error must revoke URL');


 const delayed=fallbackContext('absent');
 let completeBitmap,lateClosed=0;
 delayed.sandbox.createImageBitmap=()=>new Promise(resolve=>{completeBitmap=resolve});
 const timed=delayed.sandbox.bulkDecodeScreenshot({name:'timeout.png'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(delayed.timers.length,1,'Bitmap decoder must have its own timeout');
 delayed.timers[0]();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(delayed.images.length,1,'Bitmap timeout must switch to browser image fallback');
 assert.equal(delayed.logs[0].name,'image-decoder-fallback');
 assert.match(delayed.logs[0].payload.error,/Bitmap decoding timed out/);
 delayed.images[0].onload();
 const recovered=await timed;
 assert.equal(recovered.width,500);
 completeBitmap({close(){lateClosed++}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(lateClosed,1,'Late bitmap must be closed after fallback');
 assert.deepEqual(delayed.urls.map(x=>x[0]),['create','revoke']);

 // A bitmap that finishes after timeout can throw while closing. That error
 // must be logged and contained so the already-recovered screenshot stays usable.
 const lateFailure=fallbackContext('absent');
 let finishLateBitmap;
 lateFailure.sandbox.createImageBitmap=()=>new Promise(resolve=>{finishLateBitmap=resolve});
 const latePending=lateFailure.sandbox.bulkDecodeScreenshot({name:'late-close.png'});
 await new Promise(resolve=>setImmediate(resolve));
 lateFailure.timers[0]();
 await new Promise(resolve=>setImmediate(resolve));
 lateFailure.images[0].onload();
 const stillDecoded=await latePending;
 finishLateBitmap({close(){throw Error('Browser bitmap already closed')}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(stillDecoded.width,500,'Fallback screenshot remains available after late close error');
 assert.equal(lateFailure.logs.at(-1).name,'image-late-bitmap-cleanup-error');
 assert.match(lateFailure.logs.at(-1).payload.error,/already closed/);
 assert.deepEqual(lateFailure.urls.map(x=>x[0]),['create','revoke']);

 const early=fallbackContext('accept');
 const earlyImage=await early.sandbox.bulkDecodeScreenshot({name:'fast.png'});
 assert.equal(earlyImage.width,100);
 assert.equal(early.images.length,0,'Fast bitmap path must not activate fallback');

 const imageScannerSource=s.slice(s.indexOf('async function bulkAnalyseImages('),s.indexOf('function bulkStop()'));
 assert.match(imageScannerSource,/bitmap=await bulkDecodeScreenshot\(file\)/);
 assert.match(imageScannerSource,/bulkReleaseDecodedBitmap\(bitmap,i\)/,'Screenshot scanner must release bitmaps through guarded cleanup');
 console.log('Screenshot decoder fallback and cleanup regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const seekCode=s.slice(s.indexOf('function bulkSeekFrame('),s.indexOf('function bulkKnownSpecies('));
 function mockVideo(current=0,ready=2,throwOnSeek=false){
  const listeners=new Map();
  const video={readyState:ready,currentTime:current,
   addEventListener:(event,callback)=>{listeners.set(event,callback)},
   removeEventListener:(event,callback)=>{if(listeners.get(event)===callback)listeners.delete(event)}
  };
  let seeks=0;
  Object.defineProperty(video,'currentTime',{
   get(){return current},
   set(value){seeks++;if(throwOnSeek)throw Error('Seek rejected');current=value}
  });
  return {video,listeners,get seeks(){return seeks},emit:event=>listeners.get(event)?.()};
 }
 const context=vm.createContext({setTimeout,clearTimeout,Error,Promise,Math});
 vm.runInContext(seekCode,context);
 const already=mockVideo(0.1,2);
 await context.bulkSeekFrame(already.video,0.1);
 assert.equal(already.seeks,0,'Already decoded frames must not seek again');
 assert.equal(already.listeners.size,0,'No listeners needed for an already-ready frame');
 const moving=mockVideo(0,2);
 const pending=context.bulkSeekFrame(moving.video,0.2);
 assert.equal(moving.seeks,1);
 assert.equal(moving.listeners.has('seeked'),true);
 moving.emit('seeked');
 await pending;
 assert.equal(moving.listeners.size,0,'Successful seek must clean listeners');
 const denied=mockVideo(0,2,true);
 await assert.rejects(context.bulkSeekFrame(denied.video,0.4),/Seek rejected/);
 assert.equal(denied.listeners.size,0,'Synchronous seek errors must clean listeners');
 const broken=mockVideo(0,2);
 const brokenPromise=context.bulkSeekFrame(broken.video,0.3);
 broken.emit('error');
 await assert.rejects(brokenPromise,/Unable to seek video frame/);
 assert.equal(broken.listeners.size,0,'Video errors must clean listeners');
 const videoBody=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(s,/async function bulkSampleVideoFrame\([\s\S]*?await bulkSeekFrame\(video,target\)/);
 assert.match(videoBody,/await bulkSampleVideoFrame\(video,canvas,ctx,probe,probeCtx,t\)/);
 assert.doesNotMatch(videoBody,/let seek=bulkVideoReady\(video,'seeked'\)/);
 console.log('Video seek event cleanup and identical-frame regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const source=s.slice(s.indexOf('function bulkIsVideoFile('),s.indexOf('function bulkScanCanvasSize('));
 let status='',events=[];
 const scanButton={disabled:true};
 const results={innerHTML:'previous review'};
 const context=vm.createContext({
  bulkState:{file:null,rows:[],busy:false,cancel:false},
  bulkLog:(type,details)=>events.push({type,details}),
  bulkStatus:value=>{status=value},
  document:{getElementById:id=>id==='bulkAnalyse'?scanButton:results}
 });
 vm.runInContext(source,context);
 const valid=[
  {name:'recording.MOV',type:'',size:1024},
  {name:'capture.mp4',type:'video/mp4',size:2048},
  {name:'clip.mov',type:'video/quicktime',size:4096},
  {name:'capture.webm',type:'',size:8192},
  {name:'clip.m4v',type:'video/x-m4v',size:512},
  {name:'clip.webm',type:'video/webm',size:1024},
  {name:'clip.mov',type:'video/mov',size:2048},
  {name:'clip.m4v',type:'',size:512}
 ];
 const invalid=[
  {name:'photo.png',type:'image/png',size:100},
  {name:'fake.mp4',type:'application/pdf',size:100},
  {name:'notes.txt',type:'',size:100},
  {name:'capture.avi',type:'video/x-msvideo',size:100},
  {name:'capture.mkv',type:'video/x-matroska',size:100},
  {name:'capture.3gp',type:'video/3gpp',size:100},
  {name:'fake.mp4',type:'video/x-msvideo',size:100},
  {name:'capture.webm',type:'image/png',size:100},
  {name:'capture.avi',type:'',size:100},
  null
 ];
 for(const f of valid)assert.equal(context.bulkIsVideoFile(f),true,'Accept '+f.name);
 for(const f of invalid)assert.equal(context.bulkIsVideoFile(f),false,'Reject '+f?.name);
 context.bulkChoose({files:[valid[0]]});
 assert.equal(context.bulkState.file.name,'recording.MOV');
 assert.equal(scanButton.disabled,false);
 assert.match(status,/Ready:/);
 context.bulkState.rows=[{name:'old candidate'}];
 results.innerHTML='previous review';
 context.bulkChoose({files:[invalid[0]]});
 assert.equal(context.bulkState.file,null,'Invalid replacement must clear old recording');
 assert.equal(context.bulkState.rows.length,0,'Invalid selection must clear old scan rows');
 assert.equal(scanButton.disabled,true,'Invalid selection must disable analysis');
 assert.equal(results.innerHTML,'','Invalid selection must clear old review');
 assert.match(status,/Choose an MP4/);
 context.bulkChoose({files:[valid[1]]});
 assert.equal(scanButton.disabled,false);
 context.bulkState.busy=true;
 context.bulkChoose({files:[valid[2]]});
 assert.equal(context.bulkState.file.name,'capture.mp4','Do not replace active recording mid-scan');
 assert.match(status,/scan is running/);
 context.bulkState.busy=false;
 context.bulkChoose({files:[]});
 assert.equal(context.bulkState.file,null,'Empty selection must never reuse an old recording');
 assert.equal(scanButton.disabled,true);
 assert.ok(events.some(e=>e.type==='video-selection-rejected'));
 console.log('Video file selection and stale-input regression passed');
}

{
 const chooser=s.slice(s.indexOf('function bulkIsScreenshotFile('),s.indexOf('async function bulkDecodeScreenshot('))+
               s.slice(s.indexOf('function bulkChooseImages('),s.indexOf('async function bulkAnalyseImages('));
 const button={disabled:true},results={innerHTML:'old review'};
 const statuses=[],logs=[];
 const state={busy:false,cancel:true,imageFiles:[{name:'old.png',type:'image/png'}],rows:[{name:'Old Pokémon'}]};
 const ctx=vm.createContext({
  bulkState:state,
  document:{getElementById:id=>id==='bulkAnalyseImages'?button:id==='bulkResults'?results:null},
  bulkStatus:v=>statuses.push(v),bulkLog:(stage,details)=>logs.push({stage,details})
 });
 vm.runInContext(chooser,ctx);
 const screenshot={name:'new.HEIC',type:''},invalid={name:'recording.mov',type:'video/quicktime'};
 ctx.bulkChooseImages({files:[screenshot,invalid]});
 assert.equal(state.imageFiles.length,1);
 assert.equal(state.imageFiles[0],screenshot);
 assert.equal(state.rows.length,0,'New batch must clear prior candidate review');
 assert.equal(state.cancel,false);
 assert.equal(results.innerHTML,'','New batch must clear stale preview');
 assert.equal(button.disabled,false);
 assert.match(statuses.at(-1),/unsupported file\(s\) skipped/);
 assert.equal(logs.at(-1).details.rejected,1);
 state.busy=true;
 const activeRows=[{name:'During scan'}],activeImages=state.imageFiles;
 state.rows=activeRows;
 ctx.bulkChooseImages({files:[{name:'wrong.png',type:'image/png'}]});
 assert.equal(state.imageFiles,activeImages,'Busy scanner must keep its image batch');
 assert.equal(state.rows,activeRows,'Busy scanner must preserve active candidates');
 assert.match(statuses.at(-1),/scan is running/);
 state.busy=false;
 ctx.bulkChooseImages({files:[invalid]});
 assert.equal(state.imageFiles.length,0);
 assert.equal(button.disabled,true,'Unsupported selection cannot start stale batch');
 assert.equal(state.rows.length,0);
 assert.match(statuses.at(-1),/No supported screenshots selected/);
 ctx.bulkChooseImages({files:[]});
 assert.equal(button.disabled,true,'Cancel file selection cannot reuse prior screenshots');
 assert.equal(state.imageFiles.length,0);
 console.log('Screenshot batch selection safety regression passed');
}

(async()=>{
 const source=s.slice(s.indexOf('function bulkFileFromCanvas('),s.indexOf('function bulkValidAppraisalBars('));
 const events=[];
 const ctx=vm.createContext({
  Promise,Error,setTimeout,clearTimeout,
  bulkLog:(name,details)=>events.push({name,details})
 });
 vm.runInContext(source,ctx);
 const canvas={
  toBlob:(callback,type,quality)=>{assert.equal(type,'image/jpeg');assert.equal(quality,.86);callback({size:1200})}
 };
 const good=await ctx.bulkTryCaptureFrame(canvas,4,1.5);
 assert.equal(good.size,1200);
 assert.equal(events.length,0);
 const missing=await ctx.bulkTryCaptureFrame({toBlob:callback=>callback(null)},5,2.5);
 assert.equal(missing,null,'Missing frame JPEG must not abort video scan');
 assert.equal(events[0].name,'frame-capture-error');
 assert.equal(events[0].details.frame,5);
 assert.equal(events[0].details.seconds,2.5);
 const thrown=await ctx.bulkTryCaptureFrame({toBlob:()=>{throw Error('Canvas blocked')}},6,3);
 assert.equal(thrown,null,'Synchronous canvas failure must be isolated');
 assert.match(events[1].details.error,/Canvas blocked/);
 const body=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(body,/if\(!confident\)continue;[\s\S]*?let blob=await bulkTryCaptureFrame\(canvas,i,t\);[\s\S]*?if\(!blob\)continue;/);
 assert.doesNotMatch(body,/let blob=await bulkFileFromCanvas\(canvas\)/);
 assert.ok(body.indexOf('let blob=await bulkTryCaptureFrame(canvas,i,t)')>body.indexOf('if(!confident)continue'));
 console.log('Deferred video frame capture and per-frame error recovery regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('function bulkFileFromCanvas('),s.indexOf('function bulkValidAppraisalBars('));
 const timers=new Map();
 let nextId=0;
 const events=[];
 const ctx=vm.createContext({
  Promise,Error,
  setTimeout:(fn,delay)=>{assert.equal(delay,10000);const id=++nextId;timers.set(id,fn);return id},
  clearTimeout:id=>timers.delete(id),
  bulkLog:(stage,details)=>events.push({stage,details})
 });
 vm.runInContext(source,ctx);
 let lateCallback;
 const stalled=ctx.bulkTryCaptureFrame({toBlob:cb=>{lateCallback=cb}},7,2.8);
 assert.equal(timers.size,1,'Stalled JPEG encoding must have a timeout');
 const timeout=[...timers.values()][0];
 timeout();
 assert.equal(await stalled,null,'Timed-out frame must be skipped');
 assert.equal(timers.size,0,'Timeout must clean timer state');
 assert.equal(events.length,1);
 assert.equal(events[0].stage,'frame-capture-error');
 assert.match(events[0].details.error,/Frame capture timed out/);
 lateCallback({size:42});
 assert.equal(events.length,1,'Late callback must not produce a second outcome');
 const immediate=await ctx.bulkTryCaptureFrame({toBlob:cb=>cb({size:100})},8,3);
 assert.equal(immediate.size,100,'Normal frame capture must still work');
 assert.equal(timers.size,0,'Successful callback must cancel timeout');
 const rejected=await ctx.bulkTryCaptureFrame({toBlob:cb=>cb(null)},9,4);
 assert.equal(rejected,null);
 assert.equal(timers.size,0,'Null frame callback must cancel timeout');
 const throwing=await ctx.bulkTryCaptureFrame({toBlob:()=>{throw Error('Canvas denied')}},10,5);
 assert.equal(throwing,null);
 assert.equal(timers.size,0,'Synchronous exceptions must cancel timeout');
 assert.equal(events.length,3,'Every failed capture must produce one diagnostic');
 console.log('Bounded video JPEG capture and late-callback regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('async function bulkOCRRegions('),s.indexOf('// Hybrid OCR: dedicated single-line CP recognition'));
 let attempts=0,recognised=0;
 const context=vm.createContext({
  document:{createElement:()=>{
   attempts++;
   const index=attempts;
   return {getContext:()=>{
    if(index===1)return null;
    return {fillStyle:'',fillRect(){},drawImage(){if(index===2)throw Error('Crop image failed')}};
   }};
  }},
  bulkRecognize:async()=>{recognised++;return {data:{text:'CP 415',confidence:95}}}
 });
 vm.runInContext(source,context);
 const rows=await context.bulkOCRRegions({width:1080,height:1920});
 assert.equal(rows.length,3,'All OCR regions must report an outcome');
 assert.equal(rows[0].region,'full');
 assert.match(rows[0].error,/canvas unavailable/);
 assert.equal(rows[1].region,'header');
 assert.match(rows[1].error,/Crop image failed/);
 assert.equal(rows[2].region,'appraisal');
 assert.equal(rows[2].text,'CP 415');
 assert.equal(rows[2].confidence,95);
 assert.equal(recognised,1,'Unaffected OCR crop must still be recognised');
 let emptyCalls=0;
 const noText=vm.createContext({
  document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}})})},
  bulkRecognize:async()=>{emptyCalls++;return null}
 });
 vm.runInContext(source,noText);
 const unreadable=await noText.bulkOCRRegions({width:1080,height:1920});
 assert.equal(unreadable.length,3);
 assert.ok(unreadable.every(x=>x.text===''),'Missing OCR payload should remain blank for manual review');
 assert.equal(emptyCalls,3);
 console.log('OCR crop preparation isolation and incomplete payload regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const src=s.slice(s.indexOf('async function bulkSampleVideoFrame('),s.indexOf('function bulkKnownSpecies('));
 let seeks=[],frames=[],draws=[],shouldReject=false;
 const pixels=new Uint8ClampedArray([20,30,40,255]);
 const ctx={drawImage:(...args)=>{draws.push(args);if(shouldReject===true)throw Error('Video draw failed')}};
 const probeCtx={drawImage:(...args)=>frames.push(args),getImageData:()=>({data:pixels})};
 const canvas={width:1080,height:1920},probe={width:32,height:56},video={};
 const sandbox=vm.createContext({
  bulkSeekFrame:async(v,target)=>{seeks.push(target);if(target===2)throw Error('Seek failed')}
 });
 vm.runInContext(src,sandbox);
 const result=await sandbox.bulkSampleVideoFrame(video,canvas,ctx,probe,probeCtx,1);
 assert.equal(result,pixels,'Successful frame sampling must return motion pixels');
 assert.deepEqual(seeks,[1]);
 assert.equal(draws.length,1);
 assert.equal(frames.length,1);
 await assert.rejects(sandbox.bulkSampleVideoFrame(video,canvas,ctx,probe,probeCtx,2),/Seek failed/);
 assert.equal(draws.length,1,'Failed seeks must not draw stale video frames');
 shouldReject=true;
 await assert.rejects(sandbox.bulkSampleVideoFrame(video,canvas,ctx,probe,probeCtx,3),/Video draw failed/);
 assert.equal(frames.length,1,'Failed video draw must not use a stale motion probe');
 const body=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(body,/catch\(e\)\{\s*if\(state\.cancel\)return;\s*bulkLog\('video-frame-error'[\s\S]*?previousPixels=null;stableFrames=0;previousBars='';barStable=0;[\s\S]*?continue;/);
 assert.match(body,/if\(!probeCtx\)throw Error\('Video motion canvas unavailable'\)/);
 console.log('Per-frame video seek/draw recovery and stability reset regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const source=s.slice(s.indexOf('function bulkParseHP('),s.indexOf('async function bulkEnsureReferences('));
 const hp=vm.createContext({});
 vm.runInContext(source,hp);
 for(const [input,current,max] of [
  ['76 / 76 HP','76','76'],
  ['HP 76 / 76','76','76'],['HP: 76 / 76','76','76'],['HP. 076 / 076','76','76'],['HP 076 / 076','76','76'],['HP: 76 / 76\n76 / 76 HP','76','76'],['HP: 76 / 76\nHP: 75 / 76','',''],['76 / 76 HP\nHP 76 / 76','76','76'],['HP 76 / 76\n76 / 77 HP','',''],
  ['076 / 076 HP\n76 / 76 HP','76','76'],
  ['0076 / 0077 HP\n76 / 77 HP','76','77'],
  ['0 / 76 HP','0','76'],
  ['76 / 76 HP\n75 / 76 HP','',''],
  ['76 / 76 HP\n76 / 77 HP','',''],
  ['76 / 76 HP\n90 / 80 HP','',''],
  ['90 / 80 HP','',''],
  ['76 / 0 HP','',''],
  ['No HP reading','','']
 ]) {
  const result=hp.bulkParseHP(input);
  assert.equal(result.currentHP,current,'Detail-screen current HP: '+input);
  assert.equal(result.maxHP,max,'Detail-screen maximum HP: '+input);
 }
 console.log('Consistent detail-screen HP readings and conflict rejection regression passed');
}

{
 const selectSource=s.slice(s.indexOf('function bulkIsVideoFile('),s.indexOf('function bulkScanCanvasSize('))+
  '\n'+s.slice(s.indexOf('function bulkIsScreenshotFile('),s.indexOf('async function bulkDecodeBitmapWithTimeout('))+
  '\n'+s.slice(s.indexOf('function bulkChooseImages('),s.indexOf('async function bulkAnalyseImages('));
 const videoButton={disabled:true},imageButton={disabled:true},results={innerHTML:'old'};
 const status=[];
 const state={file:null,imageFiles:[],rows:[],busy:false,cancel:false};
 const ctx=vm.createContext({
  bulkState:state,
  bulkStatus:value=>status.push(value),
  bulkLog:()=>{},
  document:{getElementById:id=>({bulkAnalyse:videoButton,bulkAnalyseImages:imageButton,bulkResults:results}[id]||null)}
 });
 vm.runInContext(selectSource,ctx);
 const video={name:'recording.MOV',type:'video/quicktime',size:1048576};
 const photo={name:'appraisal.png',type:'image/png',size:1024};
 ctx.bulkChoose({files:[video]});
 assert.equal(state.file,video);
 assert.equal(videoButton.disabled,false);
 ctx.bulkChooseImages({files:[photo]});
 assert.equal(state.file,null,'Switching to screenshots must discard previous video');
 assert.equal(videoButton.disabled,true,'Previous video analyse control must disable');
 assert.equal(state.imageFiles.length,1);
 assert.equal(imageButton.disabled,false);
 ctx.bulkChoose({files:[video]});
 assert.equal(state.imageFiles.length,0,'Switching to video must discard screenshot batch');
 assert.equal(imageButton.disabled,true,'Previous screenshot analyse control must disable');
 assert.equal(videoButton.disabled,false);
 ctx.bulkChoose({files:[{name:'bad.pdf',type:'application/pdf'}]});
 assert.equal(state.imageFiles.length,0);
 assert.equal(state.file,null);
 assert.equal(videoButton.disabled,true,'Invalid video cannot revive old video');
 ctx.bulkChooseImages({files:[photo]});
 state.busy=true;
 ctx.bulkChoose({files:[video]});
 assert.equal(state.imageFiles.length,1,'Busy scanner must retain active screenshot batch');
 assert.equal(imageButton.disabled,false,'Busy selection must not disable active mode');
 assert.equal(state.file,null);
 state.busy=false;
 ctx.bulkChoose({files:[video]});
 state.busy=true;
 ctx.bulkChooseImages({files:[photo]});
 assert.equal(state.file,video,'Busy scanner must retain active video');
 assert.equal(videoButton.disabled,false,'Busy selection must not disable active video mode');
 assert.equal(state.imageFiles.length,0);
 console.log('Cross-mode importer stale selection and active scan regression passed');
}

(async()=>{
 const source=s.slice(s.indexOf('function bulkValidImportInteger('));
 for(const [index,records,expected] of [
  ['1',[{blob:{name:'one'}}],'review row is unavailable'],
  ['NaN',[{blob:{name:'one'}}],'review row is unavailable'],
  ['-1',[{blob:{name:'one'}}],'review row is unavailable'],
  ['0',[{}],'review row is unavailable']
 ]){
  let saves=0,confirmations=0;
  const fields={name:'Testmon',cp:'415',atk:'10',def:'10',hp:'10',currentHP:'70',maxHP:'70'};
  const root={querySelectorAll(selector){
   if(selector==='[data-bulk-include]:checked')return [{dataset:{bulkInclude:index}}];
   return Object.entries(fields).map(([key,value])=>({dataset:{bulkField:key},value}));
  }};
  const messages=[],model={pokemon:[{id:'existing'}]};
  const sandbox=vm.createContext({
   document:{getElementById:id=>id==='bulkResults'?root:{close(){}}},
   bulkState:{busy:false,rows:records},bulkDuplicateSummary:()=>({total:0}),data:model,
   confirm:()=>{confirmations++;return true},alert:m=>messages.push(m),
   bulkLog:()=>{},uid:()=> 'new',dexMap:{testmon:1},save:()=>{saves++;return true},
   render:()=>{},savePokemonPhoto:async()=>{}
  });
  vm.runInContext(source,sandbox);
  await sandbox.bulkCommit();
  assert.equal(saves,0,'Stale or missing source frame must not persist collection');
  assert.equal(confirmations,0);
  assert.equal(model.pokemon.length,1,'Existing collection must remain intact');
  assert.match(messages.join(' '),new RegExp(expected));
 }
 console.log('Missing HP maximum and stale import review rows cannot mutate collection regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const source=s.slice(s.indexOf('function bulkFramePreview('),s.indexOf('function bulkDuplicateKey('));
 function fixture({failUrl=false,failSrc=false,missingFrame=false}={}){
  const calls=[],container={preview:null};
  const row={
   querySelector:selector=>selector==='.bulk-frame'?container.preview:null,
   appendChild:img=>{container.preview=img;calls.push('append')}
  };
  const sandbox=vm.createContext({
   bulkState:{rows:[missingFrame?{}:{blob:{name:'frame.png'}}]},
   document:{
    querySelector:()=>({closest:()=>row}),
    createElement:()=>{const img={style:{},remove(){if(container.preview===img)container.preview=null;calls.push('remove')}};
     Object.defineProperty(img,'src',{set(){if(failSrc)throw Error('Image source refused')}});
     return img;
    }
   },
   URL:{createObjectURL:()=>{calls.push('create');if(failUrl)throw Error('URL refused');return 'blob:frame'},
        revokeObjectURL:()=>calls.push('revoke')},
   bulkLog:(stage)=>calls.push(stage)
  });
  vm.runInContext(source,sandbox);
  return {sandbox,calls,container};
 }
 const success=fixture();
 success.sandbox.bulkFramePreview(0);
 const loaded=success.container.preview;
 assert.ok(loaded);
 loaded.onload();
 assert.deepEqual(success.calls,['create','append','revoke']);
 success.sandbox.bulkFramePreview(0);
 assert.deepEqual(success.calls,['create','append','revoke','remove'],'Closing preview must not revoke twice');
 const early=fixture();
 early.sandbox.bulkFramePreview(0);
 const stale=early.container.preview;
 early.sandbox.bulkFramePreview(0);
 assert.deepEqual(early.calls,['create','append','revoke','remove'],'Early dismissal must revoke pending URL');
 assert.equal(stale.onload,null);
 assert.equal(stale.onerror,null);
 const badImage=fixture();
 badImage.sandbox.bulkFramePreview(0);
 badImage.container.preview.onerror();
 assert.deepEqual(badImage.calls,['create','append','revoke','remove','frame-preview-error'],'Decode error must release URL and remove preview');
 const badUrl=fixture({failUrl:true});
 badUrl.sandbox.bulkFramePreview(0);
 assert.deepEqual(badUrl.calls,['create','frame-preview-error'],'URL creation failure must not append image');
 const badSrc=fixture({failSrc:true});
 badSrc.sandbox.bulkFramePreview(0);
 assert.deepEqual(badSrc.calls,['create','append','revoke','remove','frame-preview-error'],'Source assignment failure must release URL');
 const missing=fixture({missingFrame:true});
 missing.sandbox.bulkFramePreview(0);
 assert.equal(missing.calls.length,0);
 console.log('Captured frame preview object URL lifecycle regression passed');
}

{
 const released=[];
 const previews=[{bulkReleaseUrl:()=>released.push('one')},{bulkReleaseUrl:()=>released.push('two')}];
 const root={innerHTML:'old',querySelectorAll:selector=>selector==='.bulk-frame'?previews:[]};
 const buttons={bulkAnalyse:{disabled:false},bulkAnalyseImages:{disabled:false}};
 const context=vm.createContext({
  bulkState:{busy:false,rows:[],file:{name:'old.mp4'},imageFiles:[],cancel:false},
  bulkStatus:()=>{},bulkLog:()=>{},bulkIsVideoFile:file=>Boolean(file?.type?.startsWith('video/')),
  bulkIsScreenshotFile:file=>Boolean(file?.type?.startsWith('image/')),
  document:{getElementById:id=>id==='bulkResults'?root:buttons[id]||null}
 });
 const video=s.slice(s.indexOf('function bulkChoose('),s.indexOf('function bulkScanCanvasSize('));
 const image=s.slice(s.indexOf('function bulkChooseImages('),s.indexOf('async function bulkAnalyseImages('));
 vm.runInContext(video+'\n'+image,context);
 context.bulkChooseImages({files:[{name:'screen.png',type:'image/png'}]});
 assert.deepEqual(released,['one','two'],'Screenshot selection must release pending previews');
 assert.equal(root.innerHTML,'');
 released.length=0;
 context.bulkChoose({files:[{name:'clip.mp4',type:'video/mp4',size:100}]});
 assert.deepEqual(released,['one','two'],'Video selection must release pending previews');
 released.length=0;
 context.bulkChoose({files:[{name:'wrong.png',type:'image/png'}]});
 assert.deepEqual(released,['one','two'],'Rejected selection must release pending previews');
 const reviewSource=s.slice(s.indexOf('function bulkReview(){'),s.indexOf('function bulkFramePreview('));
 const review=vm.createContext({
  bulkState:{rows:[]},
  document:{getElementById:()=>root}
 });
 vm.runInContext(reviewSource,review);
 released.length=0;
 review.bulkReview();
 assert.deepEqual(released,['one','two'],'Empty review re-render must release pending previews');
 let closes=0;
 const stop=vm.createContext({
  bulkState:{cancel:false},bulkLog:()=>{},
  document:{getElementById:id=>id==='bulkResults'?root:{open:true,close:()=>closes++}}
 });
 vm.runInContext(s.slice(s.indexOf('function bulkCancelGuide('),s.indexOf('function bulkGuide(){'))+s.slice(s.indexOf('function bulkStop(){'),s.indexOf('let bulkOCRLibraryPromise=')),stop);
 released.length=0;
 stop.bulkStop();
 assert.deepEqual(released,['one','two'],'Closing importer must release pending previews');
 assert.equal(stop.bulkState.cancel,true);
 assert.equal(closes,1);
 console.log('Pending frame previews released on review reset, file change and cancellation regression passed');
}

{
 const source=s.slice(s.indexOf('function bulkCleanupVideo('),s.indexOf('async function bulkAnalyse(){'));
 function run(fail=[]){
  const calls=[],state={busy:true,videoUrl:'blob:video',file:{name:'clip.mp4'}},button={disabled:true};
  const maybe=step=>{if(fail.includes(step))throw Error('Failed '+step)};
  const video={
   pause(){calls.push('pause');maybe('pause')},
   removeAttribute(name){assert.equal(name,'src');calls.push('remove');maybe('remove')},
   load(){calls.push('load');maybe('load')}
  };
  const ctx=vm.createContext({
   URL:{revokeObjectURL:url=>{assert.equal(url,'blob:video');calls.push('revoke');maybe('revoke')}},
   bulkLog:(name,details)=>calls.push('error:'+details.step),
   document:{getElementById:()=>button}
  });
  vm.runInContext(source,ctx);
  ctx.bulkCleanupVideo(video,'blob:video',state);
  assert.equal(state.busy,false);
  assert.equal(state.videoUrl,null);
  assert.equal(button.disabled,false);
  return calls;
 }
 assert.deepEqual(run(),['pause','remove','load','revoke']);
 assert.deepEqual(run(['pause','remove','load','revoke']),[
  'pause','error:pause','remove','error:remove-source','load','error:load-reset','revoke','error:release-url'
 ]);
 const missing=vm.createContext({
  URL:{revokeObjectURL:()=>{throw Error('No URL should be revoked')}},
  bulkLog:()=>{},
  document:{getElementById:()=>null}
 });
 vm.runInContext(source,missing);
 const state={busy:true,videoUrl:null,file:null};
 missing.bulkCleanupVideo({pause(){},removeAttribute(){},load(){}},null,state);
 assert.equal(state.busy,false);
 const body=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(body,/let url=null;\s*try\{\s*url=URL\.createObjectURL\(state\.file\);state\.videoUrl=url;/);
 assert.match(body,/finally\{\s*bulkCleanupVideo\(video,url,state\)/);
 console.log('Video URL setup and cleanup failure recovery regression passed');
}

(async()=>{
 const source=s.slice(s.indexOf('async function bulkReadCPHeader('),s.indexOf('function bulkChooseFallback('));
 function fixture(failCrop){
  const logs=[],scanned=[];
  let created=0;
  const context=vm.createContext({
   document:{createElement:()=>{const crop=created++;return {
    width:0,height:0,
    getContext:()=>({
     drawImage(){if(crop===failCrop)throw Error('Crop draw failed')},
     getImageData:()=>({data:new Uint8ClampedArray(4)}),
     putImageData(){}
    })
   }}},
   bulkRecognize:async()=>({data:{text:'CP 415',confidence:95}}),
   bulkParseCPLine:text=>text==='CP 415'?'415':'',
   bulkChooseCP:samples=>{scanned.push(...samples);const crops=new Set(samples.filter(x=>x.cp==='415').map(x=>x.crop));return crops.size>=2?'415':''},
   bulkLog:(name,details)=>logs.push({name,details})
  });
  vm.runInContext(source,context);
  return {context,logs,scanned};
 }
 const partial=fixture(0);
 assert.equal(await partial.context.bulkReadCPHeader({width:1080,height:1920}),'415','Two intact CP crops should still provide independent agreement');
 assert.equal(partial.scanned.length,8);
 assert.ok(partial.scanned.every(x=>x.crop===1||x.crop===2));
 assert.equal(partial.logs.length,1);
 assert.equal(partial.logs[0].name,'cp-header-crop-error');
 assert.equal(partial.logs[0].details.crop,0);
 const middle=fixture(1);
 assert.equal(await middle.context.bulkReadCPHeader({width:1080,height:1920}),'415','First and last crops must remain independently usable');
 assert.equal(middle.scanned.length,8);
 const all=fixture(-1);
 assert.equal(await all.context.bulkReadCPHeader({width:1080,height:1920}),'415');
 assert.equal(all.scanned.length,12);
 assert.equal(all.logs.length,0);
 console.log('CP header independent crop preparation recovery regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('function bulkChooseCP('),s.indexOf('// Fallback accepts only exact numeric readings'));
 async function trial({failureAt=[],conflictAt=[]}={}){
  const logs=[],calls=[];
  let crop=-1;
  const context=vm.createContext({
   document:{createElement:()=>{crop++;const index=crop;return {
    width:0,height:0,
    getContext:()=>({
     drawImage(){},
     getImageData:()=>({data:new Uint8ClampedArray(4)}),
     putImageData(){}
    })
   }}},
   bulkRecognize:async()=>{
    const key=crop+':'+calls.filter(x=>x.startsWith(crop+':')).length;
    calls.push(key);
    if(failureAt.includes(key))throw Error('Temporary OCR failure');
    return {data:{text:conflictAt.includes(key)?'CP 999':'CP 415',confidence:95}};
   },
   bulkParseCPLine:text=>text==='CP 415'?'415':text==='CP 999'?'999':'',
   bulkLog:(name,details)=>logs.push({name,details})
  });
  vm.runInContext(source,context);
  const cp=await context.bulkReadCPHeader({width:1080,height:1920});
  return {cp,logs,calls};
 }
 const recovered=await trial({failureAt:['0:0','1:1']});
 assert.equal(recovered.cp,'415','Independent crops with remaining threshold readings must still agree');
 assert.equal(recovered.calls.length,12,'All twelve threshold passes should be attempted despite OCR failures');
 assert.equal(recovered.logs.length,2);
 assert.equal(recovered.logs[0].name,'cp-header-threshold-error');
 assert.equal(recovered.logs[0].details.crop,0);
 assert.equal(recovered.logs[0].details.threshold,null);
 assert.equal(recovered.logs[1].details.crop,1);
 assert.equal(recovered.logs[1].details.threshold,145);
 const conflict=await trial({failureAt:['0:0'],conflictAt:['0:1']});
 assert.equal(conflict.cp,'','Conflicting surviving readings must never be accepted by majority');
 const missing=await trial({failureAt:['0:0','0:1','0:2','0:3','1:0','1:1','1:2','1:3']});
 assert.equal(missing.cp,'','One remaining crop is insufficient to verify CP');
 const allGood=await trial();
 assert.equal(allGood.cp,'415');
 assert.equal(allGood.logs.length,0);
 console.log('Targeted CP OCR threshold failure isolation and conflict safety regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const commitSource=s.slice(s.indexOf('async function bulkCommit(){'));
 const fields={name:'Testmon',cp:'415',atk:'10',def:'11',hp:'12',currentHP:'70',maxHP:'90',form:'',flags:''};
 async function scenario(selected){
  let saves=0,confirms=0,photos=0,closed=0;
  const messages=[],pokemon=[{id:'existing'}];
  const root={querySelectorAll:selector=>{
   if(selector==='[data-bulk-include]:checked')return selected.map(i=>({dataset:{bulkInclude:String(i)}}));
   const match=selector.match(/^\[data-bulk-row="(\d+)"\]$/);
   return match&&+match[1]<2?Object.entries(fields).map(([k,value])=>({dataset:{bulkField:k},value})):[];
  }};
  const ctx=vm.createContext({
   document:{getElementById:id=>id==='bulkResults'?root:{close:()=>closed++}},
   bulkState:{busy:false,rows:[{blob:{name:'a'}},{blob:{name:'b'}}]},
   bulkValidImportInteger:(v,min,max)=>/^\d+$/.test(String(v))&&+v>=min&&+v<=max,
   bulkDuplicateSummary:()=>({total:0}),
   data:{pokemon},confirm:()=>{confirms++;return true},
   alert:value=>messages.push(value),bulkLog:()=>{},uid:()=>String(pokemon.length+1),dexMap:{testmon:1},
   save:()=>{saves++;return true},render:()=>{},savePokemonPhoto:async()=>{photos++}
  });
  vm.runInContext(bulkCleanupSource+commitSource,ctx);
  await ctx.bulkCommit();
  return {saves,confirms,photos,closed,messages,pokemon,busy:ctx.bulkState.busy};
 }
 const duplicate=await scenario([0,0]);
 assert.equal(duplicate.saves,0,'A repeated source row must never be persisted');
 assert.equal(duplicate.photos,0,'Repeated source selections must not create photos');
 assert.equal(duplicate.confirms,0,'Invalid selection must stop before confirmation');
 assert.equal(duplicate.pokemon.length,1,'Existing collection must remain unchanged');
 assert.match(duplicate.messages.join(' '),/review selection is duplicated/);
 const distinct=await scenario([0,1]);
 assert.equal(distinct.saves,1,'Distinct candidates still persist in one transaction');
 assert.equal(distinct.photos,2,'Distinct candidates still retain both appraisal images');
 assert.equal(distinct.pokemon.length,3,'Same-stat legitimate candidates must not be silently removed');
 assert.equal(distinct.closed,1);
 assert.equal(distinct.busy,false);
 console.log('Bulk import repeated review source protection and legitimate distinct rows regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('async function bulkCommit(){'));
 const complete={name:'Testmon',cp:'415',atk:'10',def:'11',hp:'12',currentHP:'70',maxHP:'90',form:'',flags:''};
 async function run(mutator){
  const entries=Object.entries(complete).map(([field,value])=>({dataset:{bulkField:field},value}));
  mutator(entries);
  const messages=[],pokemon=[{id:'existing'}];
  let saved=0,confirmed=0,photos=0;
  const root={querySelectorAll:selector=>selector==='[data-bulk-include]:checked'?[{dataset:{bulkInclude:'0'}}]:selector==='[data-bulk-row="0"]'?entries:[]};
  const ctx=vm.createContext({
   document:{getElementById:id=>id==='bulkResults'?root:{close(){}}},
   bulkState:{busy:false,rows:[{blob:{name:'frame'}}]},
   bulkValidImportInteger:(v,min,max)=>/^\d+$/.test(String(v))&&+v>=min&&+v<=max,
   bulkDuplicateSummary:()=>({total:0}),data:{pokemon},
   confirm:()=>{confirmed++;return true},alert:m=>messages.push(m),bulkLog:()=>{},
   uid:()=> 'new',dexMap:{testmon:1},save:()=>{saved++;return true},
   render:()=>{},savePokemonPhoto:async()=>{photos++}
  });
  vm.runInContext(bulkCleanupSource+source,ctx);
  await ctx.bulkCommit();
  return {messages,pokemon,saved,confirmed,photos};
 }
 for(const field of ['name','cp','atk','def','hp','currentHP','maxHP','form','flags']){
  const missing=await run(entries=>entries.splice(entries.findIndex(x=>x.dataset.bulkField===field),1));
  assert.equal(missing.saved,0,'Missing '+field+' must never persist an import');
  assert.equal(missing.confirmed,0,'Missing '+field+' must reject before confirmation');
  assert.equal(missing.photos,0);
  assert.equal(missing.pokemon.length,1);
  assert.match(missing.messages.join(' '),/review fields are missing or duplicated/);
 }
 const repeated=await run(entries=>entries.push({dataset:{bulkField:'cp'},value:'415'}));
 assert.equal(repeated.saved,0,'Repeated fields must not silently override earlier values');
 assert.equal(repeated.confirmed,0);
 const unexpected=await run(entries=>entries.push({dataset:{bulkField:'unsupported'},value:'x'}));
 assert.equal(unexpected.saved,0,'Unknown stale review fields must be rejected');
 const valid=await run(()=>{});
 assert.equal(valid.saved,1,'Complete reviewed rows must still import normally');
 assert.equal(valid.photos,1);
 assert.equal(valid.pokemon.length,2);
 console.log('Bulk import complete unique review field validation and collection protection regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('function bulkChooseFallback('),s.indexOf('// HP is a pair'));
 async function fixture(failures=[],conflict=[]){
  const logs=[],trace=[],attempts=[];
  let current=-1;
  const sandbox=vm.createContext({
   document:{createElement:()=>{current++;const crop=current;return {
    width:0,height:0,
    getContext:()=>({
     drawImage(){if(failures.includes(crop))throw Error('Unreadable CP crop')},
     getImageData:()=>({data:new Uint8ClampedArray(4)}),
     putImageData(){}
    })
   }}},
   bulkRecognize:async()=>{attempts.push(current);return {data:{text:conflict.includes(current)?'999':'415',confidence:90}}},
   bulkLog:(event,details)=>logs.push({event,crop:details.crop})
  });
  vm.runInContext(source,sandbox);
  return {cp:await sandbox.bulkReadCPTight({width:1080,height:1920},['415','999'],trace),logs,trace,attempts};
 }
 const partial=await fixture([0]);
 assert.equal(partial.cp,'415','Two intact tight crops should still verify the same possible CP');
 assert.deepEqual(partial.attempts,[1,2],'Failed first crop must not stop subsequent OCR');
 assert.equal(partial.logs.length,1);
 assert.equal(partial.logs[0].event,'cp-tight-crop-error');
 assert.equal(partial.logs[0].crop,0);
 const one=await fixture([0,1]);
 assert.equal(one.cp,'','One crop cannot independently verify a CP');
 const conflicting=await fixture([0],[2]);
 assert.equal(conflicting.cp,'','Conflicting surviving tight crops must not produce a CP');
 const healthy=await fixture();
 assert.equal(healthy.cp,'415');
 assert.equal(healthy.logs.length,0);
 assert.equal(healthy.trace.length,3);
 console.log('Tight CP crop recovery and consensus regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('function bulkChooseFallback('),s.indexOf('async function bulkReadCPTight('));
 async function scenario({badCrop=-1,badRead='',conflictRead=''}={}){
  let crop=-1;
  const attempted=[],logs=[],trace=[];
  const ctx=vm.createContext({
   document:{createElement:()=>{crop++;const index=crop;return {
    width:0,height:0,
    getContext:()=>({
     drawImage(){if(index===badCrop)throw Error('Crop could not be drawn')},
     getImageData:()=>({data:new Uint8ClampedArray(4)}),
     putImageData(){}
    })
   }}},
   bulkRecognize:async()=>{
    const count=attempted.filter(x=>x.startsWith(crop+':')).length;
    const key=crop+':'+count;
    attempted.push(key);
    if(key===badRead)throw Error('OCR threshold failed');
    return {data:{text:key===conflictRead?'999':'415',confidence:90}};
   },
   bulkLog:(type,details)=>logs.push({type,crop:details.crop,threshold:details.threshold})
  });
  vm.runInContext(source,ctx);
  const cp=await ctx.bulkReadCPFallback({width:1080,height:1920},['415','999'],trace);
  return {cp,attempted,logs,trace};
 }
 const healthy=await scenario();
 assert.equal(healthy.cp,'415');
 assert.equal(healthy.attempted.length,9);
 assert.equal(healthy.logs.length,0);
 const cropFailure=await scenario({badCrop:0});
 assert.equal(cropFailure.cp,'415','Remaining independent crops should still verify CP');
 assert.equal(cropFailure.attempted.length,6);
 assert.equal(cropFailure.logs.length,1);
 assert.equal(cropFailure.logs[0].type,'cp-fallback-crop-error');
 const thresholdFailure=await scenario({badRead:'0:0'});
 assert.equal(thresholdFailure.cp,'415','A failed threshold must not invalidate other readings');
 assert.equal(thresholdFailure.attempted.length,9);
 assert.equal(thresholdFailure.logs.length,1);
 assert.equal(thresholdFailure.logs[0].type,'cp-fallback-threshold-error');
 assert.equal(thresholdFailure.logs[0].threshold,175);
 const conflicting=await scenario({conflictRead:'1:1'});
 assert.equal(conflicting.cp,'','Conflicting high-confidence readings must never be silently accepted');
 const insufficient=await scenario({badCrop:0,badRead:'1:0'});
 assert.equal(insufficient.cp,'415','A surviving threshold from two crops still supplies independent evidence');
 console.log('Fallback CP crop and threshold recovery with conflict rejection regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const parser=s.slice(s.indexOf('function bulkIsScreenshotFile('),s.indexOf('async function bulkDecodeBitmapWithTimeout('));
 const sandbox=vm.createContext({});
 vm.runInContext(parser,sandbox);
 for(const type of ['image/png','image/jpeg','image/jpg','image/pjpeg','image/x-png','image/webp','image/heic','image/heif','image/avif']){
  assert.equal(sandbox.bulkIsScreenshotFile({name:'capture',type}),true,'Allow supported image MIME '+type);
 }
 for(const type of ['image/svg+xml','image/gif','image/tiff','image/bmp','application/pdf','video/mp4']){
  assert.equal(sandbox.bulkIsScreenshotFile({name:'capture.png',type}),false,'Reject unsupported or misleading MIME '+type);
 }
 for(const filename of ['screen.PNG','capture.jpeg','capture.HEIC','capture.heif','capture.webp','capture.avif']){
  assert.equal(sandbox.bulkIsScreenshotFile({name:filename,type:''}),true,'Allow MIME-less supported screenshot '+filename);
 }
 assert.equal(sandbox.bulkIsScreenshotFile({name:'animated.gif',type:''}),false);
 console.log('Screenshot MIME allowlist and safe extension fallback regression passed');
}

{
 const source=s.slice(s.indexOf('function bulkIsVideoFile('),s.indexOf('function bulkChoose('));
 const ctx=vm.createContext({});
 vm.runInContext(source,ctx);
 for(const type of ['video/mp4','video/quicktime','video/mov','video/m4v','video/x-m4v','video/webm']){
  assert.equal(ctx.bulkIsVideoFile({name:'capture',type}),true,'Allow advertised recording MIME '+type);
 }
 for(const type of ['video/x-msvideo','video/x-matroska','video/3gpp','video/ogg','image/png','application/octet-stream']){
  assert.equal(ctx.bulkIsVideoFile({name:'capture.mp4',type}),false,'Do not trust extension with unsupported MIME '+type);
 }
 for(const name of ['screen.MOV','capture.mp4','capture.M4V','capture.webm']){
  assert.equal(ctx.bulkIsVideoFile({name,type:''}),true,'Support MIME-less iOS recording '+name);
 }
 assert.equal(ctx.bulkIsVideoFile({name:'capture.avi',type:''}),false);
 console.log('Video MIME allowlist and supported extension fallback regression passed');
}

{
 const dimensionSource=s.slice(s.indexOf('function bulkScanCanvasSize('),s.indexOf('function bulkIsScreenshotFile('));
 const ctx=vm.createContext({});
 vm.runInContext(dimensionSource,ctx);
 for(const [width,height] of [[0,1920],[-1,100],[NaN,1080],[Infinity,1920],[1080,Infinity],['garbled',1920]]){
  assert.equal(ctx.bulkScanCanvasSize(width,height),null,'Reject malformed video dimensions before canvas allocation');
 }
 const normal=ctx.bulkScanCanvasSize(1920,1080);
 assert.equal(normal.width,1080);
 assert.equal(normal.height,608);
 const vertical=ctx.bulkScanCanvasSize(1080,2400);
 assert.equal(vertical.width,864);
 assert.equal(vertical.height,1920);
 const tiny=ctx.bulkScanCanvasSize(1,1);
 assert.equal(tiny.width,1);
 assert.equal(tiny.height,1);
 const videoCode=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(videoCode,/bulkScanCanvasSize\(video\.videoWidth,video\.videoHeight\)/,'Video scan must use validated dimensions');
 assert.match(videoCode,/if\(!videoDimensions\)throw Error\('Could not read valid video dimensions'\)/);
 assert.match(videoCode,/canvas\.width=videoDimensions\.width;canvas\.height=videoDimensions\.height/);
 console.log('Video frame canvas metadata and bounded dimensions regression passed');
}

{
 const code=s.slice(s.indexOf('function bulkReleaseDecodedBitmap('),s.indexOf('async function bulkAnalyseImages(){'));
 const messages=[],sandbox=vm.createContext({bulkLog:(type,data)=>messages.push({type,data})});
 vm.runInContext(code,sandbox);
 let closed=0;
 sandbox.bulkReleaseDecodedBitmap({close(){closed++}},0);
 assert.equal(closed,1,'Successful image bitmap release should still occur');
 sandbox.bulkReleaseDecodedBitmap({close(){throw Error('Canvas resource already released')}},1);
 assert.equal(messages.length,1,'A failed close must be recorded once');
 assert.equal(messages[0].type,'image-bitmap-release-error');
 assert.equal(messages[0].data.index,1);
 assert.match(messages[0].data.error,/already released/);
 sandbox.bulkReleaseDecodedBitmap(null,2);
 sandbox.bulkReleaseDecodedBitmap({},3);
 assert.equal(messages.length,1,'Missing cleanup functions must be harmless');
 const scan=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 assert.match(scan,/bulkReleaseDecodedBitmap\(bitmap,i\);bitmap=null/,'Successful screenshot decoding must release image data safely');
 assert.match(scan,/finally\{\s*bulkReleaseDecodedBitmap\(bitmap,i\)/,'Failed screenshot decoding must also release image data safely');
 console.log('Screenshot bitmap cleanup isolation regression passed');
}

{
 const source=s.slice(s.indexOf('function bulkVideoFrameFailureStreak('),s.indexOf('async function bulkAnalyse(){'));
 const ctx=vm.createContext({});vm.runInContext(source,ctx);
 let streak=0;
 for(let i=1;i<=12;i++){
  streak=ctx.bulkVideoFrameFailureStreak(streak,true);
  assert.equal(streak,Math.min(8,i),'Frame error streak must be capped');
 }
 streak=ctx.bulkVideoFrameFailureStreak(streak,false);
 assert.equal(streak,0,'One successful frame must reset the error streak');
 assert.equal(ctx.bulkVideoFrameFailureStreak(streak,true),1);
 assert.equal(ctx.bulkVideoFrameFailureStreak(NaN,true),1);
 const body=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(body,/failedFrames=bulkVideoFrameFailureStreak\(failedFrames,true\)/);
 assert.match(body,/if\(failedFrames>=8\)throw Error\('Video decoding failed on eight consecutive frames/);
 assert.match(body,/failedFrames=bulkVideoFrameFailureStreak\(failedFrames,false\)/);
 assert.match(body,/if\(state\.rows\.length\)\{bulkReview\(\)/,'Previously recognised candidates must survive scan failure');
 console.log('Consecutive video decoding failure threshold and partial review regression passed');
}

{
 const source=s.slice(s.indexOf('function bulkSafeScreenshotAppraisal('),s.indexOf('async function bulkAnalyseImages(){'));
 const events=[];
 const ctx=vm.createContext({
  AppraisalScanner:{scan:()=>{throw Error('Unexpected canvas pixel format')}},
  bulkLog:(stage,info)=>events.push({stage,info})
 });
 vm.runInContext(source,ctx);
 const result=ctx.bulkSafeScreenshotAppraisal({},3);
 assert.equal(result.reason,'Appraisal bar detection failed');
 assert.match(result.diagnostic.error,/Unexpected canvas pixel format/);
 assert.equal(events[0].stage,'image-appraisal-error');
 assert.equal(events[0].info.index,3);
 // Successful scanning must be left unchanged.
 ctx.AppraisalScanner.scan=()=>({atk:14,def:12,hp:10});
 const good=ctx.bulkSafeScreenshotAppraisal({},4);
 assert.deepEqual(JSON.parse(JSON.stringify(good)),{atk:14,def:12,hp:10});
 assert.equal(events.length,1);
 const screenshotSource=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 assert.match(screenshotSource,/const result=bulkSafeScreenshotAppraisal\(canvas,i\)/);
 assert.match(screenshotSource,/const bars=bulkScreenshotBars\(result\)/);
 assert.match(screenshotSource,/const regions=await bulkOCRRegions\(canvas\)/);
 assert.match(screenshotSource,/if\(bars\.needsReview\)parsed\.validation='Appraisal IVs uncertain; verify manually/);
 console.log('Screenshot appraisal detector failure OCR fallback and manual review regression passed');
}

{
 const helper=s.slice(s.indexOf('function bulkScreenshotHasOCRText('),s.indexOf('async function bulkAnalyseImages(){'));
 const context=vm.createContext({});
 vm.runInContext(helper,context);
 assert.equal(context.bulkScreenshotHasOCRText([{region:'full',error:'OCR unavailable'},{region:'header',text:''},{region:'appraisal',text:'  '}]),false);
 assert.equal(context.bulkScreenshotHasOCRText([{region:'full',error:'Failed'},{region:'header',text:' CP 415\n'}]),true);
 assert.equal(context.bulkScreenshotHasOCRText([{text:'Tornadus'}]),true);
 assert.equal(context.bulkScreenshotHasOCRText([]),false);
 assert.equal(context.bulkScreenshotHasOCRText(null),false);
 assert.equal(context.bulkScreenshotHasOCRText([{text:null},{text:123}]),false);
 const scan=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 assert.match(scan,/if\(!bulkScreenshotHasOCRText\(regions\)&&bars\.needsReview\)throw Error\('No readable screenshot text or valid appraisal bars'\)/);
 assert.match(scan,/failures\+\+;/,'Unreadable screenshots must count as failures');
 assert.match(scan,/if\(state\.rows\.length\)\{bulkReview\(\)/,'Previously recognized candidates remain reviewable');
 assert.match(scan,/for\(let i=0;i<files\.length;i\+\+\)/,'Batch must continue over subsequent screenshots');
 console.log('All-region OCR failure isolation and partial screenshot review regression passed');
}

{
 const helper=s.slice(s.indexOf('function bulkScreenshotHasCandidate('),s.indexOf('async function bulkAnalyseImages(){'));
 const ctx=vm.createContext({bulkValidAppraisalBars:bars=>Boolean(bars)&&['atk','def','hp'].every(k=>Number.isInteger(Number(bars[k]))&&bars[k]!==''&&+bars[k]>=0&&+bars[k]<=15)});
 vm.runInContext(helper,ctx);
 const unknown={name:'',cp:'',currentHP:'',maxHP:''};
 const uncertain={atk:'',def:'',hp:'',needsReview:true};
 assert.equal(ctx.bulkScreenshotHasCandidate(unknown,uncertain),false,'Unrelated OCR text cannot create a candidate');
 assert.equal(ctx.bulkScreenshotHasCandidate({name:'Pikachu'},uncertain),true,'Species-only candidate must remain reviewable');
 assert.equal(ctx.bulkScreenshotHasCandidate({cp:'415'},uncertain),true,'CP-only candidate must remain reviewable');
 assert.equal(ctx.bulkScreenshotHasCandidate({maxHP:'76'},uncertain),true,'HP-only candidate must remain reviewable');
 assert.equal(ctx.bulkScreenshotHasCandidate(unknown,{atk:0,def:15,hp:8,needsReview:false}),true,'IV-only candidate must remain reviewable');
 assert.equal(ctx.bulkScreenshotHasCandidate(unknown,{atk:'',def:15,hp:8,needsReview:false}),false,'Invalid bars cannot create a candidate');
 assert.equal(ctx.bulkScreenshotHasCandidate(null,null),false);
 const scan=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 assert.match(scan,/if\(!bulkScreenshotHasCandidate\(parsed,bars\)\)\{[\s\S]*?throw Error\('No recognisable Pokémon details in screenshot OCR'\)/);
 assert.match(scan,/failures\+\+;/,'Unrecognised files must be isolated and counted');
 assert.match(scan,/state\.rows\.push\(/,'Valid partial candidates must remain in review');
 console.log('Screenshot unrelated OCR text filtering and partial candidate preservation regression passed');
}

{
 const script=s.slice(s.indexOf('function bulkScreenshotHasOCRText('),s.indexOf('async function bulkAnalyseImages(){'));
 const box=vm.createContext({
  bulkValidAppraisalBars:bars=>Boolean(bars)&&['atk','def','hp'].every(k=>bars[k]!==''&&Number.isInteger(Number(bars[k]))&&Number(bars[k])>=0&&Number(bars[k])<=15)
 });
 vm.runInContext(script,box);
 const empty=[{region:'full',text:''},{region:'header',error:'OCR failed'},{region:'appraisal',text:'  '}];
 const valid={atk:0,def:15,hp:12,needsReview:false};
 const invalid={atk:'',def:'',hp:'',needsReview:true};
 assert.equal(box.bulkScreenshotHasOCRText(empty),false);
 assert.equal(box.bulkScreenshotHasCandidate({},valid),true,'Verified IV-only screenshots remain reviewable even without text');
 assert.equal(box.bulkScreenshotHasCandidate({},invalid),false,'No text and no valid bars is not a candidate');
 const body=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 assert.match(body,/if\(!bulkScreenshotHasOCRText\(regions\)&&bars\.needsReview\)throw Error/);
 assert.match(body,/const parsed=await bulkResolveFields\(canvas,raw,bars\)/,'OCR fallback may still recover CP with targeted recognition');
 assert.match(body,/if\(!bulkScreenshotHasCandidate\(parsed,bars\)\)\{[\s\S]*?throw Error/,'Candidate review gate remains in effect');
 assert.match(body,/include:false/,'Candidates are not automatically selected for import');
 console.log('IV-only screenshot salvage on complete OCR-text failure regression passed');
}

(async()=>{
 const snippet=s.slice(s.indexOf('function bulkVideoReady('),s.indexOf('function bulkSeekFrame('));
 const timeouts=[];
 const sandbox=vm.createContext({Promise,Error,setTimeout:fn=>{timeouts.push(fn);return timeouts.length},clearTimeout:()=>{}});
 vm.runInContext(snippet,sandbox);
 function video(readyState=0,error=null){
  const listeners=new Map();
  const v={readyState,error,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name)}};
  return {v,listeners,fire:name=>listeners.get(name)?.()};
 }
 const ready=video(1);
 await sandbox.bulkVideoReady(ready.v,'loadedmetadata');
 assert.equal(ready.listeners.size,0,'Already-decoded metadata must not install listeners');
 assert.equal(timeouts.length,0,'Already-decoded metadata must not schedule a timeout');
 const dataReady=video(2);
 await sandbox.bulkVideoReady(dataReady.v,'loadeddata');
 const waiting=video(0);
 const pending=sandbox.bulkVideoReady(waiting.v,'loadedmetadata');
 assert.equal(waiting.listeners.size,2);
 waiting.fire('loadedmetadata');
 await pending;
 assert.equal(waiting.listeners.size,0,'Ready listener and error listener must be removed');
 const failed=video(0);
 const bad=sandbox.bulkVideoReady(failed.v,'loadedmetadata');
 failed.fire('error');
 await assert.rejects(bad,/Unable to decode video/);
 assert.equal(failed.listeners.size,0,'Decoder failure must remove event listeners');
 const alreadyBroken=video(2,{code:4});
 await assert.rejects(sandbox.bulkVideoReady(alreadyBroken.v,'loadedmetadata'),/Unable to decode video/);
 assert.equal(alreadyBroken.listeners.size,0);
 const timeout=video(0);
 const pendingTimeout=sandbox.bulkVideoReady(timeout.v,'loadedmetadata');
 timeouts[timeouts.length-1]();
 await assert.rejects(pendingTimeout,/Video timed out while loadedmetadata/);
 assert.equal(timeout.listeners.size,0,'Metadata timeout must clean listeners');
 const source=s.slice(s.indexOf('async function bulkAnalyse(){'),s.indexOf('function bulkReview(){'));
 assert.match(source,/bulkVideoReady\(video,'loadedmetadata'\)/,'Video importer must await guarded metadata readiness');
 console.log('Already-ready video metadata and decoder listener recovery regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const source=s.slice(s.indexOf('function bulkSeekFrame('),s.indexOf('async function bulkSampleVideoFrame('));
 const pending=[];
 const ctx=vm.createContext({Promise,Error,Math,Number,setTimeout:fn=>{pending.push(fn);return pending.length},clearTimeout:()=>{}});
 vm.runInContext(source,ctx);
 function make(current=0,ready=2,error=null){
  const listeners=new Map();
  const v={readyState:ready,error,currentTime:current,
   addEventListener:(name,fn)=>listeners.set(name,fn),
   removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name)}};
  return {v,listeners,emit:name=>listeners.get(name)?.()};
 }
 const broken=make(0.2,2,{code:3});
 await assert.rejects(ctx.bulkSeekFrame(broken.v,0.2),/Unable to seek video frame/);
 assert.equal(broken.listeners.size,0,'Error state must override identical-frame fast path');
 for(const value of [-1,NaN,Infinity]){
  const bad=make();
  await assert.rejects(ctx.bulkSeekFrame(bad.v,value),/Invalid video frame timestamp/);
  assert.equal(bad.listeners.size,0);
 }
 const eventuallyBroken=make(0,2);
 const waiting=ctx.bulkSeekFrame(eventuallyBroken.v,0.4);
 eventuallyBroken.v.error={code:3};
 eventuallyBroken.emit('seeked');
 await assert.rejects(waiting,/Unable to seek video frame/);
 assert.equal(eventuallyBroken.listeners.size,0,'Late media errors must override seek completion');
 const timeout=make(0,2);
 const timed=ctx.bulkSeekFrame(timeout.v,0.4);
 pending[pending.length-1]();
 await assert.rejects(timed,/Video timed out while seeking/);
 assert.equal(timeout.listeners.size,0,'Seek timeout must clear listeners');
 const complete=make(0,2);
 const finished=ctx.bulkSeekFrame(complete.v,0.4);
 complete.emit('seeked');
 await finished;
 assert.equal(complete.listeners.size,0);
 console.log('Video seek invalid timestamp, stale decoder error and cleanup regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const body=s.slice(s.indexOf('async function bulkAnalyseImages(){'),s.indexOf('function bulkStop(){'));
 const targeted=body.indexOf('const parsed=await bulkResolveFields(canvas,raw,bars)');
 const noText=body.indexOf('if(!bulkScreenshotHasOCRText(regions)&&bars.needsReview)');
 const candidate=body.indexOf('if(!bulkScreenshotHasCandidate(parsed,bars))');
 assert.ok(targeted>=0&&candidate>targeted&&noText>candidate,'Targeted CP recognition must run before empty-region rejection');
 assert.match(body,/const parsed=await bulkResolveFields\(canvas,raw,bars\);[\s\S]*?if\(!bulkScreenshotHasCandidate\(parsed,bars\)\)/);
 assert.match(body,/if\(state\.cancel\)break;\s*if\(!bulkScreenshotHasCandidate/,'Cancellation must prevent stale OCR results');
 assert.match(body,/state\.rows\.push\(\{[\s\S]*?include:false/,'Salvaged partial candidates must remain unselected');
 assert.match(body,/failures\+\+;/,'Fully unreadable screenshots remain individually isolated');
 console.log('Screenshot targeted CP recovery before empty-region rejection regression passed');
}

{
 const source=s.slice(s.indexOf('function bulkKnownSpecies('),s.indexOf('function bulkParseText('));
 const fixture=vm.createContext({
  data:{pokemon:[{name:'Mew',nickname:'Tiny'},{name:'Mewtwo'},{name:'Oddish'},{name:'Mr. Mime'},{name:"Farfetch'd"},{name:'Nidoran♀'},{name:'Flabébé'}]},
  baseStatsDB:{records:[{name:'Mew'},{name:'Mewtwo'},{name:'Oddish'},{name:'Mr. Mime'},{name:"Farfetch'd"},{name:'Nidoran♀'},{name:'Flabébé'}]},
  dexMap:{mew:151,mewtwo:150,oddish:43,'mr. mime':122,"farfetch'd":83,'nidoran♀':29,'flabébé':669}
 });
 vm.runInContext(source,fixture);
 const cases=[
  ['Your Mewtwo is strong','Mewtwo'],
  ['Your Mew is strong','Mew'],
  ['This Mewtwo was caught','Mewtwo'],
  ['Your Oddish was caught','Oddish'],
  ['The Mewtwo has high CP','Mewtwo'],
  ['Your Mewtwo\nCP 415','Mewtwo'],
  ['Mewtwo','Mewtwo'],
  ['Tiny','Mew'],
  ['Your Mewtwo\nYour Mew',''],
  ['Your Mr Mime is strong','Mr. Mime'],
  ['The Mr. Mime is strong','Mr. Mime'],
  ["Your Farfetchd is strong","Farfetch'd"],
  ["Farfetch'd","Farfetch'd"],
  ['This Mr Mime was caught','Mr. Mime'],
  ['Your Nidoran♀ is strong','Nidoran♀'],
  ['Flabebe','Flabébé'],
  ['This Flabe\u0301be\u0301 was caught','Flabébé'],
  ['Your Flabebes is strong',''],
  ['Your Flabebe is strong\nYour Mew is strong','']
 ];
 for(const [raw,expected] of cases)assert.equal(fixture.bulkKnownSpecies(raw),expected,'Species recognition: '+raw);
 assert.equal(fixture.bulkKnownSpecies('Your Mewtwoish is strong'),'','Partial names must never match');
 const body=s.slice(s.indexOf('function bulkKnownSpecies('),s.indexOf('function bulkParseText('));
 assert.match(body,/padded\.includes\(' your '\+key\+' '\)/);
 assert.match(body,/padded\.includes\(' the '\+key\+' '\)/);
 assert.doesNotMatch(body,/normalized\.includes\('your '\+key\)/,'Substring species matching must remain disabled');
 console.log('Whole-species OCR matching and similar-name ambiguity regression passed');
}

{
 const src=s.slice(s.indexOf('function bulkKnownSpecies('),s.indexOf('function bulkParseText('));
 assert.match(src,/const normalize=x=>/,'Species and OCR names must use a single normaliser');
 assert.match(src,/padded\.includes\(' your '\+key\+' '\)/,'Names must retain word boundaries');
 assert.match(src,/padded\.includes\(' the '\+key\+' '\)/);
 console.log('Punctuation-tolerant species aliases retain whole-name boundaries regression passed');
}

{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 const src=html.slice(html.indexOf('function huntCompleted('),html.indexOf('function modal('));
 assert.ok(src.startsWith('function huntCompleted('));
 const stored=[],alerts=[],data={hunts:[{id:'legacy',name:'Shadow Tornadus',normal:55,shiny:6,history:[{shiny:true,time:'2026-11-10'}]}],pokemon:[{id:'keep',name:'Eternatus'}]};
 let denied=false,fail=false;
 const ctx=vm.createContext({data,tab:'Today',KEY:'pokecommand-beta:data:v1',localStorage:{setItem:(key,value)=>{if(fail)throw Error('quota');stored.push({key,body:JSON.parse(value)})}},render:()=>{},alert:x=>alerts.push(x),confirm:()=>!denied,Date,JSON,Number,Boolean});
 ctx.writeCollection=()=>ctx.localStorage.setItem(ctx.KEY,JSON.stringify(ctx.data));
 ctx.reportCollectionSaveError=(error,message)=>ctx.alert(message);
 vm.runInContext(src,ctx);
 assert.equal(ctx.huntCompleted(data.hunts[0]),false,'Existing hunts must stay active');
 denied=true;assert.equal(ctx.completeHunt('legacy'),false);assert.equal(stored.length,0);
 denied=false;fail=true;assert.equal(ctx.completeHunt('legacy'),false);
 assert.equal(data.hunts[0].completedAt,undefined,'Save failure restores prior data');
 assert.equal(alerts.length,1);
 fail=false;assert.equal(ctx.completeHunt('legacy'),true);assert.equal(stored.length,1);
 assert.equal(ctx.huntCompleted(data.hunts[0]),true);assert.equal(stored[0].key,'pokecommand-beta:data:v1');
 assert.equal(stored[0].body.hunts[0].normal,55);assert.equal(stored[0].body.hunts[0].shiny,6);
 assert.equal(stored[0].body.hunts[0].history.length,1);assert.equal(stored[0].body.pokemon[0].name,'Eternatus');
 assert.equal(ctx.completeHunt('legacy'),false);assert.equal(stored.length,1);
 assert.equal(ctx.reopenHunt('legacy'),true);assert.equal(stored.length,2);
 assert.equal(ctx.huntCompleted(data.hunts[0]),false);assert.equal(data.hunts[0].history.length,1);
 assert.equal(ctx.reopenHunt('legacy'),false);assert.equal(ctx.completeHunt('missing'),false);
 assert.match(html,/Active hunts/);assert.match(html,/Completed hunts/);
 assert.match(html,/Complete hunt/);assert.match(html,/Reopen hunt/);
 assert.match(html,/function addRaid\(id,outcome,trigger\)\{[\s\S]*?if\(!h\|\|huntCompleted\(h\)\|\|!huntCountKeys\.includes\(key\)\)return false;/,'Completed hunts must reject new raid taps');
 console.log('Completed hunt achievements, persisted history, reopen and save rollback regression passed');
}

{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 const source=html.slice(html.indexOf('function huntCompleted('),html.indexOf('function modal('));
 const original={id:'hunt',name:'Tornadus',normal:55,shiny:6,history:[{shiny:false,time:'prior'}]};
 const data={hunts:[original],pokemon:[{id:'p1',name:'Eternatus'}]};
 const stored=[],alerts=[];let fail=false;
 const ctx=vm.createContext({data,tab:'Today',KEY:'pokecommand-beta:data:v1',localStorage:{setItem:(key,value)=>{if(fail)throw Error('storage full');stored.push(JSON.parse(value))}},render:()=>{},alert:m=>alerts.push(m),confirm:()=>true,Date,JSON,Number,Boolean});
 ctx.writeCollection=()=>ctx.localStorage.setItem(ctx.KEY,JSON.stringify(ctx.data));
 ctx.reportCollectionSaveError=(error,message)=>ctx.alert(message);
 vm.runInContext(source,ctx);
 fail=true;assert.equal(ctx.addRaid('hunt',true),false);
 assert.equal(original.shiny,6);assert.equal(original.history.length,1);
 assert.equal(ctx.undoRaid('hunt'),false);
 assert.equal(original.normal,55);assert.equal(original.history.length,1);
 assert.equal(stored.length,0,'Failed writes must not persist anything');
 fail=false;assert.equal(ctx.addRaid('hunt',true),true);
 assert.equal(original.shiny,7);assert.equal(original.history.length,2);
 assert.equal(stored[0].pokemon[0].name,'Eternatus');
 assert.equal(ctx.undoRaid('hunt'),true);
 assert.equal(original.shiny,6);assert.equal(original.history.length,1);
 assert.equal(stored[1].hunts[0].shiny,6);
 assert.equal(ctx.undoRaid('hunt'),true);
 assert.equal(original.normal,54);assert.equal(original.history.length,0);
 assert.equal(ctx.undoRaid('hunt'),false,'Cannot undo old counters without a tap history');
 assert.equal(original.normal,54);
 assert.equal(ctx.addRaid('missing',false),false);
 original.completedAt=new Date().toISOString();
 assert.equal(ctx.addRaid('hunt',false),false);
 assert.equal(ctx.undoRaid('hunt'),false);
 assert.equal(original.normal,54);
 const legacy={id:'legacy',name:'Mewtwo',normal:1,shiny:0};
 data.hunts.push(legacy);
 assert.equal(ctx.addRaid('legacy',false),true,'Legacy hunt without history should work');
 assert.equal(legacy.normal,2);assert.equal(legacy.history.length,1);
 assert.equal(ctx.undoRaid('legacy'),true);
 assert.equal(legacy.normal,1);assert.equal(legacy.history.length,0);
 const malformed={id:'bad',name:'Bad',normal:0,shiny:0,history:[{shiny:false}]};
 data.hunts.push(malformed);
 assert.equal(ctx.undoRaid('bad'),false,'Cannot underflow counters with inconsistent old history');
 assert.equal(malformed.history.length,1);
 assert.ok(alerts.length>=3);
 assert.match(source,/function persistHuntRaidChange/);
 console.log('Hunt raid tap and undo atomic persistence, rollback and legacy history regression passed');
}

{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 const build=html.match(/<meta name="pokecommand-build" content="([^"]+)"/)[1];
 const meta={content:build};
 const fixture=vm.createContext({document:{querySelector:selector=>selector==='meta[name="pokecommand-build"]'?meta:null}});
 vm.runInContext(s.slice(s.indexOf('function bulkDiagnosticsVersion('),s.indexOf('function bulkDownloadLogs(')),fixture);
 assert.equal(fixture.bulkDiagnosticsVersion(),build);
 meta.content='';assert.equal(fixture.bulkDiagnosticsVersion(),'unknown');
 assert.equal((s.match(/version:bulkDiagnosticsVersion\(\)/g)||[]).length,2,'Both exported and uploaded diagnostics must identify the beta that produced them');
 console.log('Diagnostic version tracks the current beta in exports and uploads');
}

(async()=>{
 // Two short appraisal holds, with a clear swipe between them. The second
 // hold's first OCR attempt is unreadable; there is time for a quick retry.
 const from=s.indexOf('function bulkBarStability('), to=s.indexOf('function bulkReview(){',from);
 const video={duration:3.8,videoWidth:600,videoHeight:1300,style:{},setAttribute(){},load(){}};
 const state={file:{name:'two-appraisals.mov'},rows:[],busy:false};
 const checked=[],reviewed=[],logs=[];let sample=0,secondAttempts=0;
 const canvas={getContext:()=>({})};
 const ctx=vm.createContext({
  bulkState:state,document:{getElementById:()=>null,body:{append(node){assert.equal(node,video)}},createElement:tag=>tag==='video'?video:canvas},
  URL:{createObjectURL:()=> 'blob:video'},
  bulkLog:(stage,details)=>logs.push({stage,details}),bulkStatus:()=>{},
  bulkLoadOCR:async()=>{},bulkEnsureReferences:async()=>{},bulkVideoReady:async()=>{},
  bulkScanCanvasSize:()=>({width:600,height:1300}),
  bulkSampleVideoFrame:async(_v,_c,_ctx,_p,_pctx,t)=>{
   sample=t;return new Uint8ClampedArray(16).fill(t<1.8?20:120);
  },
  AppraisalScanner:{scan:()=>sample<1.8?{atk:1,def:2,hp:3}:{atk:4,def:5,hp:6}},
  bulkOCRRegions:async()=>{checked.push(sample);return [{text:'frame'}]},
  bulkResolveFields:async()=>{
   if(sample>=1.8 && ++secondAttempts===1)return {name:'',cp:'',maxHP:''};
   return {name:sample<1.8?'pikachu':'eevee',cp:'500',currentHP:'60',maxHP:'60',validation:'OCR supported by HP and IVs'};
  },
  bulkValidAppraisalBars:()=>true,bulkTryCaptureFrame:async()=>({size:32}),
  bulkMergeFrame:()=>false,bulkReview:()=>reviewed.push(...state.rows),
  bulkAutoReport:async()=>{}
 });
 vm.runInContext(s.slice(from,to),ctx);
 ctx.bulkCleanupVideo=()=>{state.busy=false};
 await ctx.bulkAnalyse();
 assert.deepEqual(reviewed.map(r=>r.name),['pikachu','eevee'],'Unreadable OCR on a new appraisal must retry before a short hold ends');
 assert.equal(checked.filter(t=>t<1.8).length,1,'A verified stable appraisal should avoid redundant OCR');
 assert.equal(checked.filter(t=>t>=1.8).length,2);
 assert.ok(reviewed.every(row=>row.include===false),'Retried candidates must still require review');
 assert.equal(logs.some(e=>e.stage==='scan-error'),false);
 console.log('Video loop retries a missed species on a new appraisal before the swipe');
})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const recognizer=s.slice(s.indexOf('function bulkParseCPLine('),s.indexOf('async function bulkReadCPHeader('));
 const resolve=s.slice(s.indexOf('async function bulkResolveFields('),s.indexOf('function bulkMergeFrame('));
 async function run({texts,video=true,primary='',possible=['320','325'],fallback='',digitConfidence=70}){
  const queue=texts.slice();let calls=0;
  const patches=[],cropStarts=[];
  const canvas={width:100,height:100};
  const ctx=vm.createContext({
   document:{createElement:()=>({getContext:()=>({
    fillRect(){},drawImage(_,x){cropStarts.push(x)},
    getImageData:()=>({data:new Uint8ClampedArray([192,192,192,255,144,144,144,255])}),
    createImageData:()=>({data:new Uint8ClampedArray(8)}),
    putImageData:im=>patches.push(Array.from(im.data))
   })})},
   bulkParseText:()=>({name:'Zigzagoon',cp:primary}),
   bulkParseHP:()=>({maxHP:'89'}),bulkAttributeSuggestions:()=>'',bulkFavourite:()=>false,
   bulkReadCPHeader:async()=>'',bulkPossibleCP:()=>possible,
   bulkReadCPTight:async()=>'',bulkReadCPFallback:async()=>fallback,bulkLog(){},
   bulkRecognize:async()=>{
    calls++;
    const text=queue.shift();
    return {data:{text:text||'',confidence:calls<=3?0:digitConfidence}};
   }
  });
  vm.runInContext(recognizer+resolve,ctx);
  const result=await ctx.bulkResolveFields(canvas,'',{}, {video});
  return {result,calls,patches,cropStarts};
 }
 const observed=await run({texts:['CP325','','','325','','','325']});
 assert.equal(observed.result.cp,'325','The complete CP label and two compatible digit crops recover the CP');
 assert.deepEqual(observed.patches[0],[0,0,0,255,255,255,255,255],'Dim crop must separate light glyphs from backdrop');
 assert.match(observed.result.validation,/OCR supported/);
 const conflict=await run({texts:['CP325','','','325','325','320','325']});
 assert.equal(conflict.result.cp,'','Conflicting crop readings cannot be resolved by vote count');
 assert.equal((await run({texts:['CP325','','','325','325','','']})).result.cp,'','Two thresholds from one crop are not independent');
 assert.equal((await run({texts:['325','','','325','','325','']})).result.cp,'','A number without the CP label cannot establish a dim video reading');
 assert.equal((await run({texts:['CP320','CP325','','325','','325','']})).result.cp,'','Contradictory full labels are not confirmation');
 assert.equal((await run({texts:['CP326','','','326','','326','']})).result.cp,'','Reading must match reference CP possibilities');
 assert.equal((await run({texts:['CP325','CP325','CP325','CP325'],video:false})).calls,0,'Do not change screenshot scanning');
 assert.equal((await run({texts:['CP325','CP325','CP325','CP325'],primary:'999'})).calls,0,'Do not override an existing conflicting OCR observation');
 assert.equal((await run({texts:[],fallback:'320'})).calls,0,'Do not repeat OCR after existing methods resolve CP');
 assert.equal((await run({texts:[],possible:['325']})).calls,0,'Do not run the additional fallback when the reference is unambiguous');
 const four={possible:['1999','2011'],texts:['2011','P2011','','2011','','','2011']};
 const wide=await run(four);
 assert.equal(wide.result.cp,'2011','Unlabelled full-line evidence corroborates two widened four-digit crops');
 assert.deepEqual(wide.cropStarts,[33,40,40.5]);
 assert.deepEqual(observed.cropStarts,[33,42,42.5],'Three-digit CP keeps the narrower crops and label requirement');
 assert.equal((await run({...four,possible:['999','2011']})).result.cp,'','Mixed reference lengths cannot switch to numeric-only mode');
 assert.equal((await run({...four,digitConfidence:60})).result.cp,'','Four-digit fallback requires stronger confidence');
 assert.equal((await run({...four,texts:['','','','2011','','','2011']})).result.cp,'','Two narrow crops without full-line corroboration cannot fill CP');
 assert.equal((await run({...four,texts:['2011','CP1999','','2011','','','2011']})).result.cp,'','Contradictory full-line evidence remains unresolved');
 assert.equal((await run({...four,texts:['2011','','','011','2011','','2011']})).result.cp,'','A competing high-confidence clipped value blocks the fallback');
 console.log('Dim video CP recovery and conflict safety regression passed');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const fields={name:'Bulbasaur',cp:'321',currentHP:'50',maxHP:'50',atk:'15',def:'14',hp:'13',form:'',flags:''};
 const records=Array.from({length:43},(_,i)=>({...fields,cp:i<38?String(321+i):''}));
 const boxes=records.map((_,i)=>({checked:false,dataset:{bulkInclude:String(i)}}));
 const status={textContent:''};
 const root={querySelectorAll:(selector)=>{
  if(selector==='[data-bulk-include]')return boxes;
  const m=selector.match(/^\[data-bulk-row="(\d+)"\]$/);
  return m?Object.entries(records[Number(m[1])]).map(([field,value])=>({dataset:{bulkField:field},value})):[];
 }};
 const state={busy:false,rows:records.map(()=>({blob:{size:1}}))};
 const results=vm.createContext({bulkState:state,document:{getElementById:id=>({bulkResults:root,bulkSelectionStatus:status}[id])},save(){throw Error('Selecting must never save or import')}});
 vm.runInContext(s.slice(s.indexOf('function bulkValidImportInteger(')),results);
 results.bulkSelectReview(true);
 assert.equal(boxes.filter(b=>b.checked).length,38,'Select only rows the importer will accept');
 assert.match(status.textContent,/38 ready entries.*5 unchecked/);
 records[38].cp='325';
 records[0].maxHP='';
 results.bulkSelectReview(true);
 assert.equal(boxes[38].checked,true,'Read current edits, not original OCR');
 assert.equal(boxes[0].checked,false,'Reject any field combination the import validator rejects');
 state.busy=true;
 results.bulkSelectReview(false);
 assert.equal(boxes[38].checked,true,'Do not change selection during an import');
 state.busy=false;
 results.bulkSelectReview(false);
 assert.equal(boxes.some(b=>b.checked),false);
 assert.equal(status.textContent,'Selection cleared.');
 console.log('Select all ready uses current validated fields and never imports automatically');
}

(async()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 const begin=html.indexOf('function betaBackupProfile('),end=html.indexOf('function backupBrowseControls()',begin);
 const CollectionBackup=require('../collection-backup.js');
 const records={trainer:'Legacy fallback',pokemon:[{id:'sample1',name:'Eevee'}],hunts:[{id:'hunt1',name:'Sample'}],
   community:[{id:'meetup1',name:'Sample meetup',date:'2027-01-02T14:00',place:'Sample park',notes:''}]};
 const teams=[{boss:{kind:'Standard',name:'Mewtwo'},members:[{id:'sample1',name:'Eevee'}]}];
 const profile={version:1,name:'Sample Trainer',level:41};
 const photo=Buffer.from([1,2,3,4,5]);
 const storage=new Map([['beta-records',JSON.stringify(records)],['beta-trainer',JSON.stringify(profile)],
   ['pokecommand:trainer-profile:v1',JSON.stringify({version:1,name:'Other app copy',level:55})]]);
 let download=null,photoReads=0,editDuringRead=false,photoFixture=photo;
 const status={textContent:''},link={hidden:true,hasAttribute(){return Boolean(this.href)},removeAttribute(){delete this.href}};
 const dialog={open:true,querySelector:k=>k==='#photoBackupStatus'?status:link,querySelectorAll:()=>[button],addEventListener(){}};
 const button={isConnected:true,closest:()=>dialog};
 const context=vm.createContext({Blob,MAX_TRAINER_LEVEL:80,trainerName:x=>x.trim().slice(0,48),
  localStorage:{getItem:k=>storage.get(k)??null},KEY:'beta-records',TRAINER_PROFILE_KEY:'beta-trainer',PARTIES_KEY:'beta-teams',
  RaidParties:{list:()=>teams},CollectionBackup:{...CollectionBackup,askBackupPassword:async()=>({password:null})},data:records,
  URL:{createObjectURL:f=>{download=f;return 'blob:sample'},revokeObjectURL(){}},
  readBackupPhotos:async ids=>{photoReads++;assert.deepEqual(ids,['sample1']);if(editDuringRead)storage.set('beta-trainer',JSON.stringify({...profile,level:42}));return [new Blob([photoFixture],{type:'image/png'})]},
  encodeBackupPhoto:async blob=>Buffer.from(await blob.arrayBuffer()).toString('base64')});
 vm.runInContext(html.slice(begin,end),context);
 await context.preparePhotoBackup(button,true);
 assert.equal(link.hidden,false);
 assert.match(link.download,/^pokecommand-beta-collection-.+\.json$/);
 assert.match(status.textContent,/Saved trainer profile included/);
 assert.match(status.textContent,/Original photos: less than 0.01 MiB/);
 assert.match(status.textContent,/Whether this fits depends on the photos already saved/);
 assert.doesNotMatch(status.textContent,/exceeds the 8 MiB/);
 const full=JSON.parse(await download.text());
 assert.deepEqual(full.stagingProfile,profile);
 assert.deepEqual(full.records,records);
 assert.deepEqual(full.teams,teams);
 assert.deepEqual(Buffer.from(full.photos[0].data,'base64'),photo);
 assert.deepEqual((await CollectionBackup.preview(download)).records,records);
 await context.preparePhotoBackup(button,false);
 const noPhotos=JSON.parse(await download.text());
 assert.deepEqual(noPhotos.stagingProfile,profile);
 assert.deepEqual(noPhotos.photos,[]);
 assert.equal(photoReads,1);
 assert.doesNotMatch(status.textContent,/Private staging|Original photos/);
 const mib=1024*1024;
 photoFixture=Buffer.alloc(8*mib,17);
 await context.preparePhotoBackup(button,true);
 assert.equal(link.hidden,false);
 assert.match(status.textContent,/Original photos: 8.00 MiB/);
 assert.doesNotMatch(status.textContent,/exceeds the 8 MiB/);
 photoFixture=Buffer.alloc(8*mib+1,29);
 await context.preparePhotoBackup(button,true);
 assert.equal(link.hidden,false);
 assert.match(status.textContent,/One original exceeds the 8 MiB per-photo limit/);
 assert.match(status.textContent,/You can still download this backup/);
 assert.deepEqual(Buffer.from(JSON.parse(await download.text()).photos[0].data,'base64'),photoFixture);
 assert.match(context.betaStagingPhotoNote(24*mib,0),/24.00 MiB.+Whether this fits depends/);
 assert.match(context.betaStagingPhotoNote(20*mib,2),/Some originals exceed/);
 photoFixture=photo;
 storage.delete('beta-trainer');
 await context.preparePhotoBackup(button,false);
 assert.equal(Object.hasOwn(JSON.parse(await download.text()),'stagingProfile'),false);
 storage.set('beta-trainer','{');
 await context.preparePhotoBackup(button,false);
 assert.equal(Object.hasOwn(JSON.parse(await download.text()),'stagingProfile'),false);
 storage.set('beta-trainer',JSON.stringify(profile));
 editDuringRead=true;
 await context.preparePhotoBackup(button,true);
 assert.equal(link.hidden,true);
 assert.match(status.textContent,/profile changed during export/);
 assert.deepEqual(JSON.parse(storage.get('beta-records')),records);
 console.log('Beta profile export preserves older backups, records, photos, teams and app-copy isolation');
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const shell=fs.readFileSync(__dirname+'/index.html','utf8');
 const begin=shell.indexOf('function accountBetaEntry()');
 const end=shell.indexOf('function settings()',begin);
 const context=vm.createContext({});
 vm.runInContext(shell.slice(begin,end),context);
 const html=context.accountBetaEntry();
 assert.match(html,/https:\/\/pokecommand-phone-pilot\.tristram-b30\.workers\.dev\/" target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/Opening the account beta does not copy, replace or upload/);
 assert.match(html,/use sample data only/);
 assert.doesNotMatch(html,/onclick|<form|<script/i);
 assert.match(shell,/function settings\(\)\{modal\('Settings & backups',accountBetaEntry\(\)/);
 console.log('Invite-only sample entry is a simple link from Settings, not a collection transfer');
}

// Run the read-only rehearsal alongside the Beta scanner checks.
require("./weekend-preview.test.cjs");
