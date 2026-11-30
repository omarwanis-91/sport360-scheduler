import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState} from '../src/data.js';
import {initializeDemoSpecialLeave,saveDemoSpecialPolicy,submitDemoSpecialLeave,decideDemoSpecialLeave,specialLeavePreview} from '../src/specialLeave.mjs';
import {scheduleFor} from '../src/scheduleLogic.mjs';
import {canConfirmWorkedDay} from '../src/lowDays.mjs';
import {scopedAnalyticsState,resolveAnalyticsDays,aggregateAnalytics,analyticsCsv} from '../src/analyticsLogic.mjs';

function fixture(){
  const s=structuredClone(seedState);
  s.profiles.forEach(p=>p.basedIn='EGY');s.scheduleOverrides=[];s.publicHolidays=[];s.lowDayCredits=[];
  s.departmentLeads=[];s.departmentLeadRotations=[];
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-11-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
  initializeDemoSpecialLeave(s);
  return s;
}
const input=(extra={})=>({profileId:'emp-003',typeId:'marriage',occasionDate:'2026-11-07',startDate:'2026-11-07',endDate:'2026-11-09',note:'',...extra});
const configure=(s,typeId='marriage',allowanceDays=5,countingMethod='calendar')=>saveDemoSpecialPolicy(s,{typeId,country:'EGY',allowanceDays,countingMethod});

test('unconfigured policies are explicit and working/calendar rules respect holidays',()=>{
  const s=fixture(),p=s.profiles[2];
  assert.equal(s.specialLeave.policies.length,9);
  assert.throws(()=>submitDemoSpecialLeave(s,input()),/configure/);
  const country=p.basedIn;p.basedIn=null;
  assert.throws(()=>submitDemoSpecialLeave(s,input()),/Based in/);p.basedIn=country;
  configure(s);assert.equal(specialLeavePreview(s,p,input()).days,3);
  configure(s,'marriage',5,'working');assert.equal(specialLeavePreview(s,p,input()).days,1);
  s.publicHolidays=[{date:'2026-11-09',dayOff:true,name:'Holiday',organizationWide:true,departmentIds:[]}];
  assert.equal(specialLeavePreview(s,p,input()).days,0);
});

test('split requests share a snapshot and approval/cancellation never touch Annual or Sick',()=>{
  const s=fixture();configure(s);
  s.scheduleOverrides=[{id:'original',profileId:'emp-003',date:'2026-11-08',statusId:'weekend',note:'Keep this'},
    {id:'sick',profileId:'emp-003',date:'2026-11-11',statusId:'sick',note:'Sick'}];
  const balances=structuredClone(s.profiles),annual=structuredClone(s.vacationRequests);
  const r=submitDemoSpecialLeave(s,input());decideDemoSpecialLeave(s,r.id,'approved');
  assert.equal(s.specialLeave.occasions[0].usedDays,3);
  configure(s,'marriage',20,'working');
  const split=submitDemoSpecialLeave(s,input({startDate:'2026-11-10',endDate:'2026-11-10'}));
  decideDemoSpecialLeave(s,split.id,'approved');assert.equal(s.specialLeave.occasions[0].usedDays,4);
  assert.equal(s.specialLeave.occasions[0].allowanceDays,5);
  assert.equal(s.specialLeave.occasions[0].countingMethod,'calendar');
  assert.throws(()=>submitDemoSpecialLeave(s,input({startDate:'2026-11-12',endDate:'2026-11-13'})),/1 Special Leave/);
  assert.throws(()=>submitDemoSpecialLeave(s,input({startDate:'2026-11-11',endDate:'2026-11-11'})),/overlaps/);
  decideDemoSpecialLeave(s,r.id,'cancelled');
  assert.deepEqual(s.scheduleOverrides.find(o=>o.id==='original'),{id:'original',profileId:'emp-003',date:'2026-11-08',statusId:'weekend',note:'Keep this'});
  assert.equal(s.specialLeave.occasions[0].usedDays,1);
  assert.deepEqual(s.profiles,balances);assert.deepEqual(s.vacationRequests,annual);
  assert.equal(s.scheduleOverrides.find(o=>o.id==='sick').statusId,'sick');
});

test('special leave beats holidays, cannot earn Low Days and counts separately in analytics',()=>{
  const s=fixture();configure(s);
  const r=submitDemoSpecialLeave(s,input());decideDemoSpecialLeave(s,r.id,'approved');
  s.publicHolidays=[{date:'2026-11-09',dayOff:true,batchId:'holiday',name:'Holiday',organizationWide:true,departmentIds:[]}];
  assert.equal(scheduleFor(s,'emp-003','2026-11-09').id,'special_marriage');
  assert.equal(canConfirmWorkedDay(s,'emp-003','2026-11-08','2026-11-30'),false);
  const snapshot=scopedAnalyticsState(s,{year:2026,role:'admin'});
  const model=aggregateAnalytics(snapshot,resolveAnalyticsDays(snapshot),'2026-11');
  assert.equal(model.totals.specialLeave,3);assert.equal(model.totals.special_marriage,3);
  assert.equal(model.totals.vacation,0);assert.equal(model.totals.sick,0);assert.equal(model.totals.empty,0);
  assert.equal(model.months[0].specialLeave,3);assert.ok(analyticsCsv(model).includes('Marriage Leave'));
});

test('pending duplicates and changed schedule cancellations fail without partial writes',()=>{
  const s=fixture();configure(s);
  const r=submitDemoSpecialLeave(s,input());assert.throws(()=>submitDemoSpecialLeave(s,input()),/pending/);
  decideDemoSpecialLeave(s,r.id,'approved');
  s.scheduleOverrides.find(o=>o.date==='2026-11-09').note='Changed externally';
  const before=structuredClone(s);
  assert.throws(()=>decideDemoSpecialLeave(s,r.id,'cancelled'),/changed/);assert.deepEqual(s,before);
});
