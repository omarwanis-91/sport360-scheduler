import {applyDemoTimeOff,initializeTimeOff,timeOffEligible} from './timeOff.mjs';
import {addDays,scheduleFor} from './scheduleLogic.mjs';

// Fixtures are created only after the tutorial has forked its practice state.
export function prepareTimeOffPractice(state,c){
  state.timeOff={enabled:true,policies:[{id:'practice-opening',effectiveFrom:'1900-01-01',days:30}],announcements:[],grants:[],requests:[],events:[]};
  initializeTimeOff(state);
  const id=c.lessonId,p=state.profiles.find(p=>p.id===c.employeeId),actor=state.profiles.find(p=>p.id===c.actorId);
  c.fourth=addDays(c.date,3);c.substitute=addDays(c.date,3);c.substituteEnd=addDays(c.date,4);
  const admin={role:'admin',profileId:c.actorId,today:c.today};
  p.basedIn='EGY';actor.basedIn='EGY';
  if(!state.specialLeave.types.some(t=>t.active)){
    state.statuses.push({id:'special_practice',label:'Agreed Leave',kind:'leave',color:'#7edc98'});
    state.specialLeave.types.push({id:'practice-type',label:'Agreed Leave',statusId:'special_practice',active:true});
  }
  c.specialTypeId=state.specialLeave.types.find(t=>t.active).id;
  const seedRequest=(intent='annual',dates=[c.date,c.nextDate],approved=false)=>{
    state.vacationRequests=state.vacationRequests.filter(r=>r.id!=='tutorial-request');
    const created=applyDemoTimeOff(state,'submit',{profileId:c.employeeId,intent,dates,chargeYear:Number(c.today.slice(0,4)),specialTypeId:c.specialTypeId,holidayId:c.holidayId,reason:'Practice agreement'},admin);
    const request=state.timeOff.requests.find(r=>r.id===created);request.id='tutorial-request';
    if(approved)applyDemoTimeOff(state,'decide',{requestId:request.id,decision:'approved'},admin);
    return state.timeOff.requests.find(r=>r.id==='tutorial-request');
  };
  const seedHoliday=(dates=[c.date,c.nextDate])=>{
    c.holidayId=applyDemoTimeOff(state,'announce',{name:'Practice Holiday',countries:['EGY'],dates},admin);
  };
  const seedCredit=(historical=false)=>{
    const workedDate=historical?addDays(c.today,-40):c.today;
    state.lowDayCredits.push({id:'tutorial-credit',profileId:c.employeeId,workedDate,dueDate:addDays(workedDate,30),workedStatusId:'night',reason:'day_off',replacementDate:null,priorOverride:null,
      workedOverrideBefore:{id:'practice-off',profileId:c.employeeId,date:workedDate,statusId:'weekend',note:''}});
    state.scheduleOverrides=state.scheduleOverrides.filter(r=>r.profileId!==c.employeeId||r.date!==workedDate);
    state.scheduleOverrides.push({id:'practice-worked',profileId:c.employeeId,date:workedDate,statusId:'night',note:'Practice worked shift'});
    if(historical){let date=addDays(workedDate,1);while(date<=addDays(workedDate,30)&&!timeOffEligible(state,c.employeeId,date))date=addDays(date,1);c.historicalDate=date;}
  };
  if(['request-approve','request-reject','request-substitute','request-lead','event-review','request-staffing-review'].includes(id))seedRequest('annual',id==='request-lead'?[c.date]:[c.date,c.nextDate]);
  state.staffing||={enabled:true,rules:[]};
  if(['request-staffing-review','team-staffing','admin-staffing'].includes(id)){
    state.staffing.rules=state.staffing.rules.filter(r=>r.departmentId!==c.teamId);
    if(id!=='admin-staffing'){
      const count=state.profiles.filter(p=>p.departmentIds.includes(c.teamId)&&scheduleFor(state,p.id,c.date).id==='morning').length;
      state.staffing.rules.push({departmentId:c.teamId,statusId:'morning',warningBelow:count+1,dangerAtOrBelow:Math.max(0,count-1)});
    }
  }
  if(id==='request-lead'){
    state.timeOff.requests[0].profileId=c.actorId;
    state.timeOff.requests[0].days=state.timeOff.requests[0].days.map(d=>({...d}));
  }
  if(id==='request-cancel')seedRequest('annual',[c.date,c.nextDate],true);
  if(id==='request-negative'){
    const person=state.profiles.find(p=>p.id===c.employeeId);person.remainingVacationDays=0;
    state.annualBalances.find(b=>b.profileId===person.id&&b.year===person.annualBalanceYear).remaining=0;
    seedRequest('annual',[c.date],true);
  }
  if(id==='request-special-review'||id==='request-special-reject')seedRequest('special',[c.date,c.nextDate]);
  if(id==='request-special-removed'){
    seedRequest('special',[c.date,c.nextDate]);state.specialLeave.types.find(t=>t.id===c.specialTypeId).active=false;
  }
  if(id==='credit-request'||id==='credit-cancel'||id==='request-artist-low')seedCredit();
  if(id==='credit-cancel')seedRequest('low_day',[c.date],true);
  if(id==='credit-history'){seedCredit(true);seedRequest('low_day',[c.historicalDate]);}
  if(id==='credit-work')state.scheduleOverrides.push({id:'practice-off',profileId:c.employeeId,date:c.today,statusId:'weekend',note:''});
  if(['holiday-allocate','holiday-request','holiday-return','holiday-late','admin-holiday-policy','admin-holiday-remove'].includes(id))seedHoliday();
  if(id==='holiday-allocate')seedCredit();
  if(id==='holiday-return'){seedRequest('holiday',[c.date],true);c.grantId=state.timeOff.requests[0].days[0].grantId;}
  if(id==='holiday-late'){
    c.lateDate=addDays(c.nextDate,31);while([0,6].includes(new Date(c.lateDate+'T12:00:00Z').getUTCDay()))c.lateDate=addDays(c.lateDate,1);
    seedRequest('holiday',[c.lateDate]);
  }
  if(id==='holiday-work'){
    state.publicHolidays=state.publicHolidays.filter(h=>h.date!==c.today);
    seedHoliday([c.today]);seedRequest('holiday',[c.today],true);c.grantId=state.timeOff.requests[0].days[0].grantId;
  }
  if(id==='admin-holiday-planned-pending'||id==='admin-holiday-planned-approved')seedRequest('planned_holiday',[c.date,c.nextDate],id.endsWith('approved'));
  if(id.startsWith('request-artist')){
    const employeeAccount=state.users.find(u=>u.id===p.userId);employeeAccount.role='employee';state.currentUserId=employeeAccount.id;
    state.userRoles=state.userRoles.filter(r=>r.userId!==employeeAccount.id);state.userRoles.push({userId:employeeAccount.id,role:'employee'});c.artist=true;
  }
}

