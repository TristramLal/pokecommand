'use strict';
const by=id=>document.getElementById(id);
const alone=window.navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
by('mode').textContent=alone?'Opened from Home Screen.':'Opened in the browser. Add “Poké Test” to Home Screen, then open that icon.';
const testDB='pokecommand-iphone-rehearsal-sample-v1';
const request=indexedDB.open(testDB,1);
const original='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAIAAAUAAYaFO2kAAAAASUVORK5CYII=';
let db,url;
request.onupgradeneeded=()=>request.result.createObjectStore('sample');
request.onerror=()=>{by('local').textContent='Sample storage could not be opened.'};
function show(){
 const get=db.transaction('sample').objectStore('sample').get('fixture');
 get.onerror=()=>{by('local').textContent='The local sample could not be read.'};
 get.onsuccess=()=>{
  const row=get.result;
  if(!row){by('local').textContent='No local sample yet.';return}
  by('local').textContent=row.name+' is saved on this device.';
  if(url)URL.revokeObjectURL(url);
  url=URL.createObjectURL(row.photo);
  by('original').src=url;by('original').hidden=false;
 };
}
request.onsuccess=()=>{db=request.result;by('seed').disabled=false;show()};
by('seed').onclick=()=>{
 const tx=db.transaction('sample','readwrite');
 tx.oncomplete=show;
 tx.onerror=()=>{by('local').textContent='The local sample could not be saved.'};
 tx.objectStore('sample').put({name:'Home Test Eevee',photo:new Blob([Uint8Array.from(atob(original),c=>c.charCodeAt(0))],{type:'image/png'})},'fixture');
};
if('serviceWorker'in navigator){
 const expected=new URL('./sw.js',location.href).href;
 const showOffline=()=>{
  if(navigator.serviceWorker.controller?.scriptURL===expected)by('offline').textContent='Offline test ready.';
 };
 navigator.serviceWorker.addEventListener('controllerchange',showOffline);
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(showOffline)
  .catch(()=>{by('offline').textContent='The offline test could not be prepared.'});
}else by('offline').textContent='This browser does not offer the offline test.';
