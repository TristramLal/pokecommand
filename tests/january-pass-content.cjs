const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,process.argv[2]||'beta/index.html'),'utf8');
const extract=(a,b)=>{const x=html.indexOf(a),y=html.indexOf(b,x+1);assert.ok(x>=0&&y>x);return html.slice(x,y)};
const ctx=vm.createContext({URL,eventSafeDetail:x=>x,cloneRaidUmbrella:()=>false,
 newsEventNorm:x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
vm.runInContext(extract(" const chinglingEventId="," function openVerifiedHatchPlan(")+extract(" function weekendBounds("," const weekendPopupSeen="),ctx);
const t=Date.parse, ids=['gone-fishing-2027','go-pass-january-2027'];
const now=t('2026-12-19T08:00:00+10:00');
const [f,m]=ids.map(id=>ctx.verifiedPlayEvents(null,now).find(e=>e.id===id));
assert.deepEqual([f.start,f.end,m.start,m.end].map(x=>new Date(x).toISOString()),[
 '2027-01-19T00:00:00.000Z','2027-01-25T10:00:00.000Z','2027-01-05T00:00:00.000Z','2027-02-02T00:00:00.000Z']);
assert.match(f.note,/Party Play encounters.*1★ raids feature Stretchy.*3★ raids/);
assert.match(f.note,/27 Jan at 8:00 pm AEST/);
assert.match(m.note,/free track includes Reshiram.*not total damage.*4 Feb at 10:00 am AEST.*Deluxe-only Lucky Trinket expires 7 Feb at 11:59 pm AEST/);
assert.equal(m.newsOnly,true);
for(const [e,kind,label] of [[f,'gone-fishing','Gone Fishing'],[m,'january-go-pass','GO Pass: January 2027']]){
 assert.equal(ctx.verifiedPlayFeedKind(e),kind);
 assert.equal(ctx.verifiedPlayFeedKind({...e,title:label,url:''}),kind);
 assert.equal(ctx.verifiedPlayFeedKind({...e,start:e.start+32*86400000}), '');
 assert.ok(ctx.verifiedPlayEvents(null,e.end-1).some(x=>x.id===e.id));
 assert.ok(!ctx.verifiedPlayEvents(null,e.end).some(x=>x.id===e.id));
}
process.env.TZ='Australia/Brisbane';
const sat=t('2027-01-23T11:00:00+10:00');
const feed={checked:sat,events:[{...f,title:'Gone Fishing',url:'https://leekduck.com/events/gone-fishing-2027/'},{...m,title:'GO Pass: January 2027'}]};
const highlights=ctx.weekendHighlights(sat,feed,[]);
assert.equal(highlights.filter(e=>e.id===f.id).length,1);
assert.equal(highlights.filter(e=>e.id===m.id).length,0);
assert.doesNotMatch(html,/startDay:19,endDay:25/);
console.log('January event windows, claim deadlines, regional details and weekend scope passed.');
