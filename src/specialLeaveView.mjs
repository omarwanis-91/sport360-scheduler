import {specialLeavePreview,activeSpecialLeaveTypes} from './specialLeave.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderSpecialSettings(data,pending,draft='') {
  const active=data.types.filter(type=>type.active),removed=data.types.filter(type=>!type.active);
  return `<section class="list-panel" id="settings-special-panel" role="tabpanel" aria-labelledby="settings-special-tab">
    <h2>Special Leave types</h2><p class="hint">Manage the choices available in new requests. Duration is agreed individually. Removing a type keeps its recorded requests and schedule labels.</p>
    <form id="special-type-form" class="special-type-form"><label>Type name<input name="label" maxlength="80" required value="${esc(draft)}" placeholder="e.g. Bereavement" ${pending?'disabled':''}></label><button class="primary" ${pending?'disabled':''}>Add type</button></form>
    <div class="special-type-list">${active.length?active.map(type=>`<div class="special-type-row"><strong>${esc(type.label)}</strong><button class="ghost" type="button" data-remove-special-type="${type.id}" aria-label="Remove ${esc(type.label)}" ${pending?'disabled':''}>Remove</button></div>`).join(''):'<p class="hint">No types available. Add a type to enable new Special Leave requests.</p>'}</div>
    ${removed.length?`<details class="special-removed-types"><summary>Removed types</summary><p class="hint">These remain on existing requests and cannot be selected for new requests.</p>${removed.map(type=>`<span class="special-removed-type">${esc(type.label)}</span>`).join('')}</details>`:''}
  </section>`;
}

export function renderSpecialRequests({data,profiles,filter,person,renderName,avatar}) {
  const ids=new Set(profiles.map(p=>p.id));
  const requests=data.requests.filter(r=>ids.has(r.profileId)&&(!person||r.profileId===person)&&(filter==='all'||r.status===filter));
  return `<section class="control-row request-filters"><div class="filter-group" role="group" aria-label="Special Leave request status">
    ${['pending','approved','rejected','cancelled','all'].map(status=>`<button class="segment ${filter===status?'active':''}" data-special-filter="${status}" aria-pressed="${filter===status}">${status==='all'?'All':status[0].toUpperCase()+status.slice(1)}</button>`).join('')}</div>
    <label>Person<select id="special-person-filter"><option value="">All people</option>${profiles.map(p=>`<option value="${p.id}" ${person===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label></section>
    <section class="list-panel" aria-label="Special Leave requests">${requests.length?requests.map(r=>{
      const profile=profiles.find(p=>p.id===r.profileId);
      return `<button class="request-row" data-open-drawer="special-detail" data-request-id="${r.id}"><div class="avatar">${avatar(profile)}</div><div><strong>${renderName(profile)}</strong><span>${esc(r.typeLabel)} &middot; ${esc(r.startDate)} to ${esc(r.endDate)}</span></div><mark class="${r.status}">${r.status}</mark></button>`;
    }).join(''):'<div class="empty-state compact"><strong>No matching Special Leave requests</strong><span>Use New Special Leave to submit a request.</span></div>'}</section>`;
}

export function renderSpecialImpact(state,profile,input,{recorded=false}={}) {
  const impact=specialLeavePreview(state,profile,input,{recorded});
  return `<div class="special-impact ${impact.error?'has-error':''}">${impact.error?`<p class="form-error">${esc(impact.error)}</p>`:'<p class="hint">Scheduled weekends stay unchanged. The other selected dates become Special Leave after approval. Annual and Sick balances will not change.</p>'}</div>`;
}

export function renderSpecialForm({state,profiles,draft,pending}) {
  const types=activeSpecialLeaveTypes(state),profile=profiles.find(p=>p.id===draft.profileId),impact=specialLeavePreview(state,profile,draft);
  return `<form class="drawer-form" id="special-request-form"><fieldset class="special-request-fields" ${pending?'disabled':''}>
    <label>Person<select name="profileId" required>${profiles.map(p=>`<option value="${p.id}" ${p.id===draft.profileId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Leave type<select name="typeId" required>${types.length?types.map(t=>`<option value="${t.id}" ${t.id===draft.typeId?'selected':''}>${esc(t.label)}</option>`).join(''):'<option value="">No types available</option>'}</select></label>
    <label>Start date<input type="date" name="startDate" required value="${esc(draft.startDate)}"></label>
    <label>End date<input type="date" name="endDate" min="${esc(draft.startDate)}" required value="${esc(draft.endDate)}"></label>
    <div id="special-request-impact" aria-live="polite">${renderSpecialImpact(state,profile,draft)}</div>
    <label>Note<textarea name="note" maxlength="500" placeholder="Optional agreement details">${esc(draft.note)}</textarea></label>
    <button class="primary wide" id="submit-special-request" ${pending||impact.error?'disabled':''}>Submit Special Leave</button>
  </fieldset></form>`;
}

export function renderSpecialDetail({state,request,profile,canDecide,canCancel,pending,renderName,avatar}) {
  const impact=request.status==='pending'?specialLeavePreview(state,profile,request,{recorded:true}):null;
  return `<div class="drawer-stack"><div class="person-summary"><div class="avatar large">${avatar(profile)}</div><div><strong>${renderName(profile)}</strong><span>${esc(request.typeLabel)} &middot; ${request.status}</span></div></div>
    <div class="detail-line"><span>Dates</span><strong>${esc(request.startDate)} &rarr; ${esc(request.endDate)}</strong></div>
    ${request.note?`<p class="special-request-note">${esc(request.note)}</p>`:''}
    <p class="hint">Scheduled weekends stay unchanged. Annual and Sick balances stay unchanged. Cancelling approved Special Leave restores its previous shifts.</p>
    ${impact?.error?`<p class="form-error">${esc(impact.error)}</p>`:''}
    ${canDecide?`<button class="primary wide" data-special-decision="approved" ${pending||impact.error?'disabled':''}>Approve Special Leave</button><button class="danger wide" data-special-decision="rejected" ${pending?'disabled':''}>Reject Special Leave</button>`:''}
    ${canCancel?`<button class="ghost wide" data-special-decision="cancelled" ${pending?'disabled':''}>${request.status==='approved'?'Cancel Approved Leave':'Cancel Request'}</button>`:''}
  </div>`;
}
