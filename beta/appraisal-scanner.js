const AppraisalScanner={scan(canvas){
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
