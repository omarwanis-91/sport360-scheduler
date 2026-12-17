import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seedState} from '../src/data.js';
import {syncDemoAnnualBalances} from '../src/annualBalances.mjs';
import {initializeDemoSpecialLeave} from '../src/specialLeave.mjs';
import {initializeTimeOff,applyDemoTimeOff,planTimeOff,previewHolidayDraft,holidayWeekDates,holidayPlanningBalance} from '../src/timeOff.mjs';
const today='2026-12-09',person='emp-004',admin={role:'admin',profileId:'emp-001',today},artist={role:'employee',profileId:person,today},supervisor={role:'lead',profileId:'emp-002',managedIds:[person],today};
function fixture(){
 const s=structuredClone(seedState);s.scheduleOverrides=[];s.vacationRequests=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.publicHolidays=[];s.lowDayCredits=[];
 for(const p of s.profiles){p.basedIn='EGY';p.annualBalanceYear=2026;p.remainingVacationDays=5;}
 s.rotationVersions=s.profiles.map(p=>({id:'rotation-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
 syncDemoAnnualBalances(s,new Date('2026-12-09T12:00:00Z'));initializeDemoSpecialLeave(s);initializeTimeOff(s);return s;
}
function announce(s,dates=['2026-12-12','2026-12-13']){return applyDemoTimeOff(s,'announce',{name:'Eid',countries:['EGY'],dates},admin);}
const submit=(s,input,actor=artist)=>applyDemoTimeOff(s,'submit',{profileId:person,chargeYear:2026,...input},actor);

test('holiday weeks always contain Monday through Sunday across month and year boundaries',()=>{
 assert.deepEqual(holidayWeekDates('2027-01-01'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(holidayWeekDates('2026-12-20')[0],'2026-12-14');assert.equal(holidayWeekDates('2026-12-14').length,7);
});
test('planning summaries separate scheduled, used and reserved units without changing the ledger',()=>{
 const s=fixture(),h=announce(s,['2026-12-14','2026-12-15','2026-12-16']),units=s.timeOff.grants.filter(g=>g.holidayId===h&&g.profileId===person);
 units[0].assignedDate='2026-12-14';units[1].assignedDate='2026-12-08';s.timeOff.requests.push({id:'reserved-unit',profileId:person,days:[{date:'2026-12-16',grantId:units[2].id,source:'holiday',status:'pending'}]});
 const before=structuredClone(s.timeOff),summary=holidayPlanningBalance(s.timeOff,person,h,today);assert.equal(summary.status,'review');assert.equal(summary.free.length,0);assert.equal(summary.used.length,1);assert.equal(summary.booked.length,2);assert.equal(summary.pending.length,1);assert.deepEqual(s.timeOff,before);
 s.timeOff.requests=[];assert.equal(holidayPlanningBalance(s.timeOff,person,h,today).status,'unplanned');units[2].assignedDate='2026-12-16';assert.equal(holidayPlanningBalance(s.timeOff,person,h,today).status,'scheduled');assert.equal(holidayPlanningBalance(s.timeOff,person,h,'2026-12-17').status,'used');
 s.timeOff.announcements.find(a=>a.id===h).removedAt='removed';assert.equal(holidayPlanningBalance(s.timeOff,person,h,today).total,0);
});

test('country allowances and person exceptions snapshot grants once, including zero and unset countries',()=>{
 const s=fixture(),uae=s.profiles[0],ksa=s.profiles[1],unset=s.profiles[2];uae.basedIn='UAE';ksa.basedIn='KSA';unset.basedIn=null;
 const h=applyDemoTimeOff(s,'announce',{name:'Four day holiday',dates:['2026-12-14','2026-12-15','2026-12-16','2026-12-17'],countries:['EGY','UAE','KSA'],countryAllowances:{EGY:4,UAE:2,KSA:0},personExceptions:[{profileId:person,days:1}]},admin);
 const count=id=>s.timeOff.grants.filter(g=>g.holidayId===h&&g.profileId===id).length;
 assert.equal(count(person),1);assert.equal(count(uae.id),2);assert.equal(count(ksa.id),0);assert.equal(count(unset.id),4);
 const grants=structuredClone(s.timeOff.grants);uae.basedIn='EGY';initializeTimeOff(s);assert.deepEqual(s.timeOff.grants,grants);
 assert.deepEqual(s.timeOff.announcements.find(a=>a.id===h).countryAllowances,{EGY:4,UAE:2,KSA:0});
});

test('invalid country or person allowances fail atomically; missing amounts keep full defaults',()=>{
 const s=fixture();s.profiles[0].basedIn='UAE';const before=structuredClone(s),input={name:'Eid',dates:['2026-12-14','2026-12-15'],countries:['EGY']};
 for(const extra of [{countryAllowances:{EGY:3}},{countryAllowances:{EGY:-1}},{countryAllowances:{EGY:1.5}},{countryAllowances:{EGY:'1'}},{countryAllowances:{UAE:1}},{personExceptions:[{profileId:person,days:3}]},{personExceptions:[{profileId:s.profiles[0].id,days:1}]},{personExceptions:[{profileId:person,days:0},{profileId:person,days:1}]},{personExceptions:[{profileId:'missing',days:1}]}]){
  assert.throws(()=>applyDemoTimeOff(s,'announce',{...input,...extra},admin));assert.deepEqual(s,before);
 }
 const h=applyDemoTimeOff(s,'announce',{...input,personExceptions:[{profileId:person,days:0}]},admin);
 assert.equal(s.timeOff.grants.filter(g=>g.holidayId===h&&g.profileId===person).length,0);
 assert.ok(s.timeOff.grants.some(g=>g.holidayId===h&&g.unit===2));
});

test('planned holiday conversion stops at the individual allowance and refunds only converted Annual',()=>{
 const s=fixture(),dates=['2026-12-14','2026-12-15'],r=submit(s,{intent:'planned_holiday',dates});applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},admin);
 const afterApproval=s.profiles.find(p=>p.id===person).remainingVacationDays;
 const h=applyDemoTimeOff(s,'announce',{name:'Limited allowance',dates,countries:['EGY'],countryAllowances:{EGY:1}},admin);
 const record=s.timeOff.requests.find(x=>x.id===r);assert.deepEqual(record.days.map(d=>d.source),['holiday','annual']);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,afterApproval+1);
 applyDemoTimeOff(s,'remove_holiday',{holidayId:h},admin);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,afterApproval);
});
test('official weekends grant the same entitlement and country eligibility is a snapshot',()=>{
 const s=fixture();s.profiles[0].basedIn='UAE';const h=announce(s);
 assert.equal(s.timeOff.grants.filter(g=>g.profileId===person).length,2);assert.equal(s.timeOff.grants.filter(g=>g.profileId===s.profiles[0].id).length,0);
 s.profiles.find(p=>p.id===person).basedIn='KSA';assert.equal(s.timeOff.grants.filter(g=>g.holidayId===h&&g.profileId===person).length,2);assert.equal(s.publicHolidays.length,0);
 assert.throws(()=>submit(s,{intent:'holiday',dates:['2026-12-12']}),/working day/);
});
test('holiday selections before and after official dates use only Holiday Days and stop at the grant balance',()=>{
 const s=fixture(),h=announce(s);s.lowDayCredits.push({id:'earned',profileId:person,workedDate:'2026-12-08',dueDate:'2027-01-07',reason:'day_off',replacementDate:null});
 const input={intent:'holiday',holidayId:h,dates:['2026-12-10','2026-12-14']};
 assert.deepEqual(planTimeOff(s,{profileId:person,...input}).map(d=>d.source),['holiday','holiday']);
 assert.throws(()=>planTimeOff(s,{profileId:person,...input,dates:[...input.dates,'2026-12-15']}),/No Holiday Days/);
 const r=submit(s,input);assert.throws(()=>planTimeOff(s,{profileId:person,intent:'holiday',holidayId:h,dates:['2026-12-17']}),/No Holiday Days/);
 applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},supervisor);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);assert.equal(s.lowDayCredits[0].replacementDate,null);
 applyDemoTimeOff(s,'cancel',{requestId:r},artist);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);
});
test('late replacements keep their holiday source and a dated policy never rewrites an existing grant',()=>{
 const s=fixture();applyDemoTimeOff(s,'policy',{effectiveFrom:'2027-01-01',days:10},admin);const old=announce(s);const next=announce(s,['2027-01-04','2027-01-05']);
 assert.equal(s.timeOff.announcements.find(h=>h.id===next).dueDate,'2027-01-15');
 const before=s.timeOff.grants.find(g=>g.holidayId===old).dueDate;
 applyDemoTimeOff(s,'policy',{effectiveFrom:'2027-02-01',days:50},admin);assert.equal(s.timeOff.grants.find(g=>g.holidayId===old).dueDate,before);
 assert.equal(planTimeOff(s,{profileId:person,intent:'holiday',holidayId:old,dates:['2027-03-01']})[0].source,'late_holiday');
});
test('supervisor substitutes without employee confirmation, retaining the original dates',()=>{
 const s=fixture(),r=submit(s,{intent:'annual',dates:['2026-12-14','2026-12-16']});
 applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved',dates:['2026-12-15','2026-12-17']},supervisor);
 const row=s.timeOff.requests.find(x=>x.id===r);assert.deepEqual(row.originalDates,['2026-12-14','2026-12-16']);assert.deepEqual(row.days.map(d=>d.date),['2026-12-15','2026-12-17']);assert.match(s.timeOff.events[0].message,/substitute/);
});
test('planned holiday leave reconciles pending and approved future Annual once, including its original charge year',()=>{
 const s=fixture(),approved=submit(s,{intent:'planned_holiday',dates:['2026-12-14']}),pending=submit(s,{intent:'planned_holiday',dates:['2026-12-15']});
 applyDemoTimeOff(s,'decide',{requestId:approved,decision:'approved'},supervisor);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,4);
 announce(s,['2026-12-14','2026-12-15']);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);
 assert.equal(s.timeOff.requests.find(r=>r.id===approved).days[0].source,'holiday');assert.equal(s.timeOff.requests.find(r=>r.id===pending).status,'pending');
 assert.equal(s.timeOff.requests.find(r=>r.id===pending).days[0].source,'holiday');
});
test('direct allocation blocks excess and failure rolls back an entire batch',()=>{
 const s=fixture(),h=announce(s),before=structuredClone(s);assert.throws(()=>submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14','2026-12-15','2026-12-16'],direct:true},supervisor),/No Holiday Days/);assert.deepEqual(s,before);
 const r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14','2026-12-15'],direct:true},supervisor);assert.deepEqual(s.timeOff.requests.find(x=>x.id===r).days.map(d=>d.status),['approved','approved']);
 const after=structuredClone(s);assert.throws(()=>applyDemoTimeOff(s,'allocate',{batches:[{profileId:person,intent:'annual',chargeYear:2026,dates:['2026-12-17']},{profileId:'emp-001',intent:'annual',chargeYear:2026,dates:['2026-12-18']}]},supervisor),/access denied/i);assert.deepEqual(s,after);
});
test('Special Leave uses the shared request and removed types remain valid on recorded requests',()=>{
 const s=fixture(),r=submit(s,{intent:'special',specialTypeId:'marriage',dates:['2026-12-14','2026-12-16']});s.specialLeave.types.find(t=>t.id==='marriage').active=false;
 applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},supervisor);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);
 assert.deepEqual(s.scheduleOverrides.filter(o=>o.statusId==='special_marriage').map(o=>o.date),['2026-12-14','2026-12-16']);
});

