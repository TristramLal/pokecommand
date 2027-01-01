const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const raid=require('../raid-schedule.js'),src=fs.readFileSync('index.html','utf8');
test('Max planning guidance separates particles, remote pass retries and Special Trade costs',()=>{
 const rows=raid.maxResourceGuide();assert.equal(rows.length,3);
 assert.match(rows[0].text,/800.*1,500.*collection limit is not the same as the carry limit.*Candy/);
 assert.match(rows[1].text,/spent on a successful battle.*Remote Raid Pass once the battle starts.*retry the same boss at the same Power Spot without another pass.*miss the in-person bonus/);
 assert.match(rows[2].text,/Gigantamax trades always.*Special Trades.*resets trained Max Move levels.*untrained spares.*reappraise.*at least one Max Pokémon/);
 assert.ok(rows.every(r=>r.source.startsWith('https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/')));
 assert.notEqual(raid.maxResourceGuide(),rows);
});
test('Max resource guide stays compact, reuses official help and restores focus on lookahead refresh',()=>{
 const context=vm.createContext({RaidSchedule:raid,esc:x=>String(x).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')});
 vm.runInContext(src.slice(src.indexOf('function maxResourceGuideHTML('),src.indexOf('function lookaheadSuggestionTiming(')),context);
 const closed=context.maxResourceGuideHTML(),open=context.maxResourceGuideHTML(true);
 assert.match(closed,/^<details[^>]*data-max-resource-guide><summary>Max Particles, remote passes &amp; trading/);
 assert.match(open,/data-max-resource-guide open>/);assert.equal((closed.match(/>Official help<\/a>/g)||[]).length,3);
 assert.equal(context.lookaheadControlKey({tagName:'SUMMARY',closest:()=>({dataset:{maxResourceGuide:''}})}),'max-resource-summary');
 assert.match(context.lookaheadControlKey({tagName:'A',getAttribute:()=>raid.maxResourceGuide()[1].source,closest:()=>({dataset:{maxResourceGuide:''}})}),/max-resource-link/);
 assert.match(src,/resourceGuideOpen=!!root.querySelector\?\.\('\[data-max-resource-guide\]\[open\]'\)/);
 assert.match(src,/lookaheadView.resource==='max'\|\|allListed.some\(r=>r.kind==='Max'\).*maxResourceGuideHTML\(resourceGuideOpen\)/);
 assert.match(src,/id="maxEventEntry" hidden aria-live="polite"><\/p>'\+maxResourceGuideHTML\(\)/);
});
