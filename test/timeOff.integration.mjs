import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import { dirname,join,delimiter } from 'node:path';
import { pathToFileURL } from 'node:url';
process.on('uncaughtException',error=>{console.error(error.stack,error.where||'');process.exit(1);});
const runtime=process.env.PATH.split(delimiter).map(bin=>join(dirname(bin),'@electric-sql/pglite')).find(root=>existsSync(join(root,'package.json')));
if(!runtime)throw new Error('Run npm run test:time-off-db.');
const {PGlite}=await import(pathToFileURL(join(runtime,'dist/index.js')).href),db=new PGlite();
const file=p=>readFileSync(new URL(p,import.meta.url),'utf8').replaceAll("now() at time zone 'Africa/Cairo'","timestamp '2026-11-30 12:00:00'"),id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const admin=id(1),manager=id(2),lead=id(3),artist=id(4),employeeManager=id(5),hybridManager=id(6);
const unit=id(10),edit=id(11),motion=id(12),outside=id(13);
const pa=id(21),pm=id(22),pl=id(23),pe=id(24),pem=id(25),phm=id(26),unassigned=id(27),hybrid=id(28),outsider=id(29);
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 insert into auth.users values('${admin}','admin@test'),('${manager}','manager@test'),('${lead}','lead@test'),('${artist}','artist@test'),('${employeeManager}','employee-manager@test'),('${hybridManager}','hybrid-manager@test');
 set app.uid='${admin}';`);
await db.exec(file('../supabase/migrations/001_initial_scheduler_schema.sql').replace('create extension if not exists "pgcrypto";',''));
await db.exec(`alter table public.employee_profiles add column seniority_level text default 'artist',add column is_department_lead boolean default true;alter table public.employee_profiles alter column department_id drop not null;
 alter table public.departments add column parent_department_id uuid;
 create table public.employee_profile_departments(profile_id uuid references public.employee_profiles(id) on delete cascade,department_id uuid references public.departments(id),created_at timestamptz default now(),primary key(profile_id,department_id));
 alter table public.employee_profile_departments enable row level security;
 create function public.current_profile_id() returns uuid language sql stable security definer set search_path=public as $$ select id from public.employee_profiles where user_id=auth.uid() $$;
 create function public.is_claimed_user() returns boolean language sql stable security definer set search_path=public as $$ select public.current_profile_id() is not null $$;
 create function public.apply_vacation_overrides(uuid,date,date,uuid) returns void language plpgsql as $$ begin return; end $$;
 insert into public.departments(id,name,parent_department_id) values('${unit}','Video Unit',null),('${edit}','Video Edit','${unit}'),('${motion}','Motion Graphics','${unit}'),('${outside}','Other',null);
 insert into public.user_roles(user_id,role) values('${admin}','admin'),('${manager}','lead'),('${lead}','lead'),('${artist}','employee'),('${employeeManager}','employee'),('${hybridManager}','lead');
 insert into public.employee_profiles(id,user_id,department_id,employee_code,email,full_name,title,seniority_level,yearly_vacation_days,remaining_vacation_days) values
 ('${pa}','${admin}','${edit}','A','admin@test','Admin','Manual Admin','manager',15,5),
 ('${pm}','${manager}','${edit}','M','manager@test','Manager','Manual Manager','manager',15,5),
 ('${pl}','${lead}','${edit}','L','lead@test','Lead','Manual Lead','lead',21,9),
 ('${pe}','${artist}','${edit}','E','artist@test','Artist','Manual Artist','artist',21,8),
 ('${pem}','${employeeManager}','${edit}','EM','employee-manager@test','Employee Manager','Manual Manager','manager',21,7),
 ('${phm}','${hybridManager}','${edit}','HM','hybrid-manager@test','Hybrid Manager','Manual Manager','manager',21,6),
 ('${unassigned}',null,null,'U','unassigned@test','Unassigned','Pending assignment','artist',21,4),
 ('${hybrid}',null,'${edit}','H','hybrid@test','Hybrid','Manual Hybrid','artist',21,3),
 ('${outsider}',null,'${outside}','O','outsider@test','Outside','Manual Outside','artist',21,2);
 insert into public.employee_profile_departments(profile_id,department_id) values('${phm}','${motion}'),('${hybrid}','${motion}'),('${pe}','${unit}');
 insert into public.rotation_versions(profile_id,effective_start,pattern) values('${pe}','2026-11-01',array_fill('morning'::text,array[7]));
 insert into public.schedule_overrides(profile_id,shift_date,status_id) values('${pe}','2026-11-03','sick');
 insert into public.vacation_requests(profile_id,start_date,end_date,status) values('${pe}','2026-11-10','2026-11-11','pending');`);
const boundaries=file('../supabase/migrations/027_strict_role_department_boundaries.sql');
await db.exec(boundaries.split('drop policy if exists "claimed users can read departments"')[0]);
await db.exec(boundaries.match(/create(?: or replace)? function public.update_own_profile\(\s*p_profile_id uuid,\s*p_full_name text,\s*p_photo_url text\s*\)[\s\S]+?\$\$;/)[0]);
await db.exec(file('../supabase/migrations/023_simplify_profile_hierarchy.sql').match(/create or replace function public.save_admin_profile\([\s\S]+?\$\$;/)[0]);
await db.exec(file('../supabase/migrations/033_annual_year_rollover.sql').replace(/-- BEGIN CRON INSTALL[\s\S]*?-- END CRON INSTALL/,''));
await db.exec(`grant usage on schema public to authenticated;grant select,insert,update,delete on all tables in schema public to authenticated;
 drop policy "profiles visible to authenticated" on public.employee_profiles;
 create policy "role scoped profiles read" on public.employee_profiles for select to authenticated using(public.current_user_can_read_profile(id));
 create policy "role scoped profile departments read" on public.employee_profile_departments for select to authenticated using(public.current_user_can_access_department(department_id) and public.current_user_can_read_profile(profile_id));
 create policy "admins manage profile departments" on public.employee_profile_departments for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');`);

