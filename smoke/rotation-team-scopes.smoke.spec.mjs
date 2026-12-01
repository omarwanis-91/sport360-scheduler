import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'));
  const s=structuredClone(seedState);s.departments=[{id:'unit',name:'Video Unit',isContainer:true},{id:'edit',name:'Video Edit',parentDepartmentId:'unit'},{id:'motion',name:'Motion Graphics',parentDepartmentId:'unit'}];
  const members=[['Omar Wanis',['edit','motion']],['Yasser Abdelglil',['edit']],['Ahmed Sohsah',['motion']],['Abdelrahman Medhat',['edit']],['Bassma Gad',['motion']]];
  s.profiles.forEach((p,i)=>{p.name=members[i][0];p.departmentId=members[i][1][0];p.departmentIds=members[i][1];p.basedIn='EGY';});
  const weekdays=['morning','morning','morning','morning','morning','weekend','weekend'];
  s.rotationVersions=s.profiles.flatMap(p=>[{id:`nov-${p.id}`,profileId:p.id,effectiveStart:'2026-11-01',pattern:weekdays},{id:`dec-${p.id}`,profileId:p.id,effectiveStart:'2026-12-01',pattern:Array(7).fill('night')}]);
  s.departmentLeads=[];s.departmentLeadRotations=[{id:'edit-nov',departmentId:'edit',effectiveStart:'2026-11-01',pattern:['emp-002','emp-002','emp-002','emp-002','emp-002','','']},{id:'motion-nov',departmentId:'motion',effectiveStart:'2026-11-01',pattern:['emp-003','emp-003','emp-003','emp-003','emp-003','','']}];
  s.rotationRanges=[{id:'legacy-yasser',revision:1,profileId:'emp-002',departmentId:'unit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:weekdays,leadDays:[true,true,true,true,true,false,false]},
    {id:'legacy-omar',revision:2,profileId:'emp-001',departmentId:'unit',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',pattern:['weekend','weekend','weekend','weekend','weekend','morning','morning'],leadDays:[false,false,false,false,false,true,true]}];
  s.vacationRequests=[];s.scheduleOverrides=[{id:'keep-leave',profileId:'emp-002',date:'2026-10-12',statusId:'vacation'}];
  await page.addInitScript(s=>{if(!localStorage.getItem('sport360-scheduler-state'))localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));},s);
  await page.goto('/');await page.getByRole('button',{name:'Rotations',exact:true}).click();await page.locator('#department-select').selectOption('unit');await page.locator('#rotation-edit-effective-start').fill('2026-10-01');await page.locator('#rotation-edit-effective-end').fill('2026-10-31');
});
const cell=(page,id,day)=>page.locator(`.rotation-cell[data-profile-id="${id}"][data-weekday="${day}"] .shift-label`);
const shift=(page,id,date)=>page.locator(`.shift-cell[data-profile-id="${id}"][data-date="${date}"]`);

test('existing container ranges agree in combined/leaf rotations and Scheduler without rewriting any data',async({page})=>{
  const before=await stored(page);
  await expect(cell(page,'emp-002',0)).toHaveText('Lead');await expect(cell(page,'emp-001',5)).toHaveText('Lead');
  await page.locator('#department-select').selectOption('edit');await expect(cell(page,'emp-002',0)).toHaveText('Lead');await expect(cell(page,'emp-001',5)).toHaveText('Lead');
  await expect(page.locator('[data-rotation-person="emp-004"] .rotation-person-meta')).toContainText('Not active on page date');
  await page.locator('#department-select').selectOption('motion');await expect(cell(page,'emp-001',5)).toHaveText('Lead');
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#department-select').selectOption('edit');await page.locator('#schedule-start-date').fill('2026-10-05');
  await expect(shift(page,'emp-002','2026-10-05').locator('.shift-label')).toHaveText('Lead');await expect(shift(page,'emp-001','2026-10-10').locator('.shift-label')).toHaveText('Lead');
  await page.locator('#schedule-start-date').fill('2026-10-12');await expect(shift(page,'emp-002','2026-10-12')).toContainText('Annual');
  await page.locator('#department-select').selectOption('motion');await page.locator('#schedule-start-date').fill('2026-10-05');await expect(shift(page,'emp-001','2026-10-10').locator('.shift-label')).toHaveText('Lead');
  await page.locator('#schedule-start-date').fill('2026-11-02');await expect(shift(page,'emp-003','2026-11-02').locator('.shift-label')).toHaveText('Lead');
  const after=await stored(page);expect(after.rotationRanges).toEqual(before.rotationRanges);expect(after.rotationVersions).toEqual(before.rotationVersions);expect(after.scheduleOverrides).toEqual(before.scheduleOverrides);
});

