/* Fake sign-in return contract only; never include in a production bundle. */
import {appSession} from './state.mjs';
const key='pokecommand:data:v1', stateKey='pokecommand-fixture:state';
const ownOrigin='http://127.0.0.1:8692';
if(location.origin!==ownOrigin)throw Error('Fixture must stay on loopback.');
const q=id=>document.getElementById('fixture-'+id);
const session=appSession({loadLocal:()=>JSON.parse(localStorage.getItem(key)||'null'),accountVerify:async code=>
 code==='invited'?{invited:true,label:'Fixture trainer',collection:{pokemon:[]}}:null});
function paint(){
 const view=session.view();
 q('status').textContent=view.account?'Signed in for Friends. This device’s collection stays open.':'Using this device’s collection.';
 q('connect').hidden=Boolean(view.account);
 q('disconnect').hidden=!view.account;
 q('friends').hidden=!view.friendsAvailable;
 if(!view.friendsAvailable)q('friends-content').hidden=true;
}
q('connect').onclick=()=>{
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 sessionStorage.setItem(stateKey,nonce);
 location.assign('http://127.0.0.1:8693/sign-in?fixture_state='+nonce);
};
q('disconnect').onclick=()=>{session.signOut();paint();};
q('friends').onclick=()=>{q('friends-content').hidden=!q('friends-content').hidden;};
const returned=new URLSearchParams(location.hash.slice(1)),saved=sessionStorage.getItem(stateKey);
if(returned.has('fixture_result')){
 sessionStorage.removeItem(stateKey);
 history.replaceState(null,'',location.pathname+location.search);
 if(saved&&returned.get('fixture_state')===saved)await session.returnFromSignIn(returned.get('fixture_result'));
}
paint();
