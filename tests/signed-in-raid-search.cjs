const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const src=readFileSync('index.html','utf8');
const scope=vm.createContext({renderRaidSchedule:()=>{}});
const a=src.indexOf("let raidScheduleQuery="),b=src.indexOf("function renderRaidSchedule(){",a);
assert.ok(a>=0&&b>a);
vm.runInContext(src.slice(a,b),scope);
test('raid schedule boss search is case, punctuation and accent tolerant',()=>{
 const match=scope.raidScheduleBossMatches;
 assert.equal(match('Galarian Mr. Mime','  MR mime  '),true);
 assert.equal(match('Flabébé','flabebe'),true);
 assert.equal(match('Crowned Sword Zacian','zacian sword'),true);
 assert.equal(match('Crowned Shield Zamazenta','zamazenta sword'),false);
 assert.equal(match('Lugia',''),true);
 assert.match(src,/Find a scheduled boss<input type="search" maxlength="80"/);
 assert.match(src,/\.map\(matchedMembers\)/);
});
