import {countries,countryFlag,countryLabel} from './countries.mjs';
import {specialLeaveTypes,specialLeaveType,specialCountingLabel,specialLeavePreview} from './specialLeave.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=id=>specialLeaveType(id)?.label||'Special Leave';

export function renderSpecialSettings(data,pending,drafts={}) {
  return `<section class="list-panel" id="settings-special-panel" role="tabpanel" aria-labelledby="settings-special-tab">
    <h2>Special Leave policies</h2><p class="hint">Allowances apply per marriage or birth. Configure your company policy for each country. Changes apply to new occasions; existing occasions keep their saved rules. Annual and Sick stay separate.</p>
    <div class="special-policy-types">${specialLeaveTypes.map(type=>`<section><h3>${type.label}</h3><div class="special-policy-countries">${countries.map(([country])=>{
      const rule=data.policies.find(p=>p.typeId===type.id&&p.country===country),draft=drafts[`${type.id}/${country}`],enabled=draft?draft.enabled:Boolean(rule?.allowanceDays);
      return `<form class="special-policy-form" data-type-id="${type.id}" data-country="${country}">
        <h4>${countryFlag(country)}${countryLabel(country)}</h4>
        <label class="checkbox-row"><input type="checkbox" name="enabled" ${enabled?'checked':''} ${pending?'disabled':''}>Configured</label>
        <label>Days per occasion<input type="number" name="days" min="1" max="3650" step="1" required value="${esc(draft?.days??rule?.allowanceDays??'')}" ${!enabled||pending?'disabled':''}></label>
        <label>Count<select name="counting" required ${!enabled||pending?'disabled':''}><option value="">Choose counting rule</option><option value="calendar" ${(draft?.counting??rule?.countingMethod)==='calendar'?'selected':''}>Calendar days</option><option value="working" ${(draft?.counting??rule?.countingMethod)==='working'?'selected':''}>Scheduled working days</option></select></label>
        <button class="ghost" ${pending?'disabled':''}>Save ${type.label} · ${countryLabel(country)}</button>
      </form>`;
    }).join('')}</div></section>`).join('')}</div></section>`;
}

