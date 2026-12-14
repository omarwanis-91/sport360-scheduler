import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    const canvas=document.createElement('canvas');canvas.width=120;canvas.height=400;
    const context=canvas.getContext('2d');context.fillStyle='#ae6d79';context.fillRect(0,0,120,400);
    state.profiles.forEach(p=>p.basedIn='EGY');
    state.profiles.find(p=>p.id==='emp-003').photo=canvas.toDataURL('image/png');
    state.lowDayCredits=[];state.publicHolidays=[];
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
  });await page.reload();
});
test('photo previews stay round and large for saved portraits and newly selected landscape photos',async({page})=>{
  await page.getByRole('button',{name:'Team',exact:true}).click();
  await page.locator('.hierarchy-person[data-profile-id="emp-003"]').click();
  await page.getByRole('button',{name:'Edit Profile',exact:true}).click();
  const preview=page.locator('#photo-preview');
  const check=async()=>{
    const frame=await preview.boundingBox(),image=await preview.locator('img').boundingBox();
    await expect(preview).toHaveCSS('width','88px');await expect(preview).toHaveCSS('height','88px');
    expect(Math.abs(frame.width-frame.height)).toBeLessThan(1);
    expect(image.width).toBeGreaterThanOrEqual(frame.width-3);expect(image.height).toBeGreaterThanOrEqual(frame.height-3);
    expect(Math.abs(image.width-image.height)).toBeLessThan(1);
    await expect(preview.locator('img')).toHaveCSS('object-fit','cover');
  };
  await check();
  expect(await page.locator('[name="basedIn"]').evaluateAll(inputs=>inputs.map(input=>input.value))).toEqual(['EGY','UAE','KSA']);
  const data=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=400;canvas.height=120;
    canvas.getContext('2d').fillRect(0,0,400,120);return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.locator('#photo-input').setInputFiles({name:'landscape.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await expect.poll(()=>preview.locator('img').evaluate(img=>img.naturalWidth)).toBe(400);
  await check();await page.screenshot({path:'test-results/profile-round-preview.png'});
});

test('negative balances appear in scoped Team alerts without warning icons beside names',async({page})=>{
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    state.profiles.find(p=>p.id==='emp-003').remainingVacationDays=-5;
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
  });await page.reload();
  await expect(page.locator('.annual-name-warning')).toHaveCount(0);
  await expect(page.locator('.employee-cell[data-profile-id="emp-003"] .profile-name-flag')).toBeVisible();
  await page.getByRole('button',{name:'Team',exact:true}).click();
  await page.getByRole('tab',{name:'Alerts 1',exact:true}).click();
  const alerts=page.getByRole('region',{name:'Negative Annual balances',exact:true});
  await expect(alerts).toContainText('Karim Adel');await expect(alerts).toContainText('-5 days');
  await expect(page.locator('.team-alert-summary')).toHaveText('1 need attention');
  await page.locator('#team-department-select').selectOption('support');
  await expect(alerts).toHaveCount(0);
  await page.locator('#team-department-select').selectOption('ops');
  await page.screenshot({path:'test-results/team-negative-annual-alert.png',fullPage:true});
  await alerts.getByRole('button').click();
  await expect(page.locator('.drawer')).toContainText('Negative balance');
});

