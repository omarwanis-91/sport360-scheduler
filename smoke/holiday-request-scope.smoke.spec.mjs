import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
import {initializeTimeOff,applyDemoTimeOff} from '../src/timeOff.mjs';
import {initializeDemoSpecialLeave} from '../src/specialLeave.mjs';
import {syncDemoAnnualBalances} from '../src/annualBalances.mjs';
const actor={role:'admin',profileId:'emp-001',today:'2026-12-18'};
function fixture(){
 const s=structuredClone(seedState);s.scheduleOverrides=[];s.vacationRequests=[];s.publicHolidays=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.lowDayCredits=[];
 s.rotationVersions=s.profiles.map(p=>({id:'r-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
 for(const p of s.profiles){p.basedIn=p.id==='emp-004'?'UAE':'EGY';p.annualBalanceYear=2026;p.remainingVacationDays=10;}
 syncDemoAnnualBalances(s,new Date('2026-12-18T12:00:00Z'));initializeDemoSpecialLeave(s);initializeTimeOff(s);return s;
}
async function load(page,s){
 await page.clock.setFixedTime(new Date('2026-12-18T12:00:00Z'));
 await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));
 await page.addInitScript(s=>localStorage.setItem('sport360-scheduler-state',JSON.stringify(s)),s);await page.goto('/');await page.locator('.schedule-grid').waitFor();
}
function requests(s,status='pending'){
 for(const [profileId,suffix]of [['emp-003','team'],['emp-004','outside']]){
  s.vacationRequests.push({id:'annual-'+suffix,profileId,startDate:'2026-12-22',endDate:'2026-12-22',status,requestedAt:'2026-12-18T12:00:00Z',deductedDays:status==='approved'?1:0});
  s.specialLeave.requests.push({id:'special-'+suffix,profileId,typeLabel:'Marriage Leave',typeId:s.specialLeave.types[0].id,startDate:'2026-12-23',endDate:'2026-12-23',chargedDates:['2026-12-23'],status,requestedAt:'2026-12-18T12:00:00Z'});
 }
 s.timeOff.requests.push({id:'shared-team',profileId:'emp-003',intent:'annual',status,chargeYear:2026,requestedAt:'2026-12-18T12:00:00Z',days:[{date:'2026-12-24',source:'annual',status}]});
}
test('official holiday timeline excludes before/after bookings while personal tiles retain them',async({page})=>{
 const s=fixture();const holiday=applyDemoTimeOff(s,'announce',{name:'Official Eid',countries:['EGY'],dates:['2026-12-18','2026-12-19','2026-12-20','2026-12-21']},actor);
 applyDemoTimeOff(s,'allocate',{batches:[{profileId:'emp-003',intent:'holiday',holidayId:holiday,dates:['2026-12-17','2026-12-18','2026-12-22']}]},actor);
 s.publicHolidays.push({id:'legacy',name:'Legacy holiday',date:'2026-12-24',profileIds:['emp-003'],departmentIds:['ops']});
 applyDemoTimeOff(s,'announce',{name:'UAE only',countries:['UAE'],dates:['2026-12-23']},actor);
 await load(page,s);await page.locator('#schedule-start-date').fill('2026-12-16');await page.locator('#schedule-start-date').press('Tab');
 const row=page.locator('.schedule-holidays-cell');
 await expect(row.filter({hasText:'Official Eid'})).toHaveCount(4);
 for(const date of ['2026-12-17','2026-12-22']){
  await expect(page.locator(`.shift-cell[data-profile-id="emp-003"][data-date="${date}"]`)).toHaveClass(/public_holiday/);
  await expect(page.locator(`.date-head[data-date="${date}"]`)).not.toHaveAttribute('aria-label',/Official Eid/);
 }
 await expect(row.filter({hasText:'UAE only'})).toHaveCount(0);await expect(row.filter({hasText:'Legacy holiday'})).toHaveCount(1);
});
test('switching Admin to Lead clears stale people filters and retains department Annual and Special requests',async({page})=>{
 const s=fixture();requests(s);await load(page,s);await page.getByRole('button',{name:'Requests',exact:true}).click();
 await page.locator('#wf-person-filter').selectOption('emp-004');await expect(page.locator('.request-row')).toHaveCount(2);
 await page.locator('#user-switcher').selectOption('user-lead');await page.getByRole('button',{name:'Requests',exact:true}).click();
 await expect(page.locator('#wf-person-filter')).toHaveValue('');await expect(page.locator('.request-row')).toHaveCount(3);
 await expect(page.locator('[data-request-id="annual-team"]')).toBeVisible();await expect(page.locator('[data-request-id="special-team"]')).toBeVisible();await expect(page.locator('[data-wf-review="shared-team"]')).toBeVisible();
 await expect(page.locator('[data-request-id="annual-outside"]')).toHaveCount(0);await expect(page.locator('[data-request-id="special-outside"]')).toHaveCount(0);
 await page.locator('[data-wf-review="shared-team"]').click();await expect(page.getByRole('button',{name:'Approve pending days',exact:true})).toBeVisible();
 await page.getByLabel('Close time off').click();await page.locator('#user-switcher').selectOption('user-employee');await page.getByRole('button',{name:'Requests',exact:true}).click();
 await expect(page.locator('.request-row')).toHaveCount(2);await expect(page.locator('[data-request-id="annual-team"]')).toHaveCount(0);
});
test('empty Pending list offers all recorded requests without requiring a new request',async({page})=>{
 const s=fixture();s.currentUserId='user-lead';requests(s,'approved');await load(page,s);await page.getByRole('button',{name:'Requests',exact:true}).click();
 await expect(page.getByText('No pending requests.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'View all requests',exact:true}).click();
 await expect(page.locator('.request-row')).toHaveCount(3);await expect(page.locator('[data-request-id="special-team"]')).toBeVisible();
});
