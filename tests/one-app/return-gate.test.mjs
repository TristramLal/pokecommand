import {test} from 'node:test';
import assert from 'node:assert/strict';
import {returnGate} from './return-gate.mjs';
const storage=(entries=[])=>{
 const map=new Map(entries);
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),dump:()=>[...map.entries()]};
};
let seq=0;
const setup=(installed,sample)=>({isInstalled:()=>installed,session:storage(),device:storage([['collection',sample]]),random:()=>String(++seq)});
test('return to the same URL in ordinary browser does not sign in the wrong container',()=>{
 const phone=setup(true,'Installed Eevee'), browser=setup(false,'Browser Pikachu');
 const a=returnGate(phone), b=returnGate(browser), state=a.begin();
 assert.equal(b.accept('invited',state),'ignored');
 assert.equal(a.accept('invited',state),'invited');
 assert.equal(a.accept('invited',state),'ignored');
 assert.equal(phone.device.getItem('collection'),'Installed Eevee');
 assert.deepEqual(browser.device.dump(),[['collection','Browser Pikachu']]);
});
test('mode change or different container fails closed even with a copied fixture session',()=>{
 const phone=setup(true,'Installed Eevee'), browser=setup(false,'Browser Pikachu');
 const a=returnGate(phone), state=a.begin();
 const copy=storage(phone.session.dump());
 assert.equal(returnGate({...phone,isInstalled:()=>false}).accept('invited',state),'ignored');
 assert.equal(returnGate({...browser,session:copy,isInstalled:()=>true}).accept('invited',state),'ignored');
 assert.equal(a.accept('cancelled',state),'cancelled');
 assert.equal(a.accept('cancelled',state),'ignored');
});
test('cleared storage cannot be recovered by a late callback',()=>{
 const phone=setup(true,'Installed Eevee');
 const gate=returnGate(phone), state=gate.begin();
 phone.device.removeItem('pc:return-proof:device');
 assert.equal(gate.accept('invited',state),'ignored');
 assert.equal(phone.device.getItem('collection'),'Installed Eevee');
});
