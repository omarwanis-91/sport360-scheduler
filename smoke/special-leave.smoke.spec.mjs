import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
import {initializeDemoSpecialLeave,addDemoSpecialType,removeDemoSpecialType,submitDemoSpecialLeave,decideDemoSpecialLeave} from '../src/specialLeave.mjs';
import {scopedAnalyticsState} from '../src/analyticsLogic.mjs';

test.use({reducedMotion:'reduce'});
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  const s=structuredClone(seedState);s.scheduleOverrides=[];s.vacationRequests=[];s.departmentLeads=[];s.departmentLeadRotations=[];
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-11-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
  initializeDemoSpecialLeave(s);
  await page.addInitScript(s=>{if(!localStorage.getItem('sport360-scheduler-state'))localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));},s);await page.goto('/');
});
async function settings(page){await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('tab',{name:'Special Leave',exact:true}).click();}
async function requests(page){await page.getByRole('button',{name:'Requests',exact:true}).click();await page.getByRole('tab',{name:'Special Leave',exact:true}).click();}
async function addType(page,label){await settings(page);await page.locator('#special-type-form [name="label"]').fill(label);await page.getByRole('button',{name:'Add type',exact:true}).click();}
async function fillRequest(page,{person='emp-003',type='marriage',start='2026-12-05',end='2026-12-07'}={}){
  await page.getByRole('button',{name:'New Special Leave',exact:true}).click();const form=page.locator('#special-request-form');
  await form.locator('[name="profileId"]').selectOption(person);await form.locator('[name="typeId"]').selectOption(type);
  await form.getByLabel('Start date',{exact:true}).fill(start);await form.getByLabel('End date',{exact:true}).fill(end);return form;
}

test('Settings manages types without country rules or quotas, and removal persists',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await settings(page);
  await expect(page.locator('.special-type-row')).toHaveCount(3);await expect(page.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.locator('#settings-special-panel')).not.toContainText('allowance');
  await addType(page,'Bereavement');await expect(page.locator('.special-type-row')).toHaveCount(4);
  await page.getByRole('button',{name:'Remove Marriage',exact:true}).click();await expect(page.locator('.special-type-row')).toHaveCount(3);
  await page.reload();await settings(page);await expect(page.getByRole('button',{name:'Remove Marriage',exact:true})).toHaveCount(0);
  await page.getByText('Removed types',{exact:true}).click();await expect(page.locator('.special-removed-type')).toContainText('Marriage');
  await page.screenshot({path:'test-results/special-types-settings.png',fullPage:true});await page.setViewportSize({width:700,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const typeCount=(await stored(page)).specialLeave.types.length;await addType(page,'Marriage');
  await expect(page.getByRole('button',{name:'Remove Marriage',exact:true})).toHaveCount(1);
  expect((await stored(page)).specialLeave.types).toHaveLength(typeCount);expect(errors).toEqual([]);
});

test('long requests have no quota, preserve balances and restore prior shifts after type removal',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('sport360-scheduler-state'));s.scheduleOverrides=[{id:'prior',profileId:'emp-003',date:'2026-12-06',statusId:'weekend',note:'Keep original'}];localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));});await page.reload();
  await addType(page,'Compassionate');const initial=await stored(page),type=initial.specialLeave.types.find(t=>t.label==='Compassionate');
  await requests(page);const form=await fillRequest(page,{type:type.id,start:'2026-12-01',end:'2026-12-25'});
  await expect(form.locator('input')).toHaveCount(2);await expect(form).not.toContainText('Allowance');await expect(form.locator('[name="occasionDate"]')).toHaveCount(0);
  await form.getByRole('button',{name:'Submit Special Leave',exact:true}).click();await page.getByRole('button',{name:'Approve Special Leave',exact:true}).click();
  let s=await stored(page);expect(s.profiles).toEqual(initial.profiles);expect(s.vacationRequests).toEqual([]);expect(s.scheduleOverrides).toHaveLength(20);
  const requestId=s.specialLeave.requests[0].id;await page.locator('#close-drawer').click();await settings(page);await page.getByRole('button',{name:'Remove Compassionate',exact:true}).click();
  await requests(page);await page.getByRole('button',{name:'Approved',exact:true}).click();await page.locator(`[data-request-id="${requestId}"]`).click();
  await expect(page.locator('.drawer')).toContainText('Compassionate');await expect(page.locator('.drawer')).not.toContainText('allowance');
  await page.getByRole('button',{name:'Cancel Approved Leave',exact:true}).click();s=await stored(page);
  expect(s.scheduleOverrides).toEqual(initial.scheduleOverrides);expect(s.profiles).toEqual(initial.profiles);
  expect(s.specialLeave.requests[0].typeLabel).toBe('Compassionate');expect(errors).toEqual([]);
});

