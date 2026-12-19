import {scheduleFor} from './scheduleLogic.mjs';
import {confirmDemoLowDay,clearDemoWorkedDay,workedDayCredit} from './lowDays.mjs';
import {applyDemoTimeOff} from './timeOff.mjs';
import {propagateDemoAnnualCarry} from './annualBalances.mjs';
function refund(state,result){
 if(!result)return;
 Object.assign(state.vacationRequests.find(r=>r.id===result.request.id),result.request);
 const balance=state.annualBalances.find(b=>b.profileId===result.balance.profileId&&b.year===result.balance.year),delta=result.balance.remaining-balance.remaining;
 Object.assign(balance,result.balance);
 const profile=state.profiles.find(p=>p.id===result.balance.profileId);
 propagateDemoAnnualCarry(state,profile,result.balance.year,delta);
}
export function saveDemoDailyChanges(state,changes,actor){
 if(!actor||!['admin','lead'].includes(actor.role))throw new Error('Daily schedule access denied.');
 if(!Array.isArray(changes)||!changes.length||changes.length>1000)throw new Error('Choose 1–1000 daily changes.');
 const next=structuredClone(state),seen=new Set();
 for(const input of changes){const {profileId,date,statusId,clear=false}=input,key=profileId+':'+date,p=next.profiles.find(p=>p.id===profileId);if(!p||actor.role!=='admin'&&(!(actor.managedIds||[]).includes(profileId)||date<actor.today))throw new Error('This person or date is locked.');if(seen.has(key)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Object.hasOwn(input,'expectedStatusId'))throw new Error('Reload the daily changes before saving.');seen.add(key);
  const note=String(input.note||''),shift=scheduleFor(next,profileId,date),status=next.statuses.find(s=>s.id===statusId),credit=workedDayCredit(next,profileId,date);if(note.length>500||!clear&&(!status||!['morning','midday','night','weekend','sick','ground'].includes(statusId)))throw new Error('Choose a valid daily shift and note.');if(shift.id!==input.expectedStatusId)throw new Error('This shift changed. Reload before saving.');
  const working=!clear&&status.kind==='working',prior=next.scheduleOverrides.find(o=>o.profileId===profileId&&o.date===date);let handled=false;
  if(credit){if(credit.annualRequestId&&!clear)throw new Error('Clear the worked Annual date before changing it.');if(working){if(prior?.statusId!==credit.workedStatusId)throw new Error('The worked shift changed. Reload before saving.');credit.workedStatusId=statusId;}else{if(credit.replacementDate||next.timeOff?.requests?.some(r=>r.days.some(d=>d.creditId===credit.id&&d.status==='pending')))throw new Error('Cancel the booked or pending replacement before changing this worked shift.');const result=clearDemoWorkedDay(next,credit);next.lowDayCredits=next.lowDayCredits.filter(c=>c.id!==credit.id);next.scheduleOverrides=next.scheduleOverrides.filter(o=>o.profileId!==profileId||o.date!==date);if(result.override)next.scheduleOverrides.push(result.override);refund(next,result.refund);for(const r of next.timeOff?.requests||[])for(const d of r.days)if(r.profileId===profileId&&d.date===date&&d.source==='annual'&&d.status==='worked')d.status='approved';if(clear)handled=true;}}
  else if(working&&next.timeOff?.grants?.some(g=>g.profileId===profileId&&g.assignedDate===date)){applyDemoTimeOff(next,'work',{profileId,date,statusId,note},actor);handled=true;}
  else if(working&&['weekend','vacation','sick','public_holiday'].includes(shift.id)&&!(shift.id==='public_holiday'&&date>actor.today)){const result=confirmDemoLowDay(next,{profileId,date,statusId,note},{plannedWeekend:shift.id==='weekend',today:actor.today});next.lowDayCredits.push(result.credit);refund(next,result.refund);for(const r of next.timeOff?.requests||[])for(const d of r.days)if(r.profileId===profileId&&d.date===date&&d.source==='annual'&&d.status==='approved')d.status='worked';}
  else if(next.timeOff?.requests?.some(r=>r.profileId===profileId&&r.days.some(d=>d.date===date&&['approved','worked'].includes(d.status)))||shift.id==='low_day'||shift.id.startsWith('special_'))throw new Error('Manage this protected date through its time-off request.');
  if(!handled){const existing=next.scheduleOverrides.find(o=>o.profileId===profileId&&o.date===date);if(clear)next.scheduleOverrides=next.scheduleOverrides.filter(o=>o!==existing);else{const row={id:existing?.id||crypto.randomUUID(),profileId,date,statusId,note,...(input.holidayOverrideBatchId?{holidayOverrideBatchId:input.holidayOverrideBatchId}:{})};if(existing)Object.assign(existing,row);else next.scheduleOverrides.push(row);}}
 }
 Object.assign(state,next);return {saved:changes.length};
}