test('two teams can save their own Lead on the same weekdays from Video Unit',async({page})=>{
  const before=await stored(page);await page.locator('#rotation-edit-effective-start').fill('2026-09-01');await page.locator('#rotation-edit-effective-end').fill('2026-09-30');
  for(const id of ['emp-002','emp-003']){
    await page.locator(`[data-rotation-person="${id}"] .rotation-person-open`).click();
    for(let day=0;day<5;day++)await page.locator(`[data-pattern-day="${day}"][data-pattern-status="lead"]`).click();
    await page.locator('#rotation-done').click();
  }
  await expect(cell(page,'emp-002',0)).toHaveText('Lead');await expect(cell(page,'emp-003',0)).toHaveText('Lead');await page.locator('#save-rotation-edit').click();await expect(page.locator('.app-notice.success')).toContainText('Saved');
  const after=await stored(page),added=after.rotationRanges.filter(r=>r.effectiveStart==='2026-09-01');expect(added).toHaveLength(2);expect(added.map(r=>r.departmentId).sort()).toEqual(['edit','motion']);expect(after.rotationVersions).toEqual(before.rotationVersions);expect(after.scheduleOverrides).toEqual(before.scheduleOverrides);
  await page.locator('#department-select').selectOption('edit');await expect(cell(page,'emp-002',0)).toHaveText('Lead');await page.locator('#department-select').selectOption('motion');await expect(cell(page,'emp-003',0)).toHaveText('Lead');
});

