import test from 'node:test';
import assert from 'node:assert/strict';
import {seedState} from '../src/data.js';
import {applyRotationDrafts,activeRotation,weeklyLeadPattern,scheduleFor,rotationFutureVersions,rotationRangeSnapshot,departmentLeadForDate} from '../src/scheduleLogic.mjs';
import {scopedAnalyticsState,resolveAnalyticsDays,aggregateAnalytics} from '../src/analyticsLogic.mjs';
const week=id=>Array(7).fill(id);
function fixture(){const s=structuredClone(seedState);s.rotationVersions=[{id:'nov',profileId:'emp-001',effectiveStart:'2026-11-01',pattern:week('morning')},{id:'dec',profileId:'emp-001',effectiveStart:'2026-12-01',pattern:week('night')}];s.rotationRanges=[];s.departmentLeads=[];s.departmentLeadRotations=[{id:'lead',departmentId:'ops',effectiveStart:'2026-11-01',pattern:week('emp-002')}];s.scheduleOverrides=[{id:'annual',profileId:'emp-001',date:'2026-10-15',statusId:'vacation'}];return s;}
const change=extra=>({profileId:'emp-001',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:week('midday'),leadDays:Array(7).fill(true),...extra});
test('inclusive end dates and a copy without edits preserve November/December versions and exceptions',()=>{
  const s=fixture(),base=structuredClone(s.rotationVersions),overrides=structuredClone(s.scheduleOverrides);
  const c=change({effectiveStart:'2026-12-01',effectiveEnd:null,applyPrimary:false,alsoRange:{start:'2026-10-01',end:'2026-10-31'}});
  const after={...s,...applyRotationDrafts(s,'ops',[c])};assert.deepEqual(after.rotationVersions,base);assert.deepEqual(after.scheduleOverrides,overrides);
  const at=date=>scheduleFor(after,'emp-001',date).id;
  assert.equal(at('2026-09-30'),'empty');assert.equal(at('2026-10-01'),'midday');assert.equal(at('2026-10-31'),'midday');assert.equal(at('2026-11-01'),'morning');assert.equal(at('2026-12-01'),'night');assert.equal(at('2026-10-15'),'vacation');
  assert.deepEqual(rotationFutureVersions(s,'ops',c),{rotations:[],leads:[]});
});
test('bounded lead choices expire with the range and daily overrides remain first',()=>{
  const s=fixture(),after={...s,...applyRotationDrafts(s,'ops',[change()])};
  assert.equal(weeklyLeadPattern(after.departmentLeadRotations,'ops','2026-10-01',after.rotationRanges)[0],'emp-001');
  assert.equal(weeklyLeadPattern(after.departmentLeadRotations,'ops','2026-11-01',after.rotationRanges)[0],'emp-002');
  after.departmentLeads=[{departmentId:'ops',date:'2026-10-01',profileId:'emp-002'}];assert.equal(departmentLeadForDate(after,'ops','2026-10-01').profile.id,'emp-002');
});
test('overlapping ranges prefer the latest application and edits change only that saved range',()=>{
  const s=fixture(),first={...s,...applyRotationDrafts(s,'ops',[change()])};
  const next={...first,...applyRotationDrafts(first,'ops',[change({effectiveStart:'2026-10-10',effectiveEnd:'2026-10-12',pattern:week('night')})])};
  assert.equal(activeRotation(next.rotationVersions,'emp-001','2026-10-10',next.rotationRanges).pattern[0],'night');
  const id=next.rotationRanges.at(-1).id;
  const edited={...next,...applyRotationDrafts(next,'ops',[change({sourceRangeId:id,effectiveStart:'2026-10-11',effectiveEnd:'2026-10-11',pattern:week('morning')})])};
  assert.equal(scheduleFor(edited,'emp-001','2026-10-10').id,'midday');assert.equal(scheduleFor(edited,'emp-001','2026-10-11').id,'morning');assert.equal(scheduleFor(edited,'emp-001','2026-10-12').id,'midday');
  assert.equal(edited.rotationRanges.length,2);assert.equal(rotationRangeSnapshot(edited.rotationRanges,'emp-001').length,2);
});
test('Analytics reads ranges across year snapshots and full reset clears temporary patterns too',()=>{
  const s=fixture(),after={...s,...applyRotationDrafts(s,'ops',[change()])};
  const snap=scopedAnalyticsState(after,{year:2026,role:'admin'}),model=aggregateAnalytics(snap,resolveAnalyticsDays(snap),'2026-10','month',null,{includeEarlier:true});
  assert.equal(model.people.find(p=>p.id==='emp-001').midday,0);assert.equal(model.people.find(p=>p.id==='emp-001').lead,30);assert.equal(model.people.find(p=>p.id==='emp-001').vacation,1);
  const reset=applyRotationDrafts(after,'ops',[{profileId:'emp-001',action:'reset'}]);assert.equal(reset.rotationRanges.length,0);assert.equal(reset.rotationVersions.length,0);
});

