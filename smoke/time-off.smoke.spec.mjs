import {test,expect} from '@playwright/test';
import {seedState} from '../src/data.js';
import {syncDemoAnnualBalances} from '../src/annualBalances.mjs';
import {initializeDemoSpecialLeave} from '../src/specialLeave.mjs';
import {initializeTimeOff,applyDemoTimeOff} from '../src/timeOff.mjs';
const now='2026-12-09T12:00:00Z',person='emp-003';
function fixture(user='user-admin'){
 const s=structuredClone(seedState);s.currentUserId=user;s.scheduleOverrides=[];s.vacationRequests=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.publicHolidays=[];s.lowDayCredits=[];
 for(const p of s.profiles){p.basedIn='EGY';p.annualBalanceYear=2026;p.remainingVacationDays=5;}
 s.profiles.find(p=>p.id==='emp-004').departmentIds=['ops'];s.profiles.find(p=>p.id==='emp-004').departmentId='ops';
 s.rotationVersions=s.profiles.map(p=>({id:'pattern-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}));
 syncDemoAnnualBalances(s,new Date(now));initializeDemoSpecialLeave(s);initializeTimeOff(s);return s;
}
async function load(page,s){await page.clock.setFixedTime(new Date(now));await page.route('**/runtime-config.js',route=>route.fulfill({contentType:'text/javascript',body:'window.__SPORT360_CONFIG__={demoMode:true};'}));await page.addInitScript(state=>localStorage.setItem('sport360-scheduler-state',JSON.stringify(state)),s);await page.goto('/');await expect(page.locator('.schedule-grid')).toBeVisible();}
const stored=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('sport360-scheduler-state')));
async function newRequest(page){await page.getByRole('button',{name:'Requests',exact:true}).click();await page.getByRole('button',{name:'＋ New request',exact:true}).click();}
async function dates(page,start,end=start){await page.locator('#wf-request-form [name="startDate"]').fill(start);await page.locator('#wf-request-form [name="endDate"]').fill(end);await page.getByRole('button',{name:'Use working days in range',exact:true}).click();}
test('supervisor first chooses self or a department employee for every request type',async({page})=>{
 await load(page,fixture('user-lead'));await newRequest(page);
 await expect(page.getByText('Who is this request for?',{exact:true})).toBeVisible();await page.getByRole('button',{name:'For myself',exact:true}).click();
 await expect(page.locator('#wf-request-form')).toContainText('Mona Saleh');await page.getByLabel('Close time off').click();await page.getByRole('button',{name:'＋ New request',exact:true}).click();
 await page.getByRole('button',{name:'For a department employee',exact:true}).click();await page.locator('#wf-recipient').selectOption(person);await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.locator('#wf-request-form [name="intent"]').selectOption('special');await expect(page.locator('#wf-request-form [name="specialTypeId"]')).toBeVisible();
 const options=await page.locator('#wf-recipient').count();expect(options).toBe(0);
});
test('artist selects nonconsecutive Annual dates in My Profile, with weekends disabled',async({page})=>{
 await load(page,fixture('user-employee'));await newRequest(page);await expect(page.locator('#wf-request-form')).toBeVisible();
 await page.getByRole('button',{name:'Pick from schedule',exact:true}).click();await expect(page.locator('.time-off-picker-bar')).toBeVisible();
 const calendar=page.locator('.person-calendar');await expect(calendar.locator('[data-date="2026-12-12"]')).toBeDisabled();
 await calendar.locator('[data-date="2026-12-14"]').click();await calendar.locator('[data-date="2026-12-16"]').click();
 await page.getByRole('button',{name:'Use 2 selected days',exact:true}).click();await page.getByRole('button',{name:'Submit request',exact:true}).click();
 const state=await stored(page);expect(state.timeOff.requests[0].days.map(d=>d.date)).toEqual(['2026-12-14','2026-12-16']);expect(state.timeOff.requests[0].profileId).toBe('emp-004');
});
test('holiday can skip allocation and later use only its granted Holiday Days',async({page})=>{
 const s=fixture();s.lowDayCredits.push({id:'earned',profileId:person,workedDate:'2026-12-08',dueDate:'2027-01-07',reason:'day_off'});await load(page,s);
 await page.getByRole('button',{name:'Add holiday',exact:true}).click();await page.locator('#wf-holiday [name="name"]').fill('Eid');await page.locator('#wf-holiday [name="startDate"]').fill('2026-12-12');await page.locator('#wf-holiday [name="endDate"]').fill('2026-12-13');
 await page.getByRole('button',{name:'Choose shifts',exact:true}).click();await expect(page.getByRole('heading',{name:'Assign holiday days',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Finish later / skip allocation',exact:true}).click();let data=await stored(page);expect(data.timeOff.grants.filter(g=>g.profileId===person)).toHaveLength(2);expect(data.publicHolidays).toHaveLength(0);
 await page.getByRole('button',{name:'Public Holidays',exact:true}).click();await page.getByRole('button',{name:'Allocate / review',exact:true}).click();await page.getByRole('button',{name:'Next week',exact:true}).click();
 for(const date of ['2026-12-14','2026-12-15'])await page.locator(`[data-wf-cell="${date}"][data-profile-id="${person}"]`).click();
 await expect(page.locator('.drawer .time-off-breakdown').first()).toContainText('2 Holiday Days');await expect(page.locator('[data-wf-cell="2026-12-16"][data-profile-id="'+person+'"]')).toBeDisabled();
 await page.getByRole('button',{name:'Save selected allocations',exact:true}).click();data=await stored(page);
 expect(data.timeOff.requests[0].days.map(d=>d.source)).toEqual(['holiday','holiday']);expect(data.timeOff.requests[0].days.map(d=>d.status)).toEqual(['approved','approved']);
 expect(data.profiles.find(p=>p.id===person).remainingVacationDays).toBe(5);
 await page.waitForTimeout(450);await page.screenshot({path:'test-results/holiday-allocation.png',fullPage:false});
});
test('supervisor approves substitute dates directly and artist sees the update',async({page})=>{
 const s=fixture('user-lead');const id=applyDemoTimeOff(s,'submit',{profileId:person,intent:'low_day',dates:['2026-12-14'],chargeYear:2026},{role:'admin',profileId:'emp-001',today:'2026-12-09'});await load(page,s);await page.getByRole('button',{name:'Requests',exact:true}).click();await page.locator(`[data-wf-review="${id}"]`).click();await page.getByRole('button',{name:'Choose substitute dates',exact:true}).click();await dates(page,'2026-12-15');await page.getByRole('button',{name:'Approve substitute dates',exact:true}).click();
 const data=await stored(page);expect(data.timeOff.requests[0].originalDates).toEqual(['2026-12-14']);expect(data.timeOff.requests[0].days[0].date).toBe('2026-12-15');expect(data.timeOff.events[0].message).toContain('substitute');
});


test('supervisor calendar picking stays scoped and cancelling restores the prior exact selection',async({page})=>{
 await load(page,fixture('user-lead'));await newRequest(page);await page.getByRole('button',{name:'For a department employee',exact:true}).click();await page.locator('#wf-recipient').selectOption(person);await page.getByRole('button',{name:'Continue',exact:true}).click();
 await dates(page,'2026-12-14');await page.getByRole('button',{name:'Pick from schedule',exact:true}).click();
 await expect(page.locator(`.shift-cell[data-profile-id="${person}"][data-date="2026-12-15"]`)).toBeEnabled();
 await expect(page.locator('.shift-cell[data-profile-id="emp-002"][data-date="2026-12-15"]')).toBeDisabled();
 await page.locator(`.shift-cell[data-profile-id="${person}"][data-date="2026-12-15"]`).click();await page.getByRole('button',{name:'Cancel selection',exact:true}).click();
 await expect(page.locator('[data-wf-remove-date]')).toHaveCount(1);await expect(page.locator('[data-wf-remove-date]')).toHaveAttribute('data-wf-remove-date','2026-12-14');
});

test('late holiday replacement stays a holiday request and profile picking opens the chosen month',async({page})=>{
 const s=fixture('user-employee');applyDemoTimeOff(s,'announce',{name:'Eid',countries:['EGY'],dates:['2026-12-12','2026-12-13']},{role:'admin',profileId:'emp-001',today:'2026-12-09'});await load(page,s);await newRequest(page);
 await page.locator('#wf-request-form [name="intent"]').selectOption('holiday');await dates(page,'2027-03-01');await expect(page.locator('#wf-request-form')).toContainText('Late holiday replacement needs supervisor approval');
 await page.getByRole('button',{name:'Pick from schedule',exact:true}).click();await expect(page.locator('.person-calendar')).toContainText('March 2027');await page.getByRole('button',{name:'Use 1 selected days',exact:true}).click();await page.getByRole('button',{name:'Submit request',exact:true}).click();
 expect((await stored(page)).timeOff.requests[0].days[0].source).toBe('late_holiday');expect((await stored(page)).timeOff.requests[0].status).toBe('pending');
});

test('planned holiday leave explains Annual fallback and converted requests stay visibly tagged',async({page})=>{
 await load(page,fixture('user-employee'));await newRequest(page);await page.locator('#wf-request-form [name="intent"]').selectOption('planned_holiday');
 await expect(page.locator('#wf-request-form')).toContainText('Awaiting holiday announcement');await dates(page,'2027-01-04');await page.getByRole('button',{name:'Submit request',exact:true}).click();
 await expect(page.locator('.request-row')).toContainText('Awaiting holiday announcement');expect((await stored(page)).timeOff.requests[0].days[0].source).toBe('annual');
});


test('remote request uses the shared RPC and reloads authoritative exact-date history',async({page})=>{
 const url='https://time-off-test.supabase.co',calls=[];let flow={enabled:true,policies:[],announcements:[],grants:[],requests:[],events:[]};
 await page.route('**/runtime-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.__SPORT360_CONFIG__=${JSON.stringify({supabaseUrl:url,supabaseAnonKey:'test-key',demoMode:false})};`}));
 await page.addInitScript(()=>localStorage.setItem('sport360-supabase-session',JSON.stringify({access_token:'test-access',refresh_token:'test-refresh',expires_at:Date.now()+3600000,user:{id:'admin-user',email:'admin@test'}})));
 await page.route(`${url}/rest/v1/**`,async r=>{
  const name=new URL(r.request().url()).pathname.split('/').at(-1);
  if(name==='get_department_shift_staffing')return r.fulfill({json:{enabled:true,rules:[]}});
  if(name==='get_time_off_workflow')return r.fulfill({json:flow});
  if(name==='get_special_leave')return r.fulfill({json:{enabled:false,types:[],requests:[]}});
  if(name==='get_rotation_ranges')return r.fulfill({json:{enabled:false,ranges:[]}});
  if(name==='get_profile_schedule_placements')return r.fulfill({json:{enabled:true,placements:[]}});
  if(name==='time_off_command'){
   const body=r.request().postDataJSON();calls.push(body);const input=body.p_input;
   flow={...flow,requests:[{id:'request-1',profileId:input.profileId,intent:input.intent,chargeYear:input.chargeYear,status:'pending',reason:input.reason,requestedAt:now,days:input.dates.map(date=>({date,source:'annual',status:'pending'}))}]};
   return r.fulfill({json:{workflow:flow,requestId:'request-1'}});
  }
  if(name==='vacation_requests'&&r.request().method()!=='GET')calls.push('unsafe-legacy-write');
  const tables={departments:[{id:'ops',name:'Operations'}],employee_profiles:[{id:'a',user_id:'admin-user',department_id:'ops',employee_code:'A',full_name:'Person A',title:'Editor',email:'admin@test',yearly_vacation_days:15,remaining_vacation_days:5,annual_balance_year:2026,based_in:'EGY',annual_carried_days:0}],user_roles:[{user_id:'admin-user',role:'admin'}],annual_balance_years:[{profile_id:'a',balance_year:2026,allowance_days:15,remaining_days:5,source:'opening'}],rotation_versions:[{id:'rot-a',profile_id:'a',effective_start:'2026-01-01',pattern:['morning','morning','morning','morning','morning','weekend','weekend']}],shift_statuses:seedState.statuses.map((v,i)=>({...v,sort_order:i}))};
  return r.fulfill({json:tables[name]||[]});
 });
 await page.clock.setFixedTime(new Date(now));await page.goto('/');await expect(page.getByRole('button',{name:'Requests',exact:true})).toBeVisible();await newRequest(page);await page.getByRole('button',{name:'For myself',exact:true}).click();await dates(page,'2026-12-14');await page.getByRole('button',{name:'Submit request',exact:true}).click();
 await expect(page.locator('[data-wf-review="request-1"]')).toContainText('Mon, 14 Dec 2026');expect(calls).toHaveLength(1);expect(calls[0]).toMatchObject({p_action:'submit',p_input:{profileId:'a',intent:'annual',chargeYear:2026,dates:['2026-12-14']}});
});


test('recording and clearing work on an assigned holiday reuses its unit without extra credit',async({page})=>{
 const s=fixture(),actor={role:'admin',profileId:'emp-001',today:'2026-12-09'};
 const h=applyDemoTimeOff(s,'announce',{name:'Today holiday',countries:['EGY'],dates:['2026-12-09']},actor);
 applyDemoTimeOff(s,'submit',{profileId:person,intent:'holiday',holidayId:h,dates:['2026-12-09'],direct:true,chargeYear:2026},actor);await load(page,s);
 await page.locator(`.shift-cell[data-profile-id="${person}"][data-date="2026-12-09"]`).click();await page.locator('#shift-form .status-choice.morning').click();await expect(page.locator('#shift-form input[value="morning"]')).toBeChecked();await page.getByRole('button',{name:'Save Daily Change',exact:true}).click();
 let data=await stored(page);expect(data.lowDayCredits).toHaveLength(0);expect(data.timeOff.grants.find(g=>g.holidayId===h&&g.profileId===person).assignedDate).toBeNull();
 await page.locator(`.shift-cell[data-profile-id="${person}"][data-date="2026-12-09"]`).click();await page.getByRole('button',{name:'Clear Override',exact:true}).click();
 data=await stored(page);expect(data.lowDayCredits).toHaveLength(0);expect(data.timeOff.grants.find(g=>g.holidayId===h&&g.profileId===person).assignedDate).toBe('2026-12-09');
});


test('holiday creation cancels before and after choosing shifts without saving a declaration',async({page})=>{
 await load(page,fixture());const before=await stored(page);
 await page.getByRole('button',{name:'Add holiday',exact:true}).click();await page.locator('#wf-holiday [name="name"]').fill('Discard form');await page.locator('#wf-holiday [data-wf-close]').click();
 expect((await stored(page)).timeOff.announcements).toEqual(before.timeOff.announcements);
 for(const close of ['button','header']){
  await page.getByRole('button',{name:'Add holiday',exact:true}).click();await page.locator('#wf-holiday [name="name"]').fill('Discard allocation');await page.getByRole('button',{name:'Choose shifts',exact:true}).click();
  expect((await stored(page)).timeOff.announcements).toHaveLength(0);
  if(close==='button')await page.locator('.time-off-content [data-wf-close]').click();else await page.getByLabel('Close time off',{exact:true}).click();
  await expect(page.locator('.time-off-modal')).toHaveCount(0);expect((await stored(page)).timeOff.grants).toHaveLength(0);
 }
 expect((await stored(page)).annualBalances).toEqual(before.annualBalances);
});
test('allocation summary reserves its height so selecting and clearing shifts never moves the grid',async({page})=>{
 const s=fixture();applyDemoTimeOff(s,'announce',{name:'Stable grid',countries:['EGY'],dates:['2026-12-14']},{role:'admin',today:'2026-12-09'});await load(page,s);
 await page.getByRole('button',{name:'Public Holidays',exact:true}).click();await page.locator('[data-wf-open-holiday]').click();await page.waitForTimeout(350);
 const top=()=>page.locator('.time-off-grid-scroll').evaluate(el=>{const modal=el.closest('.time-off-modal');return el.getBoundingClientRect().top-modal.getBoundingClientRect().top+modal.scrollTop;});
 const before=await top(),cell=page.locator(`[data-wf-cell="2026-12-14"][data-profile-id="${person}"]`);
 await cell.click();expect(Math.abs(await top()-before)).toBeLessThan(1);await cell.click();expect(Math.abs(await top()-before)).toBeLessThan(1);
 await expect(page.locator('.holiday-selection-feedback')).toContainText('0 days selected');
});
test('Admin deletes a mistaken holiday while preserving mixed Annual approval and request history',async({page})=>{
 const s=fixture(),actor={role:'admin',today:'2026-12-09'},h=applyDemoTimeOff(s,'create_holiday',{name:'Wrong Eid',countries:['EGY'],dates:['2026-12-14'],batches:[{profileId:person,dates:['2026-12-14'],chargeYear:2026}]},actor);
 const requestId=s.timeOff.requests[0].id,oldAnnual=applyDemoTimeOff(s,'submit',{profileId:person,intent:'annual',dates:['2026-12-15'],chargeYear:2026},actor);applyDemoTimeOff(s,'decide',{requestId:oldAnnual,decision:'approved'},actor);s.timeOff.requests.find(r=>r.id===requestId).days.push(...s.timeOff.requests.find(r=>r.id===oldAnnual).days);s.timeOff.requests=s.timeOff.requests.filter(r=>r.id!==oldAnnual);await load(page,s);
 await page.getByRole('button',{name:'Public Holidays',exact:true}).click();await page.locator(`[data-wf-remove-holiday="${h}"]`).click();await page.getByRole('button',{name:'Keep holiday',exact:true}).click();expect((await stored(page)).timeOff.announcements[0].removedAt).toBeUndefined();
 await page.locator(`[data-wf-remove-holiday="${h}"]`).click();await expect(page.locator('.time-off-content')).toContainText('Mon, 14 Dec 2026');await page.locator('[data-wf-confirm-remove]').click();
 await expect(page.locator('.time-off-content')).toContainText('No holidays declared');const data=await stored(page),r=data.timeOff.requests.find(r=>r.id===requestId);expect(data.timeOff.announcements[0].removedAt).toBeTruthy();expect(r.days.map(d=>d.status)).toEqual(['cancelled','approved']);expect(data.profiles.find(p=>p.id===person).remainingVacationDays).toBe(4);expect(data.publicHolidays).toHaveLength(0);
});
test('save holiday and allocations commits the draft together, and scoped supervisors cannot delete it',async({page})=>{
 await load(page,fixture());await page.getByRole('button',{name:'Add holiday',exact:true}).click();await page.locator('#wf-holiday [name="name"]').fill('Committed Eid');await page.locator('#wf-holiday [name="startDate"]').fill('2026-12-14');await page.locator('#wf-holiday [name="endDate"]').fill('2026-12-14');await page.getByRole('button',{name:'Choose shifts',exact:true}).click();
 await page.locator(`[data-wf-cell="2026-12-14"][data-profile-id="${person}"]`).click();expect((await stored(page)).timeOff.grants).toHaveLength(0);await page.getByRole('button',{name:'Save holiday and allocations',exact:true}).click();await expect(page.getByRole('button',{name:'Save selected allocations',exact:true})).toBeVisible();
 const data=await stored(page);expect(data.timeOff.announcements).toHaveLength(1);expect(data.timeOff.grants.some(g=>g.profileId===person&&g.assignedDate==='2026-12-14')).toBe(true);
 await page.getByLabel('Close time off',{exact:true}).click();await page.selectOption('#user-switcher','user-lead');await expect(page.getByRole('button',{name:'Public Holidays',exact:true})).toHaveCount(0);await expect(page.locator('[data-wf-remove-holiday]')).toHaveCount(0);
});
