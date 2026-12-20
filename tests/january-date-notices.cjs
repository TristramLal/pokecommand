const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
for(const file of ['index.html','beta/index.html']){
 test(file+' keeps date-only January announcements out of live play and calendar paths',()=>{
  const src=readFileSync(file,'utf8');
  const scope=vm.createContext({esc:x=>x,Date});
  const anchor=src.indexOf(' function infographicButton(');
  if(anchor>=0)vm.runInContext(src.slice(anchor,src.indexOf(' function infographicDate(',anchor)),scope);
  vm.runInContext(src.slice(src.indexOf('const newsEventGroups='),src.indexOf(' function setNewsEventSearch(')),scope);
  const now=Date.parse('2026-12-17T11:22:00+10:00');
  const fallback=file.startsWith('beta/')?[['Gone Fishing',19,25]]:[];
  const rows=scope.januaryDateNoticeRows(now,[],'all','upcoming');
  assert.deepEqual(Array.from(rows,x=>[x.title,x.startDay,x.endDay]),[
   ...fallback,['Max Battle Day',23,23],['Super Mega Raid Day',30,30]]);
  assert.equal(scope.januaryDateNoticeRows(now,[],'all','active').length,0);
  assert.equal(scope.januaryDateNoticeRows(now,['gone'],'raids','upcoming').length,0);
  assert.equal(scope.januaryDateNoticeRows(now,['gone'],'all','upcoming').length,fallback.length);
  assert.equal(scope.januaryDateNoticeRows(Date.parse('2027-01-26T00:00:00+10:00'),['gone'],'all','upcoming').length,0);
  assert.equal(scope.januaryDateNoticeRows(Date.parse('2027-01-19T00:00:00+10:00'),['gone'],'all','upcoming').length,0);
  assert.equal(scope.januaryDateNoticeRows(Date.parse('2027-01-19T00:00:00+10:00'),['gone'],'all','all').length,fallback.length);
  const precise={title:'Super Mega Raid Day',start:Date.parse('2027-01-09T14:00:00+10:00'),end:Date.parse('2027-01-09T17:00:00+10:00')};
  assert.deepEqual(Array.from(scope.januaryDateNoticeRows(now,['mega'],'raids','all',[precise]),x=>x.startDay),[30]);
  assert.equal(scope.januaryDateNoticeRows(now,['mega'],'raids','all',[{...precise,start:Date.parse('2027-01-09T00:00:00+10:00')}]).length,1);
  const rendered=scope.renderJanuaryDateNotices(rows);
  assert.match(rendered,/Dates only/);
  if(fallback.length)assert.match(rendered,/Gone Fishing<\/b> · 19–25 January/);
  else assert.doesNotMatch(rendered,/Gone Fishing/);
  assert.doesNotMatch(rendered,/calendar|plan|happening now/i);
  assert.match(src,/const dateNotices=januaryDateNoticeRows\(now,terms,group,window,items\);/);
  assert.equal((src.match(/renderJanuaryDateNotices\(dateNotices\)/g)||[]).length,1);
 });
}