test('container-saved Lead ranges resolve in assigned child teams and expire without touching later history',()=>{
  const s=structuredClone(seedState);s.departments=[{id:'unit',name:'Video Unit',isContainer:true},{id:'edit',name:'Video Edit',parentDepartmentId:'unit'},{id:'motion',name:'Motion Graphics',parentDepartmentId:'unit'}];
  s.profiles=[{id:'yasser',name:'Yasser',departmentId:'edit'},{id:'omar',name:'Omar',departmentId:'edit',departmentIds:['edit','motion']}];
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-11-01',pattern:Array(7).fill('night')}));s.departmentLeadRotations=[{id:'nov',departmentId:'edit',effectiveStart:'2026-11-01',pattern:Array(7).fill('yasser')}];s.departmentLeads=[];s.scheduleOverrides=[];
  s.rotationRanges=[{id:'old-parent',revision:1,profileId:'yasser',departmentId:'unit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:Array(7).fill('morning'),leadDays:[true,true,true,true,true,false,false]},
    {id:'old-hybrid',revision:2,profileId:'omar',departmentId:'unit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:Array(7).fill('morning'),leadDays:[false,false,false,false,false,true,true]}];
  const before=structuredClone(s);
  assert.equal(departmentLeadForDate(s,'edit','2026-10-05').profile.id,'yasser');assert.equal(departmentLeadForDate(s,'motion','2026-10-05').profile,null);
  assert.equal(departmentLeadForDate(s,'edit','2026-10-10').profile.id,'omar');assert.equal(departmentLeadForDate(s,'motion','2026-10-10').profile.id,'omar');
  assert.equal(departmentLeadForDate(s,'edit','2026-11-02').profile.id,'yasser');assert.equal(scheduleFor(s,'yasser','2026-11-02').id,'night');assert.deepEqual(s,before);
  const snapshot=scopedAnalyticsState(s,{year:2026,departmentId:'edit',role:'lead',profileId:'yasser'});
  assert.equal(snapshot.rotationRanges[0].departmentId,null);assert.deepEqual(snapshot.rotationRanges[0].leadDepartmentIds,['edit']);
  assert.equal(departmentLeadForDate(snapshot,'edit','2026-10-05').profile.id,'yasser');
});

test('combined edits route independent weekly Leads to their own teams and preserve hybrid coverage elsewhere',()=>{
  const s=structuredClone(seedState);s.departments=[{id:'unit',name:'Video Unit'},{id:'edit',name:'Video Edit',parentDepartmentId:'unit'},{id:'motion',name:'Motion Graphics',parentDepartmentId:'unit'}];
  s.profiles=[{id:'a',departmentId:'edit'},{id:'b',departmentId:'motion'},{id:'h',departmentId:'edit',departmentIds:['edit','motion']}];s.rotationVersions=[];s.rotationRanges=[];s.departmentLeads=[];s.scheduleOverrides=[];
  s.departmentLeadRotations=[{id:'mh',departmentId:'motion',effectiveStart:'2026-10-01',pattern:Array(7).fill('h')}];
  const applied=applyRotationDrafts(s,'unit',[{profileId:'a',leadDepartmentId:'edit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:Array(7).fill('morning'),leadDays:Array(7).fill(true)},
    {profileId:'b',leadDepartmentId:'motion',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:Array(7).fill('night'),leadDays:[true,false,false,false,false,false,false]}]);
  const state={...s,...applied};assert.equal(departmentLeadForDate(state,'edit','2026-10-05').profile.id,'a');assert.equal(departmentLeadForDate(state,'motion','2026-10-05').profile.id,'b');assert.equal(departmentLeadForDate(state,'motion','2026-10-06').profile.id,'h');
});

test('legacy container weekly history is inherited only by eligible teams until a later explicit team version',()=>{
  const s=structuredClone(seedState);s.departments=[{id:'unit',name:'Video Unit'},{id:'edit',name:'Video Edit',parentDepartmentId:'unit'},{id:'motion',name:'Motion Graphics',parentDepartmentId:'unit'}];s.profiles=[{id:'a',departmentId:'edit'},{id:'b',departmentId:'edit'},{id:'m',departmentId:'motion'}];s.departmentLeads=[];s.rotationRanges=[];
  s.departmentLeadRotations=[{id:'parent',departmentId:'unit',effectiveStart:'2026-10-01',pattern:Array(7).fill('a')},{id:'child',departmentId:'edit',effectiveStart:'2026-11-01',pattern:Array(7).fill('b')}];
  assert.equal(departmentLeadForDate(s,'edit','2026-10-05').profile.id,'a');assert.equal(departmentLeadForDate(s,'motion','2026-10-05').profile,null);assert.equal(departmentLeadForDate(s,'edit','2026-11-02').profile.id,'b');
  const snapshot=scopedAnalyticsState(s,{year:2026,departmentId:'edit',role:'lead',profileId:'a'});assert.equal(departmentLeadForDate(snapshot,'edit','2026-10-05').profile.id,'a');assert.ok(!JSON.stringify(snapshot.inheritedLeadRotations).includes('"unit"'));
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-10-01',pattern:Array(7).fill('morning')}));s.scheduleOverrides=[];
  const combined=scopedAnalyticsState(s,{year:2026,departmentId:'unit',role:'admin',profileId:'a'}),days=resolveAnalyticsDays(combined);
  assert.equal(days.find(d=>d.profileId==='a'&&d.date==='2026-11-02').statusId,'morning');assert.equal(days.find(d=>d.profileId==='b'&&d.date==='2026-11-02').statusId,'lead');
});

test('one copied range retains distinct hybrid Lead masks through resolution, primary editing and removal',()=>{
  const s=structuredClone(seedState);s.departments=[{id:'unit',name:'Video Unit'},{id:'edit',name:'Video Edit',parentDepartmentId:'unit'},{id:'motion',name:'Motion Graphics',parentDepartmentId:'unit'}];s.profiles=[{id:'h',departmentId:'edit',departmentIds:['edit','motion']}];s.rotationRanges=[];s.departmentLeadRotations=[];s.departmentLeads=[];s.scheduleOverrides=[];s.rotationVersions=[];
  const maps={edit:[true,false,false,false,false,false,false],motion:[false,true,false,false,false,false,false]};
  const applied=applyRotationDrafts(s,'unit',[{profileId:'h',leadDepartmentId:'edit',effectiveStart:'2026-11-01',pattern:Array(7).fill('morning'),leadDays:Array(7).fill(false),applyPrimary:false,alsoRange:{start:'2026-10-01',end:'2026-10-31'},alsoLeadDaysByDepartment:maps}]);const copied={...s,...applied};assert.equal(copied.rotationRanges.length,1);
  assert.equal(departmentLeadForDate(copied,'edit','2026-10-05').profile.id,'h');assert.equal(departmentLeadForDate(copied,'motion','2026-10-05').profile,null);assert.equal(departmentLeadForDate(copied,'motion','2026-10-06').profile.id,'h');
  const id=copied.rotationRanges[0].id,updated=applyRotationDrafts(copied,'unit',[{profileId:'h',leadDepartmentId:'edit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:Array(7).fill('night'),leadDays:[false,false,true,false,false,false,false],sourceRangeId:id}]);
  assert.equal(departmentLeadForDate({...s,...updated},'motion','2026-10-06').profile.id,'h');assert.equal(departmentLeadForDate({...s,...updated},'edit','2026-10-05').profile,null);
  const removed={...copied,rotationRanges:copied.rotationRanges.filter(r=>r.id!==id)};assert.equal(departmentLeadForDate(removed,'motion','2026-10-06').profile,null);
  const snapshot=scopedAnalyticsState(copied,{year:2026,departmentId:'edit',role:'lead',profileId:'h'});assert.deepEqual(Object.keys(snapshot.rotationRanges[0].leadDaysByDepartment),['edit']);
});
