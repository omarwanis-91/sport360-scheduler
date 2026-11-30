import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import { dirname,join,delimiter } from 'node:path';
import { pathToFileURL } from 'node:url';
process.on('uncaughtException',error=>{console.error(error.stack,error.where||'');process.exit(1);});
const runtime=process.env.PATH.split(delimiter).map(bin=>join(dirname(bin),'@electric-sql/pglite')).find(root=>existsSync(join(root,'package.json')));
if(!runtime)throw new Error('Run npm run test:carry-db.');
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
 create table public.employee_profile_departments(profile_id uuid references public.employee_profiles(id),department_id uuid references public.departments(id),created_at timestamptz default now(),primary key(profile_id,department_id));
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
const before=await rows('select id,remaining_vacation_days from public.employee_profiles order by id');
const requestsBefore=await rows('select id,status,deducted_days,deducted_days_by_year from public.vacation_requests order by id');
const rotationsBefore=await rows('select * from public.rotation_versions order by id');
await db.exec(file('../supabase/migrations/043_country_holidays_and_annual_carry.sql'));
assert.deepEqual(await rows('select id,remaining_vacation_days from public.employee_profiles order by id'),before);
assert.deepEqual(await rows('select id,status,deducted_days,deducted_days_by_year from public.vacation_requests order by id'),requestsBefore);
assert.deepEqual(await rows('select * from public.rotation_versions order by id'),rotationsBefore);
console.log('Migration applied; existing balances preserved.');
await db.exec("create or replace function public.annual_current_year() returns integer language sql stable as $$ select 2026 $$;");
const profile=async(p=pe)=>(await rows('select * from public.employee_profiles where id=$1',[p]))[0];
const balance=async(y,p=pe)=>(await rows('select * from public.annual_balance_years where profile_id=$1 and balance_year=$2',[p,y]))[0];
const login=async(who)=>{await db.exec('reset role');await db.query("select set_config('app.uid',$1,false)",[who]);await db.exec('set role authenticated');};
const editProfile=async({carry=0,remaining,country='UAE',expected}={})=>{
 const p=await profile();
 return (await rows('select public.save_admin_profile_details($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) p',
 [p.id,p.employee_code,p.email,p.full_name,p.title,p.seniority_level,[edit],null,15,remaining??p.remaining_vacation_days,p.user_id,p.annual_balance_year,p.yearly_vacation_days,p.remaining_vacation_days,null,country,carry,expected??p.annual_carried_days]))[0].p;
};
await login(admin);
await editProfile({carry:5,remaining:20});
assert.equal((await balance(2026)).carried_days,5);
assert.equal((await profile()).remaining_vacation_days,20);
await assert.rejects(()=>editProfile({carry:5,remaining:2,expected:0}),/carry changed/);
const request=async(date,year,person=pe)=> (await rows("insert into public.vacation_requests(profile_id,start_date,end_date,charge_year) values($1,$2,$2,$3) returning id",[person,date,year]))[0].id;
const decide=async(id)=>rows("select public.decide_vacation_request($1,'approved')",[id]);
const jan=await request('2027-01-04',2026); await decide(jan);
assert.equal((await balance(2026)).remaining_days,19);
assert.equal(await balance(2027),undefined);
assert.deepEqual((await rows('select deducted_days_by_year from public.vacation_requests where id=$1',[jan]))[0].deducted_days_by_year,{'2026':1});
await editProfile({carry:5,remaining:0});
await decide(await request('2027-01-05',2026));
assert.equal((await profile()).remaining_vacation_days,-1);
await db.exec('reset role');
await db.exec("create or replace function public.annual_current_year() returns integer language sql stable as $$ select 2027 $$;");
await rows('select public.rollover_annual_balances()');
assert.equal((await profile()).remaining_vacation_days,14);
assert.equal((await balance(2027)).carried_days,-1);
await login(admin);
await decide(await request('2027-01-06',2026));
assert.equal((await balance(2026)).remaining_days,-2);
assert.equal((await balance(2027)).remaining_days,13);
assert.equal((await profile()).remaining_vacation_days,13);
assert.equal((await profile()).annual_carried_days,-2);
await rows('select public.refresh_annual_balances()');
assert.equal((await profile()).remaining_vacation_days,13);
await assert.rejects(()=>editProfile({carry:0}),/automatically/);
console.log('Carry, negative balance, alternate year, stale edit and repeat renewal checks passed.');
// Refund and reverse a worked Annual date using the recorded charging year, including propagated carry.
await db.exec('reset role');
await rows("select public.refund_worked_annual($1,'2027-01-04',$2)",[pe,`Vacation request ${jan}`]);
assert.equal((await balance(2026)).remaining_days,-1);assert.equal((await balance(2027)).remaining_days,14);
// Full worked-day reversal uses the original charge year even when the date and active year differ.
await login(admin);
const workedAnnual=await request('2026-11-04',2026);await decide(workedAnnual);
const charged=await balance(2026), carried=await balance(2027);
const work=(await rows("select public.confirm_low_day_work($1,'2026-11-04','morning','') result",[pe]))[0].result;
assert.equal(work.refund.balance.balance_year,2026);
assert.equal((await balance(2026)).remaining_days,charged.remaining_days+1);
await rows("select public.clear_low_day_work($1,'2026-11-04')",[pe]);
assert.equal((await balance(2026)).remaining_days,charged.remaining_days);
assert.equal((await balance(2027)).remaining_days,carried.remaining_days);
// Advance reservations survive signed carry and missing intermediate years, exactly once.
await decide(await request('2028-01-05',2028));
const beforeAdvance=(await balance(2027)).remaining_days;
await db.exec('reset role');
await db.exec("create or replace function public.annual_current_year() returns integer language sql stable as $$ select 2029 $$;");
await rows('select public.rollover_annual_balances()');
assert.equal((await balance(2028)).remaining_days,15+beforeAdvance-1);
assert.equal((await balance(2029)).remaining_days,30+beforeAdvance-1);
const once=await rows('select * from public.annual_balance_years order by profile_id,balance_year');
await rows('select public.rollover_annual_balances()');
assert.deepEqual(await rows('select * from public.annual_balance_years order by profile_id,balance_year'),once);
await login(admin);
const created=(await rows("select to_jsonb(public.create_admin_profile_details($1,'new@test','New Person','artist',$2,null,15,-3,null,'KSA',0)) p",[id(90),[edit]]))[0].p;
assert.equal(created.based_in,'KSA');assert.equal(created.remaining_vacation_days,-3);
assert.equal((await balance(2029,id(90))).remaining_days,-3);
await db.exec('reset role');
// Country eligibility is enforced at the write boundary and owed credits exclude other countries.
await rows("update public.employee_profiles set based_in='EGY' where id=$1",[hybrid]);
await login(admin);
const cells=[{profile_id:pe,day:'2027-04-04'}];
const saved=(await rows("select public.save_country_scheduler_holiday(null,'UAE National Day',$1,false,2,$2,array['UAE']) result",[JSON.stringify(cells),[pe,hybrid]]))[0].result;
const holiday=saved.holidays.find(h=>h.name==='UAE National Day');
assert.ok(holiday);assert.deepEqual(holiday.eligibleCountries,['UAE']);
const credits=saved.credits.filter(c=>c.holiday_batch_id===holiday.batchId);
assert.deepEqual(credits.map(c=>c.profile_id),[pe]);
await assert.rejects(()=>rows("select public.save_country_scheduler_holiday(null,'Invalid',$1,false,1,$2,array['UAE'])",[JSON.stringify([{profile_id:hybrid,day:'2027-04-05'}]),[hybrid]]),/not based/);
await assert.rejects(()=>rows("select public.save_country_scheduler_holiday(null,'Invalid',$1,false,1,$2,array['XYZ'])",[JSON.stringify(cells),[pe]]),/countries/);
const all=(await rows("select public.save_country_scheduler_holiday(null,'Everyone',$1,false,1,$2,array['UAE','KSA','EGY']) result",[JSON.stringify([{profile_id:hybrid,day:'2027-04-06'}]),[pe,hybrid]]))[0].result;
assert.ok(all.holidays.some(h=>h.name==='Everyone'));
// Removing country eligibility cannot orphan an already booked credit.
const holidayCredit=saved.credits.find(c=>c.holiday_batch_id===holiday.batchId);
await rows("select public.book_low_day($1,'2027-04-05')",[holidayCredit.id]);
await assert.rejects(()=>rows("select public.save_country_scheduler_holiday($1,'UAE National Day',$2,false,2,$3,array['EGY'])",[holiday.batchId,JSON.stringify([{profile_id:hybrid,day:'2027-04-04'}]),[pe,hybrid]]),/booked replacement/);
const intact=(await rows('select public.get_low_day_calendar() result'))[0].result;
assert.deepEqual(intact.holidays.find(h=>h.batchId===holiday.batchId).eligibleCountries,['UAE']);
await rows('select public.book_low_day($1,null)',[holidayCredit.id]);
await login(artist);
assert.deepEqual(await rows("update public.employee_profiles set based_in='KSA' where id=$1 returning id",[pe]),[]);
assert.equal((await profile()).based_in,'UAE');
await assert.rejects(()=>rows("select public.save_country_scheduler_holiday(null,'Unauthorized',$1,false,1,$2,array['UAE'])",[JSON.stringify(cells),[pe]]),/Only Admin/);
await assert.rejects(()=>rows('select public.rollover_profile_annual_balance($1)',[pe]),/permission denied/);
await login(lead);
await assert.rejects(()=>editProfile({carry:-2}),/Only Admin/);
await assert.rejects(()=>rows('select public.get_low_day_calendar_042()'),/permission denied/);
await db.exec('reset role');
for(const row of await rows(file('../supabase/audit/032_country_holidays_and_annual_carry_audit.sql'))) assert.equal(row.passed,true,row.check_name);
console.log('Country-scoped allocation, credits, booked-credit safety, invalid input, audit and permission checks passed.');

