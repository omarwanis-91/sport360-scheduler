import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState} from '../src/data.js';
import {initializeDemoSpecialLeave,addDemoSpecialType,removeDemoSpecialType,submitDemoSpecialLeave,decideDemoSpecialLeave,specialLeavePreview,activeSpecialLeaveTypes} from '../src/specialLeave.mjs';
import {scheduleFor} from '../src/scheduleLogic.mjs';
import {canConfirmWorkedDay} from '../src/lowDays.mjs';
import {scopedAnalyticsState,resolveAnalyticsDays,aggregateAnalytics,analyticsCsv} from '../src/analyticsLogic.mjs';
function fixture(){
  const s=structuredClone(seedState);s.scheduleOverrides=[];s.publicHolidays=[];s.lowDayCredits=[];s.departmentLeads=[];s.departmentLeadRotations=[];
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-11-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
  initializeDemoSpecialLeave(s);return s;
}
const input=(extra={})=>({profileId:'emp-003',typeId:'marriage',startDate:'2026-11-07',endDate:'2026-11-09',note:'',...extra});

test('requests need only a type and dates, with no country, occasion or allowance setup',()=>{
  const s=fixture(),p=s.profiles[2];assert.equal(activeSpecialLeaveTypes(s).length,3);assert.equal(p.basedIn,undefined);
  s.publicHolidays=[{date:'2026-11-09',dayOff:true,name:'Holiday',organizationWide:true,departmentIds:[]}];
  assert.equal(specialLeavePreview(s,p,input()).days,1);
  const r=submitDemoSpecialLeave(s,input({endDate:'2028-12-09'}));assert.ok(r.requestedDays>366);assert.equal(r.occasionId,undefined);assert.equal(r.typeLabel,'Marriage');
});

test('removed types cannot be picked but existing requests retain their identity and actions',()=>{
  const s=fixture(),type=addDemoSpecialType(s,'Bereavement');assert.throws(()=>addDemoSpecialType(s,' bereavement '),/already/);
  const r=submitDemoSpecialLeave(s,input({typeId:type.id}));removeDemoSpecialType(s,type.id);
  assert.throws(()=>submitDemoSpecialLeave(s,input({typeId:type.id})),/available/);
  decideDemoSpecialLeave(s,r.id,'approved');assert.equal(r.typeLabel,'Bereavement');assert.equal(scheduleFor(s,'emp-003','2026-11-09').label,'Bereavement Leave');
  const readded=addDemoSpecialType(s,'Bereavement');assert.equal(readded.id,type.id);removeDemoSpecialType(s,type.id);
  initializeDemoSpecialLeave(s);assert.equal(s.specialLeave.types.find(t=>t.id===type.id).active,false);assert.equal(r.statusId,type.statusId);
  decideDemoSpecialLeave(s,r.id,'cancelled');assert.deepEqual(s.scheduleOverrides,[]);
});

test('legacy demo upgrades preserve recorded shifts, dates and old snapshots',()=>{
  const s=fixture();delete s.specialLeave.catalogVersion;
  s.specialLeave.occasions=[{id:'old',profileId:'emp-003',typeId:'marriage',allowanceDays:5,usedDays:3}];
  s.specialLeave.requests=[{id:'legacy',profileId:'emp-003',occasionId:'old',startDate:'2026-11-01',endDate:'2026-11-03',status:'approved',chargedDays:3,chargedDates:['2026-11-01','2026-11-02','2026-11-03']}];
  s.scheduleOverrides=[{id:'old-shift',profileId:'emp-003',date:'2026-11-01',statusId:'special_marriage'}];
  const shifts=structuredClone(s.scheduleOverrides),occasions=structuredClone(s.specialLeave.occasions);
  initializeDemoSpecialLeave(s);assert.deepEqual(s.scheduleOverrides,shifts);assert.deepEqual(s.specialLeave.occasions,occasions);
  assert.equal(s.specialLeave.requests[0].typeLabel,'Marriage');assert.equal(s.specialLeave.requests[0].chargedDays,3);
  for(const t of activeSpecialLeaveTypes(s))removeDemoSpecialType(s,t.id);
  initializeDemoSpecialLeave(s);assert.equal(activeSpecialLeaveTypes(s).length,0);
});

