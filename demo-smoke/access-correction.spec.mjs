import {test,expect} from '@playwright/test';
import {demoResetGeneration} from '../demo/history.mjs';
test('approved access refresh preserves the existing browser copy and applies only once',async({page,request})=>{
 const response=await request.post('/api/demo-access',{data:{method:'keyword',keyword:process.env.SPORT360_DEMO_KEYWORD}});expect(response.ok()).toBe(true);
 const result=await response.json();expect(result.accessUpdate?.roles).toHaveLength(1);
 const patch=result.accessUpdate.roles[0],key=`sport360-demo-state-v2:previous-code:${result.userId}`;
 const state=result.state;state.users.find(u=>u.id===patch.userId).role='employee';state.userRoles.find(r=>r.userId===patch.userId).role='employee';
 state.scheduleOverrides.push({id:'retained-test-change',profileId:state.profiles[0].id,date:'2027-01-15',statusId:'night',note:'Keep this testing change'});
 await page.addInitScript(({key,state,result,generation})=>{
  localStorage.setItem('sport360-demo-reset-generation-v1',generation);
  localStorage.setItem(key,JSON.stringify(state));
  localStorage.setItem('sport360-demo-active-v2',JSON.stringify({key,version:'old-code',exportedAt:result.exportedAt,userId:result.userId,method:'keyword'}));
 },{key,state,result,generation:demoResetGeneration});
 await page.goto('/');await expect(page.getByText('Enter the keyword once to refresh demo access. Your testing work is kept.',{exact:true})).toBeVisible();
 await page.getByLabel('Keyword',{exact:true}).fill(process.env.SPORT360_DEMO_KEYWORD);await page.getByRole('button',{name:'Open Admin demo',exact:true}).click();await page.locator('.schedule-grid').waitFor();
 const saved=await page.evaluate(()=>({key:window.__SPORT360_DEMO__.key,state:JSON.parse(localStorage.getItem(window.__SPORT360_DEMO__.key))}));
 expect(saved.key).toBe(key);expect(saved.state.users.find(u=>u.id===patch.userId).role).toBe('lead');expect(saved.state.scheduleOverrides.some(o=>o.id==='retained-test-change')).toBe(true);
 // A later intentional demo role experiment is not reapplied on every reload.
 await page.evaluate(({key,userId})=>{const s=JSON.parse(localStorage.getItem(key));s.users.find(u=>u.id===userId).role='employee';s.userRoles.find(u=>u.userId===userId).role='employee';localStorage.setItem(key,JSON.stringify(s));},{key,userId:patch.userId});
 // New page avoids rerunning the fixture's initial storage setup on reload.
 const next=await page.context().newPage();await next.goto('/');await next.locator('.schedule-grid').waitFor();
 expect(await next.evaluate(({key,userId})=>JSON.parse(localStorage.getItem(key)).users.find(u=>u.id===userId).role,{key,userId:patch.userId})).toBe('employee');
 await expect(next.locator('#demo-access')).toBeHidden();
});
