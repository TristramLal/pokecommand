const {test}=require('node:test'),assert=require('node:assert/strict');
const {evaluate}=require('./destination-preview.js');
const backup=require('../collection-backup.js'),planner=require('./sample-import.js'),fixture=require('./photo-fixtures.js')[0];
test('empty destination reports every generated entry as an addition',()=>{
 const result=evaluate('empty',backup,planner,fixture);
 assert.deepEqual(result.additions,{pokemon:47,photos:44,hunts:1,teams:0});
 assert.deepEqual([result.alreadyPresent,result.idConflicts,result.appraisalMatches],[0,0,0]);
});
test('overlap distinguishes saved IDs, conflicts and possible matches',()=>{
 const result=evaluate('overlap',backup,planner,fixture);
 assert.deepEqual(result.additions,{pokemon:45,photos:42,hunts:1,teams:0});
 assert.deepEqual([result.alreadyPresent,result.idConflicts,result.appraisalMatches],[1,1,1]);
});
test('unknown scenarios fail without reading input or invoking planner',()=>{
 assert.throws(()=>evaluate('other',null,null,null),/Unknown sample scenario/);
});