test('worked assigned holiday returns one unit without Low Days, and restoration cannot reuse a reserved unit',()=>{
 const s=fixture(),h=announce(s,['2026-12-09']),r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-09'],direct:true},admin);
 const g=s.timeOff.grants.find(g=>g.profileId===person&&g.holidayId===h),grantId=g.id;
 applyDemoTimeOff(s,'work',{profileId:person,date:'2026-12-09',statusId:'morning',note:'Worked' },admin);
 assert.equal(s.lowDayCredits.length,0);assert.equal(s.timeOff.requests.find(x=>x.id===r).days[0].status,'worked');
 assert.throws(()=>submit(s,{intent:'annual',dates:['2026-12-09']}),/working day/);
 const replacement=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-10']});
 assert.throws(()=>applyDemoTimeOff(s,'restore_work',{grantId},admin),/Cancel the new booking/);
 applyDemoTimeOff(s,'cancel',{requestId:replacement},artist);applyDemoTimeOff(s,'restore_work',{grantId},admin);
 assert.equal(s.timeOff.grants.find(g=>g.id===grantId).assignedDate,'2026-12-09');assert.equal(s.lowDayCredits.length,0);
});
test('returning an allocation frees only that date and preserves entitlement deadline and sibling bookings',()=>{
 const s=fixture(),h=announce(s),r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14','2026-12-15'],direct:true},admin);
 const g=s.timeOff.grants.find(g=>g.profileId===person&&g.assignedDate==='2026-12-14'),due=g.dueDate;
 assert.throws(()=>applyDemoTimeOff(s,'return_grant',{grantId:g.id},artist),/access denied/i);
 applyDemoTimeOff(s,'return_grant',{grantId:g.id},supervisor);
 assert.equal(s.timeOff.grants.find(x=>x.id===g.id).dueDate,due);assert.equal(s.timeOff.requests.find(x=>x.id===r).days[0].status,'cancelled');
 assert.equal(s.publicHolidays.find(x=>x.date==='2026-12-15').profileIds.includes(person),true);
});

