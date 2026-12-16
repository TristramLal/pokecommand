'use strict';
(() => {
const content=document.querySelector('#friendContent'),statusLine=document.querySelector('#friendStatus'),refresh=document.querySelector('#friendRefresh');
let epoch=0, busy=false, active=null, signedOut=false, accountScope=null;
const pane=document.getElementById('friendsInline'),view=document.getElementById('view');
const launch=document.getElementById('friendsInlineOpen'),close=document.getElementById('friendsInlineBack');
const isOpen=()=>!pane||!pane.hidden;

const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const announce=(s)=>{statusLine.textContent=s};
function button(title,fn,primary=false){
 const b=node('button',title,primary?'':'secondary');b.type='button';b.addEventListener('click',fn);return b;
}
function card(title){const s=node('section',undefined,'card');s.append(node('h2',title));return s}
function form(label,kind,cta,run,initial=''){
 const f=node('form'),l=node('label',label),inbox=node('input'),id='friends-'+kind;
 l.htmlFor=id;inbox.id=id;inbox.required=true;inbox.maxLength=kind==='name'?64:40;inbox.value=initial;inbox.autocomplete='off';
 if(kind==='code')inbox.spellcheck=false;
 const row=node('div',undefined,'actions'),submit=node('button',cta);submit.type='submit';row.append(submit);f.append(l,inbox,row);
 f.addEventListener('submit',e=>{e.preventDefault();run(inbox.value)});return f;
}
function paint(data){
 content.replaceChildren();
 if(!data.profile){
  const s=card('Create your Friends profile');
  s.append(node('p','Choose a name to show in friend requests. People can only find you if they know your code.'));
  s.append(form('Friends display name','name','Create friend code',name=>act({action:'enable',name},'Friend code created.')));
  content.append(s);return;
 }
 const p=card('Your friend code'),line=node('code',data.profile.code.match(/.{1,5}/g).join('-'));
 const codeTools=node('div',undefined,'actions');
 codeTools.append(line,button('Copy code',async()=>{
  try{await navigator.clipboard.writeText(data.profile.code);announce('Friend code copied.')}
  catch{announce('Select and copy the code shown on screen.')}
 }),button('Reset code',()=>{if(confirm('Reset your friend code? The old code will stop working.'))act({action:'rotate'},'New friend code created.');}));
 p.append(node('p','Share this code only with people you want to connect with.'),codeTools);content.append(p);
 const search=card('Add a friend');
 search.append(form('Their PokéCommand friend code','code','Send request',code=>act({action:'request',code},'Request checked. See Sent requests below.')));
 content.append(search);
 const tools={incoming:[['Accept','accept'],['Decline','decline'],['Block','block']],
  outgoing:[['Cancel request','cancel']],friend:[['Remove','remove'],['Block','block']],
  blocked:[['Unblock','unblock']]};
 const labels={incoming:'Incoming requests',outgoing:'Sent requests',friend:'Your friends',blocked:'Blocked trainers'};
 for(const [kind,name] of Object.entries(labels)){
  const s=card(name),rows=kind==='blocked'?data.blocked:data.rows.filter(r=>r.state===kind);
  if(!rows.length)s.append(node('p','None yet.','muted'));
  else{
   const list=node('ul');
   for(const r of rows){
    const item=node('li'),group=node('div',undefined,'actions');item.append(node('p',r.name,'name'));
    for(const [label,action] of tools[kind]){
     group.append(button(label,()=>{
      if(['remove','block'].includes(action)&&!confirm(label+' this trainer?'))return;
      act({action,id:r.id},'Friends updated.');
     },action==='accept'));
    }
    item.append(group);list.append(item);
   }
   s.append(list);
  }
  content.append(s);
 }
 const settings=card('Friends settings');
 settings.append(form('Friends display name','name','Save name',name=>act({action:'enable',name},'Display name saved.'),data.profile.name),
  button('Turn off Friends',()=>{if(confirm('Turn off Friends? Your code, friends and pending requests will be removed. Turning Friends back on gives you a new code. Your friends aren’t restored, and your blocks stay in place.'))act({action:'disable'},'Friends is turned off.');}));
 content.append(settings);
}
function disableControls(disabled){
 refresh.disabled=disabled;
 for(const field of content.querySelectorAll('button,input'))field.disabled=disabled;
}
async function act(command=null,success=''){
 if(!isOpen()||busy||document.hidden||signedOut||command&&!accountScope)return;
 const mine=epoch;
 const controller=new AbortController();active=controller;busy=true;
 disableControls(true);announce(command?'Updating Friends…':'Checking Friends…');
 try{
  const response=await fetch('/friends/state',{cache:'no-store',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]),
   ...(command?{method:'POST',headers:{'content-type':'application/json','x-poke-friends-account':accountScope},body:JSON.stringify(command)}:{})});
  if(document.hidden||mine!==epoch)return;
  if(response.status===403&&!(response.headers.get('content-type')??'').includes('application/json')){
   content.replaceChildren();announce('Your session ended. Reopen PokéCommand to sign in.');return;
  }
  const freshScope=response.headers.get('x-poke-friends-account');
  if(response.ok&&!freshScope||command&&response.status===409&&!freshScope){clear('Sign-in changed. Refresh Friends before making changes.');return;}
  const result=await response.json();
  if(document.hidden||mine!==epoch)return;
  if(!response.ok){announce(result.error??'Friends could not be updated.');return;}
  accountScope=freshScope;paint(result);announce(success||'Friends is up to date.');if(command)statusLine.scrollIntoView({block:'nearest'});
 }catch{
  if(mine!==epoch||document.hidden)return;
  if(!command)content.replaceChildren();
  announce(command?'Update not confirmed. Refresh Friends before retrying.':'Could not check Friends. Reconnect, then try again.');
 }finally{
  if(mine===epoch){active=null;busy=false;disableControls(false);}
 }
}
function clear(message){
 epoch++;accountScope=null;active?.abort();active=null;busy=false;content.replaceChildren();disableControls(signedOut);announce(message);
}
async function verifySession(){
 if(!isOpen()||document.hidden||signedOut||busy||!content.childElementCount)return;
 const checkedEpoch=epoch;
 try{
  const result=await fetch('/session',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
  const info=result.ok?await result.json():null;
  if(checkedEpoch===epoch&&(!info||info.account!==accountScope))clear('Could not verify your sign-in. Refresh Friends to check.');
 }catch{if(checkedEpoch===epoch)clear('Could not verify your sign-in. Refresh Friends to check.');}
}
setInterval(verifySession,15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clear('Friends is hidden while this tab is inactive.');else if(!signedOut)act();});
addEventListener('pagehide',()=>clear('Open this tab to check Friends.'));
addEventListener('pageshow',e=>{if(e.persisted)act()});
addEventListener('offline',()=>clear('You’re offline. Reconnect to check Friends.'));
refresh.addEventListener('click',()=>act());
if(typeof BroadcastChannel==='function'){
 const channel=new BroadcastChannel('pokecommand-staging-session');
 channel.onmessage=e=>{if(e.data==='signed-out'){signedOut=true;clear('You signed out. Reopen PokéCommand to sign in.');}};
}
function leave(restore){
 if(!pane||pane.hidden)return;
 pane.hidden=true;view.hidden=false;
 clear('Open Friends to check again.');
 if(restore){stageSetPanel(true);launch.focus();}
}
if(pane){
 launch.addEventListener('click',()=>{
  if(signedOut||!document.documentElement.hasAttribute('data-stage-open'))return;
  stageSetPanel(false);pane.hidden=false;view.hidden=true;
  const title=pane.querySelector('h1');title.focus();title.scrollIntoView({block:'start'});
  act();
 });
 close.addEventListener('click',()=>leave(true));
 document.getElementById('nav').addEventListener('click',()=>leave(false),true);
 document.addEventListener('stage-cover',()=>clear('Checking your sign-in…'));
 document.addEventListener('stage-open',()=>{if(isOpen())act();});
}else act();
})();
