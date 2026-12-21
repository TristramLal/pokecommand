import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {SHELL} from './bundle.mjs';

const start=SHELL.indexOf('function raidScheduleStatus(');
const end=SHELL.indexOf('function clearRaidScheduleQuery(',start);
assert.ok(start>=0&&end>start,'signed-in source status function expected');
const status=vm.runInNewContext(SHELL.slice(start,end)+'\n;raidScheduleStatus',{
 raidScheduleDate:{format:()=> 'fixture time'}
});
const now=1_800_000_000_000;
const fresh={rows:[],checked:now-124000};

test('a failed refresh distinguishes hidden recent listings from unavailable data',()=>{
 const options={error:true,snapshot:fresh,now,hasSavedListings:true};
 assert.equal(status({...options,hasVisibleSaved:false}),
  'Refresh failed. Saved community listings are available, but none match this view.');
 assert.equal(status({...options,hasVisibleSaved:true}),
  'Refresh failed. Showing recent saved community listings.');
 assert.equal(status({...options,busy:true,hasVisibleSaved:false}),'Checking community raid listings…');
 assert.equal(status({...options,error:false,hasVisibleSaved:false}),
  'Community listings updated fixture time AEST.');
 assert.equal(status({...options,snapshot:{rows:[],checked:now-86400000},hasVisibleSaved:false}),
  'Community listings unavailable. Manual planning still works.');
});

test('official fallback is reported accurately whether or not the current view matches',()=>{
 const options={error:true,snapshot:null,now,hasAnnouncements:true,hasSavedListings:false};
 assert.equal(status({...options,hasVisibleAnnouncements:false}),
  'Community listings unavailable. No official announcements match this view.');
 assert.equal(status({...options,hasVisibleAnnouncements:true}),
  'Community listings unavailable. Showing official announcements only.');
});