test('removing a type hides it from new requests while a recorded pending request can still be approved',async({page})=>{
  await requests(page);const form=await fillRequest(page);await form.getByRole('button',{name:'Submit Special Leave'}).click();const id=(await stored(page)).specialLeave.requests[0].id;
  await page.locator('#close-drawer').click();await settings(page);await page.getByRole('button',{name:'Remove Marriage',exact:true}).click();
  await requests(page);await page.getByRole('button',{name:'New Special Leave',exact:true}).click();
  await expect(page.locator('[name="typeId"] option[value="marriage"]')).toHaveCount(0);await page.locator('#close-drawer').click();
  await page.locator(`[data-request-id="${id}"]`).click();await page.getByRole('button',{name:'Approve Special Leave'}).click();
  await page.locator('#close-drawer').click();await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#schedule-start-date').fill('2026-12-05');
  await expect(page.locator('.shift-cell[data-profile-id="emp-003"][data-date="2026-12-05"]')).toContainText('Weekend');const cell=page.locator('.shift-cell[data-profile-id="emp-003"][data-date="2026-12-07"]');await expect(cell).toContainText('Marriage Leave');await cell.click();
  await expect(page.getByRole('button',{name:'Clear Override',exact:true})).toBeDisabled();await expect(page.locator('[name="note"]')).toHaveValue('Special Leave request');
});

test('employee requests and profile history remain private, with lead replacement on approval',async({page})=>{
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('sport360-scheduler-state'));s.departmentLeads=[{id:'lead',departmentId:'support',profileId:'emp-004',date:'2026-12-01'}];localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));});await page.reload();
  await page.locator('#user-switcher').selectOption('user-employee');await requests(page);const form=await fillRequest(page,{person:'emp-004',type:'paternity',start:'2026-12-01',end:'2026-12-02'});
  await expect(form.locator('[name="profileId"] option')).toHaveCount(1);await form.getByRole('button',{name:'Submit Special Leave'}).click();await expect(page.getByRole('button',{name:'Approve Special Leave'})).toHaveCount(0);
  await page.locator('#close-drawer').click();await page.locator('#user-switcher').selectOption('user-admin');await requests(page);await page.locator('.request-row[data-request-id]').click();await page.getByRole('button',{name:'Approve Special Leave'}).click();
  await expect(page.locator('.lead-choice-grid')).toBeVisible();await page.getByRole('button',{name:/Skip/}).click();await page.locator('#close-drawer').click();
  await page.locator('#user-switcher').selectOption('user-employee');await page.getByRole('button',{name:'My Profile',exact:true}).click();
  await page.locator('#my-profile-leave-tab').click();await expect(page.locator('.profile-special-leave')).toContainText('Paternity');await expect(page.locator('.profile-special-leave')).not.toContainText('available');
  await page.locator('#my-profile-schedule-tab').click();await page.locator('[data-calendar-next]').click();await expect(page.locator('.month-day[data-date="2026-12-01"]')).toHaveClass(/special_paternity/);
  await page.screenshot({path:'test-results/special-history-profile.png',fullPage:true});
  await page.locator('#my-profile-leave-tab').click();await page.locator('.profile-special-leave').getByRole('button',{name:'View requests'}).click();await page.getByRole('button',{name:'All',exact:true}).click();await expect(page.locator('.request-row[data-request-id]')).toHaveCount(1);
});

test('no active types blocks submission and dates clamp forward without a rules section',async({page})=>{
  await settings(page);for(const name of ['Marriage','Maternity','Paternity'])await page.getByRole('button',{name:`Remove ${name}`,exact:true}).click();
  await requests(page);await page.getByRole('button',{name:'New Special Leave',exact:true}).click();const form=page.locator('#special-request-form');
  await expect(form).toContainText('Choose an available Special Leave type');await expect(form.getByRole('button',{name:'Submit Special Leave'})).toBeDisabled();
  await form.getByLabel('Start date',{exact:true}).fill('2026-12-20');await expect(form.getByLabel('End date',{exact:true})).toHaveValue('2026-12-20');await expect(form.getByLabel('End date',{exact:true})).toHaveAttribute('min','2026-12-20');
});