test('approval and cancellation preserve Annual and Sick and restore previous shifts',()=>{
  const s=fixture();s.scheduleOverrides=[{id:'original',profileId:'emp-003',date:'2026-11-08',statusId:'weekend',note:'Keep this'},{id:'sick',profileId:'emp-003',date:'2026-11-11',statusId:'sick',note:'Sick'}];
  const balances=structuredClone(s.profiles),annual=structuredClone(s.vacationRequests),shifts=structuredClone(s.scheduleOverrides);
  const r=submitDemoSpecialLeave(s,input());decideDemoSpecialLeave(s,r.id,'approved');assert.throws(()=>submitDemoSpecialLeave(s,input({startDate:'2026-11-11',endDate:'2026-11-11'})),/overlaps/);
  decideDemoSpecialLeave(s,r.id,'cancelled');assert.deepEqual(s.scheduleOverrides.sort((a,b)=>a.id.localeCompare(b.id)),shifts);assert.deepEqual(s.profiles,balances);assert.deepEqual(s.vacationRequests,annual);
});

test('custom and removed types remain unavailable time and count separately in Analytics and CSV',()=>{
  const s=fixture(),type=addDemoSpecialType(s,'Compassionate Leave');const r=submitDemoSpecialLeave(s,input({typeId:type.id}));decideDemoSpecialLeave(s,r.id,'approved');removeDemoSpecialType(s,type.id);
  s.publicHolidays=[{date:'2026-11-09',dayOff:true,batchId:'holiday',name:'Holiday',organizationWide:true,departmentIds:[]}];
  assert.equal(scheduleFor(s,'emp-003','2026-11-09').id,type.statusId);assert.equal(canConfirmWorkedDay(s,'emp-003','2026-11-09','2026-11-30'),false);
  const snapshot=scopedAnalyticsState(s,{year:2026,role:'admin'}),model=aggregateAnalytics(snapshot,resolveAnalyticsDays(snapshot),'2026-11');
  assert.equal(model.totals.specialLeave,1);assert.equal(model.totals[type.statusId],1);assert.equal(model.totals.vacation,0);assert.equal(model.totals.sick,0);assert.equal(model.totals.empty,0);
  assert.ok(analyticsCsv(model).includes('Compassionate Leave'));assert.ok(!analyticsCsv(model).includes('Leave Leave'));
});


test('Special Leave skips rotational weekends, keeps working Saturdays and rejects weekend-only ranges',()=>{
  const s=fixture(),p=s.profiles[2];s.rotationVersions.find(r=>r.profileId===p.id).pattern=['morning','morning','morning','weekend','weekend','night','morning'];
  assert.match(specialLeavePreview(s,p,input({startDate:'2026-11-12',endDate:'2026-11-13'})).error,/no eligible/);
  const r=submitDemoSpecialLeave(s,input({startDate:'2026-11-12',endDate:'2026-11-15'}));decideDemoSpecialLeave(s,r.id,'approved');
  assert.deepEqual(r.chargedDates,['2026-11-14','2026-11-15']);assert.equal(scheduleFor(s,p.id,'2026-11-12').id,'weekend');assert.equal(scheduleFor(s,p.id,'2026-11-14').id,'special_marriage');
  assert.equal(s.statuses.find(st=>st.id==='special_marriage').color,'#7edc98');
});

test('existing approved demo weekends restore once, retain snapshots and still cancel correctly',()=>{
  const s=fixture(),profileId='emp-003',id='legacy',dates=['2026-11-07','2026-11-08','2026-11-09'];delete s.specialLeave.skipWeekends;
  const prior={id:'day-1',profileId,date:dates[1],statusId:'weekend',note:'Original off'};
  s.specialLeave.requests=[{id,profileId,typeId:'marriage',typeLabel:'Marriage',statusId:'special_marriage',status:'approved',startDate:dates[0],endDate:dates[2],chargedDays:3,chargedDates:dates}];
  s.scheduleOverrides=dates.map((date,i)=>({id:`day-${i}`,profileId,date,statusId:'special_marriage',note:`Special leave request ${id}`}));
  s.specialLeave.days=s.scheduleOverrides.map((o,i)=>({requestId:id,date:o.date,overrideId:o.id,active:true,prior:i===1?prior:null}));
  const profiles=structuredClone(s.profiles);initializeDemoSpecialLeave(s);assert.deepEqual(s.specialLeave.requests[0].chargedDates,[dates[2]]);assert.equal(s.specialLeave.days.filter(d=>d.excludedWeekend).length,2);assert.equal(scheduleFor(s,profileId,dates[0]).id,'weekend');assert.equal(s.scheduleOverrides.find(o=>o.id===prior.id).note,'Original off');
  initializeDemoSpecialLeave(s);assert.equal(s.specialLeave.requests[0].chargedDays,1);decideDemoSpecialLeave(s,id,'cancelled');assert.deepEqual(s.scheduleOverrides,[prior]);assert.deepEqual(s.profiles,profiles);
});