test('Annual fallback validates the chosen tracked year before creating reservations',()=>{
 const s=fixture(),before=structuredClone(s);assert.throws(()=>submit(s,{intent:'annual',chargeYear:2030,dates:['2026-12-14']}),/tracked Annual balance year/);assert.deepEqual(s,before);
});


test('holiday draft is read-only; saving holiday and allocations is atomic',()=>{
 const s=fixture(),before=structuredClone(s),input={name:'Draft holiday',countries:['EGY'],dates:['2026-12-14']};
 const preview=previewHolidayDraft(s,input,today);assert.ok(preview.flow.grants.length);assert.deepEqual(s,before);
 assert.throws(()=>applyDemoTimeOff(s,'create_holiday',{...input,batches:[{profileId:person,dates:['2026-12-19'],chargeYear:2026}]},admin),/working day/);assert.deepEqual(s,before);
 const h=applyDemoTimeOff(s,'create_holiday',{...input,batches:[{profileId:person,dates:['2026-12-14'],chargeYear:2026}]},admin);
 assert.ok(s.timeOff.grants.some(g=>g.holidayId===h&&g.assignedDate==='2026-12-14'));assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);
});
test('Admin removal restores upcoming holiday dates and preserves mixed Annual/Low Day funding and identities',()=>{
 const s=fixture(),h=announce(s,['2026-12-14']),r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14']},admin);
 const legacyAnnual=submit(s,{intent:'annual',dates:['2026-12-15']},admin);s.timeOff.requests.find(x=>x.id===r).days.push(...s.timeOff.requests.find(x=>x.id===legacyAnnual).days);s.timeOff.requests=s.timeOff.requests.filter(x=>x.id!==legacyAnnual);
 applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},admin);
 const balance=s.profiles.find(p=>p.id===person).remainingVacationDays;
 assert.throws(()=>applyDemoTimeOff(s,'remove_holiday',{holidayId:h},supervisor),/Only Admin/);
 applyDemoTimeOff(s,'remove_holiday',{holidayId:h},admin);
 const record=s.timeOff.requests.find(x=>x.id===r);assert.equal(record.days[0].status,'cancelled');assert.equal(record.days[1].status,'approved');assert.equal(record.days[1].source,'annual');
 assert.ok(s.timeOff.announcements.find(x=>x.id===h).removedAt);assert.equal(s.publicHolidays.length,0);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,balance);
 assert.throws(()=>submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-16']}),/removed/);
 assert.throws(()=>planTimeOff(s,{profileId:person,intent:'holiday',dates:['2026-12-16'],chargeYear:2026}),/No Holiday Days/);
});
test('removing a holiday reverses planned conversion exactly once to the original Annual year',()=>{
 for(const approved of [false,true]){
  const s=fixture(),r=submit(s,{intent:'planned_holiday',dates:['2026-12-14']});if(approved)applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},admin);
  const before=s.profiles.find(p=>p.id===person).remainingVacationDays,h=announce(s,['2026-12-14']);
  assert.equal(s.timeOff.requests.find(x=>x.id===r).days[0].source,'holiday');applyDemoTimeOff(s,'remove_holiday',{holidayId:h},admin);
  const d=s.timeOff.requests.find(x=>x.id===r).days[0];assert.equal(d.source,'annual');assert.equal(d.status,approved?'approved':'pending');assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,before);
  assert.throws(()=>applyDemoTimeOff(s,'remove_holiday',{holidayId:h},admin),/unavailable/);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,before);
 }
});
test('taken or worked holiday removal fails without partially cancelling other bookings',()=>{
 const s=fixture(),h=announce(s,['2026-12-14']),r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14']},admin);applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},admin);
 const before=structuredClone(s);assert.throws(()=>applyDemoTimeOff(s,'remove_holiday',{holidayId:h},{...admin,today:'2026-12-15'}),/Taken or worked/);assert.deepEqual(s,before);
 applyDemoTimeOff(s,'work',{profileId:person,date:'2026-12-14',statusId:'night'},{...admin,today:'2026-12-14'});const worked=structuredClone(s);
 assert.throws(()=>applyDemoTimeOff(s,'remove_holiday',{holidayId:h},{...admin,today:'2026-12-14'}),/Taken or worked/);assert.deepEqual(s,worked);
});
