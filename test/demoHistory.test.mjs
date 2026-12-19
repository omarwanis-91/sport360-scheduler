import test from 'node:test';
import assert from 'node:assert/strict';
import {resetDemoHistory} from '../demo/history.mjs';
import {applyDemoAccessUpdate} from '../demo/accessUpdates.mjs';
function storage(entries={}){const data=new Map(Object.entries(entries));return {get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}

test('approved access correction preserves testing work and applies once per copy',()=>{
 const s=storage(),state={currentUserId:'artist',users:[{id:'manager',role:'employee'},{id:'artist',role:'employee'}],userRoles:[{userId:'manager',role:'employee'}],scheduleOverrides:[{id:'keep'}],vacationRequests:[{id:'keep-request'}]};
 const patch={revision:'approved-1',roles:[{userId:'manager',role:'lead'}]};
 applyDemoAccessUpdate(s,'copy',state,patch);
 assert.equal(state.users[0].role,'lead');assert.equal(state.userRoles[0].role,'lead');assert.equal(state.users[1].role,'employee');assert.equal(state.currentUserId,'artist');
 assert.deepEqual(state.scheduleOverrides,[{id:'keep'}]);assert.deepEqual(state.vacationRequests,[{id:'keep-request'}]);
 state.users[0].role='employee';applyDemoAccessUpdate(s,'copy',state,patch);assert.equal(state.users[0].role,'employee');
 applyDemoAccessUpdate(s,'another-copy',state,patch);assert.equal(state.users[0].role,'lead');
});
test('requested reset removes old copies, personas, tutorial sessions and local tools only once',()=>{const s=storage({'sport360-demo-active-v2':'old','sport360-demo-state-v2:old:admin':'edits','sport360-demo-state-v2:old:admin:tutorial-session-v2':'practice','sport360-scheduler-pilot-state-v1':'pilot','sport360-coverage-targets':'targets','unrelated':'keep'});assert.equal(resetDemoHistory(s,'reset1'),true);assert.equal(s.getItem('unrelated'),'keep');assert.equal(s.length,2);s.setItem('sport360-demo-state-v2:new:admin','new testing');assert.equal(resetDemoHistory(s,'reset1'),false);assert.equal(s.getItem('sport360-demo-state-v2:new:admin'),'new testing');assert.equal(resetDemoHistory(s,'reset2'),true);assert.equal(s.getItem('sport360-demo-state-v2:new:admin'),null);});