export function updateTimeOffChapters(chapters,c,b){
  const s=()=>b.state(),ui=()=>b.ui(),q=selector=>document.querySelector(selector),value=selector=>q(selector)?.value;
  const flow=()=>s().timeOff,request=()=>flow().requests.find(r=>r.id==='tutorial-request'),latest=()=>flow().requests.find(r=>r.profileId===c.employeeId),credit=()=>s().lowDayCredits.find(r=>r.id==='tutorial-credit');
  const read=(target,title,text)=>({target,title,text,kind:'observe',action:{type:'next'},emphasis:target==='.drawer-head'?'spotlight':'focus'});
  const click=(target,title,text,done)=>({target,title,text,done,action:{type:'click'},emphasis:'focus'});
  const fill=(target,text,title,description)=>({target,title,text:description||`Enter ${text}.`,action:{type:'fill',value:text},event:'input',emphasis:'focus',done:()=>value(target)===text});
  const select=(target,text,title,description)=>({...fill(target,text,title,description),action:{type:'select',value:text},event:'change'});
  const nav=(view,title)=>click(`.sidebar [data-view="${view}"]`,title,'Use the sidebar to keep this practice workflow in one workspace.',()=>ui().activeView===view);
  const close=()=>click('[data-wf-close]','Close the review','Return to the workspace.',()=>!ui().drawer);
  const open=()=>click('[data-wf-review="tutorial-request"]','Review the prepared request','Check exact dates, sources and schedule coverage.',()=>!!q('[data-wf-decision], [data-wf-cancel-request]'));
  const approve=()=>click('[data-wf-decision="approved"]','Approve pending dates','Approval rechecks availability and applies only these exact dates.',()=>request()?.status==='approved');
  const filter=status=>click(`[data-wf-filter="${status}"]`,`Show ${status} requests`,'All leave types share these status filters.');
  const lesson=(id,title,description,view,steps,extra={})=>({id,title,description,result:`Completed: ${title}.`,setup:()=>b.navigate(view,{selectedDepartmentId:c.teamId,peopleDepartmentId:c.teamId,startDate:c.date,calendarMonth:c.date.slice(0,7),...extra}),steps});
  const start=(self=false,artist=false)=>[
    click('[data-wf-new]','Start a request','Annual, Holiday Days, Low Days and Special Leave share this form.',()=>!!q(artist?'#wf-request-form':'[data-wf-self]')),
    ...(artist?[]:self?[click('[data-wf-self]','For myself','Supervisors first choose themselves or a department employee.',()=>!!q('#wf-request-form'))]:[
      click('[data-wf-employee]','For a department employee','Only employees within your managed departments are offered.',()=>!q('#wf-employee-choice')?.hidden),
      select('#wf-recipient',c.employeeId,'Choose your teammate',`Choose ${c.employeeName}.`),
      click('[data-wf-recipient-next]','Continue with this person','The following form belongs to the selected person.',()=>!!q('#wf-request-form'))])
  ];
  const range=(from=c.date,to=c.end)=>[
    fill('#wf-request-form [name="startDate"]',from,'Choose the first date'),fill('#wf-request-form [name="endDate"]',to,'Choose the last date','The end cannot precede the start.'),
    click('[data-wf-range]','Use working days in range','Weekends, existing leave and active reservations are excluded.',()=>!!q('[data-wf-remove-date]'))
  ];
  const submit=()=>click('#wf-request-form button.primary','Submit the request','Dates and credits are reserved pending a decision; Annual is charged on approval.',()=>!q('#wf-request-form'));
  const detailLatest=()=>click(()=>`[data-wf-review="${latest()?.id}"]`,'Inspect the saved request','Read each exact date, its source and the team schedule.',()=>!!q('.time-off-impact'));
  const alerts=()=>click('#team-alerts-tab','Open Days owed','Switch between Holiday Days and Low Days. Use filters to find people needing dates.',()=>ui().teamTab==='alerts');
  const shift=(date=c.date)=>`.shift-cell[data-profile-id="${c.employeeId}"][data-date="${date}"]`;
  const holidays=()=>[
    click('#enter-public-holiday','Add a holiday','Admin declares the holiday once, before allocating individual working shifts.',()=>!!q('#wf-holiday')),
    fill('#wf-holiday [name="name"]','Practice announcement','Name the holiday'),
    read('#wf-holiday .country-choices','Choose countries and days','Country allowances default to the full official range. Lower a country’s count, including zero, when its agreement differs. Scheduled weekends never consume entitlement; hybrids receive it once.'),
    fill('#wf-holiday [name="startDate"]',c.date,'Set the official start'),fill('#wf-holiday [name="endDate"]',c.nextDate,'Set the official end'),
    read('#wf-holiday .holiday-person-exceptions','Optional person exceptions','Expand this section only for an individual agreement. Tick a person and set their days; it replaces their country’s allowance for this holiday. Unticked people use their country default.'),
    click('#wf-holiday button.primary','Choose shifts in a draft','Nothing is saved yet. Cancel discards this declaration; Finish later deliberately saves it without allocations.',()=>!!q('[data-wf-save-allocation]'))
  ];
  const skipAllocation=()=>click('[data-wf-finish-later]','Finish later / skip allocation','The declaration remains saved and unused entitlement stays in Days owed.',()=>!ui().drawer);

  const requests={id:'annual',level:'Requests · basics to decisions',title:'Use the shared Requests inbox',description:'Choose a person, select exact days, review, approve, reject or assign alternatives.',lessons:[
    lesson('request-self','Request for yourself','Learn the supervisor’s first self/employee choice.','requests',[
      ...start(true),...range(),read('.time-off-breakdown','Review the exact charge','The summary counts only selected eligible dates.'),submit(),read('.list-panel','Find the pending request','Submitting even as a supervisor creates a pending request, not an automatic approval.')]),
    lesson('request-employee','Request for a department employee','Use a chosen balance year and an exact date range.','requests',[
      ...start(),...range(),select('#wf-request-form [name="chargeYear"]',String(Number(c.today.slice(0,4))),'Choose the Annual balance year','Dates in another year can still use this explicitly selected balance year.'),fill('#wf-request-form [name="reason"]','Practice agreement','Add the agreement'),submit(),detailLatest(),read('.drawer-stack','Inspect the record','Each selected date has its own source and decision status; internal accounting rows stay hidden.')]),
    lesson('request-calendar','Pick nonconsecutive dates in Scheduler','Keep date entry and calendar picking as alternatives.','requests',[
      ...start(),click('[data-wf-pick]','Pick from schedule','Supervisors choose dates in Scheduler. Other people and unavailable dates are disabled.',()=>!!q('.time-off-picker-bar')),
      click(shift(),'Choose the first working date','Click a bright eligible cell.'),click(shift(c.end),'Choose a separate date','The middle day can remain working.'),
      click('[data-wf-use-dates]','Use selected days','Return to the form with the exact selection.',()=>q('[data-wf-remove-date]')),
      read('.time-off-date-chips','Check the exact dates','Remove one chip to drop only that date. Cancel selection in the calendar restores the earlier selection.'),submit()]),
    lesson('request-artist-calendar','See an artist’s date picker','Practice the employee’s own-profile selection.','requests',[
      ...start(false,true),click('[data-wf-pick]','Open your personal schedule','Artists select in My Profile rather than editing team schedules.',()=>ui().activeView==='me'),
      click(`.month-day[data-profile-id="${c.employeeId}"][data-date="${c.date}"]`,'Pick your working date','Dim weekends and unavailable dates cannot be chosen.'),click('[data-wf-use-dates]','Return with the selection','Use the selected working date.',()=>q('[data-wf-remove-date]')),submit()]),
    lesson('request-approve','Review and approve a request','Compare team staffing and events before deciding.','requests',[
      filter('pending'),open(),read('.time-off-impact','Inspect staffing and events','Compare working people before and after, targets where configured and events on the requested dates.'),read('.time-off-grid','Inspect team shifts','Check the surrounding team’s actual shifts.'),approve(),read('.drawer-stack','Check the saved decision','Only the requested working dates become leave. Annual deductions use the selected balance year.')]),
    lesson('request-staffing-review','Check department shift staffing','See a projected Danger warning before deciding.','requests',[
      filter('pending'),open(),read('.staffing-alert.danger','Inspect the affected department and shift','Each row names the department, shift and weekday, with saved → projected staff. A hybrid can affect both actual teams. Danger includes the configured number or fewer; these alerts advise and do not block approval.'),read('.time-off-grid','Compare the actual team schedule','Daily Lead stays counted in their underlying working shift. Unrelated departments do not enter this review.'),approve()]),
    lesson('request-reject','Reject a pending request','Release its date and credit reservations.','requests',[
      filter('pending'),open(),click('[data-wf-decision="rejected"]','Reject pending dates','Rejection does not create leave or charge Annual.',()=>request()?.status==='rejected'),close(),filter('rejected'),read('.list-panel','Retain the decision','The rejected record remains visible in history.')]),
    lesson('request-substitute','Assign alternative dates directly','Preserve the employee’s original dates without a separate acceptance step.','requests',[
      filter('pending'),open(),click('[data-wf-substitute]','Choose substitute dates','Only fully pending requests can use this action.',()=>!!q('#wf-request-form')),
      ...range(c.substitute,c.substituteEnd),click('#wf-request-form button.primary','Approve substitute dates','Use the same number of eligible dates. The supervisor assigns them directly.',()=>request()?.status==='approved'),filter('approved'),open(),read('.drawer-stack','Check original and substitute dates','Original requested dates remain in the record and an employee-visible update is saved.')]),
    lesson('request-cancel','Cancel an unused approved request','Restore original shifts and Annual or credit funding.','requests',[
      filter('approved'),open(),click('[data-wf-cancel-request]','Cancel this upcoming request','Unused approvals are restored. Taken and confirmed-work dates stay protected.',()=>request()?.status==='cancelled'),close(),filter('cancelled'),read('.list-panel','Keep cancellation history','The request remains recorded; cancellation is not deletion.')]),
    lesson('request-negative','Find a negative Annual balance','Use Team alerts and the person’s balance.','team',[
      alerts(),read('.annual-balance-alerts','Inspect the negative balance','Negative Annual is permitted but is flagged for review.'),click(`.annual-balance-alerts [data-profile-id="${c.employeeId}"]`,'Open the flagged person','Inspect the same signed balance in the profile.',()=>ui().drawer?.type==='person'),read('.drawer','Compare the profile balance','Holiday Days, Low Days and Special Leave do not erase this Annual warning.')]),
    lesson('request-lead','Approve a lead’s absence and repair coverage','Review the replacement prompt and the daily Lead editor.','requests',[
      filter('pending'),open(),approve(),read('.drawer','Review the replacement prompt','You can choose another available daily Lead or skip and return later through Edit daily leads.')]),
    lesson('request-planned','Suggest an unannounced holiday','Make the Annual fallback explicit to the employee.','requests',[
      ...start(),select('#wf-request-form [name="intent"]','planned_holiday','Choose Planned holiday leave','This explicitly signals expected holiday dates, rather than an ordinary Annual request.'),...range(),read('.time-off-intent','Read the fallback','Until an eligible announcement matches, these dates use Annual. Matching future dates can convert without losing their approval state.'),submit(),read('.list-panel','Find the waiting tag','The request identifies its Annual fallback while awaiting an announcement.')])
  ]};
  const special={id:'special',level:'Individually agreed leave',title:'Request and review Special Leave',description:'Marriage, Maternity, Paternity and active custom types share the same request workflow.',lessons:[
    lesson('request-special-submit','Request agreed Special Leave','Choose an active type without a quota or Annual deduction.','requests',[
      ...start(),select('#wf-request-form [name="intent"]','special','Choose Special Leave','Special Leave remains separate from Annual and Sick.'),select('#wf-request-form [name="specialTypeId"]',c.specialTypeId,'Choose the leave type'),...range(),submit(),detailLatest(),read('.drawer-stack','Check the agreed type and dates','Scheduled weekends remain weekends. Annual and Sick balances are unchanged.')]),
    lesson('request-special-review','Approve and cancel Special Leave','Keep agreed history while restoring unused dates.','requests',[
      filter('pending'),open(),approve(),click('[data-wf-cancel-request]','Cancel unused Special Leave','Restore the prior schedule without an Annual or Sick refund.',()=>request()?.status==='cancelled'),read('.drawer-stack','Retain the recorded type','Cancellation preserves what was originally agreed.')]),
    lesson('request-special-reject','Reject Special Leave','Retain the decision without creating leave.','requests',[
      filter('pending'),open(),click('[data-wf-decision="rejected"]','Reject the agreement','No Annual/Sick balance changes.',()=>request()?.status==='rejected'),read('.drawer-stack','Check its history','The type, dates and decision stay available.')]),
    lesson('request-special-removed','Review a removed Special Leave type','Previously recorded requests remain valid.','requests',[
      filter('pending'),open(),read('.drawer-stack','Inspect the retained identity','Admin removed this type from future choices, but the existing agreement remains actionable.'),approve(),read('.drawer-stack','Keep the historical leave','Removal prevents new selection; it does not erase this approval.')])
  ]};
  const low={id:'low-days',level:'Worked-day credit',title:'Earn and request Low Days',description:'Record actual work, request replacements, preserve deadlines and cancel unused bookings.',lessons:[
    lesson('credit-work','Record work on a day off','Earn one Low Day from the actual day cell.','scheduler',[
      click(shift(c.today),'Open the actual day off','The worked date comes from this cell.',()=>ui().drawer?.type==='shift'),click('[data-open-drawer="low-day-work"]','Override day off','Choose the shift that was actually worked.',()=>!!q('#low-day-work-form')),
      click('#low-day-work-form .status-choice.night','Choose Night','Use the working shift icon.'),click('#low-day-work-form button.primary','Save the worked day','One earned Low Day is created.',()=>s().lowDayCredits.some(x=>x.profileId===c.employeeId)),nav('team','Open Team'),alerts(),click('[data-wf-owed-kind="low"]','Open Low Days','These credits come from worked days off.'),read('.time-off-owed','Inspect Low Days','The worked date and original use-by date remain visible.')],{startDate:c.today}),
    lesson('credit-request','Request a Low Day for an employee','Use the shared form and review source funding.','requests',[
      ...start(),select('#wf-request-form [name="intent"]','low_day','Choose Low Days'),...range(c.date,c.date),read('.time-off-breakdown','Check the source','A valid unused credit covers this date. Excess dates would fall back to Annual.'),submit(),detailLatest(),read('.drawer-stack','Review the reserved credit','The credit is reserved until a supervisor approves or rejects it.')]),
    lesson('request-artist-low','Request your own Low Day as an artist','Use the same date-entry and profile-calendar alternatives.','requests',[
      ...start(false,true),select('#wf-request-form [name="intent"]','low_day','Choose Low Days'),...range(c.date,c.date),submit(),read('.list-panel','Wait for a supervisor decision','The artist requests; a scoped supervisor can approve, reject or substitute dates.')]),
    lesson('credit-cancel','Release an unused Low Day booking','Restore its shift without losing earned credit.','requests',[
      filter('approved'),open(),click('[data-wf-cancel-request]','Cancel the replacement request','The working shift returns and the credit becomes available.',()=>request()?.status==='cancelled'&&!credit()?.replacementDate),nav('team','Return to Team'),alerts(),click('[data-wf-owed-kind="low"]','Open Low Days','Find the available replacement.'),read('.time-off-owed','Inspect the available credit','The deadline stays as originally earned.')]),
    lesson('credit-history','Approve an eligible historical replacement','An overdue credit can still record a valid date inside its original window.','requests',[
      filter('pending'),open(),read('.drawer-stack','Inspect the historical date','The selected working day is strictly after work and within the saved deadline. The deadline is not extended.'),approve(),read('.drawer-stack','Keep taken history','Once taken, the booking is protected from ordinary cancellation or moving.')])
  ]};
  const holiday={id:'holidays',level:'Holiday entitlement and coverage',title:'Allocate and request Holiday Days',description:'Entitlement is separate from assignments, Low Days and Annual fallback.',lessons:[
    lesson('holiday-allocate','Allocate Holiday → Low Days → Annual','Use two holiday units, one Low Day and a pending Annual excess.','team',[
      alerts(),click(`[data-wf-use-holiday="${c.holidayId}"][data-profile-id="${c.employeeId}"]`,'Assign / review days','A prepared Admin declaration gave this employee two Holiday Days.',()=>!!q('[data-wf-save-allocation]')),read('#wf-allocation-department','Allocate by department','Select day affects only the displayed team. Switching departments keeps selections; a shared person’s same date is saved once.'),
      read('.allocation-week-nav','One week at a time','All department colleagues stay visible. Assigning controls whose shifts you can select; the arrows browse seven-day weeks.'),
      ...[c.date,c.nextDate,c.end,c.fourth].map((date,i)=>click(`[data-wf-cell="${date}"][data-profile-id="${c.employeeId}"]`,`Select working date ${i+1}`,'Watch the source summary change as entitlement is used.')),
      click('#wf-week-next','Browse the following week','Selections stay saved in this draft when you browse.'),click('#wf-week-prev','Return to your selections','The same four dates remain selected.'),read('.drawer .time-off-breakdown','Check the split','Two Holiday Days, one Low Day and one Annual date are selected. Invalid or reserved dates cannot be selected.'),
      click('[data-wf-save-allocation]','Save selected allocations','Valid Holiday/Low Days book now. Annual excess remains pending.',()=>latest()?.days.some(d=>d.source==='annual'&&d.status==='pending')),
      skipAllocation(),nav('requests','Review the Annual excess'),filter('pending'),detailLatest(),read('.drawer-stack','Inspect partial allocation','The three booked dates remain intact if the remaining Annual date is rejected.'),click('[data-wf-decision="approved"]','Approve the pending Annual date','Only the remaining pending portion is approved.',()=>latest()?.status==='approved')]),
    lesson('holiday-request','Request Holiday Days','Choose a declared holiday and exact replacement dates.','requests',[
      ...start(),select('#wf-request-form [name="intent"]','holiday','Choose Holiday Days'),select('#wf-request-form [name="holidayId"]',c.holidayId,'Choose the declaration'),...range(c.date,c.nextDate),read('.time-off-breakdown','Review entitlement use','The request reserves these units; it does not double-book them.'),submit()]),
    lesson('holiday-return','Return an upcoming holiday booking','Free one unit while keeping its deadline.','team',[
      alerts(),click(`[data-wf-owed-detail="holiday"][data-profile-id="${c.employeeId}"]`,'View scheduled dates','Open booking details without crowding the Alerts list.'),click(`[data-wf-return-grant="${c.grantId}"]`,'Return day','Return this unused future allocation individually.',()=>!flow().grants.find(g=>g.id===c.grantId)?.assignedDate),read('.time-off-owed','Inspect remaining entitlement','The original deadline is unchanged and the original request retains its history.')]),
    lesson('holiday-late','Approve a late holiday replacement','Keep the holiday source beyond its saved deadline.','requests',[
      filter('pending'),open(),read('.time-off-breakdown','Recognize a late holiday replacement','The available holiday unit stays attached; this is not silently converted to Annual.'),approve(),read('.drawer-stack','Record the exception','A supervisor explicitly approved a late holiday replacement without an Annual charge.')]),
    lesson('holiday-work','Work an assigned holiday and restore it','Return its existing unit instead of earning a duplicate Low Day.','scheduler',[
      click(shift(c.today),'Open the allocated holiday','Use the actual date the person worked.',()=>ui().drawer?.type==='shift'),click('[data-open-drawer="low-day-work"]','Override day off','The original Holiday Day will return to balance.',()=>!!q('#low-day-work-form')),
      click('#low-day-work-form .status-choice.night','Choose the worked shift','Record Night.'),click('#low-day-work-form button.primary','Save holiday work','No additional Low Day is created.',()=>flow().grants.find(g=>g.id===c.grantId)?.workedDate===c.today),
      click(shift(c.today),'Reopen the worked shift','The returned unit is still unused.',()=>ui().drawer?.type==='shift'),click('#clear-override','Clear Override','Restore the holiday only if its unit has not been reserved or booked again.',()=>flow().grants.find(g=>g.id===c.grantId)?.assignedDate===c.today)],{startDate:c.today})
  ]};
  for(const replacement of [requests,special,low,holiday]){const index=chapters.findIndex(x=>x.id===replacement.id);chapters[index]=replacement;}
  const events=chapters.find(x=>x.id==='events');
  events.lessons=events.lessons.map(l=>l.id==='event-review'?lesson('event-review','Review leave during a championship','Read event context next to staffing and exact dates.','requests',[filter('pending'),open(),read('.time-off-impact','Check the championship','Events for the requested dates and team appear beside staffing impact.'),read('.time-off-grid','Compare team coverage','Review these shifts before approving or choosing alternatives.')]):l);
  const admin=chapters.find(x=>x.id==='admin-reference');
  admin.lessons=admin.lessons.filter(l=>!['admin-holiday','admin-expiry'].includes(l.id));
  admin.lessons.push(
    lesson('admin-staffing','Set department shift thresholds','Configure optional Warning and Danger levels independently for each department.','settings',[
      click('#settings-schedule-tab','Open Schedule settings','Shift staffing alerts are system settings managed by Admin.'),select('#staffing-settings-department',c.teamId,'Choose the department'),click('#staffing-settings-form [name="morning-enabled"]','Turn Morning alerts on','Unused shifts can stay off. A 0 / 0 pair also switches a shift off.'),fill('#staffing-settings-form [name="morning-warning"]','3','Warn below three'),fill('#staffing-settings-form [name="morning-danger"]','1','Danger at one or fewer'),click('#staffing-settings-form button','Save department thresholds','Blank disables that severity. A 0 / 0 pair disables the shift; a standalone Danger zero still alerts when nobody is working.',()=>s().staffing.rules.some(r=>r.departmentId===c.teamId&&r.statusId==='morning'&&r.warningBelow===3&&r.dangerAtOrBelow===1)),read('.staffing-settings','Keep other teams independent','Two Morning staff warn, one or zero are Danger, and three are clear. On Ground, Night and Mid-day have separate rules.')]),
    lesson('admin-holiday-create','Declare a country-eligible holiday','Grant equal entitlement, then skip allocation for later.','scheduler',[
      ...holidays(),read('.time-off-grid','Allocate working shifts separately','Weekends do not consume entitlement. Each eligible person received two units once, even if a hybrid.'),skipAllocation(),nav('team','Open Days owed'),alerts(),read('.time-off-owed','Find the unused Holiday Days','Managers can return here later to allocate or employees can request their days.')]),
    lesson('admin-holiday-allowances','Set country days and a person exception','Keep different agreements in the declaration step.','scheduler',[
      ...holidays().slice(0,-1),fill('#wf-holiday [data-wf-country-days="EGY"]','1','Give Egypt one day','The official date range stays two days. Other countries keep their defaults.'),
      click('#wf-holiday .holiday-person-exceptions summary','Open person exceptions','Use this only when an individual agreement differs from their country.'),
      click(`#wf-holiday [data-wf-person-exception="${c.employeeId}"]`,'Choose this person','Their personal amount replaces the country default.'),fill(`#wf-holiday [data-wf-person-days="${c.employeeId}"]`,'2','Give this person two days'),
      click('#wf-holiday button.primary','Review the allowance draft','Each person’s own entitlement now limits Holiday Day funding.',()=>!!q('[data-wf-save-allocation]')),
      read('.holiday-allowance-summary','Check the country totals','Egypt has one day and one person exception. Intentional differences do not create missing-day credits.'),skipAllocation(),nav('team','Open Days owed'),alerts(),read('.time-off-owed','Inspect the issued Holiday Days','The chosen person has two units, while other eligible Egypt-based people have one. These amounts stay recorded if their country later changes.')]),
    lesson('admin-holiday-cancel','Cancel an unfinished holiday','Discard a draft without creating entitlement.','scheduler',[
      ...holidays(),click('.time-off-content [data-wf-close]','Cancel holiday','No declaration, grants or planned-leave conversion are committed.',()=>!ui().drawer),read('.scheduler-toolbar','Return to the schedule','Existing holidays and balances remain unchanged.')]),
    lesson('admin-holiday-remove','Delete an incorrect holiday','Review removal and retain request history.','scheduler',[
      click('[data-open-drawer="holidays"]','Open Public Holidays','Admin can remove a mistaken declaration.'),click(`[data-wf-remove-holiday="${c.holidayId}"]`,'Review deletion','Upcoming Holiday bookings return to their original shifts. Taken or worked days remain protected.'),read('.time-off-content','Check the affected dates','Planned holiday leave returns to its original Annual balance year; other Annual and Low Day funding stays intact.'),click('[data-wf-confirm-remove]','Delete this holiday','Unused entitlement is revoked while request identities remain in history.',()=>!!flow().announcements.find(h=>h.id===c.holidayId)?.removedAt)]),
    lesson('admin-holiday-policy','Set a dated holiday replacement policy','Keep existing deadlines while changing future entitlement.','settings',[
      click('#settings-schedule-tab','Open Schedule settings','Holiday replacement policies are independent of Low Days expiry.'),fill('#wf-policy [name="days"]','10','Set calendar days'),fill('#wf-policy [name="effectiveFrom"]',c.date,'Choose Effective from'),
      click('#wf-policy button','Save the new policy','A holiday’s first official date selects its policy; the final official date starts its replacement window.',()=>flow().policies.some(p=>p.days===10)),read('.time-off-policy-list','Inspect saved policies','The prepared holiday retains its recorded deadline. A later policy does not rewrite existing grants.')]),
    ...['pending','approved'].map(status=>lesson(`admin-holiday-planned-${status}`,`Convert ${status} planned holiday leave`,'Match future country-eligible dates and preserve the decision state.','requests',[
      filter(status),open(),read('.drawer-stack','Inspect Annual fallback','This prepared request explicitly anticipated an announcement.'),close(),nav('scheduler','Declare the matching holiday'),...holidays(),skipAllocation(),nav('requests','Inspect conversion'),filter(status),open(),read('.drawer-stack','Check Holiday funding','The request keeps its prior pending/approved state. An approved Annual charge returns to its original year exactly once; ordinary Annual and completed history are excluded.')]))
  );
  chapters.find(x=>x.id==='team').lessons.push(lesson('team-staffing','Find saved department staffing alerts','Use an explicit date range in Team Alerts.','team',[
    alerts(),fill('#staffing-alert-range [name="from"]',c.date,'Choose the first staffing date'),fill('#staffing-alert-range [name="through"]',c.nextDate,'Choose the last staffing date'),click('#staffing-alert-range button','Show department alerts','The range can cover up to 366 days.'),read('.staffing-team-panel','Read the saved schedule warnings','Each department has its own thresholds. Counts include approved leave; pending requests are previewed when reviewed. The initial range is the next 30 days.')
  ]));
  return chapters;
}
