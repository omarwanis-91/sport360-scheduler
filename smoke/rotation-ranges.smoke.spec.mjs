import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
test.use({reducedMotion:'reduce'});
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  const s=structuredClone(seedState);s.rotationRanges=[];s.vacationRequests=[];
  s.rotationVersions=s.profiles.flatMap(p=>[{id:`nov-${p.id}`,profileId:p.id,effectiveStart:'2026-11-01',pattern:Array(7).fill('morning')},{id:`dec-${p.id}`,profileId:p.id,effectiveStart:'2026-12-01',pattern:Array(7).fill('night')}]);
  s.departmentLeads=[];s.departmentLeadRotations=[{id:'lead',departmentId:'ops',effectiveStart:'2026-11-01',pattern:['emp-002','emp-002','emp-002','emp-002','emp-002','emp-001','emp-001']}];
  s.scheduleOverrides=[{id:'annual',profileId:'emp-001',date:'2026-10-15',statusId:'vacation',note:'Keep leave'}];
  await page.addInitScript(s=>{if(!localStorage.getItem('sport360-scheduler-state'))localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));},s);await page.goto('/');
  await page.getByRole('button',{name:'Rotations',exact:true}).click();
});
test('unchanged displayed patterns backfill October only and keep saved November/December and leave intact',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));const before=await stored(page);
  await expect(page.locator('#save-rotation-edit')).toBeDisabled();await page.getByRole('button',{name:'Also apply to range',exact:true}).click();
  const form=page.locator('#rotation-range-form');await form.locator('[name="startDate"]').fill('2026-10-01');await form.locator('[name="endDate"]').fill('2026-10-31');
  await form.getByRole('button',{name:'Stage range',exact:true}).click();await expect(page.locator('.rotation-dirty-marker')).toHaveCount(3);
  expect((await stored(page)).rotationRanges).toEqual([]);await page.locator('#save-rotation-edit').click();
  await expect(page.locator('.app-notice.success')).toContainText('Saved');const after=await stored(page);
  expect(after.rotationVersions).toEqual(before.rotationVersions);expect(after.departmentLeadRotations).toEqual(before.departmentLeadRotations);expect(after.scheduleOverrides).toEqual(before.scheduleOverrides);expect(after.profiles).toEqual(before.profiles);
  expect(after.rotationRanges).toHaveLength(3);expect(after.rotationRanges.every(r=>r.effectiveStart==='2026-10-01'&&r.effectiveEnd==='2026-10-31'&&r.pattern.every(s=>s==='night'))).toBe(true);
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#schedule-start-date').fill('2026-10-14');
  await expect(page.locator('.shift-cell[data-profile-id="emp-001"][data-date="2026-10-14"]')).toContainText('Night');
  await expect(page.locator('.shift-cell[data-profile-id="emp-001"][data-date="2026-10-15"]')).toContainText('Annual');
  await page.locator('#schedule-start-date').fill('2026-11-02');await expect(page.locator('.shift-cell[data-profile-id="emp-003"][data-date="2026-11-02"]')).toContainText('Morning');
  await page.locator('#schedule-start-date').fill('2026-12-02');await expect(page.locator('.shift-cell[data-profile-id="emp-003"][data-date="2026-12-02"]')).toContainText('Night');expect(errors).toEqual([]);
  await page.getByRole('button',{name:'Analytics',exact:true}).click();await page.locator('#analytics-earlier-history').click();await page.locator('#analytics-month').selectOption('10');await expect(page.locator('.analytics-kpi').first().locator('strong')).toHaveText('92');
});
test('an optional personal end stages a temporary edit and supports editing/removing its saved range',async({page})=>{
  const before=await stored(page);await page.locator('[data-rotation-person="emp-003"] .rotation-person-open').click();
  await page.locator('#rotation-form [name="effectiveStart"]').fill('2026-10-01');await page.locator('#rotation-form [name="effectiveEnd"]').fill('2026-10-31');
  await page.locator('[data-pattern-day="0"][data-pattern-status="midday"]').click();await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();
  await expect(page.locator('.app-notice.success')).toContainText('Saved');let s=await stored(page);expect(s.rotationVersions).toEqual(before.rotationVersions);expect(s.rotationRanges).toHaveLength(1);
  await page.locator('[data-rotation-person="emp-003"] .rotation-person-open').click();await page.getByText('Saved date ranges',{exact:true}).click();
  await page.locator('[data-edit-rotation-range]').click();await page.locator('#rotation-form [name="effectiveEnd"]').fill('2026-10-15');await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();
  await expect.poll(async()=>(await stored(page)).rotationRanges[0].effectiveEnd).toBe('2026-10-15');s=await stored(page);expect(s.rotationRanges).toHaveLength(1);
  await page.locator('[data-rotation-person="emp-003"] .rotation-person-open').click();await page.getByText('Saved date ranges',{exact:true}).click();await page.locator('[data-open-drawer="rotation-range-remove"]').click();await page.getByRole('button',{name:'Remove range',exact:true}).click();
  await expect.poll(async()=>(await stored(page)).rotationRanges.length).toBe(0);expect((await stored(page)).rotationVersions).toEqual(before.rotationVersions);
});
test('page end limits changed people, additional ranges use pending patterns, and end dates clamp forward',async({page})=>{
  await page.locator('#rotation-edit-effective-start').fill('2026-10-01');await page.locator('#rotation-edit-effective-end').fill('2026-10-31');
  await page.locator('[data-rotation-person="emp-003"] .rotation-person-open').click();await page.locator('[data-pattern-day="1"][data-pattern-status="midday"]').click();await page.locator('#also-person-rotation-range').click();
  const form=page.locator('#rotation-range-form');await expect(form.locator('[name="rangeProfileId"]')).toHaveCount(1);
  await form.locator('[name="startDate"]').fill('2026-09-01');await form.locator('[name="endDate"]').fill('2026-09-30');await form.getByRole('button',{name:'Stage range'}).click();
  await page.locator('#save-rotation-edit').click();await expect.poll(async()=>(await stored(page)).rotationRanges.length).toBe(2);
  const ranges=(await stored(page)).rotationRanges;expect(ranges.every(r=>r.pattern[1]==='midday')).toBe(true);
  await page.locator('#rotation-edit-effective-start').fill('2026-12-20');await expect(page.locator('#rotation-edit-effective-end')).toHaveValue('2026-12-20');
  await page.getByRole('button',{name:'Also apply to range',exact:true}).click();await page.locator('#rotation-range-form [name="endDate"]').fill('2026-12-01');await page.locator('#rotation-range-form [name="startDate"]').fill('2026-12-20');await expect(page.locator('#rotation-range-form [name="endDate"]')).toHaveValue('2026-12-20');
  await page.screenshot({path:'test-results/rotation-range-copy.png'});
});
test('Lead cannot backfill and Employee/preview cannot apply ranges',async({page})=>{
  await page.locator('#user-switcher').selectOption('user-lead');await page.getByRole('button',{name:'Rotations',exact:true}).click();await page.getByRole('button',{name:'Also apply to range',exact:true}).click();await expect(page.locator('#rotation-range-form [name="startDate"]')).toHaveAttribute('min','2026-11-30');
  await page.locator('#close-drawer').click();await page.locator('#user-switcher').selectOption('user-employee');await page.getByRole('button',{name:'Rotations',exact:true}).click();await expect(page.getByRole('button',{name:'Also apply to range',exact:true})).toHaveCount(0);
});

