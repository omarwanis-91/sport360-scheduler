import {datesBetween,parseDate,toIso,scheduleFor} from './scheduleLogic.mjs';

// Stable seed IDs also identify the recorded types introduced by migration 046.
export const specialLeaveTypes=[
  {id:'marriage',label:'Marriage',statusId:'special_marriage',color:'#7edc98'},
  {id:'maternity',label:'Maternity',statusId:'special_maternity',color:'#c190aa'},
  {id:'paternity',label:'Paternity',statusId:'special_paternity',color:'#87a3c3'}
];
export const isSpecialLeave=id=>typeof id==='string'&&id.startsWith('special_');
export const specialLeaveType=(state,id)=>state.specialLeave?.types?.find(type=>type.id===id);
export const activeSpecialLeaveTypes=state=>(state.specialLeave?.types||[]).filter(type=>type.active);
export const specialStatusLabel=label=>/\bleave$/i.test(label)?label:`${label} Leave`;
const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'')&&toIso(parseDate(date))===date;

export function initializeDemoSpecialLeave(state) {
  state.specialLeave||={enabled:true,requests:[],days:[]};
  const data=state.specialLeave;
  data.enabled=true;data.days||=[];data.requests||=[];
  if(data.catalogVersion!==2){
    data.types=specialLeaveTypes.map(type=>({...type,active:true}));
    for(const request of data.requests){
      const occasion=data.occasions?.find(o=>o.id===request.occasionId);
      const type=data.types.find(t=>t.id===(request.typeId||occasion?.typeId));
      request.typeId||=type?.id;request.typeLabel||=type?.label;request.statusId||=type?.statusId;
    }
    data.catalogVersion=2;
  }
  for(const type of data.types)if(!state.statuses.some(status=>status.id===type.statusId))state.statuses.push({id:type.statusId,label:specialStatusLabel(type.label),kind:'leave',color:type.color});
  const marriage=data.types.find(t=>t.statusId==='special_marriage');if(marriage)marriage.color='#7edc98';
  const marriageStatus=state.statuses.find(s=>s.id==='special_marriage');if(marriageStatus)marriageStatus.color='#7edc98';
  if(!data.skipWeekends){
    for(const request of data.requests.filter(r=>r.status==='approved')){
      const removed=[];
      for(const day of data.days.filter(d=>d.requestId===request.id&&d.active)){
        const row=state.scheduleOverrides.find(o=>o.id===day.overrideId);
        if(!row||row.statusId!==request.statusId||row.note!==`Special leave request ${request.id}`)continue;
        const before=day.prior?.statusId||scheduleFor(state,request.profileId,day.date).rotationStatus?.id;
        if(before!=='weekend')continue;
        state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.id!==day.overrideId);if(day.prior)state.scheduleOverrides.push(structuredClone(day.prior));
        day.active=false;day.excludedWeekend=true;removed.push(day.date);
      }
      request.chargedDates=(request.chargedDates||[]).filter(date=>!removed.includes(date));request.chargedDays=Math.max(0,(request.chargedDays||0)-removed.length);
    }
    data.skipWeekends=true;
  }
  return data;
}

export function addDemoSpecialType(state,label) {
  label=String(label||'').trim();
  if(!label||label.length>80)throw new Error('Enter a type name of up to 80 characters.');
  if(activeSpecialLeaveTypes(state).some(t=>t.label.toLowerCase()===label.toLowerCase()))throw new Error('An active Special Leave type already has this name.');
  const previous=state.specialLeave.types.find(t=>t.label.toLowerCase()===label.toLowerCase());
  if(previous){previous.active=true;return previous;}
  const id=crypto.randomUUID(),type={id,label,statusId:`special_${id}`,color:'#b391c6',active:true};
  state.specialLeave.types.push(type);
  state.statuses.push({id:type.statusId,label:specialStatusLabel(label),kind:'leave',color:type.color});
  return type;
}

export function removeDemoSpecialType(state,id) {
  const type=specialLeaveType(state,id);if(!type)throw new Error('Special Leave type not found.');
  type.active=false;
}

