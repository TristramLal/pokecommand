/* PokéCommand appraisal scanner v2: deterministic, local pixel processing.
   Only report IVs if three matching rails and their full lengths are verified. */
const AppraisalScanner={
 scan(canvas){
  const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d',{willReadFrequently:true});
  const p=ctx.getImageData(0,0,w,h).data;
  // Calibrated against 512x1112 iPhone video and full-size portrait screenshots.
  // Relative channel differences survive the recording's dimmed colour palette.
  const x0=Math.round(w*.118),x1=Math.round(w*.465),span=x1-x0;
  const diagnostic={width:w,height:h,rails:[]};
  const fail=reason=>({atk:'',def:'',hp:'',diagnostic,reason});
  if(w/h<.40||w/h>.52||span<60)return fail('Unsupported appraisal aspect ratio');
  const values=[];
  for(const position of [.776,.818,.86]){
   const y=Math.round(h*position),half=Math.max(1,Math.round(h*.0018));
   let valid=0,total=0,last=-1,warmColumns=0;
   for(let x=x0;x<x1;x++){
    let warm=0;
    for(let yy=y-half;yy<=y+half;yy++){
     const i=(yy*w+x)*4,r=p[i],g=p[i+1],b=p[i+2];
     const filled=r-g>25&&r-b>30;
     const above=(Math.max(0,yy-Math.round(h*.009))*w+x)*4;
     const below=(Math.min(h-1,yy+Math.round(h*.009))*w+x)*4;
     const background=(p[above]+p[above+1]+p[above+2]+p[below]+p[below+1]+p[below+2])/6;
     const grey=Math.max(r,g,b)-Math.min(r,g,b)<26&&r>45&&r<245&&background-(r+g+b)/3>7;
     if(filled)warm++;
     if(filled||grey)valid++;
     total++;
    }
    if(warm/(2*half+1)>.6){last=x;warmColumns++}
   }
   const coverage=valid/total,ratio=last<0?0:(last-x0+1)/span;
   diagnostic.rails.push({y,coverage,ratio});
   if(coverage<.78)diagnostic.lowCoverage=true;
   if(last>=0&&warmColumns/(last-x0+1)<.78)return fail('Discontinuous fill');
   values.push(Math.max(0,Math.min(15,Math.round(ratio*15))));
  }
  // All-empty frames can be an animation before the bars fill; leave for review.
  if(diagnostic.lowCoverage)return fail('Appraisal rail coverage too low');
  if(values.every(v=>v===0))return fail('All-zero or transitional appraisal');
  return {atk:values[0],def:values[1],hp:values[2],diagnostic,reason:''};
 },
 async fromBlob(blob){
  const image=await createImageBitmap(blob);
  try{const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);return this.scan(c)}
  finally{image.close()}
 }
};

// Video-specific rail scanner promoted from Beta 94.
const BulkVideoAppraisalScanner={scan(canvas){
 const w=canvas.width,h=canvas.height,p=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const x0=Math.round(w*.118),x1=Math.round(w*.465),span=x1-x0,diagnostic={width:w,height:h,rails:[]};
 const fail=reason=>({atk:'',def:'',hp:'',diagnostic,reason});
 if(w/h<.40||w/h>.52||span<60)return fail('Unsupported aspect ratio');
 const values=[];
 for(const pos of [.776,.818,.86]){
 let best=null;
 for(let y=Math.round(h*(pos-.006));y<=Math.round(h*(pos+.006));y++){
 let valid=0,warm=0,last=-1;const offset=Math.round(h*.009);
 for(let x=x0;x<x1;x++){
 const i=(y*w+x)*4,r=p[i],g=p[i+1],b=p[i+2],a=((y-offset)*w+x)*4,z=((y+offset)*w+x)*4;
 const bg=(p[a]+p[a+1]+p[a+2]+p[z]+p[z+1]+p[z+2])/6;
 const fill=r-g>22&&r-b>25,grey=Math.max(r,g,b)-Math.min(r,g,b)<26&&bg-(r+g+b)/3>8;
 if(fill){warm++;last=x}if(fill||grey)valid++;
 }
 const coverage=valid/span,ratio=last<0?0:(last-x0+1)/span,continuity=last<0?1:warm/(last-x0+1);
 const score=coverage-.2*(1-continuity)-Math.abs(y-h*pos)/h;
 if(!best||score>best.score)best={y,coverage,ratio,continuity,score};
 }
 diagnostic.rails.push(best);values.push(Math.round(best.ratio*15));
 }
 if(diagnostic.rails.some(r=>r.coverage<.80||r.continuity<.78))return fail('Unconfirmed rails');
 if(values.every(v=>v===0))return fail('All-zero requires review');
 return {atk:values[0],def:values[1],hp:values[2],diagnostic,reason:''};
},async fromBlob(blob){const image=await createImageBitmap(blob);try{const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);return this.scan(c)}finally{image.close()}}};
