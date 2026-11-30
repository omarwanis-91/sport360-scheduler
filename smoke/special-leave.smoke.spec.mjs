import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
import {initializeDemoSpecialLeave,saveDemoSpecialPolicy,submitDemoSpecialLeave,decideDemoSpecialLeave} from '../src/specialLeave.mjs';

test.use({reducedMotion:'reduce'});
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  const s=structuredClone(seedState);
  s.profiles.forEach(p=>p.basedIn='EGY');s.scheduleOverrides=[];s.vacationRequests=[];s.departmentLeads=[];s.departmentLeadRotations=[];
  s.rotationVersions=s.profiles.map(p=>({id:p.id,profileId:p.id,effectiveStart:'2026-11-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
  initializeDemoSpecialLeave(s);
  await page.addInitScript(s=>{if(!localStorage.getItem('sport360-scheduler-state'))localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));},s);
  await page.goto('/');
});
async function configure(page,type='marriage',days=5,counting='calendar'){
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('tab',{name:'Special Leave',exact:true}).click();
  const form=page.locator(`.special-policy-form[data-type-id="${type}"][data-country="EGY"]`);
  await form.getByLabel('Configured',{exact:true}).check();
  await form.getByLabel('Days per occasion',{exact:true}).fill(String(days));
  await form.locator('[name=counting]').selectOption(counting);
  await form.getByRole('button',{name:/Save/}).click();
}
async function requests(page){await page.getByRole('button',{name:'Requests',exact:true}).click();await page.getByRole('tab',{name:'Special Leave',exact:true}).click();}
async function fillRequest(page,{person='emp-003',type='marriage',occasion='2026-12-05',start='2026-12-05',end='2026-12-07'}={}){
  await page.getByRole('button',{name:'New Special Leave',exact:true}).click();
  const form=page.locator('#special-request-form');
  await form.locator('[name=profileId]').selectOption(person);
  await form.locator('[name=typeId]').selectOption(type);
  const existing=form.locator('#special-existing-occasion option').filter({hasText:occasion});
  if(await existing.count())await form.locator('#special-existing-occasion').selectOption(await existing.first().getAttribute('value'));
  else await form.getByLabel('Occasion date',{exact:true}).fill(occasion);
  await form.getByLabel('Start date',{exact:true}).fill(start);
  await form.getByLabel('End date',{exact:true}).fill(end);
  return form;
}

test('country policies start blank, preserve other drafts and fit compact screens',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('tab',{name:'Special Leave',exact:true}).click();
  await expect(page.locator('.special-policy-form')).toHaveCount(9);
  await expect(page.locator('.special-policy-form [name="days"]:disabled')).toHaveCount(9);
  const uae=page.locator('.special-policy-form[data-type-id="maternity"][data-country="UAE"]');
  await uae.getByLabel('Configured',{exact:true}).check();await uae.getByLabel('Days per occasion',{exact:true}).fill('17');await uae.locator('[name=counting]').selectOption('working');
  await configure(page);
  await expect(uae.getByLabel('Days per occasion',{exact:true})).toHaveValue('17');
  expect((await stored(page)).specialLeave.policies.find(p=>p.typeId==='maternity'&&p.country==='UAE').allowanceDays).toBeNull();
  await page.screenshot({path:'test-results/special-policies.png',fullPage:true});
  await page.setViewportSize({width:700,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('approve, split and cancel preserve balances and restore the original schedule',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await configure(page);const original=(await stored(page)).profiles;
  await requests(page);const form=await fillRequest(page);
  await expect(form.locator('.special-impact-numbers')).toContainText('3');
  await form.getByRole('button',{name:'Submit Special Leave',exact:true}).click();
  await expect(page.locator('.drawer')).toContainText('3 days');
  await page.getByRole('button',{name:'Approve Special Leave',exact:true}).click();
  let s=await stored(page);expect(s.specialLeave.occasions[0].usedDays).toBe(3);
  expect(s.profiles).toEqual(original);expect(s.vacationRequests).toEqual([]);
  expect(s.scheduleOverrides.filter(o=>o.statusId==='special_marriage')).toHaveLength(3);
  await page.locator('#close-drawer').click();
  const second=await fillRequest(page,{start:'2026-12-08',end:'2026-12-08'});
  await expect(second.locator('#special-existing-occasion')).not.toHaveValue('');
  await second.getByRole('button',{name:'Submit Special Leave',exact:true}).click();await page.getByRole('button',{name:'Approve Special Leave',exact:true}).click();
  expect((await stored(page)).specialLeave.occasions[0].usedDays).toBe(4);
  await page.getByRole('button',{name:'Cancel Approved Leave',exact:true}).click();
  expect((await stored(page)).specialLeave.occasions[0].usedDays).toBe(3);
  await page.locator('#close-drawer').click();
  await page.getByRole('button',{name:'Approved',exact:true}).click();await page.locator('.request-row[data-request-id]').click();
  await page.getByRole('button',{name:'Cancel Approved Leave',exact:true}).click();
  s=await stored(page);expect(s.specialLeave.occasions[0].usedDays).toBe(0);expect(s.scheduleOverrides).toEqual([]);expect(s.profiles).toEqual(original);
  await page.screenshot({path:'test-results/special-cancellation.png'});
  expect(errors).toEqual([]);
});

test('employee has own requests only, manager approves with lead replacement and protected calendar labels',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await configure(page,'paternity',5,'working');
  await page.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    s.departmentLeads=[{id:'lead-day',departmentId:'support',profileId:'emp-004',date:'2026-12-01'}];
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));
  });await page.reload();
  await page.locator('#user-switcher').selectOption('user-employee');await requests(page);
  let form=await fillRequest(page,{person:'emp-004',type:'paternity',occasion:'2026-12-01',start:'2026-12-01',end:'2026-12-02'});
  await expect(form.locator('[name="profileId"] option')).toHaveCount(1);
  await form.getByRole('button',{name:'Submit Special Leave',exact:true}).click();
  await expect(page.getByRole('button',{name:'Approve Special Leave',exact:true})).toHaveCount(0);
  await page.locator('#close-drawer').click();await page.locator('#user-switcher').selectOption('user-admin');await requests(page);
  await page.locator('.request-row[data-request-id]').click();await page.getByRole('button',{name:'Approve Special Leave',exact:true}).click();
  await expect(page.locator('.drawer')).toContainText('Replacement lead');
  await page.getByRole('button',{name:/Skip/}).click();
  await page.locator('#close-drawer').click();
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();
  await page.locator('#department-select').selectOption('support');
  await page.locator('#schedule-start-date').fill('2026-12-01');
  const cell=page.locator('.shift-cell[data-profile-id="emp-004"][data-date="2026-12-01"]');
  await expect(cell).toContainText('Paternity Leave');await cell.click();
  await expect(page.getByRole('button',{name:'Clear Override',exact:true})).toBeDisabled();
  await expect(page.locator('[name="note"]')).toHaveValue('Special Leave request');
  await page.locator('#close-drawer').click();await page.getByRole('button',{name:'Analytics',exact:true}).click();
  await page.locator('#analytics-month').selectOption('12');
  await expect(page.locator('.analytics-people')).toContainText('Special Leave');
  expect(errors).toEqual([]);
});

