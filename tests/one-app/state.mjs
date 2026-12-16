// Synthetic UI contract, not an authentication server. accountVerify must be an injected fixture.
export function appSession({loadLocal,accountVerify}){
 let account=null,round=0;
 const view=()=>({account,collection:loadLocal(),collectionSource:'device',friendsAvailable:account!==null});
 return {
  view,
  async returnFromSignIn(response){
   const turn=++round;
   try{
    const verified=await accountVerify(response);
    if(turn===round)account=verified?.invited===true&&typeof verified.label==='string'?{label:verified.label}:null;
   }catch{if(turn===round)account=null;}
   return view();
  },
  signOut(){round++;account=null;return view();}
 };
}