export function specialLeavePreview(state,profile,input,{recorded=false}={}) {
  const result={dates:[],days:0,error:''},type=specialLeaveType(state,input.typeId);
  if(!profile)return {...result,error:'Choose a person.'};
  if(!type||!recorded&&!type.active)return {...result,error:'Choose an available Special Leave type. Admin manages types in Settings.'};
  if(!validDate(input.startDate)||!validDate(input.endDate)||input.endDate<input.startDate)return {...result,error:'Choose a valid start and end date.'};
  const range=datesBetween(input.startDate,input.endDate);
  if(range.some(date=>{
    const shift=scheduleFor(state,profile.id,date);
    return shift.kind==='leave'||shift.id==='low_day'||state.lowDayCredits?.some(c=>c.profileId===profile.id&&c.workedDate===date&&c.reason!=='holiday_shortfall');
  }))return {...result,error:'This range overlaps leave, a replacement day or confirmed work. Choose a different range.'};
  const dates=range.filter(date=>{
    const override=state.scheduleOverrides.find(o=>o.profileId===profile.id&&o.date===date);
    return (override?.statusId||scheduleFor(state,profile.id,date).rotationStatus?.id)!=='weekend';
  });
  if(!dates.length)return {...result,error:'This range has no eligible days. Scheduled weekends stay unchanged.'};
  return {...result,dates,days:dates.length};
}

export function submitDemoSpecialLeave(state,input) {
  const profile=state.profiles.find(p=>p.id===input.profileId),data=state.specialLeave;
  const impact=specialLeavePreview(state,profile,input);
  if(impact.error)throw new Error(impact.error);
  if((input.note||'').length>500)throw new Error('Keep the note within 500 characters.');
  if(data.requests.some(r=>r.profileId===profile.id&&r.status==='pending'&&r.startDate<=input.endDate&&r.endDate>=input.startDate))throw new Error('Another pending Special Leave request overlaps these dates.');
  const type=specialLeaveType(state,input.typeId);
  const request={id:crypto.randomUUID(),profileId:profile.id,typeId:type.id,typeLabel:type.label,statusId:type.statusId,startDate:input.startDate,endDate:input.endDate,
    note:(input.note||'').trim(),status:'pending',requestedDays:impact.days,chargedDays:0,chargedDates:[],requestedAt:new Date().toISOString()};
  data.requests.unshift(request);return request;
}

export function decideDemoSpecialLeave(state,requestId,decision) {
  const data=state.specialLeave,request=data.requests.find(r=>r.id===requestId);
  if(!request||!['approved','rejected','cancelled'].includes(decision))throw new Error('Choose a valid request and decision.');
  if(decision==='cancelled'?!['pending','approved'].includes(request.status):request.status!=='pending')throw new Error('This request has already been decided.');
  const profile=state.profiles.find(p=>p.id===request.profileId);
  if(decision==='approved') {
    const impact=specialLeavePreview(state,profile,request,{recorded:true});
    if(impact.error)throw new Error(impact.error);
    const changes=impact.dates.map(date=>{
      const prior=state.scheduleOverrides.find(o=>o.profileId===profile.id&&o.date===date);
      const override={...(prior||{}),id:prior?.id||crypto.randomUUID(),profileId:profile.id,date,statusId:request.statusId,note:`Special leave request ${request.id}`};
      return {requestId:request.id,date,overrideId:override.id,prior:prior?structuredClone(prior):null,override,active:true};
    });
    for(const change of changes){state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==profile.id||o.date!==change.date);state.scheduleOverrides.push(change.override);data.days.push(change);}
    request.chargedDays=impact.days;request.chargedDates=impact.dates;
  } else if(decision==='cancelled'&&request.status==='approved') {
    const days=data.days.filter(d=>d.requestId===request.id&&d.active);
    if(days.some(d=>{const row=state.scheduleOverrides.find(o=>o.id===d.overrideId);return !row||row.statusId!==request.statusId||row.note!==`Special leave request ${request.id}`;}))throw new Error('A scheduled leave day changed. Reload and review before cancelling.');
    for(const day of days){state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.id!==day.overrideId);if(day.prior)state.scheduleOverrides.push(structuredClone(day.prior));day.active=false;}
  }
  request.status=decision;request.decidedAt=new Date().toISOString();return request;
}
