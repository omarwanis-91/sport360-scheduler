import {scheduleFor,parseDate} from './scheduleLogic.mjs';
import {profileTeamIds} from './profileStructure.mjs';

export const staffingShifts=[['morning','Morning'],['midday','Mid-day'],['night','Night'],['ground','On Ground']];
export function weekdayDate(date){return new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(parseDate(date));}
export function validateStaffingRules(rules){
  if(!Array.isArray(rules)||rules.length>staffingShifts.length)throw new Error('Choose valid shift thresholds.');
  const seen=new Set();
  return rules.map(rule=>{
    if(!staffingShifts.some(([id])=>id===rule.statusId)||seen.has(rule.statusId))throw new Error('Choose each working shift once.');
    seen.add(rule.statusId);
    const number=value=>rule.enabled===false||value===''||value==null?null:Number(value);
    let warningBelow=number(rule.warningBelow),dangerAtOrBelow=number(rule.dangerAtOrBelow);
    for(const value of [warningBelow,dangerAtOrBelow])if(value!==null&&(!Number.isInteger(value)||value<0||value>1000))throw new Error('Thresholds must be whole numbers from 0 to 1000.');
    if(rule.enabled===false||warningBelow===0&&dangerAtOrBelow===0){warningBelow=null;dangerAtOrBelow=null;}
    if(warningBelow!==null&&dangerAtOrBelow!==null&&dangerAtOrBelow>warningBelow)throw new Error('Danger cannot be greater than Warning.');
    return {statusId:rule.statusId,warningBelow,dangerAtOrBelow};
  }).filter(r=>r.warningBelow!==null||r.dangerAtOrBelow!==null);
}
export function staffingLevel(rule,count){
  // The legacy storage key is retained; both thresholds are strictly below.
  if(rule.dangerAtOrBelow!=null&&count<rule.dangerAtOrBelow)return 'danger';
  if(rule.warningBelow!=null&&count<rule.warningBelow)return 'warning';
  return '';
}
// A daily Lead remains in their underlying working shift. Membership, not a
// display-placement preference, determines the departments affected by absence.
export function staffingCoverage(state,{departmentIds,dates,absences=[]}){
  const allowed=new Set(departmentIds),rules=(state.staffing?.rules||[]).filter(r=>allowed.has(r.departmentId));
  const absent=new Set(absences.map(a=>`${a.profileId}:${a.date}`)),result=[];
  for(const departmentId of new Set(rules.map(r=>r.departmentId))){
    const people=state.profiles.filter(p=>profileTeamIds(state,p).includes(departmentId));
    for(const date of [...new Set(dates)].sort()){
      const shifts=people.map(p=>({p,shift:scheduleFor(state,p.id,date)}));
      const unknown=shifts.filter(({shift})=>shift.id==='empty').length;
      if(!people.length||unknown===people.length)continue;
      for(const rule of rules.filter(r=>r.departmentId===departmentId)){
        const matched=shifts.filter(({shift})=>shift.kind==='working'&&shift.id===rule.statusId);
        const before=matched.length,after=matched.filter(({p})=>!absent.has(`${p.id}:${date}`)).length;
        result.push({departmentId,date,statusId:rule.statusId,before,after,unknown,level:staffingLevel(rule,after),warningBelow:rule.warningBelow,dangerAtOrBelow:rule.dangerAtOrBelow});
      }
    }
  }
  return result;
}
