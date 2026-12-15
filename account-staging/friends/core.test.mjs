import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newState,applyFriends} from './core.mjs';
function setup(){
 const s=newState();let n=0;
 const send=(actor,action,extra={})=>applyFriends(s,actor,{action,...extra},{random:b=>b.fill(++n),id:()=>String(++n)});
 let a=send('accountA','enable',{name:'Trainer A'}),b=send('accountB','enable',{name:'Trainer B'});
 return {send,a,b};
}
test('only opted-in profiles can request; only recipient accepts; unrelated users cannot see or change it',()=>{
 const {send,a,b}=setup();
 assert.throws(()=>send('accountC','request',{code:b.profile.code}),{status:403});
 const incoming=send('accountA','request',{code:b.profile.code}).rows[0];
 assert.deepEqual(incoming,{id:incoming.id,name:'Trainer B',state:'outgoing'});
 assert.deepEqual(send('accountB','list').rows,[{id:incoming.id,name:'Trainer A',state:'incoming'}]);
 assert.equal(send('accountB','request',{code:a.profile.code}).rows[0].state,'incoming');
 assert.throws(()=>send('accountA','accept',{id:incoming.id}),{status:409});
 send('accountC','enable',{name:'Trainer C'});
 assert.throws(()=>send('accountC','accept',{id:incoming.id}),{status:404});
 assert.equal(send('accountB','accept',{id:incoming.id}).rows[0].state,'friend');
 assert.equal(send('accountA','list').rows[0].state,'friend');
 assert.deepEqual(send('accountC','list').rows,[]);
 assert.deepEqual(send('accountB','remove',{id:incoming.id}).rows,[]);
 assert.deepEqual(send('accountA','list').rows,[]);
});
test('decline, cancel, block, code reset and opt-out do not leave visible links',()=>{
 const {send,a,b}=setup();
 let row=send('accountA','request',{code:b.profile.code}).rows[0];
 send('accountB','decline',{id:row.id});
 row=send('accountA','request',{code:b.profile.code}).rows[0];
 send('accountA','cancel',{id:row.id});
 row=send('accountA','request',{code:b.profile.code}).rows[0];
 send('accountB','block',{id:row.id});
 assert.throws(()=>send('accountA','request',{code:b.profile.code}),{status:404});
 const replacement=send('accountB','rotate').profile.code;
 assert.notEqual(replacement,b.profile.code);
 assert.throws(()=>send('accountA','request',{code:replacement}),{status:404});
 const blocked=send('accountB','list').blocked[0];
 assert.throws(()=>send('accountA','unblock',{id:blocked.id}),{status:404});
 send('accountB','unblock',{id:blocked.id});
 assert.deepEqual(send('accountB','disable'),{profile:null,rows:[],blocked:[]});
 assert.throws(()=>send('accountA','request',{code:replacement}),{status:404});
 assert.throws(()=>send('accountA','request',{code:a.profile.code}),{status:404});
});
test('opting out invalidates the code and keeps previous blocks private and effective after opting back in',()=>{
 const {send,a,b}=setup();
 const r=send('accountA','request',{code:b.profile.code}).rows[0];
 send('accountB','block',{id:r.id});
 assert.deepEqual(send('accountB','disable'),{profile:null,rows:[],blocked:[]});
 assert.deepEqual(send('accountA','list').blocked,[]);
 const enabled=send('accountB','enable',{name:'Trainer B'});
 assert.notEqual(enabled.profile.code,b.profile.code);
 assert.deepEqual(enabled.blocked.map(r=>r.name),['Trainer A']);
 assert.throws(()=>send('accountA','request',{code:enabled.profile.code}),{status:404});
 assert.deepEqual(send('accountA','list').blocked,[]);
});
test('public-facing names reject emails, markup and control characters',()=>{
 const {send}=setup();
 for(const name of ['a@example.com','<svg onload=foo>','A\nB','x'])assert.throws(()=>send('accountB','enable',{name}),{status:400});
 assert.equal(send('accountB','list').profile.name,'Trainer B');
});
