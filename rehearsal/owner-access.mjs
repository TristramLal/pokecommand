// Use only the runtime-authenticated context on a direct Worker invocation.
// Never use request-supplied identity, bearer headers, or a local fixture fallback.
export function ownerAccess({access,privateAudience,ownerEmail}){
 const expected=typeof ownerEmail==='string'?ownerEmail.toLowerCase():'';
 if(!/^[a-f0-9]{64}$/.test(privateAudience??'')||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(expected))return async()=>false;
 return async ()=>{
  if(access?.aud!==privateAudience||typeof access.getIdentity!=='function')return false;
  try{
   const identity=await access.getIdentity();
   return typeof identity?.email==='string'&&identity.email.toLowerCase()===expected&&
    typeof identity.user_uuid==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(identity.user_uuid);
  }catch{return false}
 };
}
