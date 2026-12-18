'use strict';
const sampleKey='pc-private-signin-rehearsal:sample-only:v1';
const state=document.querySelector('#sample-state'),save=document.querySelector('#save');
function show(){
 try{
  const there=localStorage.getItem(sampleKey)==='eevee';
  state.textContent=there?'Eevee · saved sample':'No sample saved yet';
  save.hidden=there;
 }catch{state.textContent='This browser did not allow local sample storage.';save.disabled=true;}
}
save.addEventListener('click',()=>{
 try{localStorage.setItem(sampleKey,'eevee');show();}
 catch{state.textContent='This browser did not allow local sample storage.';save.disabled=true;}
});
show();