test('error notices are readable, animate once, and automatically leave after eight seconds',async({page})=>{
  await page.clock.install({time:new Date('2026-11-30T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-11-30T12:00:01Z'));
  await page.getByRole('button',{name:'Requests',exact:true}).click();
  await page.getByRole('button',{name:/New Request/}).click();
  await page.locator('[name="profileId"]').selectOption('emp-003');
  // An interval before the fixture's first saved rotation has no eligible days.
  await page.locator('[name="startDate"]').fill('2020-01-01');
  await page.locator('[name="endDate"]').fill('2020-01-02');
  await page.getByRole('button',{name:'Submit Request',exact:true}).click();
  const notice=page.locator('.notice-toast.error');
  await expect(notice).toContainText('no eligible working days');
  await expect(notice).toHaveCSS('font-size','14px');
  await expect(notice).toHaveClass(/is-entering/);
  await page.locator('#close-drawer').click();await page.clock.fastForward(300);
  await expect(notice).not.toHaveClass(/is-entering/);await expect(notice).toHaveCSS('animation-name','none');
  await page.clock.fastForward(7300);await expect(notice).toBeVisible();
  await page.clock.fastForward(401);await expect(notice).toHaveClass(/is-dismissing/);
  await page.clock.fastForward(250);await expect(notice).toHaveCount(0);
});
test('small flags accompany names and Team navigation clearly identifies Alerts without a fixed department rail',async({page})=>{
  await expect(page.locator('.employee-cell[data-profile-id="emp-003"] .profile-name-flag')).toBeVisible();
  await expect(page.locator('.employee-cell[data-profile-id="emp-003"]')).toHaveAccessibleName(/Karim Adel/);
  await page.getByRole('button',{name:'Rotations',exact:true}).click();
  await expect(page.locator('[data-rotation-person="emp-003"] .profile-name-flag')).toBeVisible();
  await page.getByRole('button',{name:'Team',exact:true}).click();
  const picker=page.locator('.team-department-picker');
  await expect(picker).not.toHaveAttribute('open','');
  await expect(page.locator('.team-department-rail')).toHaveCount(0);
  await expect(page.locator('.hierarchy-person[data-profile-id="emp-003"] .profile-name-flag')).toBeVisible();
  await picker.locator('summary').focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation',{name:'Department structure',exact:true})).toBeVisible();
  await picker.locator('summary').click();
  await page.getByRole('tab',{name:'Alerts',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Team alerts',exact:true})).toBeVisible();
  await expect(page.locator('.team-alert-summary')).toHaveText('No urgent alerts');
  const tab=page.getByRole('tab',{name:'Alerts',exact:true});
  await expect(tab).toHaveAttribute('aria-selected','true');
  expect((await tab.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.screenshot({path:'test-results/team-alerts-navigation.png',fullPage:true});
});

test('override effects toggle hides only the red outline and dot and survives view changes without writes',async({page})=>{
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    state.scheduleOverrides.push({id:'display-test',profileId:'emp-003',date:'2026-11-30',statusId:'night',note:'Override test'});
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
  });await page.reload();
  const before=await page.evaluate(()=>localStorage.getItem('sport360-scheduler-state'));
  const cell=page.locator('.shift-cell[data-profile-id="emp-003"][data-date="2026-11-30"]');
  const toggle=page.getByRole('button',{name:'Override Effects',exact:true});
  await expect(toggle).toHaveAttribute('aria-pressed','true');
  await expect(toggle.locator('svg circle')).toHaveCount(1);
  const dayOff=page.getByRole('button',{name:'Day Off Type',exact:true});
  expect(await toggle.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(await dayOff.evaluate(el=>getComputedStyle(el).backgroundColor));
  const geometry=async(button)=>button.evaluate(el=>{
    const icon=el.querySelector('svg').getBoundingClientRect(),label=el.querySelector('span').getBoundingClientRect();
    return {gap:label.left-icon.right,alignment:Math.abs((icon.top+icon.height/2)-(label.top+label.height/2))};
  });
  expect(Math.abs((await geometry(toggle)).gap-(await geometry(dayOff)).gap)).toBeLessThan(0.1);
  expect((await geometry(toggle)).alignment).toBeLessThan(1);
  await expect(cell).toHaveCSS('outline-style','solid');
  const rail=await cell.evaluate(el=>getComputedStyle(el,'::before').backgroundColor);
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  await expect(toggle.locator('svg circle')).toHaveCount(0);
  await expect(cell).toHaveCSS('outline-style','none');
  await page.screenshot({path:'test-results/scheduler-override-effects-hidden.png'});
  expect(await cell.locator('small').evaluate(el=>getComputedStyle(el,'::after').display)).toBe('none');
  expect(await cell.evaluate(el=>getComputedStyle(el,'::before').backgroundColor)).toBe(rail);
  await expect(cell).toHaveClass(/source-override/);
  await cell.click();await expect(page.getByRole('button',{name:'Clear Override',exact:true})).toBeEnabled();
  await page.locator('#close-drawer').click();
  await page.getByRole('button',{name:'Team',exact:true}).click();
  await page.getByRole('button',{name:'Scheduler',exact:true}).click();
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  await toggle.click();await expect(cell).toHaveCSS('outline-style','solid');
  await expect(toggle.locator('svg circle')).toHaveCount(1);
  await expect(toggle).toHaveCSS('background-color',await dayOff.evaluate(el=>getComputedStyle(el).backgroundColor));
  await page.screenshot({path:'test-results/scheduler-toggles-visible.png',animations:'disabled'});
  expect(await cell.locator('small').evaluate(el=>getComputedStyle(el,'::after').display)).not.toBe('none');
  expect(await page.evaluate(()=>localStorage.getItem('sport360-scheduler-state'))).toBe(before);
});

test('profile details omit internal codes and recent activity while Activity keeps the audit history',async({page})=>{
  const code=await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    state.auditLog.push({id:'profile-test',actorId:'user-admin',action:'profile.updated',entityType:'profile',entityId:'emp-003',detail:'Kept audit record',createdAt:'2026-11-30T12:00:00Z'});
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
    return state.profiles.find(p=>p.id==='emp-003').employeeId;
  });await page.reload();
  await page.locator('.employee-cell[data-profile-id="emp-003"]').click();
  const drawer=page.getByRole('dialog',{name:'Employee Profile',exact:true});
  await expect(drawer).not.toContainText(code);
  await expect(drawer).not.toContainText('Recent Activity');
  await expect(drawer).toContainText('Annual Requests');
  await expect(drawer.locator('.profile-name-flag')).toBeVisible();
  await page.screenshot({path:'test-results/profile-details-clean.png'});
  await page.getByRole('button',{name:'Open Full Profile',exact:true}).click();
  await expect(page.locator('.profile-hero-card')).not.toContainText(code);
  await page.getByRole('button',{name:'Activity',exact:true}).click();
  await expect(page.locator('.activity-list')).toContainText('Kept audit record');
});

test('a scoped Lead hides a row placed in an inaccessible team while Team and Rotations retain membership',async({page})=>{
  const url='https://placement-test.supabase.co';
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({supabaseUrl:url,supabaseAnonKey:'test-key',demoMode:false})};`}));
  await page.evaluate(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test',refresh_token:'test',expires_at:Date.now()+3600000,user:{id:'lead-user',email:'lead@test'}})));
  await page.route(`${url}/rest/v1/**`,r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1);
    if(name==='get_profile_schedule_placements')return r.fulfill({json:{enabled:true,placements:[],schedulerVisibility:[{profileId:'hybrid',departmentIds:[]}]}});
    const tables={
      departments:[{id:'ops',name:'Video Edit'}],
      employee_profiles:[{id:'manager',user_id:'lead-user',department_id:'ops',full_name:'Manager',seniority_level:'manager',title:'Head of Video Team',annual_balance_year:2026,yearly_vacation_days:21,remaining_vacation_days:21},{id:'hybrid',department_id:'ops',full_name:'Hybrid Person',title:'Hybrid Artist',seniority_level:'artist',annual_balance_year:2026,yearly_vacation_days:21,remaining_vacation_days:21}],
      user_roles:[{user_id:'lead-user',role:'lead'}]
    };
    return r.fulfill({json:tables[name]||[]});
  });await page.reload();
  await expect(page.locator('.employee-cell[data-profile-id="hybrid"]')).toHaveCount(0);
  await page.getByRole('button',{name:'Team',exact:true}).click();
  await expect(page.locator('.hierarchy-person[data-profile-id="hybrid"]')).toBeVisible();
  await page.getByRole('button',{name:'Rotations',exact:true}).click();
  await expect(page.locator('[data-rotation-person="hybrid"]')).toBeVisible();
});
