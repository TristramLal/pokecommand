'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const RaidSchedule=require('../raid-schedule.js');

const html=fs.readFileSync(path.join(__dirname,'weekend-preview.html'),'utf8');
const srcs=Array.from(html.matchAll(/<script\s+src="([^"]+)"\s*>/g),m=>m[1]);
assert.equal(srcs.length,1,'The preview must not start the app, account client, or service worker');
assert.match(srcs[0],/^\.\.\/raid-schedule\.js\?v=\d+$/);
const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
assert.equal(scripts.length,1);
const doc={body:{dataset:{weekendPreview:'true',region:'kanto'}},hidden:false,activeElement:null};
const elements=new Map();
const getNode=id=>{
 if(elements.has(id))return elements.get(id);
 const children=new Map();
 const el={
  id,dataset:{},attrs:{},open:false,hidden:false,textContent:'',innerHTML:'',
  setAttribute(k,v){this.attrs[k]=v},
  focus(){doc.activeElement=this},
  scrollIntoView(){},
  showModal(){this.open=true},
  close(){this.open=false},
  querySelectorAll(selector){
   if(selector!=='[data-weekend-extra]')return [];
   return [...this.innerHTML.matchAll(/data-weekend-extra="(\d+)"/g)].map(([,index])=>{
    const key='extra-'+index;
    if(!children.has(key))children.set(key,{dataset:{weekendExtra:index}});
    return children.get(key);
   });
  },
  querySelector(selector){
   if(selector==='img'||selector==='.weekend-popup-picture')return null;
   if(!children.has(selector))children.set(selector,{focus(){doc.activeElement=this}});
   return children.get(selector);
  }
 };
 elements.set(id,el);return el;
};
const stepButtons=Array.from({length:5},(_,i)=>{
 const button=getNode('preview-phase-'+i);button.dataset.previewStep=String(i);return button;
});
doc.getElementById=id=>id==='stage-gate'?null:getNode(id);
doc.querySelector=selector=>selector==='meta[name="pokecommand-clone-art"]'?{content:'../weekend-clone.svg?v=1'}:null;
doc.querySelectorAll=selector=>selector==='[data-preview-step]'?stepButtons:[];
const sandbox={document:doc,Date,RaidSchedule,URL,location:{pathname:'/pokecommand/beta/weekend-preview.html'}};
const explicitlyBlocked=[];
for(const name of ['localStorage','sessionStorage','indexedDB','fetch','navigator','XMLHttpRequest']){
 Object.defineProperty(sandbox,name,{get(){explicitlyBlocked.push(name);throw Error('Preview must not use '+name)}});
}
sandbox.window=sandbox;
vm.runInNewContext(scripts[0],sandbox,{filename:'weekend-preview.inline.js',timeout:2000});
const dialog=getNode('weekendEventPopup'),banner=getNode('weekendHighlight');
const phase=i=>{stepButtons[i].onclick();assert.equal(stepButtons[i].attrs['aria-pressed'],'true')};
const reopen=()=>getNode('previewReopen').onclick();
const dismiss=()=>dialog.querySelector('.weekend-popup-dismiss').onclick();
const hide=()=>dialog.querySelector('.weekend-popup-optout').onclick();
assert.equal(dialog.open,true,'The preview must visibly open, not just show a banner');
assert.match(dialog.innerHTML,/Armored Mewtwo.*Psystrike/);
assert.match(dialog.innerHTML,/weekend-clone\.svg/);
assert.equal(doc.body.dataset.weekendVariant,'psychic');
dismiss();
assert.equal(dialog.open,false);
reopen();
assert.equal(dialog.open,true,'Ordinary dismissal must not persist across a visit');
hide();
reopen();
assert.equal(dialog.open,false,'Hide today must persist across simulated reopen');
phase(2);
assert.equal(dialog.open,false,'A second event the same day must remain hidden');
assert.match(banner.innerHTML,/Other Clone raids/);
assert.equal(doc.body.dataset.weekendVariant,'clone','Daily hide does not remove event colours');
sandbox.replayWeekendPopup();
assert.equal(dialog.open,true,'A user can still deliberately open the pop-up');
assert.doesNotMatch(dialog.innerHTML,/weekend-popup-optout/);
dismiss();
phase(0);
assert.equal(dialog.open,false,'Hide today also applies when revisiting the earlier window');
sandbox.replayWeekendPopup();
assert.match(dialog.innerHTML,/data-weekend-extra="0"><span>Armored Mewtwo<\/span>\s*<small>Later<\/small>/);
dialog.querySelectorAll('[data-weekend-extra]')[0].onclick();
assert.equal(dialog.open,false,'The morning preview can jump to its separate afternoon event');
phase(3);
assert.equal(banner.hidden,true);
assert.equal(doc.body.dataset.weekendTheme,undefined);
phase(4);
assert.equal(dialog.open,true,'A new calendar day resets the preference');
assert.match(dialog.innerHTML,/Sunday Community Day sample/);
hide();
reopen();
assert.equal(dialog.open,false,'The new date can also be hidden independently');
getNode('previewRestore').onclick();
assert.equal(dialog.open,true);
dialog.querySelector('.weekend-popup-details').onclick();
assert.equal(dialog.open,false);
assert.equal(getNode('newsEventsHeading').textContent,'News & events');
assert.equal(doc.activeElement,getNode('newsEventsHeading'));
assert.deepEqual(explicitlyBlocked,[],'No browser storage or account data is even accessed');
console.log('Weekend rehearsal: reopen, same-day hide, manual replay, daily reset, and isolated data verified');
