// Compare full OCR canvas bytes, not the low-resolution motion probe or IVs.
// The single retained bitmap is local to the active scan and never exported.
function bulkExactVideoFrame(a,b){
 if(!a||!b||a.width!==b.width||a.height!==b.height||
    !a.data?.length||a.data.length!==b.data?.length||
    a.data.length!==a.width*a.height*4)return false;
 const left=new Uint32Array(a.data.buffer,a.data.byteOffset,a.data.length/4);
 const right=new Uint32Array(b.data.buffer,b.data.byteOffset,b.data.length/4);
 for(let i=0;i<left.length;i++)if(left[i]!==right[i])return false;
 return true;
}
function bulkReadExactVideoFrame(canvas,ctx){
 try{return ctx.getImageData(0,0,canvas.width,canvas.height)}
 catch{return null} // Readback problems must not block ordinary recognition.
}
function bulkReuseExactVideoFrame(cache,current,lastRow,t){
 if(!cache||cache.row!==lastRow||!Number.isFinite(lastRow?.lastSeen)||
    t<lastRow.lastSeen||t-lastRow.lastSeen>=4||!bulkExactVideoFrame(cache.frame,current))return false;
 lastRow.lastSeen=t;
 return true;
}