export function renderSpecialRequests({data,profiles,filter,person,renderName,avatar}) {
  const ids=new Set(profiles.map(p=>p.id)),occasions=data.occasions.filter(o=>ids.has(o.profileId)&&(!person||o.profileId===person));
  const requests=data.requests.filter(r=>ids.has(r.profileId)&&(!person||r.profileId===person)&&(filter==='all'||r.status===filter));
  return `<section class="control-row request-filters"><div class="filter-group" role="group" aria-label="Special Leave request status">
    ${['pending','approved','rejected','cancelled','all'].map(status=>`<button class="segment ${filter===status?'active':''}" data-special-filter="${status}" aria-pressed="${filter===status}">${status==='all'?'All':status[0].toUpperCase()+status.slice(1)}</button>`).join('')}</div>
    <label>Person<select id="special-person-filter"><option value="">All people</option>${profiles.map(p=>`<option value="${p.id}" ${person===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></section>
    <section class="list-panel special-occasion-panel"><h2>Occasion allowances</h2><p class="hint">Only approved days use an allowance. Pending requests do not reserve days.</p>
      ${occasions.length?`<div class="special-occasion-grid">${occasions.map(o=>{const profile=profiles.find(p=>p.id===o.profileId);return `<article class="special-occasion-card"><strong>${renderName(profile)}</strong><span>${label(o.typeId)} · ${esc(o.occasionDate)} ${countryFlag(o.country)}</span><b>${o.allowanceDays-o.usedDays} <small>of ${o.allowanceDays} days available</small></b><span>${o.usedDays} used · ${specialCountingLabel(o.countingMethod)}</span></article>`;}).join('')}</div>`:'<p class="hint">An allowance is created when the first request for an occasion is submitted.</p>'}
    </section><section class="list-panel" aria-label="Special Leave requests">${requests.length?requests.map(r=>{
      const profile=profiles.find(p=>p.id===r.profileId),occasion=data.occasions.find(o=>o.id===r.occasionId);
      return `<button class="request-row" data-open-drawer="special-detail" data-request-id="${r.id}"><div class="avatar">${avatar(profile)}</div><div><strong>${renderName(profile)}</strong><span>${label(occasion?.typeId)} · ${esc(r.startDate)} to ${esc(r.endDate)}</span></div><mark class="${r.status}">${r.status}</mark><em>${r.status==='approved'?r.chargedDays:r.requestedDays} days</em></button>`;
    }).join(''):'<div class="empty-state compact"><strong>No matching Special Leave requests</strong><span>Use New Special Leave to submit a request.</span></div>'}</section>`;
}

export function specialOccasionOptions(data,profileId,typeId,occasionDate) {
  return '<option value="">New occasion…</option>'+data.occasions.filter(o=>o.profileId===profileId&&o.typeId===typeId).map(o=>`<option value="${o.id}" ${o.occasionDate===occasionDate?'selected':''}>${esc(o.occasionDate)} · ${o.allowanceDays-o.usedDays} days available</option>`).join('');
}

export function renderSpecialImpact(state,profile,input) {
  const impact=specialLeavePreview(state,profile,input),occasion=impact.occasion;
  return `<div class="special-impact ${impact.error?'has-error':''}">
    ${occasion.allowanceDays?`<div class="special-impact-numbers"><span>Allowance<b>${occasion.allowanceDays}</b></span><span>Used<b>${occasion.usedDays||0}</b></span><span>This request<b>${impact.days}</b></span><span>After approval<b>${impact.remaining-impact.days}</b></span></div><p class="hint">${label(input.typeId)} · ${countryLabel(occasion.country)||'Country not set'} · ${specialCountingLabel(occasion.countingMethod)}</p>`:''}
    ${impact.error?`<p class="form-error">${esc(impact.error)}</p>`:'<p class="hint">Annual and Sick balances will not change.</p>'}
  </div>`;
}

export function renderSpecialForm({state,profiles,draft,pending}) {
  const existing=state.specialLeave.occasions.some(o=>o.profileId===draft.profileId&&o.typeId===draft.typeId&&o.occasionDate===draft.occasionDate);
  const profile=profiles.find(p=>p.id===draft.profileId),impact=specialLeavePreview(state,profile,draft);
  return `<form class="drawer-form" id="special-request-form"><fieldset class="special-request-fields" ${pending?'disabled':''}>
    <label>Person<select name="profileId" required>${profiles.map(p=>`<option value="${p.id}" ${p.id===draft.profileId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Leave type<select name="typeId">${specialLeaveTypes.map(t=>`<option value="${t.id}" ${t.id===draft.typeId?'selected':''}>${t.label}</option>`).join('')}</select></label>
    <label>Occasion<select id="special-existing-occasion">${specialOccasionOptions(state.specialLeave,draft.profileId,draft.typeId,draft.occasionDate)}</select></label>
    <label>Occasion date<input type="date" name="occasionDate" required value="${esc(draft.occasionDate)}" ${existing?'readonly':''}></label>
    <p class="hint">Marriage date or expected/actual birth date. Reuse the same occasion for split requests.</p>
    <label>Start date<input type="date" name="startDate" required value="${esc(draft.startDate)}"></label>
    <label>End date<input type="date" name="endDate" min="${esc(draft.startDate)}" required value="${esc(draft.endDate)}"></label>
    <div id="special-request-impact" aria-live="polite">${renderSpecialImpact(state,profile,draft)}</div>
    <label>Note<textarea name="note" maxlength="500" placeholder="Optional note">${esc(draft.note)}</textarea></label>
    <button class="primary wide" id="submit-special-request" ${pending||impact.error?'disabled':''}>Submit Special Leave</button>
  </fieldset></form>`;
}

export function renderSpecialDetail({state,request,profile,canDecide,canCancel,pending,renderName,avatar}) {
  const occasion=state.specialLeave.occasions.find(o=>o.id===request.occasionId);
  const impact=request.status==='pending'?specialLeavePreview(state,profile,{...request,typeId:occasion.typeId,occasionDate:occasion.occasionDate},occasion):null;
  return `<div class="drawer-stack"><div class="person-summary"><div class="avatar large">${avatar(profile)}</div><div><strong>${renderName(profile)}</strong><span>${label(occasion.typeId)} · ${request.status}</span></div></div>
    <div class="detail-line"><span>Occasion</span><strong>${esc(occasion.occasionDate)}</strong></div>
    <div class="detail-line"><span>Dates</span><strong>${esc(request.startDate)} → ${esc(request.endDate)}</strong></div>
    <div class="detail-line"><span>Rule</span><strong>${countryFlag(occasion.country)} ${countryLabel(occasion.country)} · ${specialCountingLabel(occasion.countingMethod)}</strong></div>
    <div class="detail-line"><span>Occasion allowance</span><strong>${occasion.allowanceDays-occasion.usedDays} / ${occasion.allowanceDays} available</strong></div>
    <div class="detail-line"><span>${request.chargedDays?'Recorded':'Requested'}</span><strong>${request.status==='pending'?impact.days:request.chargedDays||request.requestedDays} days</strong></div>
    ${request.note?`<p class="special-request-note">${esc(request.note)}</p>`:''}
    <p class="hint">Annual and Sick balances stay unchanged. Cancelling approved Special Leave restores its schedule and occasion allowance.</p>
    ${impact?.error?`<p class="form-error">${esc(impact.error)}</p>`:''}
    ${canDecide?`<button class="primary wide" data-special-decision="approved" ${pending||impact.error?'disabled':''}>Approve Special Leave</button><button class="danger wide" data-special-decision="rejected" ${pending?'disabled':''}>Reject Special Leave</button>`:''}
    ${canCancel?`<button class="ghost wide" data-special-decision="cancelled" ${pending?'disabled':''}>${request.status==='approved'?'Cancel Approved Leave':'Cancel Request'}</button>`:''}
  </div>`;
}
