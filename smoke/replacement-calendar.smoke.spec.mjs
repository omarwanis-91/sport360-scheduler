import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
  await page.clock.setFixedTime(new Date('2026-11-11T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    state.rotationVersions=[{id:'working',profileId:'emp-001',effectiveStart:'2026-10-01',pattern:Array(7).fill('morning')}];
    state.departmentLeads=[];state.departmentLeadRotations=[];
    state.scheduleOverrides=['weekend','vacation','sick','ground','low_day'].map((statusId,i)=>({
      id:statusId,profileId:'emp-001',date:`2026-10-${20+i}`,statusId
    }));
    state.publicHolidays=[{id:'holiday',name:'Holiday',date:'2026-10-25',dayOff:true,organizationWide:true,departmentIds:[]}];
    state.lowDayCredits=[{id:'credit',profileId:'emp-001',workedDate:'2026-10-18',dueDate:'2026-11-17',reason:'day_off'}];
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
  });await page.reload();
  await page.getByRole('button',{name:'Low Days',exact:true}).click();
  await page.getByRole('button',{name:/Manage replacement day for Omar/}).click();
});

test('calendar blocks unavailable dates, highlights eligible days, and books historical work with coverage preview',async({page})=>{
  const calendar=page.getByRole('region',{name:'Replacement date',exact:true});
  const day=date=>calendar.locator(`[data-low-day-date="${date}"]`);
  await expect(calendar.locator('select')).toHaveCount(0);
  await expect(day('2026-11-18')).toBeDisabled();
  await expect(day('2026-11-01')).toBeEnabled();
  await expect(day('2026-11-01')).toHaveCSS('opacity','1');
  await page.getByRole('button',{name:'Previous replacement month',exact:true}).click();
  await expect(page.getByRole('button',{name:'Previous replacement month',exact:true})).toBeDisabled();
  for(const date of ['18','20','21','22','23','24','25']) {
    await expect(day(`2026-10-${date}`)).toBeDisabled();
    await expect(day(`2026-10-${date}`)).toHaveCSS('pointer-events','none');
    await expect(day(`2026-10-${date}`)).toHaveCSS('opacity','0.25');
  }
  const available=day('2026-10-26');
  await available.hover();await expect(available).not.toHaveCSS('box-shadow','none');
  await available.focus();await page.keyboard.press('Space');
  await expect(available).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#low-day-coverage')).toContainText('coverage:');
  await page.getByRole('button',{name:'Next replacement month',exact:true}).click();
  await page.getByRole('button',{name:'Previous replacement month',exact:true}).click();
  await expect(day('2026-10-26')).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:'test-results/replacement-calendar.png'});
  await page.getByRole('button',{name:'Save Replacement Day',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')).lowDayCredits[0].replacementDate)).toBe('2026-10-26');
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
  expect(state.scheduleOverrides.find(o=>o.date==='2026-10-26').statusId).toBe('low_day');
});

test('overdue credits allow historical eligible dates inside the deadline and the calendar fits a narrow drawer',async({page})=>{
  await page.locator('#close-drawer').click();
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('sport360-scheduler-state'));
    Object.assign(state.lowDayCredits[0],{workedDate:'2026-10-01',dueDate:'2026-10-31'});
    localStorage.setItem('sport360-scheduler-state',JSON.stringify(state));
  });await page.reload();
  await page.setViewportSize({width:375,height:950});
  await page.getByRole('button',{name:'Low Days',exact:true}).click();
  await page.getByRole('button',{name:/Manage replacement day for Omar/}).click();
  const calendar=page.getByRole('region',{name:'Replacement date',exact:true});
  await expect(calendar).toContainText('October 2026');
  await expect(calendar.locator('[data-low-day-date="2026-10-01"]')).toBeDisabled();
  await calendar.locator('[data-low-day-date="2026-10-16"]').click();
  expect(await calendar.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button',{name:'Save Replacement Day',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')).lowDayCredits[0].replacementDate)).toBe('2026-10-16');
});
