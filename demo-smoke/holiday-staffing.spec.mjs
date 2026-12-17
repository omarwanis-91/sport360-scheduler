import {test,expect} from '@playwright/test';

async function fixture(page,requests=true){
 await page.goto('/');await page.getByRole('button',{name:'Insert the keyword',exact:true}).click();
 await page.getByLabel('Keyword',{exact:true}).fill(process.env.SPORT360_DEMO_KEYWORD);
 await page.getByRole('button',{name:'Open Admin demo',exact:true}).click();await page.locator('.schedule-grid').waitFor();
 const result=await page.evaluate(requests=>{
  const meta=window.__SPORT360_DEMO__,s=JSON.parse(localStorage.getItem(meta.key));
  const edit=s.departments.find(d=>d.name==='Video Edit').id,motion=s.departments.find(d=>d.name==='Motion Graphics').id;
  s.rotationVersions=s.profiles.map(p=>({id:'test-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:Array(7).fill('morning')}));
  s.rotationRanges=[];s.scheduleOverrides=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.publicHolidays=[];s.vacationRequests=[];s.lowDayCredits=[];s.specialLeave.requests=[];s.specialLeave.days=[];
  const dates=['2026-12-21','2026-12-22'];
  s.timeOff={enabled:true,policies:[],requests:[],events:[],announcements:[{id:'test-holiday',name:'Test holiday',dates,countries:['EGY','UAE','KSA'],days:2,dueDate:'2027-01-21'}],grants:s.profiles.flatMap(p=>[1,2].map(unit=>({id:p.id+'-'+unit,holidayId:'test-holiday',profileId:p.id,unit,dueDate:'2027-01-21',assignedDate:null})))};
  const person=s.profiles.find(p=>p.departmentIds.includes(edit)&&p.departmentIds.length===1&&p.userId!==s.currentUserId).id;
  const count=s.profiles.filter(p=>p.departmentIds.includes(edit)).length;
  s.staffing={enabled:true,rules:[{departmentId:edit,statusId:'morning',warningBelow:count+1,dangerAtOrBelow:count},{departmentId:motion,statusId:'night',warningBelow:1,dangerAtOrBelow:0}]};
  if(requests)for(const [index,intent]of ['annual','holiday','low_day','special'].entries())s.timeOff.requests.push({id:'request-'+intent,profileId:person,intent,status:'pending',chargeYear:2026,requestedAt:'2026-12-14T10:00:00Z',days:[{date:`2026-12-${21+index}`,source:intent==='holiday'?'holiday':intent,status:'pending'}]});
  localStorage.setItem(meta.key,JSON.stringify(s));return {edit,motion,person,count};
 },requests);
 await page.reload();await page.locator('.schedule-grid').waitFor();return result;
}

test('holiday selection retains the modal and scroll; department switches preserve selected shifts and weekday headers',async({page})=>{
 await page.setViewportSize({width:1600,height:780});
 const ids=await fixture(page,false);await page.getByRole('button',{name:'Public Holidays',exact:true}).click();
 await page.locator('[data-wf-open-holiday="test-holiday"]').click();
 await page.locator('#wf-allocation-department').selectOption(ids.edit);
 await expect(page.locator('.time-off-grid thead time[datetime="2026-12-21"]')).toHaveAttribute('aria-label','Mon, 21 Dec 2026');
 await expect(page.locator('.allocation-heading')).toContainText('2 official days');
 await page.evaluate(()=>{window.testModal=document.querySelector('.time-off-modal');window.testScrim=document.querySelector('.profile-editor-scrim');const scroller=document.querySelector('.time-off-grid-scroll');scroller.scrollTop=90;});
 await page.locator(`[data-wf-cell="2026-12-21"][data-profile-id="${ids.person}"]`).evaluate(el=>el.click());
 expect(await page.evaluate(()=>document.querySelector('.time-off-modal')===window.testModal&&document.querySelector('.profile-editor-scrim')===window.testScrim)).toBe(true);
 expect(await page.locator('.time-off-grid-scroll').evaluate(el=>el.scrollTop)).toBe(90);
 await expect(page.locator('.staffing-date-marker.danger[data-staffing-department="'+ids.edit+'"]')).toBeVisible();
 await page.locator('[data-wf-column="2026-12-22"]').click();
 await page.locator('#wf-allocation-department').selectOption(ids.motion);
 const exclusive=await page.evaluate(({motion,edit})=>window.__SPORT360_DEMO__.state.profiles.filter(p=>p.departmentIds.includes(motion)&&!p.departmentIds.includes(edit)).map(p=>p.id),ids);
 for(const id of exclusive)await expect(page.locator(`[data-wf-cell="2026-12-22"][data-profile-id="${id}"]`)).toHaveAttribute('aria-pressed','false');
 await page.locator('#wf-allocation-department').selectOption(ids.edit);
 await expect(page.locator(`[data-wf-cell="2026-12-21"][data-profile-id="${ids.person}"]`)).toHaveAttribute('aria-pressed','true');
 await page.screenshot({path:'work/demo-current/holiday-department-staffing.png',fullPage:true});
});

test('all request types show projected department shift danger; Team alerts use saved schedules and selected department',async({page})=>{
 const ids=await fixture(page);await page.getByRole('button',{name:'Requests',exact:true}).click();
 for(const intent of ['annual','holiday','low_day','special']){
  await page.locator(`[data-wf-review="request-${intent}"]`).click();
  const alert=page.locator(`.staffing-date-marker.danger[data-staffing-department="${ids.edit}"]`);
  await expect(alert).toHaveAttribute('title',new RegExp(`${ids.count} → ${ids.count-1} working`));
  await expect(page.locator(`.staffing-alert[data-staffing-department="${ids.motion}"]`)).toHaveCount(0);
  await page.locator('[data-wf-close]').click();
 }
 await page.getByRole('button',{name:'Team',exact:true}).click();await page.locator('#team-alerts-tab').click();
 const department=page.locator('#team-department-select');
 if(await department.count())await department.selectOption(ids.edit);
 const range=page.locator('#staffing-alert-range');await range.locator('[name="from"]').fill('2026-12-21');await range.locator('[name="through"]').fill('2026-12-21');await range.getByRole('button',{name:'Show alerts'}).click();
 await expect(page.locator(`.staffing-alert.warning[data-staffing-department="${ids.edit}"]`)).toContainText(`${ids.count} working`);
});

test('settings store each department independently; code-only upgrades retain testing history',async({page})=>{
 const ids=await fixture(page);await page.getByRole('button',{name:'Settings',exact:true}).click();
 await page.locator('#staffing-settings-department').selectOption(ids.edit);
 await page.getByLabel('Morning warning below',{exact:true}).fill('4');await page.getByLabel('Morning danger below',{exact:true}).fill('1');
 await page.locator('#staffing-settings-form button').click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem(window.__SPORT360_DEMO__.key)).staffing.rules.find(r=>r.statusId==='morning').warningBelow)).toBe(4);
 await page.locator('#staffing-settings-department').selectOption(ids.motion);
 await expect(page.getByLabel('Night danger below',{exact:true})).toHaveValue('0');await expect(page.getByLabel('Morning warning below',{exact:true})).toHaveValue('');
 await page.evaluate(()=>{const meta=JSON.parse(localStorage.getItem('sport360-demo-active-v2'));meta.mediaVersion=meta.version;meta.version='previous-code-release';localStorage.setItem('sport360-demo-active-v2',JSON.stringify(meta));});
 await page.reload();await page.locator('.schedule-grid').waitFor();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.__SPORT360_DEMO__.key)).staffing.rules.find(r=>r.statusId==='morning').warningBelow)).toBe(4);
});
