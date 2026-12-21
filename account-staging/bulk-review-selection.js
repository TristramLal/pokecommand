// Keep import readiness in step with the editable scanner review, not the original OCR.
const accountBulkSelectionRefresh=new WeakMap();
function bulkMountAccountSelection(root){
 const summary=root.querySelector('#bulkReviewReady');
 const boxes=()=>root.querySelectorAll('[data-bulk-include]');
 if(!summary||!boxes().length)return;
 const ready=new Map(Array.from(boxes(),box=>{
  const i=Number(box.dataset.bulkInclude);
  return [i,!bulkReadReviewRow(root,i).error];
 }));
 function render(){
  if(!root.contains(summary))return;
  let valid=0,selected=0,selectedValid=0;
  for(const box of boxes()){
   const good=ready.get(Number(box.dataset.bulkInclude))===true;
   if(good)valid++;
   if(!box.checked)continue;
   selected++;
   if(good)selectedValid++;
  }
  const incomplete=selected-selectedValid;
  const message=selected
    ?selected+' selected · '+(incomplete
       ?incomplete+(incomplete===1?' needs a correction':' need corrections')
       :'ready to import')
    :'0 selected · '+valid+' ready to select';
  if(summary.textContent!==message)summary.textContent=message;
 }
 function update(event){
  const field=event.target?.closest?.('[data-bulk-row],[data-bulk-include]');
  if(!field||!root.contains(field))return;
  const i=Number(field.dataset.bulkRow??field.dataset.bulkInclude);
  if(ready.has(i))ready.set(i,!bulkReadReviewRow(root,i).error);
  render();
 }
 // The same results container is reused across scans. Replace earlier listeners.
 accountBulkSelectionRefresh.get(root)?.remove();
 root.addEventListener('input',update);
 root.addEventListener('change',update);
 accountBulkSelectionRefresh.set(root,{
  updateAll(){
   for(const i of ready.keys())ready.set(i,!bulkReadReviewRow(root,i).error);
   render();
  },
  remove(){root.removeEventListener('input',update);root.removeEventListener('change',update);}
 });
 render();
}
