// Signed-in video scanner. Screenshots retain their original detector.
// The three appraisal rails move together when the catch text takes more lines.
const BulkVideoAppraisalScanner={
 scan(canvas){
  const w=canvas.width,h=canvas.height;
  const x0=Math.round(w*.118),x1=Math.round(w*.465),span=x1-x0;
  const diagnostic={width:w,height:h,rails:[]};
  const fail=reason=>({atk:'',def:'',hp:'',diagnostic,reason});
  if(w/h<.40||w/h>.52||span<60)return fail('Unsupported aspect ratio');
  const standard=[.776,.818,.86], alternate=[-.025,-.050];
  const offset=Math.round(h*.009), tolerance=.006;
  const top=Math.round(h*(standard[0]+alternate[1]-tolerance))-offset;
  const bottom=Math.round(h*(standard.at(-1)+tolerance))+offset;
  const p=canvas.getContext('2d').getImageData(x0,top,span,bottom-top+1).data;
  const rowCache=new Map();
  function rowAt(y){
   if(rowCache.has(y))return rowCache.get(y);
   let valid=0,warm=0,last=-1;
   for(let x=0;x<span;x++){
    const i=((y-top)*span+x)*4,r=p[i],g=p[i+1],b=p[i+2],a=i-offset*span*4,z=i+offset*span*4;
    const bg=(p[a]+p[a+1]+p[a+2]+p[z]+p[z+1]+p[z+2])/6;
    const fill=r-g>22&&r-b>25,grey=Math.max(r,g,b)-Math.min(r,g,b)<26&&bg-(r+g+b)/3>8;
    if(fill){warm++;last=x}if(fill||grey)valid++;
   }
   const row={y,coverage:valid/span,ratio:last<0?0:(last+1)/span,continuity:last<0?1:warm/(last+1)};
   rowCache.set(y,row);return row;
  }
  const certain=row=>row.coverage>=.80&&row.continuity>=.78;
  function layout(shift){
   return standard.map(pos=>{
    const center=pos+shift;
    let best=null,streak=0,tallest=0;
    for(let y=Math.round(h*(center-tolerance));y<=Math.round(h*(center+tolerance));y++){
     const row=rowAt(y);
     const score=row.coverage-.2*(1-row.continuity)-Math.abs(y-h*center)/h;
     if(!best||score>best.score)best={...row,score};
     streak=certain(row)?streak+1:0;tallest=Math.max(tallest,streak);
    }
    return {best,tallest};
   });
  }
  function result(rows){
   diagnostic.rails=rows.map(({best})=>best);
   const [atk,def,hp]=diagnostic.rails.map(row=>Math.round(row.ratio*15));
   if(atk===0&&def===0&&hp===0)return fail('All-zero requires review');
   return {atk,def,hp,diagnostic,reason:''};
  }
  const original=layout(0);
  if(original.every(({best})=>certain(best)))return result(original);
  diagnostic.rails=original.map(({best})=>best);
  // An alternate needs three matching bars of measurable thickness. Do not
  // search the entire frame or mix bars from different panel positions.
  const found=alternate.map(layout).filter(rows=>rows.every(({best,tallest})=>
   certain(best)&&tallest>=Math.max(2,Math.round(h*.002))));
  if(found.length===1)return result(found[0]);
  return fail(found.length>1?'Ambiguous rail layout':'Unconfirmed rails');
 },
 async fromBlob(blob){
  const image=await createImageBitmap(blob);
  try{
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
   const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
   return this.scan(c);
  }finally{image.close()}
 }
};
