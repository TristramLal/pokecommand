// Keep import readiness in step with the editable scanner review, not the original OCR.
const accountBulkSelectionRefresh=new WeakMap();
function bulkMountAccountSelection(root){
 const summary=root.querySelector('#bulkReviewReady');
 const jump=root.querySelector('#bulkReviewCorrection');
 const boxes=()=>root.querySelectorAll('[data-bulk-include]');
 if(!summary||!jump||!boxes().length)return;
 const notices=new Map();
 const selectedIssues=[];
 const issueFor=i=>bulkReadReviewRow(root,i).error||'';
 const issues=new Map(Array.from(boxes(),box=>{
  const i=Number(box.dataset.bulkInclude);
  return [i,issueFor(i)];
 }));
 function noticeFor(box,i,error){
  let notice=notices.get(i);
  if(!notice&&error){
   const row=box.closest('.bulk-row'),grid=row?.querySelector('.bulk-grid');
   if(!grid)return null;
   notice=document.createElement('p');notice.className='notice bulk-row-correction';
   notice.tabIndex=-1;grid.before(notice);notices.set(i,notice);
  }
  if(notice){
   if(notice.textContent!==error)notice.textContent=error;
   notice.hidden=!error;
  }
  return error?notice:null;
 }
 function render(){
  if(!root.contains(summary))return;
  selectedIssues.length=0;
  let valid=0,selected=0,selectedValid=0;
  for(const box of boxes()){
   const i=Number(box.dataset.bulkInclude),error=issues.get(i),good=error==='';
   const notice=noticeFor(box,i,box.checked?error:'');
   if(notice)selectedIssues.push(notice);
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
  jump.hidden=!selectedIssues.length;
 }
 function showFirstIssue(){
  const target=selectedIssues[0];
  if(!target?.isConnected)return;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
 }
 function update(event){
  const field=event.target?.closest?.('[data-bulk-row],[data-bulk-include]');
  if(!field||!root.contains(field))return;
  const i=Number(field.dataset.bulkRow??field.dataset.bulkInclude);
  if(issues.has(i))issues.set(i,issueFor(i));
  render();
 }
 // The same results container is reused across scans. Replace earlier listeners.
 accountBulkSelectionRefresh.get(root)?.remove();
 root.addEventListener('input',update);
 root.addEventListener('change',update);
 jump.addEventListener('click',showFirstIssue);
 accountBulkSelectionRefresh.set(root,{
  updateAll(){
   for(const i of issues.keys())issues.set(i,issueFor(i));
   render();
  },
  remove(){root.removeEventListener('input',update);root.removeEventListener('change',update);jump.removeEventListener('click',showFirstIssue);}
 });
 render();
}
