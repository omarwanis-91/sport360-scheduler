import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotState} from '../demo/snapshot.mjs';

test('snapshot preserves shared request funding, restoration and legacy links',()=>{
  const prior={id:'prior',profile_id:'p',shift_date:'2026-12-10',status_id:'night',note:'original'};
  const input={tables:{employee_profiles:[{id:'p',full_name:'Example',user_id:'u',department_id:'d'}],user_roles:[{user_id:'u',role:'admin'}],
    vacation_requests:[{id:'annual',time_off_request_id:'request'}],low_day_credits:[{id:'credit',holiday_grant_id:'grant',prior_override:prior}],
    holiday_window_policies:[{id:'policy',effective_from:'2026-12-01',days:30}],
    department_shift_staffing:[{department_id:'d',status_id:'night',warning_below:2,danger_at_or_below:0}],
    holiday_announcements:[{id:'holiday',official_dates:['2026-12-10'],countries:['EGY'],entitlement:1,country_allowances:{EGY:1}}],
    holiday_person_exceptions:[{holiday_id:'holiday',profile_id:'p',days:0}],
    holiday_day_grants:[{id:'grant',holiday_id:'holiday',profile_id:'p',unit:1,worked_override_before:prior}],
    time_off_requests:[{id:'request',profile_id:'p',intent:'holiday',original_dates:['2026-12-10']}],
    time_off_days:[{request_id:'request',day:'2026-12-10',source:'low_day',archived_credit_id:'credit',prior_override:prior}],
    special_leave_requests:[{id:'special',time_off_request_id:'request'}],
    special_leave_request_days:[{request_id:'special',shift_date:'2026-12-11',active:true,excluded_weekend:false},{request_id:'special',shift_date:'2026-12-12',active:true,excluded_weekend:true}]}};
  const state=snapshotState(input),day=state.timeOff.requests[0].days[0];
  assert.equal(state.currentUserId,'u');assert.equal(state.timeOff.enabled,true);
  assert.equal(day.creditId,'credit');assert.equal(day.prior.statusId,'night');
  assert.equal(state.timeOff.grants[0].workedBefore.note,'original');
  assert.equal(state.lowDayCredits[0].holidayGrantId,'grant');
  assert.equal(state.vacationRequests[0].timeOffRequestId,'request');
  assert.equal(state.specialLeave.requests[0].timeOffRequestId,'request');
  assert.deepEqual(state.specialLeave.requests[0].chargedDates,['2026-12-11']);
  assert.deepEqual(state.timeOff.announcements[0].dates,['2026-12-10']);
  assert.deepEqual(state.timeOff.announcements[0].countryAllowances,{EGY:1});
  assert.deepEqual(state.timeOff.announcements[0].personExceptions,[{profileId:'p',days:0}]);
  assert.equal(state.timeOff.policies[0].days,30);
  assert.deepEqual(state.staffing,{enabled:true,rules:[{departmentId:'d',statusId:'night',warningBelow:2,dangerAtOrBelow:0}]});
});
