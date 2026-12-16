import {browserConnection} from '/browser-connection.mjs';
const E=id=>document.getElementById('round-'+id);
const app='http://127.0.0.1:8695',idp='http://127.0.0.1:8696';
if(location.origin!==app)throw Error('Loopback only');
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const flow=browserConnection({storage:sessionStorage,request:fetch,replaceUrl:url=>history.replaceState(null,'',url),setStatus:state=>{
 E('status').textContent={verifying:'Checking test sign-in', 'signed-out':'Not connected','signed-in':'Connected to test Friends',
 'retry-explicit':'Could not verify sign-in. Start again when online.','signed-out-local':'Signed out locally'}[state];
 E('friends').hidden=state!=='signed-in';
 E('out').hidden=state!=='signed-in';
 if(state!=='signed-in')E('list').replaceChildren();
}});
async function begin(){
 E('begin').disabled=true;
 try{
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const r=await fetch('/fixture/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challenge}),credentials:'omit'});
  if(!r.ok)throw Error();
  const details=await r.json();flow.start({instance:details.instance,state:details.state,verifier});
  const go=new URL('/authorize',idp);go.searchParams.set('state',details.state);location.assign(go);
 }catch{E('status').textContent='Could not start test sign-in';E('begin').disabled=false;}
}
E('begin').onclick=begin; E('out').onclick=()=>flow.signOut();
E('friends').onclick=async()=>{
 try{const rows=await flow.listFriends();E('list').replaceChildren(...rows.map(r=>{const li=document.createElement('li');li.textContent=r.displayName;return li;}));}catch{E('status').textContent='Friends is unavailable offline.';}
};
// Back/forward cache can keep a whole prior document in memory. Invalidate
// only authenticated UI or an in-flight verification, not a pending browser redirect.
addEventListener('pagehide',()=>{
 if(flow.isConnected()||E('status').textContent==='Checking test sign-in')flow.cancel();
});
addEventListener('pageshow',event=>{
 if(event.persisted){flow.cancel();E('begin').disabled=false;}
});
if(location.pathname==='/pokecommand/account-return')await flow.finish(location.href);