test('hybrid Lead team is explicit and copying unchanged patterns targets the selected real teams',async({page})=>{
  await page.locator('[data-rotation-person="emp-001"] .rotation-person-open').click();await expect(page.locator('#rotation-lead-team option')).toHaveCount(2);await page.screenshot({path:'test-results/rotation-team-editor.png',animations:'disabled'});await page.locator('#rotation-lead-team').selectOption('motion');
  await page.locator('[data-pattern-day="0"][data-pattern-status="morning"]').click();await page.locator('[data-pattern-day="0"][data-pattern-status="lead"]').click();await expect(page.locator('#rotation-lead-team')).toBeDisabled();await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();await expect(page.locator('.app-notice.success')).toContainText('Saved');
  const s=await stored(page);expect(s.rotationRanges.filter(r=>!r.id.startsWith('legacy')).at(-1).departmentId).toBe('motion');expect(s.rotationRanges.filter(r=>r.id.startsWith('legacy'))).toHaveLength(2);
  await page.locator('#department-select').selectOption('edit');await expect(cell(page,'emp-002',0)).toHaveText('Lead');await expect(cell(page,'emp-001',5)).toHaveText('Lead');await page.locator('#department-select').selectOption('motion');await expect(cell(page,'emp-001',0)).toHaveText('Lead');
  await page.locator('#department-select').selectOption('unit');await page.getByRole('button',{name:'Also apply to range',exact:true}).click();await expect(page.getByRole('combobox',{name:'Lead team for Omar Wanis'})).toHaveCount(0);await page.screenshot({path:'test-results/automatic-team-copy.png',animations:'disabled'});
  await page.locator('#rotation-range-form [name="startDate"]').fill('2026-08-01');await page.locator('#rotation-range-form [name="endDate"]').fill('2026-08-31');await page.getByRole('button',{name:'Stage range',exact:true}).click();await page.locator('#save-rotation-edit').click();await expect(page.locator('.app-notice.success')).toContainText('Saved');
  const copy=(await stored(page)).rotationRanges.filter(r=>r.effectiveStart==='2026-08-01');expect(copy).toHaveLength(5);expect(copy.every(r=>r.departmentId!=='unit')).toBe(true);expect(Object.keys(copy.find(r=>r.profileId==='emp-001').leadDaysByDepartment).sort()).toEqual(['edit','motion']);
});
test('remote combined save uses one atomic scoped RPC and keeps failed drafts',async({page})=>{
  const base='https://rotation-ranges-test.supabase.co',calls=[];let fail=true,payload,ranges=[];
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({demoMode:false,supabaseUrl:base,supabaseAnonKey:'test-key'})};`}));
  await page.evaluate(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Date.now()+3600000,user:{id:'test-admin',email:'admin@test'}})));
  await page.route(`${base}/rest/v1/**`,async route=>{
    const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1);
    if(name==='get_rotation_ranges')return route.fulfill({json:{enabled:true,teamScopes:true,ranges,inheritedLeads:[]}});
    if(name.startsWith('save_')&&name.includes('rotation'))calls.push(name);
    if(name==='save_scoped_rotation_drafts'){
      payload=request.postDataJSON();if(fail)return route.fulfill({status:409,json:{message:'Saved rotation ranges changed. Reload and review before saving.'}});
      const c=payload.p_changes[0];ranges=[{id:'saved-range',revision:1,profileId:'p',departmentId:'ops',effectiveStart:c.effectiveStart,effectiveEnd:c.effectiveEnd,pattern:c.pattern,leadDays:c.leadDays}];
      return route.fulfill({json:{rotations:[],lead_rotations:[],removed_rotation_ids:[],reset_profile_ids:[],rangeState:{enabled:true,ranges}}});
    }
    const tables={departments:[{id:'unit',name:'Video Unit',is_container:true},{id:'ops',name:'Video Edit',parent_department_id:'unit'}],employee_profiles:[{id:'p',user_id:'test-admin',department_id:'ops',employee_code:'A',full_name:'Person A',email:'admin@test',title:'Manager',seniority_level:'manager',annual_balance_year:2026,yearly_vacation_days:21,remaining_vacation_days:21}],user_roles:[{user_id:'test-admin',role:'admin'}],shift_statuses:seedState.statuses,rotation_versions:[{id:'nov',profile_id:'p',effective_start:'2026-11-01',pattern:Array(7).fill('morning')},{id:'dec',profile_id:'p',effective_start:'2026-12-01',pattern:Array(7).fill('night')}]};
    return route.fulfill({json:tables[name]||[]});
  });await page.reload();await page.getByRole('button',{name:'Rotations',exact:true}).click();await page.locator('[data-rotation-person="p"] .rotation-person-open').click();
  await page.locator('#rotation-form [name="effectiveStart"]').fill('2026-10-01');await page.locator('#rotation-form [name="effectiveEnd"]').fill('2026-10-31');await page.locator('#rotation-done').click();await page.locator('#save-rotation-edit').click();
  await expect(page.locator('.app-notice.error')).toContainText('Saved rotation ranges changed');await expect(page.locator('.rotation-dirty-marker')).toHaveCount(1);
  expect(payload.p_department_id).toBe('unit');expect(payload.p_changes[0]).toMatchObject({leadDepartmentId:'ops',effectiveStart:'2026-10-01',effectiveEnd:'2026-10-31',expectedRanges:[]});
  fail=false;await page.locator('#save-rotation-edit').click();await expect(page.locator('.app-notice.success')).toContainText('Saved');expect(calls).toEqual(['save_scoped_rotation_drafts','save_scoped_rotation_drafts']);
});