await db.exec(file('../supabase/migrations/035_team_profile_structure.sql'));
await db.exec(`create table public.department_lead_rotation_versions(id uuid primary key default gen_random_uuid(), department_id uuid, effective_start date, pattern jsonb);`);
for (const name of ['034_department_analytics','036_low_days_and_public_holidays','037_schedule_events_and_manager_preview','038_scheduler_holiday_selections','039_public_holiday_shift_overrides','040_holiday_entitlement_and_low_day_expiry','042_profile_schedule_placement']) {
 await db.exec(file(`../supabase/migrations/${name}.sql`));
}
const rows=async(q,p=[])=>(await db.query(q,p)).rows;
for(const name of ['043_country_holidays_and_annual_carry','044_low_day_calendar_backdating','045_scheduler_placement_visibility'])await db.exec(file(`../supabase/migrations/${name}.sql`));
await db.exec("alter table public.department_lead_rotation_versions add column created_by uuid,add column created_at timestamptz default now(),add constraint lead_date_unique unique(department_id,effective_start);");
for(const name of ['029_direct_rotation_patterns','030_explicit_rotation_leads_and_reset','031_staged_rotation_changes','032_rotation_future_version_review'])await db.exec(file(`../supabase/migrations/${name}.sql`));
await db.exec(`create or replace function public.profile_belongs_to_department(p uuid,d uuid) returns boolean language sql stable security definer set search_path=public as $$ with recursive scope as(select id from public.departments where id=d union all select c.id from public.departments c join scope parent on c.parent_department_id=parent.id) select public.profile_team_ids(p)&&array(select id from scope) $$;`);
await db.exec(file('../supabase/migrations/048_bounded_rotation_ranges.sql'));
await db.exec(file('../supabase/migrations/049_rotation_team_scopes.sql'));
await db.exec(file('../supabase/migrations/046_special_leave.sql'));
await db.exec(file('../supabase/migrations/047_flexible_special_leave_types.sql'));
const login=async(who)=>{await db.exec('reset role');await rows("select set_config('app.uid',$1,false)",[who]);await db.exec('set role authenticated');};
await db.exec(file('../supabase/migrations/050_special_leave_weekends_and_range_copies.sql'));
await db.exec(`update public.employee_profiles set based_in=case when id='${outsider}' then 'UAE' else 'EGY' end;
 insert into public.rotation_versions(profile_id,effective_start,pattern) select id,'2026-12-01',array['morning','morning','morning','morning','morning','weekend','weekend'] from public.employee_profiles;
 insert into public.public_holidays(holiday_date,name,department_ids,day_off,batch_id,selected_profiles,eligible_countries) values('2026-11-20','Legacy Eid','{}',true,'${id(90)}',array['${pe}']::uuid[],array['EGY']);
 insert into public.holiday_entitlements(batch_id,days,profile_ids,expiry_days,eligible_countries) values('${id(90)}',2,array['${pe}']::uuid[],30,array['EGY']);
 insert into public.low_day_credits(id,profile_id,worked_date,worked_status_id,reason,holiday_batch_id,holiday_name,holiday_credit_number,expiry_days,replacement_date) values('${id(91)}','${pe}','2026-11-20',null,'holiday_shortfall','${id(90)}','Legacy Eid',1,30,'2026-12-02');
 insert into public.schedule_overrides(profile_id,shift_date,status_id,note) values('${pe}','2026-12-02','low_day','Legacy booking');
 insert into public.public_holidays(id,holiday_date,name,department_ids,day_off) values('${id(92)}','2026-11-30','Legacy national day',array['${edit}']::uuid[],true);`);