test('unconfigured rules block submit and request date range clamps forward',async({page})=>{
  await requests(page);const form=await fillRequest(page);
  await expect(form).toContainText('Admin must configure');await expect(form.getByRole('button',{name:'Submit Special Leave'})).toBeDisabled();
  await form.getByLabel('Start date',{exact:true}).fill('2026-12-20');
  await expect(form.getByLabel('End date',{exact:true})).toHaveValue('2026-12-20');
  await expect(form.getByLabel('End date',{exact:true})).toHaveAttribute('min','2026-12-20');
});

test('remote RPC failures preserve edits and successful decisions normalize server schedule rows',async({page})=>{
  const base='https://special-test.supabase.co',calls=[];
  const s=structuredClone(seedState);s.profiles=s.profiles.slice(0,1);s.profiles[0].basedIn='EGY';s.scheduleOverrides=[];
  s.rotationVersions=[{id:'rotation',profileId:'emp-001',effectiveStart:'2026-11-01',pattern:Array(7).fill('morning')}];
  initializeDemoSpecialLeave(s);let fail=true;
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({demoMode:false,supabaseUrl:base,supabaseAnonKey:'test-key'})};`}));
  await page.evaluate(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Date.now()+3600000,user:{id:'user-admin',email:'admin@company.test'}})));
  await page.route(`${base}/rest/v1/**`,async route=>{
    const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1),arg=request.method()==='POST'?request.postDataJSON():{};
    if(['save_special_leave_policy','submit_special_leave_request','decide_special_leave_request'].includes(name))calls.push({name,arg});
    if(name==='get_special_leave')return route.fulfill({json:s.specialLeave});
    if(name==='save_special_leave_policy'){
      if(fail)return route.fulfill({status:403,json:{message:'Policy permission rejected'}});
      saveDemoSpecialPolicy(s,{typeId:arg.p_type,country:arg.p_country,allowanceDays:arg.p_days,countingMethod:arg.p_counting});return route.fulfill({json:s.specialLeave});
    }
    if(name==='submit_special_leave_request'||name==='decide_special_leave_request'){
      const row=name==='submit_special_leave_request'?submitDemoSpecialLeave(s,{profileId:arg.p_profile,typeId:arg.p_type,occasionDate:arg.p_occasion,startDate:arg.p_start,endDate:arg.p_end,note:arg.p_note}):decideDemoSpecialLeave(s,arg.p_request,arg.p_decision);
      return route.fulfill({json:{requestId:row.id,profileId:row.profileId,specialLeave:s.specialLeave,overrides:s.scheduleOverrides.map(o=>({id:o.id,profile_id:o.profileId,shift_date:o.date,status_id:o.statusId,note:o.note}))}});
    }
    const tables={departments:[{id:'ops',name:'Operations'}],user_roles:[{user_id:'user-admin',role:'admin'}],employee_profiles:[{id:'emp-001',user_id:'user-admin',department_id:'ops',full_name:'Omar Wanis',email:'admin@company.test',employee_code:'A',title:'Manager',based_in:'EGY',yearly_vacation_days:24,remaining_vacation_days:22,annual_balance_year:2026}],shift_statuses:s.statuses.map(st=>({...st})),rotation_versions:[{id:'rotation',profile_id:'emp-001',effective_start:'2026-11-01',pattern:Array(7).fill('morning')}]};
    return route.fulfill({json:tables[name]||[]});
  });await page.reload();
  await configure(page);await expect(page.locator('.app-notice.error')).toContainText('Policy permission rejected');
  const policy=page.locator('.special-policy-form[data-type-id="marriage"][data-country="EGY"]');
  await expect(policy.locator('[name="days"]')).toHaveValue('5');expect(s.specialLeave.policies[0].allowanceDays).toBeNull();
  fail=false;await policy.getByRole('button',{name:/Save/}).click();await requests(page);
  const form=await fillRequest(page,{person:'emp-001'});await form.getByRole('button',{name:'Submit Special Leave'}).click();
  await page.getByRole('button',{name:'Approve Special Leave'}).click();
  await expect(page.locator('.drawer')).toContainText('Marriage · approved');
  await page.locator('#close-drawer').click();await page.getByRole('button',{name:'Scheduler',exact:true}).click();
  await page.locator('#schedule-start-date').fill('2026-12-05');
  await expect(page.locator('.shift-cell[data-profile-id="emp-001"][data-date="2026-12-05"]')).toContainText('Marriage Leave');
  expect(calls.map(c=>c.name)).toEqual(['save_special_leave_policy','save_special_leave_policy','submit_special_leave_request','decide_special_leave_request']);
  expect(calls[2].arg).toMatchObject({p_profile:'emp-001',p_type:'marriage',p_occasion:'2026-12-05',p_start:'2026-12-05',p_end:'2026-12-07'});
});

test('own profile shows occasion usage and calendar labels while peer occasion notes stay private',async({page})=>{
  await page.evaluate(async()=>{
    const s=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    const {saveDemoSpecialPolicy,submitDemoSpecialLeave,decideDemoSpecialLeave}=await import('/assets/specialLeave.mjs');
    saveDemoSpecialPolicy(s,{typeId:'marriage',country:'EGY',allowanceDays:5,countingMethod:'calendar'});
    const own=submitDemoSpecialLeave(s,{profileId:'emp-004',typeId:'marriage',occasionDate:'2026-12-01',startDate:'2026-12-01',endDate:'2026-12-02',note:'Own marriage'});decideDemoSpecialLeave(s,own.id,'approved');
    const peer={...s.profiles.find(p=>p.id==='emp-004'),id:'emp-006',userId:'user-peer',name:'Peer Artist',email:'peer@test'};
    s.profiles.push(peer);s.users.push({id:'user-peer',profileId:peer.id,role:'employee',email:peer.email});
    const other=submitDemoSpecialLeave(s,{profileId:peer.id,typeId:'marriage',occasionDate:'2026-12-03',startDate:'2026-12-03',endDate:'2026-12-03',note:'Private peer occasion note'});decideDemoSpecialLeave(s,other.id,'approved');
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(s));
  });await page.reload();await page.locator('#user-switcher').selectOption('user-employee');
  await page.getByRole('button',{name:'My Profile',exact:true}).click();
  await expect(page.locator('.profile-special-leave')).toContainText('3 of 5 days available');
  await page.locator('[data-calendar-next]').click();
  const date=page.locator('.month-day[data-date="2026-12-01"]');
  await expect(date).toHaveClass(/special_marriage/);
  expect(await date.evaluate(el=>getComputedStyle(el).opacity)).toBe('0.95');
  await page.screenshot({path:'test-results/special-profile.png',fullPage:true});
  await page.locator('.profile-special-leave').getByRole('button',{name:'View requests'}).click();
  await page.getByRole('button',{name:'All',exact:true}).click();
  await expect(page.locator('.special-occasion-card')).toHaveCount(1);
  await expect(page.locator('.activity-list')).toHaveCount(0);
  await expect(page.locator('.request-row[data-request-id]')).toHaveCount(1);
  await expect(page.locator('main')).not.toContainText('Private peer occasion note');
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();await page.locator('#schedule-start-date').fill('2026-12-03');
  await page.locator('.shift-cell[data-profile-id="emp-006"][data-date="2026-12-03"]').click();
  await expect(page.locator('.drawer')).toContainText('Marriage Leave');
  await expect(page.locator('.drawer')).not.toContainText('Private peer occasion note');
  await expect(page.getByRole('button',{name:'View Special Leave request'})).toHaveCount(0);
});
