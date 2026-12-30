const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('index.html','utf8');
const ctx=vm.createContext({Date,URL,eventSafeDetail:x=>x,newsEventNorm:x=>String(x??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
vm.runInContext(src.slice(src.indexOf(' const chinglingEventId='),src.indexOf(' function openVerifiedHatchPlan(')),ctx);
const id='go-pass-december-2026',jan='go-pass-january-2027',start=Date.parse('2026-12-01T10:00:00+10:00'),end=Date.parse('2027-01-05T10:00:00+10:00'),claimEnd=Date.parse('2027-01-07T10:00:00+10:00');
const feed={title:'GO Pass: December',start,end,url:'https://www.pokemongo.com/news/go-pass-december-2026'};
test('December monthly pass is an exact news-only verified fallback, distinct from seasonal and January passes',()=>{
 assert.equal(ctx.verifiedPlayFeedKind(feed),'december-go-pass');
 assert.notEqual(ctx.verifiedPlayFeedKind({...feed,start:Date.parse('2025-12-02T10:00:00+10:00')}),'december-go-pass');
 for(const title of ['GO Pass: January','GO Pass: Winter Marathon','Winter Holiday']) assert.notEqual(ctx.verifiedPlayFeedKind({title,start}),'december-go-pass');
 const rows=ctx.verifiedPlayEvents({events:[feed]},end-1).filter(x=>x.id===id);assert.equal(rows.length,1);
 const [row]=rows;assert.equal(row.start,start);assert.equal(row.end,end);assert.equal(row.newsOnly,true);assert.equal(row.weekendFeature,false);assert.equal(row.infoOnly,true);assert.equal(row.pokemon[0],'Kyurem');assert.match(row.note,/2–3 Jan.*5 Jan.*7 Jan.*Rank 20 Deluxe.*12 Jan/);
});
test('December claim rows continue through Jan 7 exactly, never extend earning or override January',()=>{
 const play=now=>ctx.verifiedPlayEvents(null,now), claim=now=>ctx.verifiedRewardClaimRows(now).filter(x=>x.id===id);
 assert.equal(claim(end-1).length,0);assert.ok(play(end-1).some(x=>x.id===id));
 assert.ok(!play(end).some(x=>x.id===id));assert.ok(play(end).some(x=>x.id===jan));
 const [row]=claim(end);assert.equal(row.start,end);assert.equal(row.end,claimEnd);assert.equal(row.claimOnly,true);assert.equal(row.newsOnly,true);assert.equal(row.infoOnly,true);assert.equal(row.pokemon[0],'Kyurem');assert.match(row.note,/If you unlocked.*7 Jan.*If you already claimed.*Rank 20 Deluxe.*12 Jan.*single-use/);
 assert.equal(claim(claimEnd-1).length,1);assert.equal(claim(claimEnd).length,0);
});
