import {datesBetween,dateDiff,parseDate,toIso,scheduleFor} from './scheduleLogic.mjs';

export const specialLeaveTypes=[
  {id:'marriage',label:'Marriage',statusId:'special_marriage',color:'#b391c6'},
  {id:'maternity',label:'Maternity',statusId:'special_maternity',color:'#c190aa'},
  {id:'paternity',label:'Paternity',statusId:'special_paternity',color:'#87a3c3'}
];
export const isSpecialLeave=id=>specialLeaveTypes.some(type=>type.statusId===id);
export const specialLeaveType=id=>specialLeaveTypes.find(type=>type.id===id);
export const specialCountingLabel=method=>method==='calendar'?'calendar days':'scheduled working days';
const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&toIso(parseDate(date))===date;

export function initializeDemoSpecialLeave(state) {
  state.specialLeave||={enabled:true,policies:[],occasions:[],requests:[],days:[]};
  const data=state.specialLeave;
  data.enabled=true;data.days||=[];
  for(const type of specialLeaveTypes) {
    if(!state.statuses.some(status=>status.id===type.statusId))state.statuses.push({id:type.statusId,label:`${type.label} Leave`,kind:'leave',color:type.color});
    for(const country of ['EGY','UAE','KSA'])if(!data.policies.some(p=>p.typeId===type.id&&p.country===country))data.policies.push({typeId:type.id,country,allowanceDays:null,countingMethod:null});
  }
  return data;
}

export function specialLeaveOccasion(state,profile,typeId,occasionDate) {
  const saved=state.specialLeave?.occasions.find(o=>o.profileId===profile?.id&&o.typeId===typeId&&o.occasionDate===occasionDate);
  if(saved)return saved;
  const policy=state.specialLeave?.policies.find(p=>p.typeId===typeId&&p.country===profile?.basedIn);
  return {profileId:profile?.id,typeId,occasionDate,country:profile?.basedIn,
    allowanceDays:policy?.allowanceDays,countingMethod:policy?.countingMethod,usedDays:0};
}

export function specialLeavePreview(state,profile,input,occasion=specialLeaveOccasion(state,profile,input.typeId,input.occasionDate)) {
  const result={occasion,dates:[],days:0,remaining:(occasion.allowanceDays||0)-(occasion.usedDays||0),error:''};
  if(!profile||!specialLeaveType(input.typeId)||!validDate(input.occasionDate))return {...result,error:'Choose a person, leave type and occasion date.'};
  if(!['EGY','UAE','KSA'].includes(occasion.country))return {...result,error:'Admin must set Based in on this profile first.'};
  if(!occasion.allowanceDays)return {...result,error:'Admin must configure this leave type for the person’s country first.'};
  if(!validDate(input.startDate)||!validDate(input.endDate)||input.endDate<input.startDate||dateDiff(input.startDate,input.endDate)>=366)return {...result,error:'Choose a valid range of at most 366 calendar days.'};
  const range=datesBetween(input.startDate,input.endDate);
  if(range.some(date=>{
    const shift=scheduleFor(state,profile.id,date);
    return shift.kind==='leave'||shift.id==='low_day'||state.lowDayCredits?.some(c=>c.profileId===profile.id&&c.workedDate===date&&c.reason!=='holiday_shortfall');
  }))return {...result,error:'This range overlaps leave, a replacement day or confirmed work. Choose a different range.'};
  result.dates=range.filter(date=>occasion.countingMethod==='calendar'||scheduleFor(state,profile.id,date).kind==='working');
  result.days=result.dates.length;
  if(!result.days)result.error='There are no eligible scheduled working days in this range.';
  else if(result.days>result.remaining)result.error=`This occasion has ${result.remaining} Special Leave days remaining.`;
  return result;
}