const original=(await rows('select to_jsonb(o) row from public.schedule_overrides o order by id')).map(r=>r.row);
const balances=()=>rows('select profile_id,balance_year,remaining_days,carried_days from public.annual_balance_years order by profile_id,balance_year');
const opening=await balances();
await db.exec(file('../supabase/migrations/051_holiday_entitlements_and_time_off.sql'));
assert.deepEqual(await balances(),opening);
assert.deepEqual((await rows('select to_jsonb(o) row from public.schedule_overrides o order by id')).map(r=>r.row),original);
assert.equal((await rows('select * from public.holiday_day_grants where holiday_id=$1',[id(90)])).length,2);
assert.ok((await rows('select holiday_grant_id from public.low_day_credits where id=$1',[id(91)]))[0].holiday_grant_id);
const inspect=async(q,p=[])=>{await db.exec('reset role');try{return await rows(q,p);}finally{await db.exec('set role authenticated');}};
const command=async(action,input)=>(await rows('select public.time_off_command($1,$2) r',[action,JSON.stringify(input)]))[0].r;
const workflow=async()=>(await rows('select public.get_time_off_workflow() r'))[0].r;
const request=async(profile,dates,intent='annual',extra={})=>command('submit',{profileId:profile,dates,intent,chargeYear:2026,...extra});
await login(artist);
await assert.rejects(()=>rows('select * from public.holiday_day_grants'),/permission denied/);
await assert.rejects(()=>command('policy',{days:40,effectiveFrom:'2027-01-01'}),/Only Admin/);
await assert.rejects(()=>request(outsider,['2027-01-04']),/access denied/i);
const planned=(await request(pe,['2027-01-04'],'planned_holiday')).requestId;
const pending=(await request(pe,['2027-01-05'],'planned_holiday')).requestId;
await assert.rejects(()=>request(pe,['2027-01-04']),/available working/);
await assert.rejects(()=>request(pe,['2027-01-09']),/available working/);
await assert.rejects(()=>command('decide',{requestId:planned,decision:'approved'}),/access denied/i);
await login(manager);const beforeApprove=await balances();
await command('decide',{requestId:planned,decision:'approved'});
let flow=await workflow();assert.equal(flow.requests.find(r=>r.id===planned).days[0].source,'annual');
await db.exec('reset role');assert.equal((await balances()).find(b=>b.profile_id===pe).remaining_days,beforeApprove.find(b=>b.profile_id===pe).remaining_days-1);
await login(admin);
const announced=(await command('announce',{name:'January Eid',countries:['EGY'],dates:['2027-01-04','2027-01-05']})).holidayId;
flow=await workflow();assert.equal(flow.grants.filter(g=>g.profileId===pe&&g.holidayId===announced).length,2);
assert.equal(flow.grants.filter(g=>g.profileId===hybrid&&g.holidayId===announced).length,2);
assert.equal(flow.grants.filter(g=>g.profileId===outsider&&g.holidayId===announced).length,0);
assert.equal(flow.requests.find(r=>r.id===planned).status,'approved');assert.equal(flow.requests.find(r=>r.id===planned).days[0].source,'holiday');
assert.equal(flow.requests.find(r=>r.id===pending).status,'pending');assert.equal(flow.requests.find(r=>r.id===pending).days[0].source,'holiday');
await db.exec('reset role');assert.deepEqual((await balances()).filter(b=>beforeApprove.some(old=>old.profile_id===b.profile_id)),beforeApprove);
await login(manager);await command('decide',{requestId:pending,decision:'rejected'});
// A late date is a holiday exception, never silently changed to Annual.
const late=(await request(pe,['2027-03-01'],'holiday',{holidayId:announced})).requestId;
assert.equal((await workflow()).requests.find(r=>r.id===late).days[0].source,'late_holiday');
await command('decide',{requestId:late,decision:'approved'});
// Scoped substitute assignment preserves the employee's original dates.
const low=(await request(pe,['2027-03-02'])).requestId;
await command('decide',{requestId:low,decision:'approved',dates:['2027-03-03']});
flow=await workflow();assert.deepEqual(flow.requests.find(r=>r.id===low).originalDates,['2027-03-02']);assert.deepEqual(flow.requests.find(r=>r.id===low).days.map(d=>d.date),['2027-03-03']);
// Cross-team decisions cannot access another profile, and failed multi-person allocation is atomic.
await assert.rejects(()=>request(outsider,['2027-03-04']),/access denied/i);
const beforeFailure=await workflow();
await assert.rejects(()=>command('allocate',{batches:[{profileId:pe,intent:'annual',dates:['2027-03-04'],chargeYear:2026},{profileId:outsider,intent:'annual',dates:['2027-03-05'],chargeYear:2026}]}),/access denied/i);
assert.deepEqual(await workflow(),beforeFailure);
// End-to-end source cascade uses two Holiday units, one valid Low Day and a pending Annual excess.
await login(admin);
await rows("insert into public.schedule_overrides(profile_id,shift_date,status_id) values($1,$2,'weekend')",[pe,'2026-11-29']);
await rows("select public.confirm_low_day_work($1,$2,'morning','Worked weekend')",[pe,'2026-11-29']);
const splitHoliday=(await command('announce',{name:'Two official weekend days',countries:['EGY'],dates:['2026-12-05','2026-12-06']})).holidayId;
const split=(await request(pe,['2026-12-07','2026-12-08','2026-12-09','2026-12-10'],'holiday',{holidayId:splitHoliday,direct:true})).requestId;
flow=await workflow();const splitDays=flow.requests.find(r=>r.id===split).days;
assert.deepEqual(splitDays.map(d=>d.source),['holiday','holiday','low_day','annual']);assert.deepEqual(splitDays.map(d=>d.status),['approved','approved','approved','pending']);
await command('cancel',{requestId:split});
await rows('select public.clear_low_day_work($1,$2)',[pe,'2026-11-29']);
assert.equal((await workflow()).requests.find(r=>r.id===split).days[2].creditId,splitDays[2].creditId);
// Imported bookings stay intact on install, and can be returned without duplicating entitlement.
await login(admin);
flow=await workflow();
const imported=flow.grants.find(g=>g.legacyCreditId===id(91));
await assert.rejects(()=>rows('select public.book_low_day($1,null)',[id(91)]),/holiday booking|Holiday Days/);
await command('return_grant',{grantId:imported.id});
assert.equal((await inspect('select replacement_date from public.low_day_credits where id=$1',[id(91)]))[0].replacement_date,null);
assert.equal((await rows('select count(*) n from public.schedule_overrides where profile_id=$1 and shift_date=$2',[pe,'2026-12-02']))[0].n,0);
assert.equal((await workflow()).grants.find(g=>g.id===imported.id).dueDate,imported.dueDate);
// Old organization-wide entries migrate without changing the calendar; first edit scopes its saved roster.
const legacyWide=(await workflow()).grants.find(g=>g.holidayId===id(92)&&g.profileId===pe);
assert.ok(legacyWide);await command('return_grant',{grantId:legacyWide.id});
assert.equal((await inspect('select count(*) n from public.public_holidays h where holiday_date=$1 and public.holiday_applies(h,$2)',['2026-11-30',pe]))[0].n,0);
// Working an assigned holiday returns that same unit and does not award an extra Low Day.
const workedHoliday=(await command('announce',{name:'Worked holiday',countries:['EGY'],dates:['2026-11-30']})).holidayId;
const workRequest=(await request(pe,['2026-11-30'],'holiday',{holidayId:workedHoliday,direct:true})).requestId;
let workedGrant=(await workflow()).grants.find(g=>g.holidayId===workedHoliday&&g.profileId===pe);
const creditCount=(await inspect('select count(*) n from public.low_day_credits'))[0].n;
await assert.rejects(()=>rows("insert into public.schedule_overrides(profile_id,shift_date,status_id) values($1,$2,'night')",[pe,'2026-11-30']),/holiday booking/);
let workResult=(await rows("select public.confirm_low_day_work($1,$2,'morning','Confirmed work') r",[pe,'2026-11-30']))[0].r;
await assert.rejects(()=>rows("select public.confirm_low_day_work($1,$2,'night','Again')",[pe,'2026-11-30']),/already confirmed/);
assert.equal(workResult.timeOffWorkflow,true);assert.equal(workResult.credit,undefined);
assert.equal((await inspect('select count(*) n from public.low_day_credits'))[0].n,creditCount);
flow=await workflow();assert.equal(flow.requests.find(r=>r.id===workRequest).days[0].status,'worked');assert.equal(flow.grants.find(g=>g.id===workedGrant.id).assignedDate,null);
await assert.rejects(()=>request(pe,['2026-11-30']),/available working/);
await command('restore_work',{grantId:workedGrant.id});
assert.equal((await workflow()).requests.find(r=>r.id===workRequest).days[0].status,'approved');
// Cancel and rebook exact Holiday/Annual/Special days through their parent; old child APIs cannot bypass it.
await command('cancel',{requestId:planned});
const special=(await request(pe,['2027-04-05'],'special',{specialTypeId:'marriage'})).requestId;
await command('decide',{requestId:special,decision:'approved'});
flow=await workflow();const child=flow.requests.find(r=>r.id===special).days[0].specialRequestId;
await assert.rejects(()=>rows("select public.decide_special_leave_request($1,'cancelled')",[child]),/time-off request/);
await command('cancel',{requestId:special});
const annual=(await request(pe,['2027-04-06'])).requestId;
const preBalance=(await balances()).find(b=>b.profile_id===pe&&b.balance_year===2026).remaining_days;
await command('decide',{requestId:annual,decision:'approved'});await command('cancel',{requestId:annual});
assert.equal((await balances()).find(b=>b.profile_id===pe&&b.balance_year===2026).remaining_days,preBalance);
// Reservations cannot be bypassed through old pending APIs, duplicate submissions or raw credit booking.
const reserved=(await request(pe,['2027-04-07'])).requestId;
await assert.rejects(()=>rows("insert into public.vacation_requests(profile_id,start_date,end_date,charge_year) values($1,$2,$2,2026)",[pe,'2027-04-07']),/active time-off/);
await command('cancel',{requestId:reserved});
const currentDue=(await workflow()).grants.find(g=>g.holidayId===announced).dueDate;
await command('policy',{effectiveFrom:'2027-02-01',days:10});
assert.equal((await workflow()).grants.find(g=>g.holidayId===announced).dueDate,currentDue);
const policyHoliday=(await command('announce',{name:'New policy holiday',countries:['EGY'],dates:['2027-02-02']})).holidayId;
assert.equal((await workflow()).announcements.find(h=>h.id===policyHoliday).dueDate,'2027-02-12');
await db.exec('reset role');
const audit=await rows(file('../supabase/audit/041_holiday_entitlements_and_time_off_audit.sql'));
assert.equal(audit.length,5);assert.deepEqual(audit.filter(r=>!r.passed),[]);
console.log('Time-off scope, reservations, country grants, legacy preservation, exact dates, cascade, conversion/refund, late/substitute approval, cancellation and worked-holiday restoration passed.');
// Department shift thresholds are advisory, private and independent of the time-off ledger.
await db.exec(file('../supabase/migrations/052_department_shift_staffing.sql'));
const savedBalances=await balances(),savedOverrides=await rows('select to_jsonb(o) row from public.schedule_overrides o order by id');
const saveStaff=(team,rules)=>rows('select public.save_department_shift_staffing($1,$2::jsonb) result',[team,JSON.stringify(rules)]);
const readStaff=async()=> (await rows('select public.get_department_shift_staffing() result'))[0].result;
await login(admin);
await saveStaff(edit,[{statusId:'morning',warningBelow:3,dangerAtOrBelow:1}]);
await saveStaff(motion,[{statusId:'night',warningBelow:2,dangerAtOrBelow:0}]);
assert.equal((await readStaff()).rules.length,2);
await assert.rejects(()=>saveStaff(edit,[{statusId:'morning',warningBelow:2,dangerAtOrBelow:2}]),/check constraint/);
assert.equal((await readStaff()).rules.find(r=>r.departmentId===edit).warningBelow,3);
await assert.rejects(()=>saveStaff(unit,[]),/container/);
await assert.rejects(()=>saveStaff(edit,[{statusId:'night',warningBelow:2},{statusId:'night',warningBelow:3}]),/once/);
for(const who of [manager,lead,artist,employeeManager]){
 await login(who);assert.deepEqual((await readStaff()).rules.map(r=>r.departmentId),[edit]);
 await assert.rejects(()=>saveStaff(edit,[]),/Only Admin/);
 await assert.rejects(()=>rows('select * from public.department_shift_staffing'),/permission denied/);
}
await login(hybridManager);assert.equal((await readStaff()).rules.length,2);
await login(id(999));await assert.rejects(()=>readStaff(),/Profile access/);
await db.exec('reset role;set role anon');await assert.rejects(()=>readStaff(),/permission denied/);
await db.exec('reset role');assert.deepEqual(await balances(),savedBalances);assert.deepEqual(await rows('select to_jsonb(o) row from public.schedule_overrides o order by id'),savedOverrides);
const staffingAudit=await rows(file('../supabase/audit/042_department_shift_staffing_audit.sql'));assert.equal(staffingAudit.length,5);assert.deepEqual(staffingAudit.filter(r=>!r.passed),[]);
console.log('Staffing threshold scope, Admin-only writes, zero/inclusive danger, atomic validation, private tables, audit and unchanged schedules/balances passed.');
// Holiday draft commits, Admin-only removal and exact original-year conversion reversal.
await db.exec(file('../supabase/migrations/053_holiday_lifecycle.sql'));
await login(admin);assert.equal((await workflow()).holidayLifecycle,true);
const existingCount=(await workflow()).announcements.length;
await assert.rejects(()=>command('create_holiday',{name:'Atomic failure',countries:['EGY'],dates:['2027-05-03'],batches:[{profileId:pe,dates:['2027-05-08'],chargeYear:2026}]}),/working day/);
assert.equal((await workflow()).announcements.length,existingCount);
const createdHoliday=(await command('create_holiday',{name:'Remove this holiday',countries:['EGY'],dates:['2027-05-03'],batches:[{profileId:pe,dates:['2027-05-03'],chargeYear:2026}]})).holidayId;
await login(manager);await assert.rejects(()=>command('remove_holiday',{holidayId:createdHoliday}),/Only Admin/);
await login(admin);const beforeRemoval=await balances();await command('remove_holiday',{holidayId:createdHoliday});
flow=await workflow();assert.ok(flow.announcements.find(h=>h.id===createdHoliday).removedAt);assert.ok(!flow.grants.some(g=>g.holidayId===createdHoliday));assert.deepEqual(await balances(),beforeRemoval);
await db.exec('reset role');assert.equal((await rows('select count(*)::int n from public.public_holidays where batch_id=$1',[createdHoliday]))[0].n,0);await login(admin);
await assert.rejects(()=>request(pe,['2027-05-04'],'holiday',{holidayId:createdHoliday}),/removed/);
await assert.rejects(()=>rows("select public.time_off_command_before_holiday_lifecycle('announce','{}')"),/permission denied/);
for(const [index,approved]of [false,true].entries()){
 const date=approved?'2027-06-08':'2027-06-07',r=(await request(pe,[date],'planned_holiday')).requestId;
 if(approved)await command('decide',{requestId:r,decision:'approved'});
 const before=await balances(),h=(await command('announce',{name:'Planned conversion '+index,countries:['EGY'],dates:[date]})).holidayId;
 assert.equal((await workflow()).requests.find(x=>x.id===r).days[0].source,'holiday');
 await command('remove_holiday',{holidayId:h});const day=(await workflow()).requests.find(x=>x.id===r).days[0];assert.equal(day.source,'annual');assert.equal(day.status,approved?'approved':'pending');assert.deepEqual(await balances(),before);
}
const taken=(await command('create_holiday',{name:'Taken holiday',countries:['EGY'],dates:['2026-11-25'],batches:[{profileId:pe,dates:['2026-11-25'],chargeYear:2026}]})).holidayId;
await assert.rejects(()=>command('remove_holiday',{holidayId:taken}),/Taken or worked/);
await db.exec('reset role');const lifecycleAudit=await rows(file('../supabase/audit/043_holiday_lifecycle_audit.sql'));assert.equal(lifecycleAudit.length,5);assert.deepEqual(lifecycleAudit.filter(r=>!r.passed),[]);
console.log('Atomic holiday creation, scoped Admin removal, preserved history/mixed funding, revoked grants, planned Annual restoration and protected taken days passed.');
// Country/person allowances apply only to new declarations; prior history stays byte-for-byte.
await db.exec('reset role');
const allowanceHistory=await rows('select to_jsonb(g) row from public.holiday_day_grants g order by id'),allowanceBalances=await balances();
await db.exec(file('../supabase/migrations/054_holiday_country_allowances.sql'));
assert.deepEqual(await rows('select to_jsonb(g) row from public.holiday_day_grants g order by id'),allowanceHistory);assert.deepEqual(await balances(),allowanceBalances);
await db.exec(`update public.employee_profiles set based_in='KSA' where id='${pm}';update public.employee_profiles set based_in=null where id='${unassigned}';`);
await login(admin);assert.equal((await workflow()).holidayAllowances,true);
const fourDates=['2027-07-05','2027-07-06','2027-07-07','2027-07-08'],allowanceInput={name:'Country agreements',countries:['EGY','UAE','KSA'],dates:fourDates,countryAllowances:{EGY:4,UAE:2,KSA:0},personExceptions:[{profileId:pe,days:1}]};
const allowanceHoliday=(await command('create_holiday',allowanceInput)).holidayId;
flow=await workflow();const granted=pid=>flow.grants.filter(g=>g.holidayId===allowanceHoliday&&g.profileId===pid).length;
assert.equal(granted(pe),1);assert.equal(granted(hybrid),4);assert.equal(granted(outsider),2);assert.equal(granted(pm),0);assert.equal(granted(unassigned),4);
assert.deepEqual(flow.announcements.find(h=>h.id===allowanceHoliday).countryAllowances,{EGY:4,UAE:2,KSA:0});
assert.deepEqual(flow.announcements.find(h=>h.id===allowanceHoliday).personExceptions,[{profileId:pe,days:1}]);
const countBeforeInvalid=flow.announcements.length;
for(const extra of [{countryAllowances:{EGY:-1}},{countryAllowances:{EGY:5}},{countryAllowances:{EGY:1.5}},{countryAllowances:{EGY:'1'}},{countryAllowances:{EGY:null}},{countryAllowances:[]},{personExceptions:[{profileId:pe,days:5}]},{personExceptions:[{profileId:pe,days:0},{profileId:pe,days:1}]},{personExceptions:[{profileId:id(999),days:1}]}])await assert.rejects(()=>command('announce',{...allowanceInput,...extra}));
await assert.rejects(()=>command('announce',{name:'Excluded country',dates:fourDates,countries:['EGY'],personExceptions:[{profileId:outsider,days:1}]}),/eligible people/);
await assert.rejects(()=>command('announce',{name:'Unselected country',dates:fourDates,countries:['EGY'],countryAllowances:{UAE:1}}),/selected countries/);
assert.equal((await workflow()).announcements.length,countBeforeInvalid);
await assert.rejects(()=>command('create_holiday',{...allowanceInput,batches:[{profileId:pe,dates:['2027-07-10'],chargeYear:2026}]}),/working day/);
assert.equal((await workflow()).announcements.length,countBeforeInvalid);
// Shrinking an allowance never alters existing grants when a profile moves country.
await db.exec('reset role');await db.exec(`update public.employee_profiles set based_in='EGY' where id='${outsider}';`);await login(admin);
assert.equal((await workflow()).grants.filter(g=>g.holidayId===allowanceHoliday&&g.profileId===outsider).length,2);
const zero=(await command('announce',{name:'Individual exclusion',countries:['EGY'],dates:['2027-08-02'],personExceptions:[{profileId:pe,days:0}]})).holidayId;
assert.ok(!(await workflow()).grants.some(g=>g.holidayId===zero&&g.profileId===pe));
// Country defaults remain full dates when omitted; only one planned day may convert/refund.
const limitedDates=['2027-09-06','2027-09-07'],limitedRequest=(await request(pe,limitedDates,'planned_holiday')).requestId;
await command('decide',{requestId:limitedRequest,decision:'approved'});const chargedBefore=await balances();
const limitedHoliday=(await command('announce',{name:'Limited conversion',countries:['EGY'],dates:limitedDates,countryAllowances:{EGY:1}})).holidayId;
const converted=(await workflow()).requests.find(r=>r.id===limitedRequest);assert.deepEqual(converted.days.map(d=>d.source),['holiday','annual']);
assert.equal((await balances()).find(b=>b.profile_id===pe).remaining_days,chargedBefore.find(b=>b.profile_id===pe).remaining_days+1);
await command('remove_holiday',{holidayId:limitedHoliday});assert.deepEqual(await balances(),chargedBefore);
const privateExceptionHoliday=(await command('announce',{name:'Scoped exception metadata',countries:['EGY','UAE','KSA'],dates:['2027-10-04'],personExceptions:[{profileId:outsider,days:0}]})).holidayId;
assert.deepEqual((await workflow()).announcements.find(h=>h.id===privateExceptionHoliday).personExceptions,[{profileId:outsider,days:0}]);
await login(manager);await assert.rejects(()=>command('announce',allowanceInput),/Only Admin/);
await assert.rejects(()=>rows('select * from public.holiday_person_exceptions'),/permission denied/);
await assert.rejects(()=>rows('select public.declare_time_off_holiday($1)',[JSON.stringify(allowanceInput)]),/permission denied/);
await assert.rejects(()=>rows("select public.time_off_command_before_country_allowances('announce','{}')"),/permission denied/);
assert.ok((await workflow()).announcements.every(h=>h.personExceptions.every(e=>e.profileId!==outsider)));
await login(artist);assert.ok((await workflow()).announcements.every(h=>h.personExceptions.every(e=>e.profileId===pe)));
await db.exec('reset role');const allowanceAudit=await rows(file('../supabase/audit/044_holiday_country_allowances_audit.sql'));assert.equal(allowanceAudit.length,5);assert.deepEqual(allowanceAudit.filter(r=>!r.passed),[]);
console.log('Country/person allowances, zero/default grants, scoped reads, locked eligibility, atomic creation, planned refunds, unchanged history and all five audit checks passed.');
// Staffing off/equal semantics and one atomic save for the lead grid.
await db.exec(file('../supabase/migrations/055_staffing_toggles_and_lead_grid.sql'));await login(admin);
const thresholdRows=(await rows('select public.save_department_shift_staffing($1,$2) r',[edit,JSON.stringify([{statusId:'morning',warningBelow:3,dangerAtOrBelow:2},{statusId:'night',warningBelow:1,dangerAtOrBelow:1},{statusId:'midday',warningBelow:0,dangerAtOrBelow:0},{statusId:'ground',enabled:false,warningBelow:3,dangerAtOrBelow:2}])]))[0].r.rules.filter(r=>r.departmentId===edit);
assert.equal(thresholdRows.length,2);assert.ok(!thresholdRows.some(r=>['midday','ground'].includes(r.statusId)));
const saveLeads=async rowsInput=>(await rows('select public.save_daily_lead_assignments($1) r',[JSON.stringify(rowsInput)]))[0].r;
const leadInput=[{departmentId:edit,date:'2027-11-01',profileId:pl},{departmentId:edit,date:'2027-11-02',profileId:pe}];
const leadBalances=await balances(),leadSaved=await saveLeads(leadInput);assert.equal(leadSaved.leads.length,2);assert.deepEqual(await balances(),leadBalances);
const allLeads=()=>inspect('select to_jsonb(l) row from public.department_daily_leads l order by id');const beforeInvalid=await allLeads();
await assert.rejects(()=>saveLeads([{departmentId:edit,date:'2027-11-08',profileId:pl},{departmentId:edit,date:'2027-11-09',profileId:outsider}]),/available/);assert.deepEqual(await allLeads(),beforeInvalid);
await assert.rejects(()=>saveLeads([leadInput[0],leadInput[0]]),/one lead/);
await assert.rejects(()=>saveLeads([{departmentId:edit,date:'2027-11-06',profileId:pe}]),/available/);
await db.exec('reset role');await db.exec(`insert into public.schedule_overrides(profile_id,shift_date,status_id) values('${pe}','2027-11-10','ground');`);await login(admin);
await assert.rejects(()=>saveLeads([{departmentId:edit,date:'2027-11-10',profileId:pe}]),/available/);
await login(manager);await saveLeads([{departmentId:edit,date:'2027-11-04',profileId:pe}]);
await assert.rejects(()=>saveLeads([{departmentId:outside,date:'2027-11-04',profileId:outsider}]),/locked/);
await assert.rejects(()=>saveLeads([{departmentId:edit,date:'2026-11-25',profileId:pe}]),/locked/);
await login(artist);await assert.rejects(()=>saveLeads(leadInput),/locked/);await assert.rejects(()=>rows('select public.daily_lead_available($1,$2)',[pe,'2027-11-01']),/permission denied/);
await login(admin);await saveLeads([{departmentId:edit,date:'2027-11-01',profileId:''}]);assert.ok(!(await allLeads()).some(r=>r.row.department_id===edit&&r.row.lead_date==='2027-11-01'));
await db.exec('reset role');const leadGridAudit=await rows(file('../supabase/audit/045_staffing_toggles_and_lead_grid_audit.sql'));assert.equal(leadGridAudit.length,5);assert.deepEqual(leadGridAudit.filter(r=>!r.passed),[]);
console.log('Staffing zero/off/equal thresholds, atomic lead batches, availability, role/team/date guards and unchanged balances passed.');

