// Classify only supported raster headers; keep the original MIME and bytes in the snapshot.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.StagePhotoFormat=api;
})(globalThis,function(){
 const aliases=new Map([
  ['image/jpeg','image/jpeg'],['image/jpg','image/jpeg'],['image/pjpeg','image/jpeg'],
  ['image/png','image/png'],['image/x-png','image/png'],['image/webp','image/webp'],
  ['image/avif','image/avif'],['image/heic','image/heic'],['image/heif','image/heic']
 ]);
 const headerBytes=144;
 const equal=(bytes,offset,signature)=>signature.every((value,i)=>bytes[offset+i]===value);
 const four=(bytes,i)=>String.fromCharCode(...bytes.subarray(i,i+4));
 function identify(bytes){
  if(equal(bytes,0,[137,80,78,71,13,10,26,10]))return 'image/png';
  if(equal(bytes,0,[255,216,255]))return 'image/jpeg';
  if(four(bytes,0)==='RIFF'&&four(bytes,8)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(four(bytes,12)))return 'image/webp';
  if(bytes.length<16||four(bytes,4)!=='ftyp')return null;
  const end=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
  if(end<16||end>bytes.length||end%4)return null;
  const brands=[four(bytes,8)];
  for(let i=16;i<end;i+=4)brands.push(four(bytes,i));
  if(brands.some(brand=>['avif','avis'].includes(brand)))return 'image/avif';
  if(brands.some(brand=>['heic','heix','hevc','hevx','heim','heis','hevm','hevs'].includes(brand)))return 'image/heic';
  return null;
 }
 function inspect(type,bytes){
  if(typeof type!=='string'||(type!==''&&!aliases.has(type)))return null;
  const detected=identify(bytes);
  return detected&&(type===''||aliases.get(type)===detected)?detected:null;
 }
 function encoded(type,data){
  if(typeof data!=='string')return null;
  try{return inspect(type,Uint8Array.from(atob(data.slice(0,headerBytes*4/3)),c=>c.charCodeAt(0)))}
  catch{return null}
 }
 return {headerBytes,inspect,encoded};
});
