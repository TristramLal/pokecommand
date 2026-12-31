// Use the existing flags field so the collection, filters and Pokédex agree.
function accountHasShiny(flags){
 return String(flags??'').split(/[,;|]/).some(v=>/^shiny$/i.test(v.trim()));
}
function accountSetShiny(flags,on){
 const raw=String(flags??'');
 if(accountHasShiny(raw)===on)return raw;
 return on?[raw.trim(),'Shiny'].filter(Boolean).join(', '):
  raw.split(/[,;|]/).map(v=>v.trim()).filter(v=>v&&!/^shiny$/i.test(v)).join(', ');
}
function accountShinyButton(){
 return '<div class="account-shiny-row"><button type="button" class="secondary" data-account-shiny aria-pressed="false"><span aria-hidden="true">✦</span> Shiny</button></div>';
}
function accountBindShinyForm(form){
 accountBindShinyToggle(form.querySelector('[data-account-shiny]'),form.elements.namedItem('flags'));
}
function accountBindShinyToggle(button,field){
 if(!button||!field)return;
 const paint=()=>button.setAttribute('aria-pressed',String(accountHasShiny(field.value)));
 field.addEventListener('input',paint);
 button.addEventListener('click',()=>{
  field.value=accountSetShiny(field.value,!accountHasShiny(field.value));
  paint();
 });
 paint();
}
function accountBindShinyDetail(dialog,pokemon,editing){
 const button=dialog.querySelector('[data-account-shiny]'),field=dialog.querySelector('[data-edit="flags"]');
 const paint=()=>button.setAttribute('aria-pressed',String(accountHasShiny(editing()?field.value:pokemon.flags)));
 field.addEventListener('input',paint);
 button.addEventListener('click',()=>{
  if(editing()){
   field.value=accountSetShiny(field.value,!accountHasShiny(field.value));
   paint();
   return;
  }
  if(!collectionCanWrite())return;
  const previous=pokemon.flags,next=accountSetShiny(previous,!accountHasShiny(previous));
  pokemon.flags=next;
  if(!save(true)){
   if(previous===undefined)delete pokemon.flags;
   else pokemon.flags=previous;
   paint();
   return;
  }
  field.value=next;
  dialog.querySelector('[data-value="flags"]').textContent=next||'—';
  dialog.querySelector('#detailNotice').textContent=(accountHasShiny(next)?'Marked as Shiny.':'Shiny mark removed.')+' Keep the app open for automatic account save, or use Save to account.';
  paint();
 });
 paint();
 return paint;
}