// Replacement calendar: backdated bookings still enforce the original credit window and scope.
const preserved=await rows('select * from public.low_day_credits order by id');
await db.exec(file('../supabase/migrations/044_low_day_calendar_backdating.sql'));
assert.deepEqual(await rows('select * from public.low_day_credits order by id'),preserved);
for(const row of await rows(file('../supabase/audit/034_low_day_calendar_backdating_audit.sql'))) assert.equal(row.passed,true,row.check_name);
await rows("insert into public.schedule_overrides(profile_id,shift_date,status_id,note) values($1,'2026-10-15','weekend','Off'),($1,'2026-11-15','weekend','Off'),($1,'2026-11-06','midday','Existing shift'),($1,'2026-11-05','ground','Field work'),($1,'2026-12-01','midday','Restore this shift')",[pe]);
await login(admin);
const book=async(credit,date)=>(await rows('select public.book_low_day($1,$2) result',[credit,date]))[0].result;
const expired=(await rows("select public.confirm_low_day_work($1,'2026-10-15','morning','') result",[pe]))[0].result.credit;
const recent=(await rows("select public.confirm_low_day_work($1,'2026-11-15','morning','') result",[pe]))[0].result.credit;
await rows("select public.save_public_holiday(null,'2026-11-07','Holiday conflict',array[]::uuid[],true)");
await assert.rejects(()=>book(expired.id,'2026-10-15'),/after the worked date/);
await assert.rejects(()=>book(expired.id,'2026-11-15'),/by/);
await assert.rejects(()=>book(expired.id,'2026-11-03'),/scheduled working day/);
await assert.rejects(()=>book(expired.id,'2026-11-04'),/scheduled working day/);
await assert.rejects(()=>book(expired.id,'2026-11-05'),/scheduled working day/);
await assert.rejects(()=>book(expired.id,'2026-11-07'),/outside public holidays/);
await login(artist);
await assert.rejects(()=>book(expired.id,'2026-11-06'),/only book replacement/);
await login(lead);
const annualBefore=await balance(2029);
assert.equal((await book(expired.id,'2026-11-06')).credit.replacement_date,'2026-11-06');
await assert.rejects(()=>book(expired.id,null),/already been taken/);
await book(recent.id,'2026-12-01');
await assert.rejects(()=>book(recent.id,'2026-11-15'),/after the worked date/);
assert.equal((await rows("select status_id from public.schedule_overrides where profile_id=$1 and shift_date='2026-12-01'",[pe]))[0].status_id,'low_day');
const moved=await book(recent.id,'2026-11-16');
assert.equal(moved.credit.replacement_date,'2026-11-16');
assert.equal(moved.restoredOverride.status_id,'midday');
assert.equal(moved.restoredOverride.note,'Restore this shift');
assert.deepEqual(await balance(2029),annualBefore);
await db.exec('reset role');
await db.exec('set role anon');
await assert.rejects(()=>book(recent.id,'2026-11-17'),/permission denied/);
console.log('Backdated replacement booking, overdue credit history, window bounds, conflicts, restoration, Annual isolation, role guards and all five audit checks passed.');
await db.close();
