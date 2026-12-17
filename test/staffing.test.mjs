import test from 'node:test';
import assert from 'node:assert/strict';
import {validateStaffingRules,staffingLevel,staffingCoverage,weekdayDate} from '../src/staffing.mjs';
function fixture(){return {
 departments:[{id:'edit',name:'Video Edit'},{id:'motion',name:'Motion Graphics'},{id:'other',name:'Other'}],profiles:[{id:'a',departmentIds:['edit','motion'],scheduleGroupDepartmentId:'motion'},{id:'b',departmentIds:['edit']},{id:'c',departmentIds:['other']}],
 statuses:[{id:'morning',kind:'working'},{id:'night',kind:'working'},{id:'ground',kind:'working'},{id:'vacation',kind:'leave'},{id:'weekend',kind:'off'}],
 rotationVersions:['a','b','c'].map(id=>({id,profileId:id,effectiveStart:'2026-12-01',pattern:Array(7).fill('morning')})),
 rotationRanges:[],scheduleOverrides:[],departmentLeads:[],departmentLeadRotations:[],publicHolidays:[],lowDayCredits:[],
 staffing:{enabled:true,rules:[{departmentId:'edit',statusId:'morning',warningBelow:3,dangerAtOrBelow:1},{departmentId:'motion',statusId:'morning',warningBelow:2,dangerAtOrBelow:0},{departmentId:'other',statusId:'morning',warningBelow:3,dangerAtOrBelow:0}]}
};}
test('Warning and Danger are both strictly below; blank thresholds disable independently',()=>{
 const [rule]=validateStaffingRules([{statusId:'morning',warningBelow:'3',dangerAtOrBelow:'1'},{statusId:'night',warningBelow:'',dangerAtOrBelow:''}]);
 assert.equal(staffingLevel(rule,3),'');assert.equal(staffingLevel(rule,2),'warning');assert.equal(staffingLevel(rule,1),'warning');assert.equal(staffingLevel(rule,0),'danger');
 assert.deepEqual(validateStaffingRules([{statusId:'night',dangerAtOrBelow:'0'}]),[{statusId:'night',warningBelow:null,dangerAtOrBelow:0}]);
 for(const rules of [[{statusId:'vacation'}],[{statusId:'morning',warningBelow:2,dangerAtOrBelow:3}],[{statusId:'night',warningBelow:-1}],[{statusId:'night',dangerAtOrBelow:1.5}],[{statusId:'night'},{statusId:'night'}]])assert.throws(()=>validateStaffingRules(rules));
});
test('zero pairs and switches disable a shift; equal thresholds prioritize Danger',()=>{
 assert.deepEqual(validateStaffingRules([{statusId:'midday',warningBelow:0,dangerAtOrBelow:0},{statusId:'ground',enabled:false,warningBelow:3,dangerAtOrBelow:2}]),[]);
 const [rule]=validateStaffingRules([{statusId:'night',warningBelow:1,dangerAtOrBelow:1}]);assert.equal(staffingLevel(rule,1),'');assert.equal(staffingLevel(rule,0),'danger');assert.equal(staffingLevel(rule,2),'');
 assert.deepEqual(validateStaffingRules([{statusId:'ground',dangerAtOrBelow:0}]),[{statusId:'ground',warningBelow:null,dangerAtOrBelow:0}]);
});

test('hybrid absence warns each authorized department independently without duplicate counting or placement filtering',()=>{
 const state=fixture(),before=structuredClone(state),date='2026-12-14';
 const rows=staffingCoverage(state,{departmentIds:['edit','motion'],dates:[date,date],absences:[{profileId:'a',date},{profileId:'a',date}]});
 assert.equal(rows.length,2);assert.deepEqual(rows.map(r=>[r.departmentId,r.before,r.after,r.level]),[['edit',2,1,'warning'],['motion',1,0,'warning']]);
 assert.deepEqual(staffingCoverage(state,{departmentIds:['edit'],dates:[date]}).map(r=>r.departmentId),['edit']);assert.deepEqual(state,before);
});
test('daily exceptions and holiday assignments replace the underlying working shift; On Ground counts separately',()=>{
 const state=fixture(),date='2026-12-14';state.staffing.rules.push({departmentId:'edit',statusId:'ground',warningBelow:2,dangerAtOrBelow:0});
 state.scheduleOverrides.push({profileId:'b',date,statusId:'ground'});
 state.publicHolidays.push({date,dayOff:true,name:'Holiday',profileIds:['a']});
 const rows=staffingCoverage(state,{departmentIds:['edit'],dates:[date]});
 assert.deepEqual(rows.map(r=>[r.statusId,r.before,r.after]),[['morning',0,0],['ground',1,1]]);
});
test('unknown-only dates produce no invented shortage; partial schedules disclose unknown people',()=>{
 const state=fixture();assert.deepEqual(staffingCoverage(state,{departmentIds:['edit'],dates:['2026-11-01']}),[]);
 state.rotationVersions=state.rotationVersions.filter(r=>r.profileId!=='b');
 assert.equal(staffingCoverage(state,{departmentIds:['edit'],dates:['2026-12-14']})[0].unknown,1);
 assert.equal(weekdayDate('2027-01-03'),'Sun, 3 Jan 2027');
});
