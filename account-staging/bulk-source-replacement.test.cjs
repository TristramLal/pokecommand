const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('account bulk replacement confirmation is applied to both media modes and releases pending file references',()=>{
 const dir=__dirname,source=fs.readFileSync(path.join(dir,'bulk-replace-review.js'),'utf8'),build=fs.readFileSync(path.join(dir,'build.mjs'),'utf8');
 assert.match(build,/bulkAllowSourceReplacement\('video',input,file/);assert.match(build,/bulkAllowSourceReplacement\('images',input,files/);
 assert.match(build,/bulkDismissSourceReplacement\(root\)/);
 assert.match(source,/panel\.bulkReplacement\.files=\[\]/);
 assert.match(source,/bulkState\.rows===confirmation\.rows/);
 assert.match(source,/files\.every\(\(f,i\)=>f===confirmation\.files\[i\]\)/);
 assert.match(source,/bulkPendingConfirmation=null/);
 assert.match(source,/Keep review/);assert.match(source,/Replace review/);
 assert.doesNotMatch(source,/\bconfirm\(/);
});
