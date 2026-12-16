// Browser reference for fictional hosts only. The existing collection is not a dependency.
// Only the short-lived state/verifier/instance survive a navigation, never an OAuth or Friends token.
const callback='http://127.0.0.1:8695/pokecommand/account-return';
const home='http://127.0.0.1:8695/pokecommand/';
const key='pc-test-pending';
const issuer='http://127.0.0.1:8696';
const gateway='http://127.0.0.1:8697';
const opaque=/^[A-Za-z0-9_-]{43}$/;
export function browserConnection({storage,request,replaceUrl,now=Date.now,setStatus}){
 let session=null, operation=0, flight=null;
 function cancel(){
  operation++;flight?.abort();flight=null;session=null;
  storage.removeItem(key);setStatus('signed-out');
 }
 function start(pending){
  cancel();
  if(![pending.instance,pending.state,pending.verifier].every(x=>typeof x==='string'&&opaque.test(x)))throw Error('Invalid pilot start');
  storage.setItem(key,JSON.stringify({instance:pending.instance,state:pending.state,verifier:pending.verifier,expires:now()+120000}));
 }
 async function finish(location){
  const u=new URL(location);
  if(u.origin+u.pathname!==callback)return false;
  const n=++operation;
  const saved=storage.getItem(key);storage.removeItem(key);
  replaceUrl(home);
  let p;try{p=JSON.parse(saved??'null');}catch{}
  const q=u.searchParams,code=q.get('code');
  if(!p||now()>=p.expires||u.hash||[...q.keys()].some(x=>!['state','iss','code'].includes(x))||
   ['state','iss','code'].some(x=>q.getAll(x).length!==1)||q.get('iss')!==issuer||
   q.get('state')!==p.state||!code||![p.instance,p.state,p.verifier].every(x=>typeof x==='string'&&opaque.test(x))){
   setStatus('signed-out');return false;
  }
  const c=new AbortController();flight=c;setStatus('verifying');
  try{
   const response=await request(gateway+'/v1/redeem',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({instance:p.instance,state:p.state,verifier:p.verifier,code}),
    credentials:'omit',redirect:'error',cache:'no-store',signal:c.signal});
   if(n!==operation)return false;
   if(!response.ok)throw Error('Verification failed');
   const answer=await response.json();
   if(n!==operation)return false;
   if(now()>=p.expires||answer.scope!=='friends:read'||typeof answer.token!=='string'||!opaque.test(answer.token))throw Error('Verification failed');
   session={instance:p.instance,token:answer.token};setStatus('signed-in');return true;
  }catch{
   if(n===operation){session=null;setStatus('retry-explicit');}
   return false;
  }finally{if(flight===c)flight=null;}
 }
 async function signOut(){
  const prior=session;cancel();
  if(!prior)return;
  const signedOutAt=operation;
  try{
   const response=await request(gateway+'/v1/sign-out',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({instance:prior.instance}),credentials:'omit',redirect:'error',cache:'no-store'});
   if(!response.ok)throw Error('Could not close server session');
  }catch{if(session===null&&signedOutAt===operation)setStatus('signed-out-local');}
 }
 async function listFriends(){
  const active=session,n=operation;
  if(!active)return [];
  const result=await request(gateway+'/v1/friends',{headers:{authorization:'Bearer '+active.token,'x-pc-instance':active.instance},
   credentials:'omit',redirect:'error',cache:'no-store'});
  if(n!==operation||!result.ok)return [];
  const body=await result.json();
  return n===operation&&Array.isArray(body.friends)?body.friends:[];
 }
 return {start,finish,signOut,cancel,listFriends,isConnected:()=>session!==null};
}
