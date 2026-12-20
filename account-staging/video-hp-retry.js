// Recover only an unread HP line, never replace existing or conflicting numbers.
function bulkHasNumericHPReading(raw){
 return /\b(?:\d{1,4}\s*\/\s*\d{1,4}\s*HP|HP\s*[:.]?\s*\d{1,4}\s*\/\s*\d{1,4})\b/i.test(String(raw||''));
}
function bulkParseVideoHPCrop(result){
 if(!Number.isFinite(result?.confidence)||result.confidence<70)return null;
 const line=String(result.text||'').trim();
 if(!/^\d{1,4}\s*\/\s*\d{1,4}\s*HP$/i.test(line))return null;
 const parsed=bulkParseHP(line);
 return parsed.maxHP?parsed:null;
}
async function bulkReadMissingVideoHP(canvas){
 const w=canvas.width,h=canvas.height;
 if(w/h<.40||w/h>.52)return null;
 const samples=[];
 // Differently scaled crops of the small numeric line below the bar.
 for(const [x,y,width,height,scale] of [[.34,.460,.32,.023,3],[.31,.457,.38,.028,3.5],[.32,.457,.36,.027,2.05]]){
  const crop=document.createElement('canvas');
  try{
   const sw=Math.round(w*width),sh=Math.round(h*height),pad=10;
   crop.width=Math.round(sw*scale)+2*pad;crop.height=Math.round(sh*scale)+2*pad;
   const ctx=crop.getContext('2d');
   if(!ctx)return null;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,crop.width,crop.height);
   ctx.drawImage(canvas,Math.round(w*x),Math.round(h*y),sw,sh,pad,pad,crop.width-2*pad,crop.height-2*pad);
   const {data}=await bulkRecognize(crop,'0123456789/HP ','7');
   const hp=bulkParseVideoHPCrop(data);
   if(hp)samples.push(hp);
  }finally{crop.width=0;crop.height=0;}
 }
 const [first]=samples;
 return samples.length>=2&&samples.every(hp=>hp.currentHP===first.currentHP&&hp.maxHP===first.maxHP)?first:null;
}