test('remote type management preserves errors and uses the simple request RPC and dynamic status mapping',async({page})=>{
  const base='https://special-test.supabase.co',calls=[],s=structuredClone(seedState);s.profiles=s.profiles.slice(0,1);s.scheduleOverrides=[];
  s.rotationVersions=[{id:'rotation',profileId:'emp-001',effectiveStart:'2026-11-01',pattern:Array(7).fill('morning')}];initializeDemoSpecialLeave(s);let fail=true;
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({demoMode:false,supabaseUrl:base,supabaseAnonKey:'test-key'})};`}));
  await page.evaluate(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Date.now()+3600000,user:{id:'user-admin',email:'admin@company.test'}})));
  await page.route(`${base}/rest/v1/**`,async route=>{
    const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1),arg=request.method()==='POST'?request.postDataJSON():{};
    if(['add_special_leave_type','remove_special_leave_type','submit_special_leave_request','decide_special_leave_request'].includes(name))calls.push({name,arg});
    const statuses=()=>s.statuses.map(st=>({...st}));
    if(name==='get_special_leave')return route.fulfill({json:s.specialLeave});
    if(name==='get_schedule_analytics')return route.fulfill({json:scopedAnalyticsState(s,{year:arg.p_year,departmentId:arg.p_department_id,role:'admin'})});
    if(name==='add_special_leave_type'||name==='remove_special_leave_type'){
      if(fail)return route.fulfill({status:403,json:{message:'Type permission rejected'}});
      if(name==='add_special_leave_type')addDemoSpecialType(s,arg.p_label);else removeDemoSpecialType(s,arg.p_type);
      return route.fulfill({json:{specialLeave:s.specialLeave,statuses:statuses()}});
    }
    if(name==='submit_special_leave_request'||name==='decide_special_leave_request'){
      const row=name==='submit_special_leave_request'?submitDemoSpecialLeave(s,{profileId:arg.p_profile,typeId:arg.p_type,startDate:arg.p_start,endDate:arg.p_end,note:arg.p_note}):decideDemoSpecialLeave(s,arg.p_request,arg.p_decision);
      return route.fulfill({json:{requestId:row.id,profileId:row.profileId,specialLeave:s.specialLeave,overrides:s.scheduleOverrides.map(o=>({id:o.id,profile_id:o.profileId,shift_date:o.date,status_id:o.statusId,note:o.note}))}});
    }
    const tables={departments:[{id:'ops',name:'Operations'}],user_roles:[{user_id:'user-admin',role:'admin'}],employee_profiles:[{id:'emp-001',user_id:'user-admin',department_id:'ops',full_name:'Omar Wanis',email:'admin@company.test',employee_code:'A',title:'Manager',yearly_vacation_days:24,remaining_vacation_days:22,annual_balance_year:2026}],shift_statuses:statuses(),rotation_versions:[{id:'rotation',profile_id:'emp-001',effective_start:'2026-11-01',pattern:Array(7).fill('morning')}]};return route.fulfill({json:tables[name]||[]});
  });await page.reload();await addType(page,'Bereavement');await expect(page.locator('.app-notice.error')).toContainText('Type permission rejected');await expect(page.locator('#special-type-form [name="label"]')).toHaveValue('Bereavement');
  fail=false;await page.getByRole('button',{name:'Add type',exact:true}).click();const type=s.specialLeave.types.find(t=>t.label==='Bereavement');
  await requests(page);const form=await fillRequest(page,{person:'emp-001',type:type.id});await form.getByRole('button',{name:'Submit Special Leave'}).click();await page.getByRole('button',{name:'Approve Special Leave'}).click();
  await page.locator('#close-drawer').click();await settings(page);await page.getByRole('button',{name:'Remove Bereavement',exact:true}).click();
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#schedule-start-date').fill('2026-12-05');await expect(page.locator('.shift-cell[data-profile-id="emp-001"][data-date="2026-12-05"]')).toContainText('Bereavement Leave');
  const submission=calls.find(c=>c.name==='submit_special_leave_request');expect(submission.arg).toEqual({p_profile:'emp-001',p_type:type.id,p_start:'2026-12-05',p_end:'2026-12-07',p_note:''});
  await page.getByRole('button',{name:'Analytics',exact:true}).click();await page.locator('#analytics-month').selectOption('12');await expect(page.locator('.analytics-people')).toContainText('Special Leave');
});

 test('Marriage is green in Scheduler and My Profile while Special Leave preserves weekends',async({page})=>{
  await requests(page);const form=await fillRequest(page,{person:'emp-004',start:'2026-12-04',end:'2026-12-07'});await expect(form).toContainText('Scheduled weekends stay unchanged');
  await form.getByRole('button',{name:'Submit Special Leave'}).click();await page.getByRole('button',{name:'Approve Special Leave'}).click();
  expect((await stored(page)).specialLeave.requests[0].chargedDates).toEqual(['2026-12-04','2026-12-07']);await page.locator('#close-drawer').click();
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#department-select').selectOption('support');await page.locator('#schedule-start-date').fill('2026-12-04');
  const leave=page.locator('.shift-cell[data-profile-id="emp-004"][data-date="2026-12-04"]');await expect(leave).toHaveClass(/special_marriage/);expect(await leave.evaluate(el=>getComputedStyle(el).getPropertyValue('--status-accent').trim())).toBe('#7edc98');
  await expect(page.locator('.shift-cell[data-profile-id="emp-004"][data-date="2026-12-05"]')).toHaveClass(/weekend/);
  await page.screenshot({path:'test-results/marriage-weekend-scheduler.png',animations:'disabled'});
  await page.locator('#user-switcher').selectOption('user-employee');await page.getByRole('button',{name:'My Profile',exact:true}).click();await page.locator('[data-calendar-next]').click();
  await expect(page.locator('.month-day[data-date="2026-12-04"]')).toHaveClass(/special_marriage/);await expect(page.locator('.month-day[data-date="2026-12-05"]')).toHaveClass(/weekend/);
 });

 test('a weekend-only Special Leave request cannot be submitted',async({page})=>{
  await requests(page);const form=await fillRequest(page,{start:'2026-12-05',end:'2026-12-06'});await expect(form).toContainText('no eligible days');await expect(form.getByRole('button',{name:'Submit Special Leave'})).toBeDisabled();
 });