await db.exec(file('../supabase/migrations/056_holiday_only_and_automatic_daily_work.sql'));
const dailySave=changes=>rows('select public.save_daily_schedule_changes($1::jsonb) result',[JSON.stringify(changes)]);
await db.exec('reset role');await db.exec(`update public.rotation_versions set pattern=array_fill('morning'::text,array[7]) where profile_id='${pe}';delete from public.rotation_ranges where profile_id='${pe}';`);
await login(admin);
const inspectDaily=async(q,p=[])=>{await db.exec('reset role');const result=await rows(q,p);await login(admin);return result;};
for(const [day,status] of [['2028-01-01','morning'],['2028-01-02','midday'],['2028-01-03','night'],['2028-01-04','ground']]){
 await db.exec('reset role');await db.exec(`insert into public.schedule_overrides(profile_id,shift_date,status_id) values('${pe}','${day}','weekend');`);await login(admin);
 await dailySave([{profileId:pe,date:day,statusId:status,expectedStatusId:'weekend'}]);
 assert.equal((await inspectDaily('select count(*)::int n from public.low_day_credits where profile_id=$1 and worked_date=$2',[pe,day]))[0].n,1);
}
const autoBefore=(await inspectDaily('select id,due_date::text from public.low_day_credits where profile_id=$1 and worked_date=$2',[pe,'2028-01-01']))[0];
await dailySave([{profileId:pe,date:'2028-01-01',statusId:'night',expectedStatusId:'morning'}]);
assert.deepEqual((await inspectDaily('select id,due_date::text from public.low_day_credits where profile_id=$1 and worked_date=$2',[pe,'2028-01-01']))[0],autoBefore);
await assert.rejects(()=>dailySave([{profileId:pe,date:'2028-01-01',statusId:'morning',expectedStatusId:'weekend'}]),/changed/);
await dailySave([{profileId:pe,date:'2028-01-01',clear:true,expectedStatusId:'night'}]);
assert.equal((await inspectDaily('select status_id from public.schedule_overrides where profile_id=$1 and shift_date=$2',[pe,'2028-01-01']))[0].status_id,'weekend');
assert.equal((await inspectDaily('select count(*)::int n from public.low_day_credits where profile_id=$1 and worked_date=$2',[pe,'2028-01-01']))[0].n,0);
const pendingAutomatic=(await request(pe,['2028-01-05'],'low_day')).requestId;
await assert.rejects(()=>dailySave([{profileId:pe,date:'2028-01-02',statusId:'weekend',expectedStatusId:'midday'}]),/pending replacement/);
await command('cancel',{requestId:pendingAutomatic});
const autoCount=async()=>Number((await inspectDaily('select count(*) n from public.low_day_credits'))[0].n);
const beforeBatch=await autoCount();await assert.rejects(()=>dailySave([{profileId:pe,date:'2028-01-01',statusId:'morning',expectedStatusId:'weekend'},{profileId:outsider,date:'2028-01-06',statusId:'bad',expectedStatusId:'empty'}]));assert.equal(await autoCount(),beforeBatch);
await login(manager);await assert.rejects(()=>dailySave([{profileId:outsider,date:'2028-01-05',statusId:'morning',expectedStatusId:'empty'}]),/locked/);await assert.rejects(()=>dailySave([{profileId:pe,date:'2026-11-20',statusId:'morning',expectedStatusId:'weekend'}]),/locked/);
await login(artist);await assert.rejects(()=>dailySave([{profileId:pe,date:'2028-01-01',statusId:'morning',expectedStatusId:'weekend'}]),/access/);
await login(admin);
const holidayOnly=await command('announce',{name:'Flexible Holiday',dates:['2028-12-18','2028-12-19','2028-12-20'],countries:['EGY','UAE','KSA']});
const holidayOnlyId=holidayOnly.holidayId;
assert.ok(holidayOnlyId);
const holidayBalanceBefore=(await inspectDaily('select remaining_days from public.annual_balance_years where profile_id=$1 and balance_year=2026',[pe]));
const flexible=await command('submit',{profileId:pe,intent:'holiday',holidayId:holidayOnlyId,dates:['2028-12-16','2028-12-18','2028-12-21'],chargeYear:2026});
assert.equal((await inspectDaily("select count(*)::int n from public.time_off_days where request_id=$1 and source='holiday'",[flexible.requestId]))[0].n,3);
await assert.rejects(()=>command('submit',{profileId:pe,intent:'holiday',holidayId:holidayOnlyId,dates:['2028-12-22'],chargeYear:2026}),/No Holiday Days/);
assert.deepEqual(await inspectDaily('select remaining_days from public.annual_balance_years where profile_id=$1 and balance_year=2026',[pe]),holidayBalanceBefore);
await db.exec('reset role');const dailyAudit=await rows(file('../supabase/audit/046_holiday_only_and_automatic_daily_work_audit.sql'));assert.equal(dailyAudit.length,5);assert.deepEqual(dailyAudit.filter(r=>!r.passed),[]);
console.log('Holiday-only pre/during/post allocation, quota protection, atomic weekend credits, edits/restoration and scoped daily saves passed.');
await db.close();
