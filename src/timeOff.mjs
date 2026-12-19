import {scheduleFor,addDays,parseDate} from './scheduleLogic.mjs';
import {countryEligible} from './countries.mjs';
import {deductDemoAnnual,propagateDemoAnnualCarry} from './annualBalances.mjs';
import {decideDemoSpecialLeave} from './specialLeave.mjs';
import {bookDemoLowDay} from './lowDays.mjs';

export const timeOffLabels={annual:'Annual',holiday:'Holiday Days',low_day:'Low Days',planned_holiday:'Planned holiday leave',late_holiday:'Late holiday replacement',special:'Special Leave'};
export function initializeTimeOff(state){
  const flow=state.timeOff||={enabled:true,announcements:[],policies:[{id:'opening',effectiveFrom:'1900-01-01',days:state.lowDayExpiryDays||30}],grants:[],requests:[],events:[]};
  for(const key of ['announcements','policies','grants','requests','events'])flow[key]||=[];
  flow.holidayLifecycle=true;
  flow.holidayAllowances=true;
  flow.holidayOnly=true;flow.automaticDailyWork=true;
  return flow;
}
export function resolveHolidayAllowances(state,input){
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(!Array.isArray(input.dates)||!Array.isArray(input.countries))throw new Error('Choose countries and official dates.');
  const dates=[...new Set(input.dates)].sort(),countries=[...new Set(input.countries)];
  if(!String(input.name||'').trim()||String(input.name).trim().length>100||!dates.length||dates.length>366||dates.some(d=>typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)||!countries.length||countries.some(c=>!['EGY','UAE','KSA'].includes(c)))throw new Error('Choose a name, countries and official dates.');
  const supplied=input.countryAllowances===undefined?{}:input.countryAllowances,exceptions=input.personExceptions===undefined?[]:input.personExceptions;
  const validDays=n=>Number.isInteger(n)&&n>=0&&n<=dates.length;
  if(!object(supplied)||Object.keys(supplied).some(c=>!countries.includes(c))||Object.values(supplied).some(n=>!validDays(n)))throw new Error(`Country allowances must be whole days from 0 to ${dates.length} for selected countries.`);
  if(!Array.isArray(exceptions)||exceptions.length>1000)throw new Error('Choose valid person exceptions.');
  const countryAllowances=Object.fromEntries(countries.map(c=>[c,supplied[c]??dates.length]));
  const eligible=state.profiles.filter(p=>countryEligible(p,countries)),seen=new Set();
  for(const entry of exceptions){
    if(!object(entry)||!eligible.some(p=>p.id===entry.profileId)||seen.has(entry.profileId)||!validDays(entry.days))throw new Error(`Person exceptions must name distinct eligible people and use whole days from 0 to ${dates.length}.`);
    seen.add(entry.profileId);
  }
  const personExceptions=exceptions.map(({profileId,days})=>({profileId,days}));
  return {dates,countries,countryAllowances,personExceptions,people:eligible.map(p=>({profileId:p.id,days:personExceptions.find(e=>e.profileId===p.id)?.days??countryAllowances[p.basedIn]??dates.length}))};
}
export const timeOffReserved=(flow,kind,id,exclude)=>flow.requests.some(r=>r.id!==exclude&&r.days.some(d=>d.status==='pending'&&d.source===kind&&(kind==='low_day'?d.creditId:d.grantId)===id));
export function holidayWeekDates(date){
  const start=addDays(date,-((parseDate(date).getDay()+6)%7));
  return Array.from({length:7},(_,i)=>addDays(start,i));
}
export function holidayPlanningBalance(flow,profileId,holidayId,today){
  const holiday=flow.announcements.find(h=>h.id===holidayId);
  const units=holiday&&!holiday.removedAt?flow.grants.filter(g=>g.profileId===profileId&&g.holidayId===holidayId):[];
  const booked=units.filter(g=>g.assignedDate).sort((a,b)=>a.assignedDate.localeCompare(b.assignedDate));
  const pending=units.filter(g=>!g.assignedDate&&(timeOffReserved(flow,'holiday',g.id)||timeOffReserved(flow,'late_holiday',g.id)));
  const free=units.filter(g=>!g.assignedDate&&!pending.some(p=>p.id===g.id));
  const used=booked.filter(g=>g.assignedDate<today);
  return {units,booked,pending,free,used,total:units.length,status:free.length?'unplanned':pending.length?'review':booked.length&&used.length===booked.length?'used':'scheduled',deadline:[...free,...pending].map(g=>g.dueDate).sort()[0]||units[0]?.dueDate};
}
export function timeOffEligible(state,profileId,date,exclude){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return false;
  if(state.timeOff?.requests.some(r=>r.id!==exclude&&r.profileId===profileId&&r.days.some(d=>d.date===date&&['pending','approved','worked'].includes(d.status))))return false;
  if(state.vacationRequests.some(r=>!r.timeOffRequestId&&r.profileId===profileId&&r.status==='pending'&&r.startDate<=date&&r.endDate>=date))return false;
  if(state.specialLeave?.requests.some(r=>!r.timeOffRequestId&&r.profileId===profileId&&r.status==='pending'&&r.startDate<=date&&r.endDate>=date))return false;
  if(state.lowDayCredits?.some(c=>c.profileId===profileId&&c.workedDate===date&&c.reason!=='holiday_shortfall')||state.timeOff?.grants.some(g=>g.profileId===profileId&&g.workedDate===date))return false;
  const shift=scheduleFor(state,profileId,date);
  return shift.kind==='working'&&['morning','midday','night','lead','ground'].includes(shift.id);
}
export function planTimeOff(state,input,exclude){
  const flow=state.timeOff,used=new Set(),profile=state.profiles.find(p=>p.id===input.profileId);
  if(!profile)throw new Error('Choose a person.');
  const dates=[...new Set(input.dates||[])].sort();
  if(!dates.length||dates.length>366)throw new Error('Choose between 1 and 366 working days.');
  return dates.map(date=>{
    if(!timeOffEligible(state,profile.id,date,exclude))throw new Error(`${date} is not an available working day.`);
    let source=input.intent==='special'?'special':'annual',grant,credit;
    if(['holiday','planned_holiday'].includes(input.intent)){
      grant=flow.grants.filter(g=>g.profileId===profile.id&&!g.assignedDate&&!used.has(g.id)&&!timeOffReserved(flow,'holiday',g.id,exclude)&&!timeOffReserved(flow,'late_holiday',g.id,exclude)&&(!input.holidayId||g.holidayId===input.holidayId))
        .sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id)).find(g=>{
          const h=flow.announcements.find(h=>h.id===g.holidayId);
          return h&&!h.removedAt&&(input.intent!=='planned_holiday'||h.dates.includes(date))&&(input.intent==='holiday'||h.dates.includes(date)||date>h.dates.at(-1));
        });
      if(grant){source=date>grant.dueDate?'late_holiday':'holiday';used.add(grant.id);}
    }
    if(input.intent==='holiday'&&!grant)throw new Error('No Holiday Days remain for these selections. Clear a selected day or return an unused booking first.');
    if(!grant&&input.intent==='low_day'){
      credit=state.lowDayCredits.filter(c=>c.profileId===profile.id&&c.reason!=='holiday_shortfall'&&!c.holidayGrantId&&!c.replacementDate&&!used.has(c.id)&&!timeOffReserved(flow,'low_day',c.id,exclude)&&date>c.workedDate&&date<=c.dueDate).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id))[0];
      if(credit){source='low_day';used.add(credit.id);}
    }
    return {date,source,grantId:grant?.id||null,creditId:credit?.id||null,status:'pending'};
  });
}
function putOverride(state,row){const prior=state.scheduleOverrides.find(o=>o.profileId===row.profileId&&o.date===row.date);if(prior)Object.assign(prior,row);else state.scheduleOverrides.push(row);}
function holidayAssignment(state,grant,date){
  const h=state.timeOff.announcements.find(h=>h.id===grant.holidayId);
  if(date&&h.removedAt)throw new Error('This holiday was removed.');
  const migrated=state.lowDayCredits.find(c=>c.id===grant.legacyCreditId);
  if(migrated?.replacementDate){
    const oldDate=migrated.replacementDate,result=bookDemoLowDay(state,migrated.id,null);
    Object.assign(migrated,result.credit);state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==grant.profileId||o.date!==oldDate);if(result.restoredOverride)state.scheduleOverrides.push(result.restoredOverride);
  }
  for(const row of state.publicHolidays.filter(h=>h.batchId===grant.holidayId&&h.date===grant.assignedDate&&h.profileIds?.includes(grant.profileId))){row.profileIds=row.profileIds.filter(id=>id!==grant.profileId);}
  state.publicHolidays=state.publicHolidays.filter(h=>!h.batchId||h.profileIds?.length);
  grant.assignedDate=date||null;
  if(date){let row=state.publicHolidays.find(r=>r.batchId===h.id&&r.date===date);if(!row){row={id:crypto.randomUUID(),batchId:h.id,date,name:h.name,dayOff:true,profileIds:[],departmentIds:[],organizationWide:false,eligibleCountries:h.countries};state.publicHolidays.push(row);}row.profileIds.push(grant.profileId);}
}
function approveDay(state,request,day){
  const profile=state.profiles.find(p=>p.id===request.profileId);
  day.prior=structuredClone(state.scheduleOverrides.find(o=>o.profileId===profile.id&&o.date===day.date)||null);
  if(['holiday','late_holiday'].includes(day.source))holidayAssignment(state,state.timeOff.grants.find(g=>g.id===day.grantId),day.date);
  else if(day.source==='low_day'){
    const result=bookDemoLowDay(state,day.creditId,day.date);Object.assign(state.lowDayCredits.find(c=>c.id===day.creditId),result.credit);putOverride(state,result.override);
  }else if(day.source==='special'){
    const type=state.specialLeave.types.find(t=>t.id===request.specialTypeId);if(!type)throw new Error('The recorded Special Leave type is unavailable.');
    const child={id:crypto.randomUUID(),profileId:profile.id,typeId:type.id,typeLabel:type.label,statusId:type.statusId,startDate:day.date,endDate:day.date,note:request.reason,status:'pending',requestedAt:request.requestedAt,timeOffRequestId:request.id};
    state.specialLeave.requests.push(child);day.specialRequestId=child.id;decideDemoSpecialLeave(state,child.id,'approved');
  }else{
    const charges=deductDemoAnnual(state,profile,[day.date],request.chargeYear);
    const child={id:crypto.randomUUID(),profileId:profile.id,startDate:day.date,endDate:day.date,status:'approved',reason:request.reason,chargeYear:request.chargeYear,deductedDays:1,deductedDaysByYear:charges,timeOffRequestId:request.id,requestedAt:request.requestedAt,decidedAt:new Date().toISOString()};
    state.vacationRequests.push(child);day.annualRequestId=child.id;
    putOverride(state,{id:day.prior?.id||crypto.randomUUID(),profileId:profile.id,date:day.date,statusId:'vacation',note:`Vacation request ${child.id}`});
  }
  day.status='approved';
}
function releaseDay(state,request,day){
  if(day.status!=='approved'){day.status='cancelled';return;}
  if(['holiday','late_holiday'].includes(day.source))holidayAssignment(state,state.timeOff.grants.find(g=>g.id===day.grantId),null);
  if(day.source==='low_day'){
    const result=bookDemoLowDay(state,day.creditId,null);Object.assign(state.lowDayCredits.find(c=>c.id===day.creditId),result.credit);
    state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==request.profileId||o.date!==day.date);if(result.restoredOverride)state.scheduleOverrides.push(result.restoredOverride);
  }
  if(day.source==='special')decideDemoSpecialLeave(state,day.specialRequestId,'cancelled');
  if(day.source==='annual'){
    const child=state.vacationRequests.find(r=>r.id===day.annualRequestId),profile=state.profiles.find(p=>p.id===request.profileId);
    if(child?.deductedDays){for(const [year,count]of Object.entries(child.deductedDaysByYear)){const ledger=state.annualBalances.find(b=>b.profileId===profile.id&&b.year===Number(year));ledger.remaining+=count;propagateDemoAnnualCarry(state,profile,Number(year),count);}child.deductedDays=0;child.deductedDaysByYear={};}
    state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==request.profileId||o.date!==day.date);if(day.prior)state.scheduleOverrides.push(day.prior);
  }
  day.status='cancelled';
}
function reconcilePlans(state,holiday,today){
  for(const r of state.timeOff.requests.filter(r=>r.intent==='planned_holiday'))for(const d of r.days.filter(d=>d.source==='annual'&&['pending','approved'].includes(d.status)&&d.date>=today&&holiday.dates.includes(d.date))){
    const grant=state.timeOff.grants.find(g=>g.holidayId===holiday.id&&g.profileId===r.profileId&&!g.assignedDate&&!timeOffReserved(state.timeOff,'holiday',g.id));if(!grant)continue;
    const approved=d.status==='approved';if(approved)releaseDay(state,r,d);
    d.previousSource='annual';d.source='holiday';d.grantId=grant.id;d.status='pending';if(approved)approveDay(state,r,d);
    state.timeOff.events.unshift({id:crypto.randomUUID(),profileId:r.profileId,requestId:r.id,message:`${d.date}: Planned holiday leave now uses ${holiday.name}.`,createdAt:new Date().toISOString()});
  }
}
function mutateDemoTimeOff(state,action,input,{role,profileId,managedIds=[],today}={}){
  const flow=initializeTimeOff(state),manage=id=>role==='admin'||role==='lead'&&managedIds.includes(id),request=id=>id===profileId||manage(id);
  const actor={role,profileId,managedIds,today};
  if(action==='create_holiday'){
    if(role!=='admin')throw new Error('Only Admin declares public holidays.');
    if(!Array.isArray(input.batches||[])||(input.batches||[]).length>1000)throw new Error('Choose valid allocations.');
    const holidayId=mutateDemoTimeOff(state,'announce',input,actor);
    if(input.batches?.length)mutateDemoTimeOff(state,'allocate',{batches:input.batches.map(batch=>({...batch,intent:'holiday',holidayId}))},actor);
    return holidayId;
  }
  if(action==='remove_holiday'){
    if(role!=='admin')throw new Error('Only Admin removes public holidays.');
    const h=flow.announcements.find(h=>h.id===input.holidayId);if(!h||h.removedAt)throw new Error('This holiday is already unavailable.');
    const grants=flow.grants.filter(g=>g.holidayId===h.id),grantIds=new Set(grants.map(g=>g.id));
    if(grants.some(g=>g.workedDate||g.assignedDate&&g.assignedDate<today)||flow.requests.some(r=>r.days.some(d=>grantIds.has(d.grantId)&&(d.status==='worked'||d.status==='approved'&&d.date<today))))throw new Error('Taken or worked holiday days stay in history. Return unused bookings first.');
    for(const r of flow.requests){
      const affected=r.days.filter(d=>grantIds.has(d.grantId)&&['pending','approved'].includes(d.status));
      if(!affected.length)continue;
      for(const d of affected){const approved=d.status==='approved';releaseDay(state,r,d);
        if(d.previousSource==='annual'){
          d.source='annual';d.previousSource=null;d.grantId=null;d.status='pending';if(approved)approveDay(state,r,d);
        }
      }
      r.status=r.days.some(d=>d.status==='pending')?'pending':r.days.some(d=>['approved','worked'].includes(d.status))?'approved':'cancelled';
      flow.events.unshift({id:crypto.randomUUID(),profileId:r.profileId,requestId:r.id,message:`${h.name} removed. Unused Holiday Days returned; planned holiday leave uses its original Annual year.`,createdAt:new Date().toISOString()});
    }
    for(const g of grants)if(g.assignedDate)holidayAssignment(state,g,null);
    h.removedAt=new Date().toISOString();return;
  }
  if(action==='allocate'){for(const batch of input.batches||[])mutateDemoTimeOff(state,'submit',{...batch,direct:true},{role,profileId,managedIds,today});return;}
  if(action==='return_grant'){
    const g=flow.grants.find(g=>g.id===input.grantId);
    if(!g||!manage(g.profileId))throw new Error('Allocation access denied.');
    if(!g.assignedDate||g.assignedDate<today)throw new Error('Only upcoming holiday bookings can be returned. Taken days stay in history.');
    const r=flow.requests.find(r=>r.days.some(d=>d.grantId===g.id&&d.status==='approved'));
    if(r){releaseDay(state,r,r.days.find(d=>d.grantId===g.id&&d.status==='approved'));r.status=r.days.some(d=>d.status==='pending')?'pending':r.days.some(d=>['approved','worked'].includes(d.status))?'approved':'cancelled';}
    else holidayAssignment(state,g,null);
    return;
  }
  if(action==='work'||action==='restore_work'){
    const g=action==='work'?flow.grants.find(g=>g.profileId===input.profileId&&g.assignedDate===input.date):flow.grants.find(g=>g.id===input.grantId);
    if(!g||!manage(g.profileId))throw new Error('Work confirmation access denied.');
    if(action==='work'){
      if(input.date>today||(!['morning','midday','night','ground'].includes(input.statusId)||!state.statuses.some(s=>s.id===input.statusId&&s.kind==='working')))throw new Error('Choose a worked date and working shift.');
      g.workedDate=input.date;g.workedStatusId=input.statusId;g.workedBefore=structuredClone(state.scheduleOverrides.find(o=>o.profileId===g.profileId&&o.date===input.date)||null);
      holidayAssignment(state,g,null);putOverride(state,{id:g.workedBefore?.id||crypto.randomUUID(),profileId:g.profileId,date:input.date,statusId:input.statusId,note:input.note||''});
      for(const r of flow.requests)for(const d of r.days)if(d.grantId===g.id&&d.date===input.date&&d.status==='approved')d.status='worked';
    }else{
      if(g.assignedDate||timeOffReserved(flow,'holiday',g.id)||timeOffReserved(flow,'late_holiday',g.id))throw new Error('Cancel the new booking before restoring this holiday.');
      if(!state.scheduleOverrides.some(o=>o.profileId===g.profileId&&o.date===g.workedDate&&o.statusId===g.workedStatusId))throw new Error('The worked shift changed.');
      state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==g.profileId||o.date!==g.workedDate);if(g.workedBefore)state.scheduleOverrides.push(g.workedBefore);
      holidayAssignment(state,g,g.workedDate);for(const r of flow.requests)for(const d of r.days)if(d.grantId===g.id&&d.date===g.workedDate&&d.status==='worked')d.status='approved';
      g.workedDate=null;g.workedStatusId=null;g.workedBefore=null;
    }return;
  }
  if(action==='policy'){
    if(role!=='admin')throw new Error('Only Admin manages holiday policy.');
    if(!Number.isInteger(input.days)||input.days<1||input.days>365||!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom))throw new Error('Choose an effective date and 1–365 calendar days.');
    if(flow.policies.some(p=>p.effectiveFrom===input.effectiveFrom))throw new Error('A policy already starts on that date.');
    flow.policies.push({id:crypto.randomUUID(),...input});return;
  }
  if(action==='announce'){
    if(role!=='admin')throw new Error('Only Admin declares public holidays.');
    const {dates,countries,countryAllowances,personExceptions,people}=resolveHolidayAllowances(state,input);
    const policy=flow.policies.filter(p=>p.effectiveFrom<=dates[0]).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    const h={id:crypto.randomUUID(),name:input.name.trim(),dates,countries,days:dates.length,countryAllowances,personExceptions,dueDate:addDays(dates.at(-1),policy?.days||30),policyId:policy?.id};flow.announcements.push(h);
    for(const p of people)for(let unit=1;unit<=p.days;unit++)flow.grants.push({id:crypto.randomUUID(),holidayId:h.id,profileId:p.profileId,unit,dueDate:h.dueDate,assignedDate:null});
    reconcilePlans(state,h,today);return h.id;
  }
  if(action==='submit'){
    if(!request(input.profileId))throw new Error('Request access denied.');
    if(input.holidayId&&flow.announcements.find(h=>h.id===input.holidayId)?.removedAt)throw new Error('This holiday was removed.');
    if(!['annual','holiday','low_day','planned_holiday','special'].includes(input.intent))throw new Error('Choose a request type.');
    if(input.intent==='special'&&!state.specialLeave.types.some(t=>t.id===input.specialTypeId&&t.active))throw new Error('Choose an active Special Leave type.');
    const days=planTimeOff(state,input),r={id:crypto.randomUUID(),profileId:input.profileId,intent:input.intent,holidayId:input.holidayId||null,specialTypeId:input.specialTypeId||null,chargeYear:input.chargeYear,reason:input.reason||'',status:'pending',requestedAt:new Date().toISOString(),days};
    if(days.some(d=>d.source==='annual')&&(!Number.isInteger(r.chargeYear)||r.chargeYear<Math.min(Number(today.slice(0,4)),...(state.annualBalances||[]).filter(b=>b.profileId===r.profileId).map(b=>b.year))||r.chargeYear>Number(today.slice(0,4))+1))throw new Error('Choose a tracked Annual balance year through next year.');
    if(input.direct){if(!manage(r.profileId))throw new Error('Allocation access denied.');for(const d of days.filter(d=>['holiday','low_day'].includes(d.source)))approveDay(state,r,d);if(days.every(d=>d.status==='approved'))r.status='approved';}
    flow.requests.unshift(r);return r.id;
  }
  const r=flow.requests.find(r=>r.id===input.requestId);if(!r||!request(r.profileId))throw new Error('Request access denied.');
  if(action==='cancel'){
    if(!['pending','approved'].includes(r.status))throw new Error('This request is already closed.');
    if(r.days.some(d=>(d.status==='worked'||d.status==='approved'&&d.date<today)))throw new Error('Taken days stay in history. Ask Admin about historical corrections.');
    for(const d of r.days.filter(d=>['pending','approved'].includes(d.status)))releaseDay(state,r,d);r.status='cancelled';flow.events.unshift({id:crypto.randomUUID(),profileId:r.profileId,requestId:r.id,message:'Request cancelled; unused days restored.',createdAt:new Date().toISOString()});return;
  }
  if(action!=='decide'||!manage(r.profileId)||r.status!=='pending')throw new Error('Decision access denied.');
  if(input.decision==='rejected'){for(const d of r.days.filter(d=>d.status==='pending'))d.status='rejected';r.status=r.days.some(d=>d.status==='approved')?'approved':'rejected';return;}
  if(input.decision!=='approved')throw new Error('Choose a decision.');
  if(input.dates){if(r.days.some(d=>d.status==='approved'))throw new Error('Only a fully pending request can be rescheduled.');if(input.dates.length!==r.days.length)throw new Error('Choose the same number of substitute days.');r.originalDates||=r.days.map(d=>d.date);r.days=planTimeOff(state,{...r,dates:input.dates},r.id);}
  for(const d of r.days.filter(d=>d.status==='pending')){if(!timeOffEligible(state,r.profileId,d.date,r.id))throw new Error('The schedule changed. Review the requested days.');approveDay(state,r,d);}
  r.status='approved';r.decidedAt=new Date().toISOString();flow.events.unshift({id:crypto.randomUUID(),profileId:r.profileId,requestId:r.id,message:r.originalDates?'Approved with substitute dates.':'Request approved.',createdAt:r.decidedAt});
}

export function applyDemoTimeOff(state,action,input,actor){
 const next=structuredClone(state);const result=mutateDemoTimeOff(next,action,input,actor);Object.assign(state,next);return result;
}

export function previewHolidayDraft(state,input,today){
  const copy=structuredClone(state);
  const id=applyDemoTimeOff(copy,'announce',input,{role:'admin',today});
  return {holidayId:id,flow:copy.timeOff};
}
