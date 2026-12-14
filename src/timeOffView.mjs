import {datesBetween} from './scheduleLogic.mjs';
import {timeOffLabels,planTimeOff,timeOffEligible,timeOffReserved,previewHolidayDraft} from './timeOff.mjs';
import {countries,countryFlag,countryEligible,countryLabel} from './countries.mjs';
import {weekdayDate} from './staffing.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=source=>timeOffLabels[source]||source;
export function createTimeOffUI(b){
  let draft=null,stage='',picker=false,filter='pending',personFilter='',reviewId='',substitute=false,holidayId='',allocation={},gridDates=[],owner='',pickerBefore=[],holidaySetup=null;
  const state=()=>b.state(),flow=()=>stage==='allocate'&&draft?.holidayInput?draft.holidayPreview:state().timeOff,enabled=()=>flow()?.enabled===true,ui=()=>b.ui();
  const managed=p=>!!p&&b.manage(p),accessible=p=>!!p&&(p.id===b.profile()?.id||managed(p));
  const profile=id=>state().profiles.find(p=>p.id===id);
  const activeGrants=()=>flow().grants.filter(g=>!flow().announcements.find(h=>h.id===g.holidayId)?.removedAt);
  const ids=dates=>[...new Set(dates)].sort();
  function range(from,through){if(!from||!through||through<from||Date.parse(through)-Date.parse(from)>365*86400000)throw new Error('Choose a date range of up to 366 days.');return datesBetween(from,through);}
  function remaining(p){const units=activeGrants().filter(g=>g.profileId===p.id&&g.holidayId===holidayId);const available=units.filter(g=>!g.assignedDate&&!timeOffReserved(flow(),'holiday',g.id)&&!timeOffReserved(flow(),'late_holiday',g.id)).length;const selected=allocation[p.id]?.length?safePlan({profileId:p.id,intent:'holiday',holidayId,dates:allocation[p.id]}).days.filter(d=>['holiday','late_holiday'].includes(d.source)).length:0;return Math.max(0,available-selected);}

  const dateSummary=dates=>dates.length>3?`${weekdayDate(dates[0])} → ${weekdayDate(dates.at(-1))} · ${dates.length} selected days`:dates.map(weekdayDate).join(', ');
  const name=p=>b.name(p),current=()=>flow()?.requests.find(r=>r.id===reviewId);
  function refresh(){
    const modal=document.querySelector('.time-off-modal'),content=modal?.querySelector('.time-off-content');
    if(!content||ui().drawer?.type!=='time-off'){b.render();return;}
    const focused=document.activeElement;
    const key=focused?.id?`#${focused.id}`:focused?.dataset.wfCell?`[data-wf-cell="${focused.dataset.wfCell}"][data-profile-id="${focused.dataset.profileId}"]`:focused?.dataset.wfColumn?`[data-wf-column="${focused.dataset.wfColumn}"]`:focused?.name?`[name="${focused.name}"]`:null;
    const scroll=content.querySelector('.time-off-grid-scroll'),position=scroll&&[scroll.scrollLeft,scroll.scrollTop],top=modal.scrollTop;
    const template=document.createElement('template');template.innerHTML=renderDrawer();
    content.innerHTML=template.content.querySelector('.time-off-content').innerHTML;
    modal.querySelector('#drawer-title').textContent=template.content.querySelector('#drawer-title').textContent;
    modal.classList.toggle('request-review-modal',['allocate','review'].includes(stage));
    afterRender(true);if(key)modal.querySelector(key)?.focus({preventScroll:true});
    const next=content.querySelector('.time-off-grid-scroll');if(position&&next){next.scrollLeft=position[0];next.scrollTop=position[1];}modal.scrollTop=top;
  }
  function show(next){stage=next;ui().drawer={type:'time-off'};refresh();}
  const staffing=(dates,absences=[],profileIds=absences.map(a=>a.profileId))=>b.staffing?.(dates,absences,profileIds)||'';
  function newRequest(intent='annual',profileId,creditHoliday,date=b.today){
    if(b.readonly())return;
    draft={profileId:profileId||b.profile()?.id,intent,holidayId:creditHoliday||'',specialTypeId:state().specialLeave?.types.find(t=>t.active)?.id||'',chargeYear:Number(b.today.slice(0,4)),dates:[],reason:'',startDate:date,endDate:date};substitute=false;picker=false;
    show(b.supervisor()?'recipient':'form');
  }
  function safePlan(input,exclude){try{return {days:planTimeOff({...state(),timeOff:flow()},input,exclude),error:''};}catch(error){return {days:[],error:error.message};}}
  function summary(days){const counts={};for(const d of days)counts[d.source]=(counts[d.source]||0)+1;return `<div class="time-off-breakdown">${Object.entries(counts).map(([source,n])=>`<span class="time-off-source ${source}">${n} ${esc(label(source))}</span>`).join('')||'<span class="hint">No days selected</span>'}</div>`;}
  const requestTitle=r=>r.intent==='special'?(r.typeLabel||state().specialLeave?.types.find(t=>t.id===r.specialTypeId)?.label||'Special Leave'):label(r.intent||'annual');
  function requestRow(r,legacy=''){
    const p=profile(r.profileId),dates=r.days?.map(d=>d.date)||[r.startDate,r.endDate];
    const planned=r.intent==='planned_holiday'&&r.days?.some(d=>d.source==='annual');
    return `<button class="request-row" ${legacy?`data-open-drawer="${legacy}" data-request-id="${r.id}"`:`data-wf-review="${r.id}"`}><div class="avatar">${b.avatar(p)}</div><div><strong>${name(p)}</strong><span>${esc(requestTitle(r))} · ${esc(dateSummary(dates))}</span>${planned?'<small>Awaiting holiday announcement · Annual fallback</small>':''}${r.originalDates?`<small>Originally requested: ${r.originalDates.map(weekdayDate).join(', ')}</small>`:''}</div><mark class="${r.status}">${r.days?.some(d=>d.status==='approved')&&r.status==='pending'?'Partially allocated':r.status}</mark></button>`;
  }
  function renderRequests(){
    const matches=r=>(filter==='all'||r.status===filter)&&(!personFilter||r.profileId===personFilter)&&accessible(profile(r.profileId));
    const rows=[...flow().requests.filter(matches).map(r=>({at:r.requestedAt,html:requestRow(r)})),...state().vacationRequests.filter(r=>!r.timeOffRequestId&&matches(r)).map(r=>({at:r.requestedAt,html:requestRow(r,'request-detail')})),...(state().specialLeave?.requests||[]).filter(r=>!r.timeOffRequestId&&matches(r)).map(r=>({at:r.requestedAt,html:requestRow({...r,intent:'special'},'special-detail')}))].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    return b.topbar('Requests','Annual, Holiday Days, Low Days and Special Leave',b.readonly()?'':'<button class="primary" data-wf-new>＋ New request</button>')+`<div class="control-row"><div class="filter-group">${['pending','approved','rejected','cancelled','all'].map(s=>`<button class="segment ${filter===s?'active':''}" data-wf-filter="${s}" aria-pressed="${filter===s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div><label>Person<select id="wf-person-filter"><option value="">All people</option>${state().profiles.filter(accessible).map(p=>`<option value="${p.id}" ${personFilter===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div><section class="list-panel">${rows.map(r=>r.html).join('')||'<div class="empty-state compact">No matching requests.</div>'}</section>`;
  }
  const smallIcon=id=>`<span class="owed-icon" aria-hidden="true">${b.icons?.[id]||''}</span>`;
  const dateChip=(date,title='')=>`<time datetime="${date}" class="owed-date" title="${esc(title||weekdayDate(date))}">${esc(weekdayDate(date))}</time>`;
  function owed(profiles){
    const visible=new Set(profiles.map(p=>p.id)),selectedPerson=profiles.length===1?profiles[0].id:personFilter,grants=activeGrants().filter(g=>visible.has(g.profileId));
    const people=profiles.filter(p=>grants.some(g=>g.profileId===p.id)||state().lowDayCredits.some(c=>c.profileId===p.id));
    const holidays=flow().announcements.filter(h=>!h.removedAt).map(h=>{
      const cards=people.filter(p=>!selectedPerson||p.id===selectedPerson).map(p=>{
        const units=grants.filter(g=>g.holidayId===h.id&&g.profileId===p.id);if(!units.length)return '';
        const remaining=units.filter(g=>!g.assignedDate),reserved=remaining.filter(g=>timeOffReserved(flow(),'holiday',g.id)||timeOffReserved(flow(),'late_holiday',g.id)),assigned=units.filter(g=>g.assignedDate);
        return `<article class="replacement-card holiday-credit-card"><strong>${name(p)}</strong><div class="owed-counts"><span><b>${remaining.length-reserved.length}</b><small>Available</small></span>${reserved.length?`<span><b>${reserved.length}</b><small>Reserved</small></span>`:''}${assigned.length?`<span><b>${assigned.length}</b><small>Assigned</small></span>`:''}</div>${assigned.length?`<div class="owed-bookings">${assigned.sort((a,c)=>a.assignedDate.localeCompare(c.assignedDate)).map(g=>`<span class="owed-booking">${dateChip(g.assignedDate,'Assigned holiday day')}${managed(p)&&g.assignedDate>=b.today&&!b.readonly()?`<button class="icon-button" data-wf-return-grant="${g.id}" aria-label="Return day ${weekdayDate(g.assignedDate)}" title="Return day">${smallIcon('rotations')}</button>`:''}</span>`).join('')}</div>`:''}<div class="owed-deadline ${units[0].dueDate<b.today?'late':''}" title="Holiday replacement deadline">${smallIcon('scheduler')}<span>Use by</span>${dateChip(units[0].dueDate)}${units[0].dueDate<b.today?'<mark>Late</mark>':''}</div>${!b.readonly()?`<button class="ghost" data-wf-use-holiday="${h.id}" data-profile-id="${p.id}">${smallIcon('scheduler')}${managed(p)?'Assign days':'Request days'}</button>`:''}</article>`;
      }).join('');
      return cards?`<section class="holiday-owed-group"><header><h4>${smallIcon('scheduler')}${esc(h.name)}</h4><div class="owed-official-dates" aria-label="Official dates">${h.dates.map(d=>dateChip(d)).join('')}</div></header><div class="replacement-card-grid">${cards}</div></section>`:'';
    }).join('');
    const low=state().lowDayCredits.filter(c=>c.reason!=='holiday_shortfall'&&!c.holidayGrantId&&visible.has(c.profileId)&&(!selectedPerson||c.profileId===selectedPerson)).map(c=>{
      const reserved=timeOffReserved(flow(),'low_day',c.id),request=flow().requests.find(r=>r.days.some(d=>d.creditId===c.id&&['pending','approved'].includes(d.status)));
      return `<article class="replacement-card"><strong>${name(profile(c.profileId))}</strong><div class="owed-deadline" title="Worked day">${smallIcon('sun')}<span>Worked</span>${dateChip(c.workedDate)}</div><div class="owed-deadline" title="Low Day deadline">${smallIcon('scheduler')}<span>Use by</span>${dateChip(c.dueDate)}</div>${c.replacementDate?`<div class="owed-bookings">${dateChip(c.replacementDate,'Booked replacement day')}</div>`:`<span class="owed-status">${reserved?'Reserved':'Available'}</span>`}${!b.readonly()&&managed(profile(c.profileId))&&(c.replacementDate||reserved)?request?`<button class="ghost" data-wf-review="${request.id}">Review request</button>`:`<button class="ghost" data-open-drawer="low-day-book" data-credit-id="${c.id}">View booking</button>`:''}${!c.replacementDate&&!b.readonly()?`<button class="ghost" data-wf-low="${c.profileId}">Request day</button>`:''}</article>`;
    }).join('');
    return `<section class="list-panel time-off-owed"><div class="section-heading"><h2>Days owed</h2><label class="owed-person-filter">Person<select id="wf-owed-person"><option value="">All people</option>${people.map(p=>`<option value="${p.id}" ${selectedPerson===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></div><h3>${smallIcon('scheduler')}Holiday Days</h3>${holidays||'<p class="hint">No Holiday Days.</p>'}<h3>${smallIcon('sun')}Low Days</h3><div class="replacement-card-grid">${low||'<p class="hint">No Low Days.</p>'}</div></section>`;
  }

  function renderProfile(p){
    const events=flow().events.filter(e=>e.profileId===p.id).slice(0,5);
    return owed([p])+`<section class="list-panel"><div class="section-heading"><h2>Time-off requests</h2>${!b.readonly()&&accessible(p)?`<button class="ghost" data-wf-new data-profile-id="${p.id}">New request</button>`:''}</div>${flow().requests.filter(r=>r.profileId===p.id).slice(0,5).map(r=>requestRow(r)).join('')||'<p class="hint">No requests recorded.</p>'}${events.length?`<h3>Request updates</h3>${events.map(e=>`<p class="hint">${esc(e.message)} <small>${esc(e.createdAt.slice(0,10))}</small></p>`).join('')}` :''}</section>`;
  }
  function settings(){return `<section class="list-panel"><h2>Holiday replacement window</h2><p class="hint">Calendar days after the final official date. New grants use the policy effective on the first official date; existing deadlines stay recorded.</p><form id="wf-policy" class="time-off-controls"><label>Calendar days<input name="days" type="number" min="1" max="365" required value="${flow().policies.filter(p=>p.effectiveFrom<=b.today).sort((a,c)=>c.effectiveFrom.localeCompare(a.effectiveFrom))[0]?.days||30}"></label><label>Effective from<input name="effectiveFrom" type="date" required value="${b.today}"></label><button class="primary">Save policy</button></form><div class="time-off-policy-list">${flow().policies.map(p=>`<span>${p.effectiveFrom} · ${p.days} days</span>`).join('')}</div></section>`;}
  function recipient(){return `<div class="drawer-stack"><p>Who is this request for?</p><button class="primary wide" data-wf-self>For myself</button><button class="ghost wide" data-wf-employee>For a department employee</button><div id="wf-employee-choice" hidden><label>Employee<select id="wf-recipient">${state().profiles.filter(p=>managed(p)&&p.id!==b.profile()?.id).map(p=>`<option value="${p.id}" ${draft.profileId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><button class="primary wide" data-wf-recipient-next>Continue</button></div></div>`;}
  function form(){
    const impact=draft.dates.length?safePlan(draft,substitute?reviewId:undefined):{days:[],error:''};
    const year=Number(b.today.slice(0,4)),years=ids([...(state().annualBalances||[]).filter(x=>x.profileId===draft.profileId&&x.year<=year+1).map(x=>x.year),year,year+1]);
    const special=draft.intent==='special',annual=draft.intent==='annual'||draft.intent==='planned_holiday'||impact.days.some(d=>d.source==='annual');
    return `<form class="drawer-form" id="wf-request-form"><strong>${name(profile(draft.profileId))}</strong><label>Request type<select name="intent" ${substitute?'disabled':''}>${Object.entries(timeOffLabels).filter(([id])=>id!=='late_holiday').map(([id,title])=>`<option value="${id}" ${draft.intent===id?'selected':''}>${title}</option>`).join('')}</select></label>${draft.intent==='planned_holiday'?'<p class="time-off-intent">Awaiting holiday announcement. These dates use Annual unless an eligible holiday is announced. Matching days update automatically.</p>':''}${draft.intent==='holiday'?`<label>Holiday<select name="holidayId"><option value="">Use available Holiday Days</option>${flow().announcements.filter(h=>activeGrants().some(g=>g.profileId===draft.profileId&&g.holidayId===h.id)).map(h=>`<option value="${h.id}" ${h.id===draft.holidayId?'selected':''}>${esc(h.name)}</option>`).join('')}</select></label>`:''}${special?`<label>Special Leave type<select name="specialTypeId">${state().specialLeave.types.filter(t=>t.active).map(t=>`<option value="${t.id}" ${t.id===draft.specialTypeId?'selected':''}>${esc(t.label)}</option>`).join('')}</select></label>`:''}<div class="form-grid two"><label>From<input name="startDate" type="date" value="${draft.startDate}" required></label><label>Through<input name="endDate" type="date" min="${draft.startDate}" value="${draft.endDate}" required></label></div><div class="time-off-controls"><button class="ghost" type="button" data-wf-range>Use working days in range</button><button class="ghost" type="button" data-wf-pick>Pick from schedule</button></div><div class="time-off-date-chips">${draft.dates.map(date=>`<button class="ghost" type="button" data-wf-remove-date="${date}">${weekdayDate(date)} ×</button>`).join('')}</div>${summary(impact.days)}${staffing(draft.dates,draft.dates.map(date=>({profileId:draft.profileId,date})))}${impact.error?`<p class="form-error">${esc(impact.error)}</p>`:''}${annual?`<label>Charge Annual to year<select name="chargeYear" required>${years.map(year=>`<option value="${year}" ${Number(year)===draft.chargeYear?'selected':''}>${year}</option>`).join('')}</select></label>`:''}<label>Note<textarea name="reason" maxlength="500">${esc(draft.reason)}</textarea></label>${impact.days.some(d=>d.source==='late_holiday')?'<p class="time-off-intent">Late holiday replacement needs supervisor approval. Its holiday entitlement stays attached to the request.</p>':''}<button class="primary wide" ${!draft.dates.length||impact.error?'disabled':''}>${substitute?'Approve substitute dates':'Submit request'}</button></form>`;
  }
  function grid(profiles,dates,selectable=false){return `<div class="time-off-grid-scroll"><table class="time-off-grid"><thead><tr><th>People</th>${dates.map(date=>`<th>${weekdayDate(date)}${selectable?(()=>{const eligible=profiles.filter(p=>timeOffEligible(state(),p.id,date)),all=eligible.length>0&&eligible.every(p=>allocation[p.id]?.includes(date));return `<button class="ghost ${all?'active':''}" data-wf-column="${date}" aria-pressed="${all}" ${eligible.length?'':'disabled'} title="${all?'Clear':'Select'} available shifts on ${weekdayDate(date)}">${all?'Clear day':'Select day'}</button>`;})():''}</th>`).join('')}</tr></thead><tbody>${profiles.map(p=>`<tr><th>${name(p)}${selectable?`<small>${remaining(p)} Holiday Days remaining</small>`:''}</th>${dates.map(date=>{
    const shift=b.schedule(p.id,date),chosen=allocation[p.id]?.includes(date),can=selectable&&!b.readonly()&&managed(p)&&timeOffEligible(state(),p.id,date);
    let source='';if(chosen)source=safePlan({profileId:p.id,intent:'holiday',holidayId,dates:allocation[p.id]}).days.find(d=>d.date===date)?.source;
    return `<td><button type="button" class="time-off-cell ${esc(shift.id)} ${chosen?'selected':''}" ${selectable?`data-wf-cell="${date}" data-profile-id="${p.id}" aria-pressed="${!!chosen}"`:''} ${!can?'disabled':''}><strong>${esc(shift.id==='public_holiday'?shift.holidayName:shift.label||shift.id)}</strong><small>${source?esc(label(source)):esc(shift.source||'')}</small></button></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;}
  function review(){
    const r=current();if(!r)return '<p>This request is unavailable.</p>';
    const p=profile(r.profileId),team=state().profiles.filter(person=>accessible(person)&&person.departmentIds?.some(id=>p.departmentIds?.includes(id))),dates=r.days.map(d=>d.date);
    return `<div class="drawer-stack"><strong>${name(p)} · ${esc(requestTitle(r))}</strong><span>${esc(r.status)}</span>${r.originalDates?`<p>Originally requested: ${r.originalDates.map(weekdayDate).join(', ')}</p>`:''}${summary(r.days)}${r.days.map(d=>`<div class="detail-line"><span>${weekdayDate(d.date)}</span><strong>${esc(label(d.source))} · ${d.status}${d.previousSource?' · Converted from Annual':''}</strong></div>`).join('')}<p class="hint">${esc(r.reason)}</p>${staffing(dates,r.days.filter(d=>d.status==='pending').map(d=>({profileId:r.profileId,date:d.date})),[r.profileId])}<h3>Team schedule</h3><div class="time-off-impact">${b.impact(p,dates).map(d=>`<span class="${d.target&&d.after<d.target?'low-coverage':''}"><strong>${weekdayDate(d.date)}</strong> ${d.before} → ${d.after} working${d.target?` · target ${d.target}`:''}${d.events.length?`<small>${esc(d.events.join(', '))}</small>`:''}</span>`).join('')}</div>${grid(team.length?team:[p],dates)}${!b.readonly()&&managed(p)&&r.status==='pending'?`<div class="time-off-controls"><button class="primary" data-wf-decision="approved">Approve pending days</button><button class="danger" data-wf-decision="rejected">Reject pending days</button>${r.days.every(d=>d.status==='pending')?'<button class="ghost" data-wf-substitute>Choose substitute dates</button>':''}</div>`:''}${!b.readonly()&&accessible(p)&&['pending','approved'].includes(r.status)?'<button class="ghost" data-wf-cancel-request>Cancel request</button>':''}</div>`;
  }
  function officialDayCount(){try{return range(holidaySetup.startDate,holidaySetup.endDate).length;}catch{return 1;}}
  function exceptionPeople(){return state().profiles.filter(p=>countryEligible(p,holidaySetup.countries)).sort((a,b)=>a.name.localeCompare(b.name));}
  function countryDays(p){return holidaySetup.countryAllowances[p.basedIn]??officialDayCount();}
  function exceptionRows(){const max=officialDayCount();return exceptionPeople().map(p=>{
    const chosen=Object.hasOwn(holidaySetup.personExceptions,p.id),days=chosen?holidaySetup.personExceptions[p.id]:countryDays(p);
    return `<div class="holiday-allowance-row"><label><input type="checkbox" data-wf-person-exception="${p.id}" ${chosen?'checked':''}><span>${name(p)}<small>${esc(countryLabel(p.basedIn))}${!p.basedIn?' · defaults to full range':''}</small></span></label><input type="number" min="0" max="${max}" step="1" required value="${days}" data-wf-person-days="${p.id}" aria-label="${esc(p.name)} holiday days" ${chosen?'':'disabled'}></div>`;
  }).join('')||'<p class="hint">Select countries to see eligible people.</p>';}
  function holidayForm(){
    holidaySetup||={name:'',startDate:b.today,endDate:b.today,countries:countries.map(([id])=>id),countryAllowances:{},personExceptions:{}};
    const h=holidaySetup,max=officialDayCount(),allowances=flow().holidayAllowances;
    return `<form class="drawer-form" id="wf-holiday"><label>Holiday name<input name="name" maxlength="100" value="${esc(h.name)}" required></label><div class="form-grid two"><label>From<input name="startDate" type="date" value="${h.startDate}" required></label><label>Through<input name="endDate" type="date" min="${h.startDate}" value="${h.endDate}" required></label></div><fieldset class="country-choices ${allowances?'holiday-country-allowances':''}"><legend>${allowances?'Countries and allowance':'Eligible countries'}</legend>${countries.map(([id,title])=>`<div class="${allowances?'holiday-allowance-row':'country-choice'}"><label><input name="countries" value="${id}" type="checkbox" ${h.countries.includes(id)?'checked':''}>${countryFlag(id)} ${title}</label>${allowances?`<label class="holiday-days-field"><span>Days</span><input name="days-${id}" type="number" min="0" max="${max}" step="1" required value="${h.countryAllowances[id]??max}" aria-label="${title} holiday days" data-wf-country-days="${id}" ${h.countries.includes(id)?'':'disabled'}></label>`:''}</div>`).join('')}</fieldset>${allowances?`<p class="hint" data-wf-allowance-hint>Days default to the full official range. Set 0–${max} days per country; weekends never consume them.</p><details class="holiday-person-exceptions"><summary>Person exceptions <span id="wf-exception-count">${Object.keys(h.personExceptions).length||''}</span></summary><p class="hint">Optional. Tick a person to replace their country allowance for this holiday only.</p><div id="wf-person-exceptions">${exceptionRows()}</div></details>`:'<p class="hint">Every eligible person receives the full number of official dates, including dates on their scheduled weekend.</p>'}<div class="time-off-controls"><button class="primary">Choose shifts</button><button type="button" class="ghost" data-wf-close>Cancel holiday</button></div><p class="hint">Nothing is saved until the next step. Allocation can be finished later.</p></form>`;
  }
  function allowanceSummary(h){
    if(!h?.countryAllowances||!Object.keys(h.countryAllowances).length)return '';
    return `<div class="holiday-allowance-summary">${countries.filter(([id])=>h.countries.includes(id)).map(([id,title])=>`<span>${countryFlag(id)} ${title} · ${h.countryAllowances[id]} days</span>`).join('')}${h.personExceptions?.length?`<span>${h.personExceptions.length} person exception${h.personExceptions.length===1?'':'s'}</span>`:''}</div>`;
  }
  function bindHolidayForm(form){
    const h=holidaySetup,hasAllowances=flow().holidayAllowances;
    function syncFields(rangeChanged=false){
      const max=officialDayCount();
      if(rangeChanged){for(const key of Object.keys(h.countryAllowances))h.countryAllowances[key]=Math.min(max,h.countryAllowances[key]);for(const key of Object.keys(h.personExceptions))h.personExceptions[key]=Math.min(max,h.personExceptions[key]);}
      const eligible=new Set(exceptionPeople().map(p=>p.id));for(const id of Object.keys(h.personExceptions))if(!eligible.has(id))delete h.personExceptions[id];
      for(const field of form.querySelectorAll('[data-wf-country-days]')){field.max=max;field.disabled=!h.countries.includes(field.dataset.wfCountryDays);field.value=h.countryAllowances[field.dataset.wfCountryDays]??max;}
      const rows=form.querySelector('#wf-person-exceptions');if(rows)rows.innerHTML=exceptionRows();
      const count=form.querySelector('#wf-exception-count');if(count)count.textContent=Object.keys(h.personExceptions).length||'';
      const hint=form.querySelector('[data-wf-allowance-hint]');if(hint)hint.textContent=`Days default to the full official range. Set 0–${max} days per country; weekends never consume them.`;
    }
    form.addEventListener('input',e=>{
      const field=e.target;
      if(field.name==='name')h.name=field.value;
      if(field.dataset.wfCountryDays){h.countryAllowances[field.dataset.wfCountryDays]=field.valueAsNumber;const rows=form.querySelector('#wf-person-exceptions');if(rows)rows.innerHTML=exceptionRows();}
      if(field.dataset.wfPersonDays)h.personExceptions[field.dataset.wfPersonDays]=field.valueAsNumber;
    });
    form.addEventListener('change',e=>{
      const field=e.target;
      if(field.name==='startDate'||field.name==='endDate'){
        form.elements.endDate.min=form.elements.startDate.value;
        if(form.elements.endDate.value<form.elements.startDate.value)form.elements.endDate.value=form.elements.startDate.value;
        h.startDate=form.elements.startDate.value;h.endDate=form.elements.endDate.value;syncFields(true);
      }
      if(field.name==='countries'){h.countries=[...form.querySelectorAll('[name="countries"]:checked')].map(el=>el.value);syncFields();}
      if(field.dataset.wfPersonException){const id=field.dataset.wfPersonException,amount=form.querySelector(`[data-wf-person-days="${id}"]`);amount.disabled=!field.checked;if(field.checked)h.personExceptions[id]=amount.valueAsNumber;else{delete h.personExceptions[id];amount.value=countryDays(profile(id));}form.querySelector('#wf-exception-count').textContent=Object.keys(h.personExceptions).length||'';}
    });
    form.addEventListener('submit',e=>{
      e.preventDefault();let dates;
      try{dates=range(h.startDate,h.endDate);const input={name:h.name,countries:h.countries,dates};
        if(hasAllowances){input.countryAllowances=Object.fromEntries(h.countries.map(c=>[c,h.countryAllowances[c]??dates.length]));input.personExceptions=Object.entries(h.personExceptions).map(([profileId,days])=>({profileId,days}));}
        const preview=previewHolidayDraft(state(),input,b.today);holidayId=preview.holidayId;draft={holidayInput:input,holidayPreview:preview.flow,departmentId:b.allocationDepartment()};allocation={};gridDates=dates;show('allocate');
      }catch(error){b.notify(error.message,'error');}
    });
  }
  function holidays(){return `<div class="drawer-stack">${b.admin()&&!b.readonly()?'<button class="primary" data-wf-add-holiday>Add holiday</button>':''}${flow().announcements.filter(h=>!h.removedAt).map(h=>`<div class="calendar-workflow-row"><div><strong>${esc(h.name)}</strong><span>${h.dates.map(weekdayDate).join(', ')} · ${h.dates.length} official date${h.dates.length===1?'':'s'} · use by ${weekdayDate(h.dueDate)}</span>${allowanceSummary(h)}</div><div class="time-off-controls"><button class="ghost" data-wf-open-holiday="${h.id}">Allocate / review</button>${b.admin()&&!b.readonly()&&flow().holidayLifecycle?`<button class="danger" data-wf-remove-holiday="${h.id}">Delete holiday</button>`:''}</div></div>`).join('')||'<p class="hint">No holidays declared.</p>'}</div>`;}
  function removalReview(){
    const h=flow().announcements.find(h=>h.id===holidayId),grants=activeGrants().filter(g=>g.holidayId===holidayId),gids=new Set(grants.map(g=>g.id));
    const days=flow().requests.flatMap(r=>r.days).filter(d=>gids.has(d.grantId)&&['pending','approved','worked'].includes(d.status));
    const protectedHistory=grants.some(g=>g.workedDate||g.assignedDate&&g.assignedDate<b.today)||days.some(d=>d.status==='worked'||d.status==='approved'&&d.date<b.today);
    return `<div class="drawer-stack"><strong>${esc(h?.name)}</strong><p>${h?.dates.map(weekdayDate).join(', ')||''}</p><p>Deleting removes unused entitlement and restores upcoming Holiday Day bookings. Existing request records remain in history. Planned holiday leave returns to Annual using its original charge year. Other Annual and Low Days stay unchanged.</p><p class="hint">${grants.filter(g=>g.assignedDate).length} assigned days · ${days.filter(d=>d.status==='pending').length} reserved dates</p>${protectedHistory?'<p class="form-error">This holiday has taken or worked days. Those records are protected, so the holiday cannot be deleted.</p>':''}<div class="time-off-controls"><button class="danger" data-wf-confirm-remove ${protectedHistory?'disabled':''}>Delete holiday</button><button class="ghost" data-wf-back-holidays>Keep holiday</button></div></div>`;
  }
  function allocationDepartments(){return b.departments().filter(d=>state().profiles.some(p=>managed(p)&&p.departmentIds?.includes(d.id)&&activeGrants().some(g=>g.profileId===p.id&&g.holidayId===holidayId)&&(!draft?.onlyProfileId||draft.onlyProfileId===p.id)));}
  function allocationPeople(){return state().profiles.filter(p=>managed(p)&&p.departmentIds?.includes(draft?.departmentId)&&activeGrants().some(g=>g.profileId===p.id&&g.holidayId===holidayId)&&(!draft?.onlyProfileId||draft.onlyProfileId===p.id));}
  function allocationView(){
    const h=flow().announcements.find(h=>h.id===holidayId),departments=allocationDepartments();
    if(!departments.some(d=>d.id===draft.departmentId))draft.departmentId=departments[0]?.id;
    const people=allocationPeople(),plans=Object.entries(allocation).flatMap(([profileId,dates])=>dates.length?safePlan({profileId,intent:'holiday',holidayId,dates}).days.map(d=>({...d,profileId})):[]);
    return `<div class="drawer-stack"><strong>${esc(h?.name)}</strong><p class="hint">Official dates: ${h?.dates.map(weekdayDate).join(', ')||''}</p>${allowanceSummary(h)}<p class="hint">Select working shifts by department. Holiday Days are used first, then available Low Days. Excess dates create Annual requests. Dates after the holiday deadline request a late replacement.</p><label class="holiday-department-choice">Department<select id="wf-allocation-department">${departments.map(d=>`<option value="${d.id}" ${draft.departmentId===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label><div class="time-off-controls"><label>From<input id="wf-grid-start" type="date" value="${gridDates[0]||b.today}"></label><label>Through<input id="wf-grid-end" type="date" min="${gridDates[0]||b.today}" value="${gridDates.at(-1)||b.today}"></label><button class="ghost" data-wf-grid-range>Show dates</button></div><div class="holiday-selection-feedback"><div class="holiday-funding-summary">${summary(plans)}</div><p class="hint">${plans.length} selected days · ${new Set(plans.map(d=>d.profileId)).size} people</p></div>${grid(people,gridDates,true)}${staffing(ids(plans.map(d=>d.date)),plans)}<div class="time-off-controls"><button class="primary" data-wf-save-allocation ${!plans.length||b.readonly()?'disabled':''}>${draft?.holidayInput?'Save holiday and allocations':'Save selected allocations'}</button><button class="ghost" data-wf-finish-later>Finish later / skip allocation</button>${draft?.holidayInput?'<button class="ghost" data-wf-back-holiday>Back to details</button><button class="ghost" data-wf-close>Cancel holiday</button>':''}</div><p class="hint">Unselected entitlement stays in Team → Alerts → Holiday Days.</p></div>`;
  }
  function renderDrawer(){const titles={recipient:'New request',form:substitute?'Substitute dates':'New time-off request',review:'Review time off',holiday:'Declare public holiday',holidays:'Public holidays',remove:'Delete public holiday',allocate:'Assign holiday days'};return `<div class="profile-editor-scrim" aria-hidden="true"></div><aside class="drawer open creation-modal time-off-modal ${['allocate','review'].includes(stage)?'request-review-modal':''}" role="dialog" aria-modal="true" aria-labelledby="drawer-title" tabindex="-1"><div class="drawer-head"><h2 id="drawer-title">${titles[stage]}</h2><button class="icon-button" data-wf-close aria-label="Close time off">×</button></div><div class="time-off-content">${stage==='recipient'?recipient():stage==='form'?form():stage==='review'?review():stage==='holiday'?holidayForm():stage==='holidays'?holidays():stage==='remove'?removalReview():allocationView()}</div></aside>`;}
  function pickerBar(){if(!picker)return '';return `<section class="time-off-picker-bar" role="region" aria-label="Choose time-off dates"><div><strong>Select days for ${name(profile(draft.profileId))}</strong>${summary(safePlan(draft,substitute?reviewId:undefined).days)}</div><div><button class="primary" data-wf-use-dates>Use ${draft.dates.length} selected days</button><button class="ghost" data-wf-abandon-picker>Cancel selection</button></div></section>`;}
  async function command(action,input,done){if(b.readonly())return;await b.mutate(action,input,done);}
  function closeHolidayDrawer(){if(draft?.holidayInput)draft=null;holidaySetup=null;allocation={};ui().drawer=null;stage='';b.render();}
  function openAllocation(id,only){holidayId=id;allocation={};draft={onlyProfileId:only,departmentId:b.allocationDepartment()};gridDates=flow().announcements.find(h=>h.id===id)?.dates||[];show('allocate');}
  function readForm(){const f=document.querySelector('#wf-request-form');if(!f)return;for(const key of ['intent','holidayId','specialTypeId','startDate','endDate','reason'])if(f.elements[key])draft[key]=f.elements[key].value;if(f.elements.chargeYear)draft.chargeYear=Number(f.elements.chargeYear.value);}
  function toggleCell(id,date){const dates=allocation[id]||[];allocation[id]=dates.includes(date)?dates.filter(d=>d!==date):ids([...dates,date]);}
  document.addEventListener('click',event=>{
    if(!enabled())return;const button=event.target.closest('button,[data-open-drawer]');if(!button)return;
    if(picker&&button.matches('.shift-cell[data-date],.month-day[data-date]')){
      event.preventDefault();event.stopImmediatePropagation();if(button.dataset.profileId!==draft.profileId||!timeOffEligible(state(),draft.profileId,button.dataset.date,substitute?reviewId:undefined))return;
      draft.dates=draft.dates.includes(button.dataset.date)?draft.dates.filter(d=>d!==button.dataset.date):ids([...draft.dates,button.dataset.date]);b.render();return;
    }
    const drawer=button.dataset.openDrawer;
    if(['request-detail','special-detail'].includes(drawer)){
      const parent=flow().requests.find(r=>r.id===button.dataset.requestId||r.days.some(d=>d.annualRequestId===button.dataset.requestId||d.specialRequestId===button.dataset.requestId));
      if(parent){event.preventDefault();event.stopImmediatePropagation();reviewId=parent.id;substitute=false;show('review');return;}
    }
    const known=button.matches('[data-wf-back-holiday],[data-wf-remove-holiday],[data-wf-confirm-remove],[data-wf-back-holidays],[data-wf-finish-later],[data-wf-new],[data-wf-low],[data-wf-use-holiday],[data-wf-open-holiday],[data-wf-add-holiday],[data-wf-review],[data-wf-close],[data-wf-self],[data-wf-employee],[data-wf-recipient-next],[data-wf-range],[data-wf-pick],[data-wf-remove-date],[data-wf-use-dates],[data-wf-abandon-picker],[data-wf-filter],[data-wf-cell],[data-wf-column],[data-wf-grid-range],[data-wf-save-allocation],[data-wf-decision],[data-wf-substitute],[data-wf-cancel-request],[data-wf-return-grant]')||button.id==='enter-public-holiday'||['request','special-request','holidays'].includes(drawer);
    if(!known)return;event.preventDefault();event.stopImmediatePropagation();
    if(button.dataset.wfReturnGrant){command('return_grant',{grantId:button.dataset.wfReturnGrant},()=>{ui().drawer=null;b.render();});return;}
    if(button.dataset.wfFilter){filter=button.dataset.wfFilter;b.render();return;}
    if(button.hasAttribute('data-wf-close')){closeHolidayDrawer();return;}
    if(button.dataset.wfRemoveHoliday){if(b.admin()&&!b.readonly()){holidayId=button.dataset.wfRemoveHoliday;show('remove');}return;}
    if(button.hasAttribute('data-wf-confirm-remove')){command('remove_holiday',{holidayId},()=>{draft=null;allocation={};show('holidays');});return;}
    if(button.hasAttribute('data-wf-back-holidays')){show('holidays');return;}
    if(button.hasAttribute('data-wf-finish-later')){if(draft?.holidayInput)command('create_holiday',{...draft.holidayInput,batches:[]},closeHolidayDrawer);else closeHolidayDrawer();return;}
    if(button.hasAttribute('data-wf-new')||['request','special-request'].includes(drawer)){newRequest(drawer==='special-request'?'special':'annual',button.dataset.profileId,'',button.dataset.date||b.today);return;}
    if(button.id==='enter-public-holiday'||button.hasAttribute('data-wf-add-holiday')){if(b.admin()&&!b.readonly()){draft=null;holidaySetup=null;allocation={};show('holiday');}return;}
    if(button.hasAttribute('data-wf-back-holiday')){draft=null;allocation={};show('holiday');return;}
    if(drawer==='holidays'){show('holidays');return;}
    if(button.dataset.wfUseHoliday){if(managed(profile(button.dataset.profileId)))openAllocation(button.dataset.wfUseHoliday,button.dataset.profileId);else newRequest('holiday',button.dataset.profileId,button.dataset.wfUseHoliday);return;}
    if(button.dataset.wfOpenHoliday){openAllocation(button.dataset.wfOpenHoliday);return;}
    if(button.dataset.wfLow){newRequest('low_day',button.dataset.wfLow);return;}
    if(button.dataset.wfReview){reviewId=button.dataset.wfReview;substitute=false;show('review');return;}
    if(button.hasAttribute('data-wf-self')){draft.profileId=b.profile().id;show('form');return;}
    if(button.hasAttribute('data-wf-employee')){document.querySelector('#wf-employee-choice').hidden=false;return;}
    if(button.hasAttribute('data-wf-recipient-next')){draft.profileId=document.querySelector('#wf-recipient').value;if(draft.profileId)show('form');return;}
    if(button.hasAttribute('data-wf-substitute')){const r=current();draft={...r,dates:[],startDate:b.today,endDate:b.today};substitute=true;show('form');return;}
    if(button.dataset.wfDecision){command('decide',{requestId:reviewId,decision:button.dataset.wfDecision},()=>show('review'));return;}
    if(button.hasAttribute('data-wf-cancel-request')){command('cancel',{requestId:reviewId},()=>show('review'));return;}
    readForm();
    if(button.hasAttribute('data-wf-range')){try{draft.dates=range(draft.startDate,draft.endDate).filter(date=>timeOffEligible(state(),draft.profileId,date,substitute?reviewId:undefined));show('form');}catch(error){b.notify(error.message,'error');}return;}
    if(button.dataset.wfRemoveDate){draft.dates=draft.dates.filter(d=>d!==button.dataset.wfRemoveDate);show('form');return;}
    if(button.hasAttribute('data-wf-pick')){pickerBefore=[...draft.dates];picker=true;ui().drawer=null;ui().activeView=b.supervisor()?'scheduler':'me';ui().startDate=draft.startDate;ui().calendarMonth=draft.startDate.slice(0,7);if(b.supervisor())ui().selectedDepartmentId=profile(draft.profileId).departmentIds.find(id=>b.manageDepartment(id))||ui().selectedDepartmentId;b.render();return;}
    if(button.hasAttribute('data-wf-use-dates')||button.hasAttribute('data-wf-abandon-picker')){if(button.hasAttribute('data-wf-abandon-picker'))draft.dates=pickerBefore;picker=false;show('form');return;}
    if(button.dataset.wfCell){if(allocationPeople().some(p=>p.id===button.dataset.profileId)&&timeOffEligible(state(),button.dataset.profileId,button.dataset.wfCell))toggleCell(button.dataset.profileId,button.dataset.wfCell);refresh();return;}
    if(button.dataset.wfColumn){const date=button.dataset.wfColumn,people=allocationPeople().filter(p=>timeOffEligible(state(),p.id,date)),clear=people.length>0&&people.every(p=>allocation[p.id]?.includes(date));for(const p of people)allocation[p.id]=clear?(allocation[p.id]||[]).filter(d=>d!==date):ids([...(allocation[p.id]||[]),date]);refresh();return;}
    if(button.hasAttribute('data-wf-grid-range')){try{gridDates=range(document.querySelector('#wf-grid-start').value,document.querySelector('#wf-grid-end').value);refresh();}catch(error){b.notify(error.message,'error');}return;}
    if(button.hasAttribute('data-wf-save-allocation')){const batches=Object.entries(allocation).filter(([,dates])=>dates.length).map(([profileId,dates])=>({profileId,dates,intent:'holiday',holidayId,chargeYear:Number(b.today.slice(0,4)),direct:true}));if(draft?.holidayInput)command('create_holiday',{...draft.holidayInput,batches},result=>openAllocation(result.holidayId));else command('allocate',{batches},()=>{allocation={};show('allocate');});}
  },true);
  function afterRender(local=false){
    if(!enabled())return;
    if(owner&&owner!==b.userId()){draft=null;holidaySetup=null;picker=false;stage='';}owner=b.userId();if(b.readonly())picker=false;
    if(picker)for(const cell of document.querySelectorAll('.shift-cell[data-date],.month-day[data-date]')){const allowed=cell.dataset.profileId===draft.profileId&&timeOffEligible(state(),draft.profileId,cell.dataset.date,substitute?reviewId:undefined);cell.disabled=!allowed;cell.classList.toggle('time-off-pickable',allowed);cell.classList.toggle('time-off-picked',allowed&&draft.dates.includes(cell.dataset.date));cell.classList.toggle('time-off-unpickable',!allowed);}
    if(!local)for(const id of ['wf-person-filter','wf-owed-person'])document.getElementById(id)?.addEventListener('change',e=>{personFilter=e.target.value;b.render();});
    document.querySelector('#wf-allocation-department')?.addEventListener('change',e=>{draft.departmentId=e.target.value;refresh();});
    const from=document.querySelector('#wf-grid-start'),through=document.querySelector('#wf-grid-end');if(from&&through)from.addEventListener('change',()=>{through.min=from.value;if(through.value<from.value)through.value=from.value;});
    const formElement=document.querySelector('#wf-request-form');
    if(formElement){for(const key of ['intent','holidayId','specialTypeId'])formElement.elements[key]?.addEventListener('change',()=>{readForm();refresh();});formElement.addEventListener('input',readForm);formElement.elements.startDate.addEventListener('change',()=>{readForm();if(draft.endDate<draft.startDate)draft.endDate=draft.startDate;refresh();});formElement.addEventListener('submit',e=>{e.preventDefault();readForm();command(substitute?'decide':'submit',substitute?{requestId:reviewId,decision:'approved',dates:draft.dates}:draft,()=>{picker=false;ui().drawer=null;ui().activeView='requests';filter='pending';b.render();});});}
    const holiday=document.querySelector('#wf-holiday');if(holiday)bindHolidayForm(holiday);
    document.querySelector('#wf-policy')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);command('policy',{days:Number(f.get('days')),effectiveFrom:f.get('effectiveFrom')});});
  }
  return {enabled,renderRequests,renderDrawer,renderProfile,owed,settings,pickerBar,afterRender};
}
