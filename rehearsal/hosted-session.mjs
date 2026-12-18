// Fictional-only cookie adapter. Bind a fresh, private store in a future preview;
// never attach the production account store. It supports one active rehearsal session.
const name='__Host-pc-rehearsal';
const attrs='; Secure; HttpOnly; SameSite=Lax; Path=/';
const maxAge=15*60*1000;
export const samples=Object.freeze({
 a:'11111111-1111-4111-8111-111111111111',
 b:'22222222-2222-4222-8222-222222222222'
});
function tokenFrom(request){
 const tokens=(request.headers.get('cookie')??'').split(';').map(s=>s.trim())
  .filter(s=>s.startsWith(name+'=')).map(s=>s.slice(name.length+1));
 return tokens.length===1&&/^[A-Za-z0-9_-]{43}$/.test(tokens[0])?tokens[0]:null;
}
async function digest(token){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),
  n=>n.toString(16).padStart(2,'0')).join('');
}
function randomToken(){
 return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function rehearsalSessions({storage,deadline,clock=Date.now}){
 const key='sample-session';
 const remaining=()=>Number.isSafeInteger(deadline)?Math.min(maxAge,deadline-clock()):-1;
 return {
  async open(choice){
   if(!Object.hasOwn(samples,choice)||remaining()<1000)throw new Error('Sample sign-in is unavailable');
   const token=randomToken(), hash=await digest(token);
   if(remaining()<1000)throw new Error('Sample sign-in is unavailable');
   const expiresAt=Math.min(deadline,clock()+maxAge);
   const row={hash,subject:samples[choice],allowed:true,generation:crypto.randomUUID(),expiresAt};
   await storage.transaction(async store=>{
    if(expiresAt<=clock())throw new Error('Sample sign-in is unavailable');
    await store.put(key,row);
    await store.setAlarm(expiresAt);
   });
   return name+'='+token+attrs+'; Max-Age='+Math.max(0,Math.floor((expiresAt-clock())/1000));
  },
  async read(request){
   const token=tokenFrom(request);
   if(!token||remaining()<=0)return null;
   const hash=await digest(token),row=await storage.get(key);
   if(!row||row.hash!==hash||row.expiresAt<=clock()||remaining()<=0||
      !Object.values(samples).includes(row.subject))return null;
   return {subject:row.subject,allowed:true,generation:row.generation,expiresAt:row.expiresAt};
  },
  async close(request){
   const token=tokenFrom(request);
   if(token){
    const hash=await digest(token);
    await storage.transaction(async store=>{
     if((await store.get(key))?.hash===hash){
      await store.delete(key);
      await store.deleteAlarm();
     }
    });
   }
   return name+'='+attrs+'; Max-Age=0';
  },
  async alarm(){
   await storage.transaction(async store=>{
    const row=await store.get(key);
    if(!row||row.expiresAt<=clock()||remaining()<=0){
     await store.delete(key);
     await store.deleteAlarm();
    }else await store.setAlarm(row.expiresAt);
   });
  }
 };
}
