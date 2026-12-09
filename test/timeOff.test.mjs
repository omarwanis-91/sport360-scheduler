import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seedState} from '../src/data.js';
import {syncDemoAnnualBalances} from '../src/annualBalances.mjs';
import {initializeDemoSpecialLeave} from '../src/specialLeave.mjs';
import {initializeTimeOff,applyDemoTimeOff,planTimeOff} from '../src/timeOff.mjs';
const today='2026-12-09',person='emp-004',admin={role:'admin',profileId:'emp-001',today},artist={role:'employee',profileId:person,today},supervisor={role:'lead',profileId:'emp-002',managedIds:[person],today};
function fixture(){
 const s=structuredClone(seedState);s.scheduleOverrides=[];s.vacationRequests=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.publicHolidays=[];s.lowDayCredits=[];
 for(const p of s.profiles){p.basedIn='EGY';p.annualBalanceYear=2026;p.remainingVacationDays=5;}
 s.rotationVersions=s.profiles.map(p=>({id:'rotation-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
 syncDemoAnnualBalances(s,new Date('2026-12-09T12:00:00Z'));initializeDemoSpecialLeave(s);initializeTimeOff(s);return s;
}
function announce(s,dates=['2026-12-12','2026-12-13']){return applyDemoTimeOff(s,'announce',{name:'Eid',countries:['EGY'],dates},admin);}
const submit=(s,input,actor=artist)=>applyDemoTimeOff(s,'submit',{profileId:person,chargeYear:2026,...input},actor);
test('official weekends grant the same entitlement and country eligibility is a snapshot',()=>{
 const s=fixture();s.profiles[0].basedIn='UAE';const h=announce(s);
 assert.equal(s.timeOff.grants.filter(g=>g.profileId===person).length,2);assert.equal(s.timeOff.grants.filter(g=>g.profileId===s.profiles[0].id).length,0);
 s.profiles.find(p=>p.id===person).basedIn='KSA';assert.equal(s.timeOff.grants.filter(g=>g.holidayId===h&&g.profileId===person).length,2);assert.equal(s.publicHolidays.length,0);
 assert.throws(()=>submit(s,{intent:'holiday',dates:['2026-12-12']}),/working day/);
});
test('selection cascades Holiday → Low Days → Annual, reserves credits and applies only exact dates',()=>{
 const s=fixture(),h=announce(s);s.lowDayCredits.push({id:'earned',profileId:person,workedDate:'2026-12-08',dueDate:'2027-01-07',reason:'day_off',replacementDate:null});
 const dates=['2026-12-14','2026-12-15','2026-12-16','2026-12-18'],input={intent:'holiday',holidayId:h,dates};
 assert.deepEqual(planTimeOff(s,{profileId:person,...input}).map(d=>d.source),['holiday','holiday','low_day','annual']);
 const r=submit(s,input);assert.equal(planTimeOff(s,{profileId:person,intent:'holiday',holidayId:h,dates:['2026-12-17']})[0].source,'annual');
 applyDemoTimeOff(s,'decide',{requestId:r,decision:'approved'},supervisor);
 assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,4);
 assert.equal(s.lowDayCredits[0].replacementDate,'2026-12-16');assert.equal(s.publicHolidays.filter(x=>x.profileIds.includes(person)).length,2);
 assert.equal(s.scheduleOverrides.some(o=>o.profileId===person&&o.date==='2026-12-17'),false);
 applyDemoTimeOff(s,'cancel',{requestId:r},artist);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);assert.equal(s.lowDayCredits[0].replacementDate,null);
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
test('direct allocation leaves excess Annual pending and failure rolls back an entire batch',()=>{
 const s=fixture(),h=announce(s),r=submit(s,{intent:'holiday',holidayId:h,dates:['2026-12-14','2026-12-15','2026-12-16'],direct:true},supervisor);
 assert.deepEqual(s.timeOff.requests.find(x=>x.id===r).days.map(d=>d.status),['approved','approved','pending']);assert.equal(s.profiles.find(p=>p.id===person).remainingVacationDays,5);
 const before=structuredClone(s);assert.throws(()=>applyDemoTimeOff(s,'allocate',{batches:[{profileId:person,intent:'annual',chargeYear:2026,dates:['2026-12-17']},{profileId:'emp-001',intent:'annual',chargeYear:2026,dates:['2026-12-18']}]},supervisor),/access denied/i);assert.deepEqual(s,before);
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
