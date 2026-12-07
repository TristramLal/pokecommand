const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schedule=require('../raid-schedule.js');
const now=Date.parse('2026-12-07T02:20:00Z');
const day=86400000;
const event=(title,boss,overrides={})=>({
 title,category:'Raid Battles',article_url:'https://leekduck.com/events/synthetic-test/',
 start_time:'2026-12-07T06:00:00',end_time:'2026-12-07T22:00:00',is_local_time:true,
 details:{raids:[{name:boss}]},...overrides
});
const reg=event('Regidrago in 5-star Raid Battles','Regidrago');
const shadow=event('Shadow Dialga in Shadow Raids','Dialga');
const mega=event('Mega Slowbro in Mega Raids','Mega Slowbro',{start_time:'2026-12-08T06:00:00',end_time:'2026-12-09T22:00:00'});
const max=event('Dynamax Deino during Max Monday','',{category:'Max Mondays',details:{}});
const raw={'Raid Battles':[reg,reg,shadow,mega,
 event('Expired in 3-star Raid Battles','Expired',{start_time:'2026-12-06T06:00:00',end_time:'2026-12-06T22:00:00'}),
 event('Unsafe in 3-star Raid Battles','Unsafe',{article_url:'https://leekduck.com.evil.invalid/events/x'}),
 event('Unmatched in 5-star Raid Battles','Other'),
 event('Regional in 5-star Raid Battles in Japan','Regional'),
 event('Broken date in 3-star Raid Battles','Broken date',{start_time:'2026-11-31T06:00:00'})
 ],'Max Mondays':[max], 'Raid Hour':[event('Unannounced Raid Hour',null)]};
const rows=schedule.normalize(raw);
const snapshot={checked:now,rows};
assert.deepEqual(schedule.visible(snapshot,now).map(r=>r.name),['Dynamax Deino','Regidrago','Shadow Dialga','Mega Slowbro']);
assert.deepEqual(schedule.visible(snapshot,now,'Shadow').map(r=>r.name),['Shadow Dialga']);
assert.equal(schedule.visible(snapshot,now,'Max')[0].name,'Dynamax Deino');
assert.equal(schedule.visible(snapshot,now,'Standard')[0].tier,'5');
assert.equal(schedule.visible(snapshot,now+day).length,0);
assert.equal(schedule.visible(snapshot,Date.parse('2026-12-07T12:00:00Z'),'Standard').length,0);
assert.equal(schedule.time('2026-12-07T06:00:00',true),Date.UTC(2026,11,6,20));
assert.equal(schedule.time('2026-12-07T06:00:00',false),NaN);
assert.equal(schedule.time('2026-12-07T06:00:00Z',false),Date.UTC(2026,11,7,6));
assert.equal(schedule.time('2026-11-31T06:00:00',true),NaN);
assert.throws(()=>schedule.normalize({junk:[]}));
assert.deepEqual(schedule.normalize({'Raid Battles':[]}),[]);
assert.deepEqual(schedule.weak('Regidrago'),['Ice','Dragon','Fairy']);
assert.deepEqual(schedule.weak('Regidrago (different form)'),[]);
assert.deepEqual(schedule.weak('constructor'),[]);
const root=path.join(__dirname,'..');
for(const file of ['index.html','beta/index.html']){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const src=html.match(/src="([^"]+raid-schedule\.js\?v=[^"]+)"/)?.[1];
 assert.ok(src);
 assert.equal(path.resolve(root,path.dirname(file),src.split('?')[0]),path.join(root,'raid-schedule.js'));
 if(file==='index.html')assert.ok(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes("'"+src+"'"));
}
console.log('Raid schedule filtering, timezone, source validation, freshness, fallback and cache integration passed');
