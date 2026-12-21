import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {ASSETS} from './bundle.mjs';

const source=ASSETS['/bulk-import.js'];
const start=source.indexOf('function bulkIsVideoFile(');
const end=source.indexOf('function bulkChoose(',start);
assert.ok(start>=0&&end>start);
const supported=vm.runInNewContext(source.slice(start,end)+'\n;bulkIsVideoFile');

test('generic or absent video MIME types fall back only to supported final extensions',()=>{
 for(const type of ['', 'application/octet-stream',' APPLICATION/OCTET-STREAM ']){
  for(const name of ['clip.MOV','clip.MP4','clip.m4v','clip.webm'])
   assert.equal(supported({name,type}),true,name);
  for(const name of ['', 'clip.mov.exe','clip','clip.mkv','clip.png'])
   assert.equal(supported({name,type}),false,name);
 }
});

test('explicit incompatible file types are never treated as video based on the name',()=>{
 for(const type of ['application/pdf','image/jpeg','text/plain','video/x-matroska'])
  assert.equal(supported({name:'clip.mov',type}),false,type);
 for(const type of ['video/mp4','video/quicktime','video/x-m4v','video/webm','video/mov'])
  assert.equal(supported({name:'clip',type}),true,type);
 assert.equal(supported(null),false);
});
