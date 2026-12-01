import { analyticsPeople, shiftMixSeries, shiftSeries } from './analyticsLogic.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v==null?'—':Number.isInteger(v)?v.toLocaleString('en-GB'):v.toFixed(1);
const dateLabel=(d,withYear)=>new Date(`${d}T12:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:withYear?'2-digit':undefined});
const head=(title,sub,extra='')=>`<header class="analytics-panel-head"><div><h2>${title}</h2><p>${sub}</p></div>${extra}</header>`;
const empty=text=>`<div class="analytics-empty">${text}</div>`;
const flareStrength = (ratio) => Math.max(0, (Math.min(1, ratio) - 0.5) * 2) ** 2;
const flareAlpha = (ratio, peak = 0.42) => (peak * flareStrength(ratio)).toFixed(3);

function staffing(model) {
  const w=840,h=280,left=48,right=20,top=24,bottom=40;
  const max=Math.max(1,...model.daily.map(d=>d.working),...model.daily.map(d=>d.vacation+d.sick+d.specialLeave));
  const ceiling=Math.max(4,Math.ceil(max/4)*4);
  const x=i=>left+i*(w-left-right)/Math.max(1,model.daily.length-1);
  const y=v=>h-bottom-v*(h-top-bottom)/ceiling;
  const paths=field=>{
    let segments=[],segment=[];
    model.daily.forEach((d,i)=>{if(!d.known){if(segment.length)segments.push(segment);segment=[];}else segment.push([x(i),y(field(d))]);});
    if(segment.length)segments.push(segment);
    return segments.map(points=>({line:points.map((p,i)=>`${i?'L':'M'}${p.join(',')}`).join(' '),area:`M${points[0][0]},${y(0)} L${points.map(p=>p.join(',')).join(' L')} L${points.at(-1)[0]},${y(0)} Z`,points}));
  };
  const work=paths(d=>d.working),leave=paths(d=>d.vacation+d.sick+d.specialLeave);
  const glow = (field) => {
    const values = model.daily.filter((day) => day.known).map(field);
    const min = Math.min(...values), peak = Math.max(...values);
    if (min === peak) return '';
    return model.daily.map((day, index) => {
      if (!day.known) return '';
      const strength = flareStrength((field(day) - min) / (peak - min));
      return strength ? `<circle class="analytics-value-glow" cx="${x(index)}" cy="${y(field(day))}"
        r="${(7 + 5 * strength).toFixed(2)}" opacity="${(.7 * strength * (.25 + .75 * peak / max)).toFixed(3)}"/>` : '';
    }).join('');
  };
  const firstKnown=model.daily.findIndex(d=>d.known);
  const indexes=[...new Set(Array.from({length:6},(_,i)=>Math.round(i*(model.daily.length-1)/5)))];
  const table=`<details class="analytics-data"><summary>View daily data</summary><div class="analytics-table-scroll"><table><caption class="sr-only">Daily planned staffing</caption><thead><tr><th>Date</th><th>Working</th><th>Annual</th><th>Sick</th><th>Special Leave</th><th>Unassigned</th></tr></thead><tbody>${model.daily.map(d=>`<tr><th scope="row">${esc(d.date)}</th><td>${d.known?d.working:'—'}</td><td>${d.known?d.vacation:'—'}</td><td>${d.known?d.sick:'—'}</td><td>${d.known?d.specialLeave:'—'}</td><td>${d.empty}</td></tr>`).join('')}</tbody></table></div></details>`;
  return `<section class="analytics-panel analytics-staffing">${head('Daily staffing','People per day · saved working shifts and leave',`<div class="analytics-inline-legend"><span><i class="analytics-dot work"></i>Working</span><span><i class="analytics-dot leave"></i>Leave</span></div>`)}
    ${model.knownDays?`<div class="analytics-line-wrap"><div class="analytics-line-scroll"><svg class="analytics-line" viewBox="0 0 ${w} ${h}" role="group" aria-label="Daily staffing. Hover or tap a point for values. Use arrow keys between dates, or view the daily data table.">
      <defs><linearGradient id="analytics-area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ef8da5" stop-opacity=".26"/><stop offset=".65" stop-color="#c55175" stop-opacity=".07"/><stop offset="1" stop-color="#a33256" stop-opacity="0"/></linearGradient>
        ${['work','leave'].map(series=>`<radialGradient id="analytics-${series}-flare" class="analytics-${series}-flare"><stop stop-color="currentColor" stop-opacity=".94"/><stop offset=".4" stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>`).join('')}</defs>
      ${Array.from({length:5},(_,i)=>{const v=ceiling*i/4;return `<line class="analytics-gridline" x1="${left}" x2="${w-right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left-10}" y="${y(v)+4}" text-anchor="end">${num(v)}</text>`;}).join('')}
      ${work.map(p=>`<path d="${p.area}" fill="url(#analytics-area)"/>`).join('')}
      <g class="analytics-work-halo">${glow(d=>d.working)}</g>
      <g class="analytics-leave-halo">${glow(d=>d.vacation+d.sick+d.specialLeave)}</g>
      ${work.map(p=>`<path class="analytics-work-line" d="${p.line}"/>`).join('')}
      ${leave.map(p=>`<path class="analytics-leave-line" d="${p.line}"/>`).join('')}
      ${indexes.map(i=>`<text x="${x(i)}" y="${h-8}" text-anchor="${i===0?'start':i===model.daily.length-1?'end':'middle'}">${dateLabel(model.daily[i].date,model.range.start.slice(0,4)!==model.range.end.slice(0,4))}</text>`).join('')}
      ${model.daily.map((d,i)=>d.known?`<circle cx="${x(i)}" cy="${y(d.working)}" r="3.4" class="analytics-work-dot" data-analytics-point="${i}" tabindex="${i===firstKnown?0:-1}" role="button" aria-label="${esc(d.date)}: ${d.working} working, ${d.vacation} Annual, ${d.sick} Sick, ${d.specialLeave} Special Leave, ${d.empty} unassigned" aria-describedby="analytics-point-tooltip"/><circle cx="${x(i)}" cy="${y(d.vacation+d.sick+d.specialLeave)}" r="2.6" class="analytics-leave-dot"/>`:'').join('')}
      <line id="analytics-probe-line" class="analytics-probe-line" x1="${left}" x2="${left}" y1="${top}" y2="${h-bottom}" hidden/>
      <circle id="analytics-active-point" r="6" class="analytics-active-point" hidden/>
    </svg></div><div id="analytics-point-tooltip" class="analytics-chart-tooltip" role="tooltip" hidden></div></div>
    <p class="analytics-chart-hint">Hover or tap a point for details. Arrow keys move between dates.</p>`:empty('No saved shifts in this period. Set a rotation or a daily shift to see staffing.')}
    <p class="analytics-footnote">Gaps mean no saved schedule. Partial days count known shifts only.</p>${table}</section>`;
}

function mix(model) {
  const total=model.totals.working,r=73,c=2*Math.PI*r;
  const series=model.shiftMix.other?[...shiftMixSeries,{id:'other',label:'Other work',color:'#a3a2ad'}]:shiftMixSeries;
  const max=Math.max(1,...series.map(s=>model.shiftMix[s.id]));
  let offset=0;
  const arcs=series.map(s=>{const fraction=total?model.shiftMix[s.id]/total:0;
    const strength=flareStrength(model.shiftMix[s.id]/max);
    const flareLength=Math.min(fraction*c, 7+9*strength);
    const flareOffset=-(offset+fraction/2)*(2*Math.PI*(r+8))+flareLength/2;
    const geometry=`cx="100" cy="100" r="${r}" fill="none" stroke-dasharray="${fraction*c} ${c}" stroke-dashoffset="${-offset*c}" transform="rotate(-90 100 100)"`;
    const node=fraction?`<circle ${geometry} stroke="url(#analytics-mix-${s.id})" stroke-width="22" class="analytics-mix-segment"/>
      ${strength ? `<circle cx="100" cy="100" r="${r+8}" fill="none" stroke-dasharray="${flareLength} ${2*Math.PI*(r+8)}" stroke-dashoffset="${flareOffset}" transform="rotate(-90 100 100)" stroke="${s.color}" stroke-width="8" opacity="${(.65*strength).toFixed(3)}" filter="url(#analytics-mix-halo)" data-mix-glow="${s.id}"/>` : ''}`:'';offset+=fraction;return node;}).join('');
  return `<section class="analytics-panel analytics-mix">${head('Shift mix','Working person-days by scheduled shift')}
    <div class="analytics-mix-content"><div class="analytics-donut"><svg viewBox="0 0 200 200" role="img" aria-label="Shift distribution; exact counts and percentages beside the chart"><defs><filter id="analytics-mix-halo" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>${series.map(s=>`<linearGradient id="analytics-mix-${s.id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${s.color}"/><stop offset=".45" stop-color="${s.color}"/><stop offset="1" stop-color="${s.color}" stop-opacity=".55"/></linearGradient>`).join('')}</defs><circle cx="100" cy="100" r="73" class="analytics-ring" fill="none" stroke-width="22"/>${arcs}</svg><div><strong>${num(total)}</strong><span>work days</span></div></div>
    <ul class="analytics-legend">${series.map(s=>`<li style="--series:${s.color};--glow:${flareAlpha(model.shiftMix[s.id]/max)}"><span><i class="analytics-dot"></i>${s.label}</span><strong>${num(model.shiftMix[s.id])}</strong><small>${total?Math.round(model.shiftMix[s.id]/total*100):0}%</small><div class="analytics-mix-track"><i style="width:${total?model.shiftMix[s.id]/total*100:0}%"></i></div></li>`).join('')}</ul></div>
    ${!total?'<p class="analytics-footnote">No working shifts saved in this period.</p>':''}</section>`;
}

function weekdays(model) {
  const max=Math.max(1,...model.weekdays.map(d=>d.average||0));
  return `<section class="analytics-panel analytics-weekdays">${head('Weekday rhythm','Average people working · Monday to Sunday')}
    <div class="analytics-weekday-bars">${model.weekdays.map(d=>`<div class="analytics-weekday"><strong>${d.label}</strong><div class="analytics-track" style="--glow:${flareAlpha((d.average||0)/max)}"><span style="width:${(d.average||0)/max*100}%"></span></div><b>${num(d.average)}</b><small>${d.samples?`${d.min}–${d.max} · ${d.samples} dates`:'No data'}</small></div>`).join('')}</div>
    <p class="analytics-footnote">Averages use dates with at least one saved shift; missing dates are excluded.</p></section>`;
}

function monthly(model) {
  const max=Math.max(1,...model.months.map(m=>m.vacation+m.sick+m.specialLeave));
  const crossYear=model.range.start.slice(0,4)!==model.range.end.slice(0,4);
  return `<section class="analytics-panel analytics-monthly">${head(model.custom?'Leave by month':`Leave by month · ${model.range.year}`,`${model.custom?'Selected dates':model.trackingStart&&model.range.year===2026?'Recorded since November 2026':'Full calendar year'} · Annual, Sick and Special Leave person-days`,`<div class="analytics-inline-legend"><span><i class="analytics-dot leave"></i>Annual</span><span><i class="analytics-dot sick"></i>Sick</span><span><i class="analytics-dot special"></i>Special Leave</span></div>`)}
    <div class="analytics-month-bars${model.custom?' custom':''}" style="--month-count:${model.months.length}">${model.months.map(m=>`<button type="button" data-analytics-month="${m.month}" class="analytics-month ${m.month>=model.range.start.slice(0,7)&&m.month<=model.range.end.slice(0,7)?'selected':''}" aria-label="${m.label} ${m.month.slice(0,4)}: ${m.known?`${m.vacation} Annual, ${m.sick} Sick, ${m.specialLeave} Special Leave days`:'no saved schedule'}. Show full month."><span class="analytics-month-value">${m.known?m.vacation+m.sick+m.specialLeave:'—'}</span><span class="analytics-month-column"><i class="special" style="height:${m.specialLeave/max*100}%;--glow:${flareAlpha(m.specialLeave/max)}"></i><i class="sick" style="height:${m.sick/max*100}%;--glow:${flareAlpha(m.sick/max)}"></i><i class="leave" style="height:${m.vacation/max*100}%;--glow:${flareAlpha(m.vacation/max)}"></i></span><span>${m.label}${crossYear?` ’${m.month.slice(2,4)}`:''}</span></button>`).join('')}</div>
    <output id="analytics-month-output" class="analytics-month-output"></output>
    <p class="analytics-footnote">Select a month to inspect it. Manual Annual balance deductions have no dates and are excluded.</p></section>`;
}

function people(model,{sort,hierarchy,levels,personLabel=p=>esc(p.name)}) {
  const metrics=[['working','Work'],...shiftSeries.map(s=>[s.id,s.label]),['vacation','Annual'],['sick','Sick'],['specialLeave','Special Leave'],['empty','Unknown']];
  const columns=[['name','Person'],['seniorityLevel','Position'],...metrics];
  const rows=analyticsPeople(model.people,hierarchy,sort,levels);
  const positions=new Map(levels);
  const extrema=new Map(metrics.map(([key])=>{
    const counts=rows.map(person=>person[key]).filter(count=>count>0);
    return [key,{low:Math.min(...counts),high:Math.max(...counts)}];
  }));
  const valueCell=(key,value)=>{
    const {low,high}=extrema.get(key);
    const extreme=low<high&&(value===high?'highest':value===low?'lowest':'');
    return extreme
      ? `<td><span class="analytics-extreme ${extreme}" title="${extreme==='highest'?'Highest':'Lowest'} count in this column">${num(value)}<span class="sr-only"> (${extreme})</span></span></td>`
      : `<td>${value?num(value):'–'}</td>`;
  };
  const controls=`<div class="analytics-people-controls"><label>Hierarchy<select id="analytics-hierarchy">
    <option value="all">All positions</option>${levels.map(([id,label])=>`<option value="${id}" ${hierarchy===id?'selected':''}>${label}</option>`).join('')}
    </select></label><span class="analytics-count" role="status">${rows.length} ${rows.length===1?'person':'people'}</span></div>`;
  return `<section class="analytics-panel analytics-people">${head('People breakdown','Click a column header to sort.',controls)}
    <div class="analytics-table-scroll"><table><caption class="sr-only">Person-days in the selected period by person and position.</caption><thead><tr>${columns.map(([key,label])=>`<th scope="col" aria-sort="${sort.key===key?(sort.direction==='asc'?'ascending':'descending'):'none'}"><button type="button" data-analytics-sort="${key}">${label}${sort.key===key?sort.direction==='asc'?' ↑':' ↓':''}</button></th>`).join('')}</tr></thead><tbody>
    ${rows.map(p=>`<tr><th scope="row"><strong>${personLabel(p)}</strong><small>${esc(p.departmentIds.map(id=>model.departments.find(d=>d.id===id)?.name).filter(Boolean).join(' · ')||'Unassigned')}</small></th>
      <td class="analytics-person-position">${positions.get(p.seniorityLevel)}</td>${metrics.map(([key])=>valueCell(key,p[key])).join('')}</tr>`).join('')||`<tr><td class="analytics-people-empty" colspan="${columns.length}">No people match this scope and hierarchy filter.</td></tr>`}</tbody></table></div>
    <p class="analytics-footnote analytics-extreme-legend"><span class="analytics-extreme highest">Highest</span><span class="analytics-extreme lowest">Lowest</span> nonzero counts in each column</p></section>`;
}

export function renderAnalyticsDashboard(model,{entering=false,...peopleOptions}) {
  const kpis=[['Scheduled work',num(model.totals.working),'person-days · includes Lead and On Ground'],['Average staffing',num(model.average),`people / day · ${model.knownDays} known dates`],['Leave',num(model.totals.vacation+model.totals.sick+model.totals.specialLeave),`${model.totals.vacation} Annual · ${model.totals.sick} Sick · ${model.totals.specialLeave} Special Leave person-days`],['Pending Annual requests',num(model.pending),'requests overlapping this period']];
  const intensity=[model.known?model.totals.working/model.known:0,model.people.length?(model.average||0)/model.people.length:0,model.known?(model.totals.vacation+model.totals.sick+model.totals.specialLeave)/model.known:0,model.people.length?Math.min(1,model.pending/model.people.length):0];
  return `<div class="analytics-dashboard${entering?' is-arriving':''}"><section class="analytics-kpis" aria-label="Period overview">${kpis.map(([label,value,detail],i)=>`<article class="analytics-kpi" style="--metric-glow:${flareAlpha(intensity[i], .16)}"><span>${label}</span><strong>${value}</strong><small>${detail}</small><div class="analytics-kpi-mark" aria-hidden="true">${['↗','◷','◈','◇'][i]}</div></article>`).join('')}</section>
    <div class="analytics-grid">${staffing(model)}${mix(model)}${weekdays(model)}${monthly(model)}${people(model,peopleOptions)}
    <section class="analytics-panel analytics-quality">${head('Recorded schedule','How much of the selected period has a saved status')}
      <div class="analytics-completeness"><strong>${model.slots?`${model.coverage}%`:'—'}</strong><span>${model.slots?`${num(model.known)} of ${num(model.slots)} person-days recorded`:'No people in this scope'}</span></div><div class="analytics-track" style="--glow:${flareAlpha(model.coverage/100)}"><span style="width:${model.coverage}%"></span></div>
      <dl><div><dt>Person-days missing a status</dt><dd>${num(model.totals.empty)}</dd></div><div><dt>People with work scheduled</dt><dd>${model.workingPeople} / ${model.people.length}</dd></div></dl>
      <p class="analytics-footnote">One person-day is one person on one date. Scheduled work, days off, and leave all count toward this percentage.</p></section></div></div>`;
}

export function bindAnalyticsProbe(model) {
  const monthOutput=document.querySelector('#analytics-month-output');
  const showMonth=month=>{if(monthOutput)monthOutput.textContent=`${month.label} ${month.month.slice(0,4)} · ${month.known?`${month.vacation} Annual · ${month.sick} Sick · ${month.specialLeave} Special Leave person-days`:'No saved schedule'}`;};
  document.querySelectorAll('[data-analytics-month]').forEach(button=>{
    const update=()=>showMonth(model.months.find(m=>m.month===button.dataset.analyticsMonth));
    button.addEventListener('pointerenter',update);button.addEventListener('focus',update);
  });
  showMonth(model.months.find(m=>m.month===model.range.start.slice(0,7)));
  const svg=document.querySelector('.analytics-line'),wrap=document.querySelector('.analytics-line-wrap');
  const tooltip=document.querySelector('#analytics-point-tooltip');
  if(!svg||!tooltip||!wrap)return;
  const points=[...svg.querySelectorAll('[data-analytics-point]')];
  const line=svg.querySelector('#analytics-probe-line'),marker=svg.querySelector('#analytics-active-point');
  const ceiling=Math.max(4,Math.ceil(Math.max(1,...model.daily.map(d=>Math.max(d.working,d.vacation+d.sick+d.specialLeave)))/4)*4);
  const x=index=>48+index*772/Math.max(1,model.daily.length-1),y=value=>240-value*216/ceiling;
  let active=-1,series='working',hideTimer,touchStart,pinned=false;
  const hide=()=>{pinned=false;tooltip.hidden=true;line.setAttribute('hidden','');marker.setAttribute('hidden','');};
  const cancelHide=()=>clearTimeout(hideTimer);
  const scheduleHide=()=>{cancelHide();hideTimer=setTimeout(()=>{if(!pinned&&!points.includes(document.activeElement))hide();},180);};
  const show=(index,kind='working')=>{
    cancelHide();const d=model.daily[index];if(!d?.known)return;
    if(active!==index||tooltip.hidden) {
      tooltip.innerHTML=`<strong class="analytics-tooltip-date">${esc(new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}))}</strong><dl class="analytics-tooltip-values">${[['Working',d.working],['Annual',d.vacation],['Sick',d.sick],['Special Leave',d.specialLeave],['Unassigned',d.empty]].map(([label,value])=>`<div><dt>${label}</dt><dd>${num(value)}</dd></div>`).join('')}</dl><div class="analytics-tooltip-shifts">${shiftSeries.map(s=>`<span>${s.label} <b>${d[s.id]}</b></span>`).join('')}</div>`;
    }
    active=index;series=kind;tooltip.hidden=false;
    const cx=x(index),cy=y(kind==='working'?d.working:d.vacation+d.sick+d.specialLeave);
    line.removeAttribute('hidden');line.setAttribute('x1',cx);line.setAttribute('x2',cx);
    marker.removeAttribute('hidden');marker.setAttribute('cx',cx);marker.setAttribute('cy',cy);marker.dataset.series=series;
    const rect=svg.getBoundingClientRect(),bounds=wrap.getBoundingClientRect();
    const px=rect.left-bounds.left+cx/840*rect.width,py=rect.top-bounds.top+cy/280*rect.height;
    const tw=tooltip.offsetWidth,th=tooltip.offsetHeight;
    const beside=px+18+tw<=bounds.width?px+18:px-tw-18;
    const left=Math.max(0,Math.min(bounds.width-tw,beside));
    const above=py-th-14;
    tooltip.style.left=`${left}px`;tooltip.style.top=`${Math.max(0,above>=0?above:Math.min(wrap.offsetHeight-th,py+18))}px`;
  };
  const nearest=event=>{
    const rect=svg.getBoundingClientRect();
    const index=Math.max(0,Math.min(model.daily.length-1,Math.round(((event.clientX-rect.left)/rect.width*840-48)/772*(model.daily.length-1))));
    const d=model.daily[index];if(!d?.known)return null;
    const px=rect.left+x(index)/840*rect.width;
    const workingY=rect.top+y(d.working)/280*rect.height,leaveY=rect.top+y(d.vacation+d.sick+d.specialLeave)/280*rect.height;
    const kind=Math.abs(event.clientY-workingY)<=Math.abs(event.clientY-leaveY)?'working':'leave';
    const py=kind==='working'?workingY:leaveY;
    return {index,kind,distance:Math.hypot(px-event.clientX,py-event.clientY)};
  };
  svg.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    pinned=false;
    const point=nearest(event);
    if(point&&point.distance<=22)show(point.index,point.kind);else scheduleHide();
  });
  svg.addEventListener('pointerdown',event=>{touchStart={x:event.clientX,y:event.clientY};});
  svg.addEventListener('pointerup',event=>{
    if(event.pointerType!=='touch'||!touchStart||Math.hypot(event.clientX-touchStart.x,event.clientY-touchStart.y)>8)return;
    const point=nearest(event);if(point){pinned=true;show(point.index,point.kind);}
  });
  wrap.addEventListener('pointerleave',scheduleHide);tooltip.addEventListener('pointerenter',cancelHide);
  svg.closest('.analytics-dashboard')?.addEventListener('pointerdown',event=>{if(!wrap.contains(event.target))hide();});
  svg.closest('.analytics-line-scroll')?.addEventListener('scroll',()=>{
    const focused=points.find(point=>point===document.activeElement);
    if(focused)show(Number(focused.dataset.analyticsPoint));else hide();
  },{passive:true});
  points.forEach((point,index)=>{
    point.addEventListener('focus',()=>{points.forEach(p=>p.setAttribute('tabindex',p===point?'0':'-1'));show(Number(point.dataset.analyticsPoint));});
    point.addEventListener('blur',scheduleHide);
    point.addEventListener('keydown',event=>{
      if(event.key==='Escape'){hide();event.preventDefault();return;}
      if(['Enter',' '].includes(event.key)){show(Number(point.dataset.analyticsPoint));event.preventDefault();return;}
      let target;
      if(['ArrowRight','ArrowDown'].includes(event.key))target=Math.min(points.length-1,index+1);
      else if(['ArrowLeft','ArrowUp'].includes(event.key))target=Math.max(0,index-1);
      else if(event.key==='Home')target=0;
      else if(event.key==='End')target=points.length-1;
      if(target!=null){event.preventDefault();points[target].focus();}
    });
  });
}