test('a Lead edits only the remaining dates of a range that has already started',async({page})=>{
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('sport360-scheduler-state'));s.rotationRanges=[{id:'active-range',revision:1,profileId:'emp-003',departmentId:'ops',effectiveStart:'2026-10-01',effectiveEnd:'2026-12-31',pattern:Array(7).fill('night'),leadDays:Array(7).fill(false)}];localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));});await page.reload();await page.locator('#user-switcher').selectOption('user-lead');await page.getByRole('button',{name:'Rotations',exact:true}).click();
  await page.locator('[data-rotation-person="emp-003"] .rotation-person-open').click();await expect(page.locator('#rotation-form [name="effectiveStart"]')).toHaveValue('2026-11-30');await expect(page.locator('#rotation-form [name="effectiveEnd"]')).toHaveValue('2026-12-31');
  await page.locator('[data-pattern-day="0"][data-pattern-status="midday"]').click();await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();await expect.poll(async()=>(await stored(page)).rotationRanges.length).toBe(2);
  const ranges=(await stored(page)).rotationRanges;expect(ranges.find(r=>r.id==='active-range').pattern).toEqual(Array(7).fill('night'));expect(ranges.find(r=>r.id!=='active-range').effectiveStart).toBe('2026-11-30');
});

test('remote bounded save uses the range RPC, retains failed drafts and never falls back to ongoing writes',async({page})=>{
  const base='https://rotation-ranges-test.supabase.co',calls=[];let fail=true,payload,ranges=[];
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({demoMode:false,supabaseUrl:base,supabaseAnonKey:'test-key'})};`}));
  await page.evaluate(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Date.now()+3600000,user:{id:'test-admin',email:'admin@test'}})));
  await page.route(`${base}/rest/v1/**`,async route=>{
    const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1);
    if(name==='get_rotation_ranges')return route.fulfill({json:{enabled:true,ranges}});
    if(name.startsWith('save_')&&name.includes('rotation'))calls.push(name);
    if(name==='save_bounded_rotation_drafts'){
      payload=request.postDataJSON();if(fail)return route.fulfill({status:409,json:{message:'Saved rotation ranges changed. Reload and review before saving.'}});
      const c=payload.p_changes[0];ranges=[{id:'saved-range',revision:1,profileId:'p',departmentId:'ops',effectiveStart:c.effectiveStart,effectiveEnd:c.effectiveEnd,pattern:c.pattern,leadDays:c.leadDays}];
      return route.fulfill({json:{rotations:[],lead_rotations:[],removed_rotation_ids:[],reset_profile_ids:[],rangeState:{enabled:true,ranges}}});
    }
    const tables={departments:[{id:'ops',name:'Operations'}],employee_profiles:[{id:'p',user_id:'test-admin',department_id:'ops',employee_code:'A',full_name:'Person A',email:'admin@test',title:'Manager',seniority_level:'manager',annual_balance_year:2026,yearly_vacation_days:21,remaining_vacation_days:21}],user_roles:[{user_id:'test-admin',role:'admin'}],shift_statuses:seedState.statuses,rotation_versions:[{id:'nov',profile_id:'p',effective_start:'2026-11-01',pattern:Array(7).fill('morning')},{id:'dec',profile_id:'p',effective_start:'2026-12-01',pattern:Array(7).fill('night')}]};
    return route.fulfill({json:tables[name]||[]});
  });await page.reload();await page.getByRole('button',{name:'Rotations',exact:true}).click();await page.locator('[data-rotation-person="p"] .rotation-person-open').click();
  await page.locator('#rotation-form [name="effectiveStart"]').fill('2026-10-01');await page.locator('#rotation-form [name="effectiveEnd"]').fill('2026-10-31');await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();
  await expect(page.locator('.app-notice.error')).toContainText('Saved rotation ranges changed');await expect(page.locator('.rotation-dirty-marker')).toHaveCount(1);
  expect(payload.p_changes[0]).toMatchObject({effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',expectedRanges:[]});
  fail=false;await page.locator('#save-rotation-edit').click();await expect(page.locator('.app-notice.success')).toContainText('Saved');expect(calls).toEqual(['save_bounded_rotation_drafts','save_bounded_rotation_drafts']);
});
