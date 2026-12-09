import {test,expect} from '@playwright/test';
const stable=value=>JSON.stringify(JSON.parse(value),(key,value)=>key==='photo'&&String(value).startsWith('blob:')?'copied-portrait':value);

async function enter(page){
  await page.goto('/');await page.getByRole('button',{name:'Insert the keyword',exact:true}).click();
  await page.getByLabel('Keyword',{exact:true}).fill(process.env.SPORT360_DEMO_KEYWORD);
  await page.getByRole('button',{name:'Open Admin demo',exact:true}).click();
    await expect(page.locator('.schedule-grid')).toBeVisible();
}

test('fresh snapshot, separate persistent histories, private server files and tutorial isolation',async({browser,request})=>{
  const a=await browser.newContext(),b=await browser.newContext();const pa=await a.newPage(),pb=await b.newPage();
  const external=[];
  for(const p of [pa,pb])p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:')&&!r.url().startsWith('blob:'))external.push(r.url());});
  await enter(pa);await enter(pb);
  const before=await pa.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key));
  expect(JSON.parse(before).profiles).toHaveLength(11);
  expect(JSON.parse(before).rotationRanges).toHaveLength(13);
  expect(JSON.parse(before).profiles.filter(p=>p.photoRef.startsWith("demo-photo:"))).toHaveLength(6);
  expect(before.length).toBeLessThan(300000);
  await expect.poll(()=>pa.locator("img").evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0))).toBe(true);
  // Real page interaction persists an override in A, leaving B's copy intact.
  const cell=pa.locator('.shift-cell[data-date][data-profile-id]:not(.weekend):not(.vacation):not(.lead)').first();
  await cell.click();
  await pa.locator('#shift-form .status-choice.night').click();
  await pa.locator('#shift-form [name="note"]').fill('Isolated browser A');
  await pa.locator('#shift-form button.primary').click();
  await expect(pa.locator('#shift-form')).toBeHidden();
  const changed=await pa.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key));
  expect(changed).toContain('Isolated browser A');
  expect(await pb.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key))).not.toContain('Isolated browser A');
  await pa.reload();await expect(pa.locator('.schedule-grid')).toBeVisible();
  expect(stable(await pa.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key)))).toBe(stable(changed));
  await pa.getByRole('button',{name:'Tutorial',exact:true}).click();
  await pa.locator('[data-tutorial-start="scheduler-controls"]').first().click();
  await expect(pa.locator('#tutorial-step-title')).toBeVisible();
  await pa.locator('[data-tutorial-skip]').click();
  await expect(pa.locator('[data-tutorial-skip]')).toBeVisible();
  await pa.locator('[data-tutorial-skip]').click();
  await expect(pa.locator('.tutorial-coach')).toHaveAttribute('data-step','2');
  await pa.locator('[data-tutorial-pause]').click();
  await expect(pa.locator('.tutorial-practice-banner')).toBeHidden();
  expect(stable(await pa.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key)))).toBe(stable(changed));
  expect(external).toEqual([]);
  for(const url of ['/private/snapshot.json','/private/access.json','/server/access.cjs','/schedule-snapshot.json'])expect((await request.get(url)).status()).toBe(404);
  await a.close();await b.close();
});

test('all interactive lessons reach completion through their example inputs',async({page})=>{
  test.setTimeout(600000);page.setDefaultTimeout(5000);await enter(page);
  await page.getByRole('button',{name:'Tutorial',exact:true}).click();
  const ids=await page.locator('.tutorial-lessons [data-tutorial-start]').evaluateAll(nodes=>nodes.map(n=>n.dataset.tutorialStart));
  const failures=await page.evaluate(async()=>{
    const failures=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const wait=async(fn,ms=3500)=>{const end=Date.now()+ms;while(Date.now()<end){if(fn())return true;await sleep(40);}return false;};
    const visible=node=>node&&node.getClientRects().length;
    const ids=[...document.querySelectorAll('.tutorial-lessons [data-tutorial-start]')].map(n=>n.dataset.tutorialStart);
    for(const id of ids){
      console.log('Checking lesson',id);
      document.querySelector(`[data-tutorial-start="${id}"]`).click();
      await wait(()=>document.querySelector('.tutorial-coach'));
      for(let step=0;step<40;step++){
        if(visible(document.querySelector('.tutorial-complete')))break;
        const coach=document.querySelector('.tutorial-coach'),previous=coach?.dataset.step;
        let target;
        const ready=await wait(()=>{try{target=[...document.querySelectorAll(coach.dataset.selector)].find(visible);return target;}catch{return false;}});
        const next=document.querySelector('[data-tutorial-next]'),skip=document.querySelector('[data-tutorial-skip]');
        if(ready&&(next||skip)&&!(next||skip).disabled)(next||skip).click();
        const advanced=ready&&await wait(()=>visible(document.querySelector('.tutorial-complete'))||document.querySelector('.tutorial-coach')?.dataset.step!==previous);
        if(!advanced){failures.push({id,step:previous,title:coach?.querySelector('#tutorial-step-title')?.textContent,selector:coach?.dataset.selector,error:coach?.querySelector('.tutorial-save-error')?.textContent});console.log('Lesson failure',JSON.stringify(failures.at(-1)));break;}
      }
      const complete=document.querySelector('[data-tutorial-all-chapters]');
      if(visible(complete))complete.click();else{
        document.querySelector('[data-tutorial-pause]')?.click();
        document.querySelector('[data-tutorial-exit]')?.click();
        await wait(()=>!document.querySelector('.tutorial-practice-banner'));
        document.querySelector('[data-view="tutorial"]').click();
      }
      await wait(()=>document.querySelector(`[data-tutorial-start="${id}"]`));
    }
    return failures;
  });
  expect(failures,JSON.stringify(failures,null,2)).toEqual([]);
});

test('real request clicks advance the guide; Back and resume restore the form',async({page})=>{
  await enter(page);
  const saved=await page.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key));
  await page.getByRole('button',{name:'Tutorial',exact:true}).click();
  await page.locator('[data-tutorial-start="request-employee"]').click();
  await page.locator('[data-wf-new]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','1');
  await page.locator('[data-wf-employee]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','2');
  await page.locator('[data-tutorial-skip]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','3');
  await page.locator('[data-wf-recipient-next]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','4');
  await page.locator('[data-tutorial-skip]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','5');
  await page.locator('[data-tutorial-back]').click();
  await expect(page.locator('.tutorial-coach')).toHaveAttribute('data-step','4');
  await expect(page.locator('#wf-request-form')).toBeVisible();
  const date=await page.locator('#wf-request-form [name="startDate"]').inputValue();
  await page.locator('[data-tutorial-pause]').click();
  await expect(page.locator('.tutorial-practice-banner')).toBeHidden();
  await page.reload();
  await page.getByRole('button',{name:'Tutorial',exact:true}).click();
  await page.locator('[data-tutorial-resume]').first().click();
  await expect(page.locator('#wf-request-form')).toBeVisible();
  await expect(page.locator('#wf-request-form [name="startDate"]')).toHaveValue(date);
  await page.screenshot({path:'work/demo-current/tutorial-request.png'});
  await page.locator('[data-tutorial-pause]').click();
  await expect(page.locator('.tutorial-practice-banner')).toBeHidden();
  expect(stable(await page.evaluate(()=>localStorage.getItem(window.__SPORT360_DEMO__.key)))).toBe(stable(saved));
});
