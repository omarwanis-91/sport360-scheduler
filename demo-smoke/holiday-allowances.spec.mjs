import {test,expect} from '@playwright/test';

async function enter(page){
 await page.goto('/');await page.getByRole('button',{name:'Insert the keyword',exact:true}).click();await page.getByLabel('Keyword',{exact:true}).fill(process.env.SPORT360_DEMO_KEYWORD);await page.getByRole('button',{name:'Open Admin demo',exact:true}).click();await page.locator('.schedule-grid').waitFor();
 const ids=await page.evaluate(()=>{
  const m=window.__SPORT360_DEMO__,s=JSON.parse(localStorage.getItem(m.key));
  s.rotationVersions=s.profiles.map(p=>({id:'allowance-'+p.id,profileId:p.id,effectiveStart:'2026-01-01',pattern:Array(7).fill('morning')}));
  s.rotationRanges=[];s.scheduleOverrides=[];s.departmentLeads=[];s.departmentLeadRotations=[];s.publicHolidays=[];s.vacationRequests=[];s.lowDayCredits=[];s.specialLeave.requests=[];s.specialLeave.days=[];
  s.timeOff={enabled:true,policies:[{id:'opening',effectiveFrom:'1900-01-01',days:30}],announcements:[],grants:[],requests:[],events:[]};
  const chosen=s.profiles.find(p=>p.userId!==s.currentUserId),uae=s.profiles.find(p=>p.id!==chosen.id),ksa=s.profiles.find(p=>p.id!==chosen.id&&p.id!==uae.id);
  for(const p of s.profiles)p.basedIn='EGY';uae.basedIn='UAE';ksa.basedIn='KSA';
  localStorage.setItem(m.key,JSON.stringify(s));return {chosen:chosen.id,uae:uae.id,ksa:ksa.id};
 });await page.reload();await page.locator('.schedule-grid').waitFor();await page.locator('#enter-public-holiday').click();return ids;
}
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem(window.__SPORT360_DEMO__.key)));

test('country defaults, personal exception, back, skip and reload retain the exact issued allowance',async({page})=>{
 const ids=await enter(page),form=page.locator('#wf-holiday');await form.locator('[name="name"]').fill('Four official days');await form.locator('[name="startDate"]').fill('2027-01-04');await form.locator('[name="endDate"]').fill('2027-01-07');
 for(const country of ['EGY','UAE','KSA'])await expect(form.locator(`[data-wf-country-days="${country}"]`)).toHaveValue('4');
 await form.locator('[data-wf-country-days="EGY"]').fill('3');await form.locator('[data-wf-country-days="UAE"]').fill('2');await form.locator('[data-wf-country-days="KSA"]').fill('0');
 await form.locator('.holiday-person-exceptions summary').click();await form.locator(`[data-wf-person-exception="${ids.chosen}"]`).check();await form.locator(`[data-wf-person-days="${ids.chosen}"]`).fill('1');
 await form.getByRole('button',{name:'Choose shifts',exact:true}).click();expect((await saved(page)).timeOff.announcements).toHaveLength(0);
 await expect(page.locator('.holiday-allowance-summary')).toContainText('Egypt · 3 days');await expect(page.locator('.holiday-allowance-summary')).toContainText('1 person exception');
 await page.getByRole('button',{name:'Back to details',exact:true}).click();await expect(form.locator('[name="name"]')).toHaveValue('Four official days');await expect(form.locator('[data-wf-country-days="EGY"]')).toHaveValue('3');
 await form.locator('.holiday-person-exceptions summary').click();await expect(form.locator(`[data-wf-person-days="${ids.chosen}"]`)).toHaveValue('1');
 await form.getByRole('button',{name:'Choose shifts',exact:true}).click();await page.getByRole('button',{name:'Finish later / skip allocation',exact:true}).click();
 await expect.poll(async()=>((await saved(page)).timeOff.announcements.length)).toBe(1);
 await page.reload();await page.locator('.schedule-grid').waitFor();const s=await saved(page),h=s.timeOff.announcements[0];
 expect(h.countryAllowances).toEqual({EGY:3,UAE:2,KSA:0});expect(h.personExceptions).toEqual([{profileId:ids.chosen,days:1}]);
 for(const p of s.profiles)expect(s.timeOff.grants.filter(g=>g.holidayId===h.id&&g.profileId===p.id)).toHaveLength(p.id===ids.chosen?1:p.basedIn==='UAE'?2:p.basedIn==='KSA'?0:3);
 await page.getByRole('button',{name:'Public Holidays',exact:true}).click();await expect(page.locator('.holiday-allowance-summary')).toContainText('UAE · 2 days');
});

test('country deselection removes ineligible exceptions; dates clamp amounts and invalid values cannot advance',async({page})=>{
 const ids=await enter(page),form=page.locator('#wf-holiday');await form.locator('[name="name"]').fill('Eligibility draft');await form.locator('[name="startDate"]').fill('2027-02-01');await form.locator('[name="endDate"]').fill('2027-02-04');
 await form.locator('.holiday-person-exceptions summary').click();await form.locator(`[data-wf-person-exception="${ids.uae}"]`).check();await form.locator(`[data-wf-person-days="${ids.uae}"]`).fill('3');
 await form.locator('[name="countries"][value="UAE"]').uncheck();await expect(form.locator(`[data-wf-person-exception="${ids.uae}"]`)).toHaveCount(0);await expect(form.locator('#wf-exception-count')).toHaveText('');await expect(form.locator('[data-wf-country-days="UAE"]')).toBeDisabled();
 await form.locator('[data-wf-country-days="EGY"]').fill('3');await form.locator('[name="endDate"]').fill('2027-02-02');await expect(form.locator('[data-wf-country-days="EGY"]')).toHaveValue('2');
 await form.locator('[data-wf-country-days="EGY"]').fill('3');await form.getByRole('button',{name:'Choose shifts',exact:true}).click();await expect(form).toBeVisible();expect((await saved(page)).timeOff.announcements).toHaveLength(0);
 await form.locator('[data-wf-country-days="EGY"]').fill('2');await form.getByRole('button',{name:'Choose shifts',exact:true}).click();await page.getByRole('button',{name:'Cancel holiday',exact:true}).click();expect((await saved(page)).timeOff.announcements).toHaveLength(0);
});
