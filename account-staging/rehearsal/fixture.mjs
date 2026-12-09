// Synthetic 48-photo payload only; no device files or user inputs.
import {Buffer} from 'node:buffer';
import {CHUNK,manifestPhoto,MAX_BATCH} from './core.mjs';
import photos from './photo-fixtures.cjs';
const uniqueName=i=>'full-size-sample-'+(i+1);
export function fixedSpec() {
  const image=Buffer.from(photos[3].data,'base64'), imageCount=48, size=MAX_BATCH/imageCount;
  const specs=[];
  for(let i=0;i<imageCount;i++){
    const bytes=Buffer.alloc(size,i+1);image.copy(bytes);
    bytes.writeUInt32BE(size-image.length,image.length);bytes.write('free',image.length+4,'ascii');
    specs.push(manifestPhoto(uniqueName(i),'image/heif',bytes));
  }
  return {specs,addition:{pokemon:specs.map(({key})=>({id:key,name:'Eevee'})),
    hunts:[{id:'bulk-test-hunt',completed:true}],
    teams:[{id:'bulk-test-team',boss:'Mewtwo',kind:'Standard',lineupName:'Full-size sample',memberIds:specs.slice(0,6).map(x=>x.key)}]}};
}
export function fixtureChunk(index,seq){
  const image=Buffer.from(photos[3].data,'base64'),size=MAX_BATCH/48;
  const bytes=Buffer.alloc(CHUNK,index+1);
  if(seq===0){ image.copy(bytes);bytes.writeUInt32BE(size-image.length,image.length);bytes.write('free',image.length+4,'ascii'); }
  return bytes;
}