export function saveDemoSpecialPolicy(state,{typeId,country,allowanceDays,countingMethod}) {
  if(!specialLeaveType(typeId)||!['EGY','UAE','KSA'].includes(country))throw new Error('Choose a valid leave type and country.');
  if(allowanceDays!==null&&(!Number.isInteger(allowanceDays)||allowanceDays<1||allowanceDays>3650||!['calendar','working'].includes(countingMethod)))throw new Error('Enter an allowance and counting rule, or disable the policy.');
  Object.assign(state.specialLeave.policies.find(p=>p.typeId===typeId&&p.country===country),{allowanceDays,countingMethod:allowanceDays===null?null:countingMethod});
}

function refreshUsage(data) {
  for(const occasion of data.occasions)occasion.usedDays=data.requests.filter(r=>r.occasionId===occasion.id&&r.status==='approved').reduce((sum,r)=>sum+r.chargedDays,0);
}

export function submitDemoSpecialLeave(state,input) {
  const profile=state.profiles.find(p=>p.id===input.profileId),data=state.specialLeave;
  refreshUsage(data);
  const impact=specialLeavePreview(state,profile,input);
  if(impact.error)throw new Error(impact.error);
  if((input.note||'').length>500)throw new Error('Keep the note within 500 characters.');
  if(data.requests.some(r=>r.profileId===profile.id&&r.status==='pending'&&r.startDate<=input.endDate&&r.endDate>=input.startDate))throw new Error('Another pending Special Leave request overlaps these dates.');
  let occasion=impact.occasion;
  if(!occasion.id){occasion={...occasion,id:crypto.randomUUID()};data.occasions.push(occasion);}
  const request={id:crypto.randomUUID(),profileId:profile.id,occasionId:occasion.id,startDate:input.startDate,endDate:input.endDate,
    note:(input.note||'').trim(),status:'pending',requestedDays:impact.days,chargedDays:0,chargedDates:[],requestedAt:new Date().toISOString()};
  data.requests.unshift(request);
  return request;
}

export function decideDemoSpecialLeave(state,requestId,decision) {
  const data=state.specialLeave,request=data.requests.find(r=>r.id===requestId);
  if(!request||!['approved','rejected','cancelled'].includes(decision))throw new Error('Choose a valid request and decision.');
  if(decision==='cancelled'?!['pending','approved'].includes(request.status):request.status!=='pending')throw new Error('This request has already been decided.');
  const occasion=data.occasions.find(o=>o.id===request.occasionId),profile=state.profiles.find(p=>p.id===request.profileId);
  refreshUsage(data);
  if(decision==='approved') {
    const impact=specialLeavePreview(state,profile,{...request,typeId:occasion.typeId,occasionDate:occasion.occasionDate},occasion);
    if(impact.error)throw new Error(impact.error);
    const changes=impact.dates.map(date=>{
      const prior=state.scheduleOverrides.find(o=>o.profileId===profile.id&&o.date===date);
      const override={...(prior||{}),id:prior?.id||crypto.randomUUID(),profileId:profile.id,date,
        statusId:specialLeaveType(occasion.typeId).statusId,note:`Special leave request ${request.id}`};
      return {requestId:request.id,date,overrideId:override.id,prior:prior?structuredClone(prior):null,override,active:true};
    });
    for(const change of changes){state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==profile.id||o.date!==change.date);state.scheduleOverrides.push(change.override);data.days.push(change);}
    request.chargedDays=impact.days;request.chargedDates=impact.dates;
  } else if(decision==='cancelled'&&request.status==='approved') {
    const days=data.days.filter(d=>d.requestId===request.id&&d.active);
    if(days.some(d=>{const row=state.scheduleOverrides.find(o=>o.id===d.overrideId);return !row||row.statusId!==specialLeaveType(occasion.typeId).statusId||row.note!==`Special leave request ${request.id}`;}))throw new Error('A scheduled leave day changed. Reload and review before cancelling.');
    for(const day of days){state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.id!==day.overrideId);if(day.prior)state.scheduleOverrides.push(structuredClone(day.prior));day.active=false;}
  }
  request.status=decision;request.decidedAt=new Date().toISOString();refreshUsage(data);
  return request;
}
