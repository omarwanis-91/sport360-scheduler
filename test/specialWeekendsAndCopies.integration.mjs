import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import { dirname,join,delimiter } from 'node:path';
import { pathToFileURL } from 'node:url';
process.on('uncaughtException',error=>{console.error(error.stack,error.where||'');process.exit(1);});
const runtime=process.env.PATH.split(delimiter).map(bin=>join(dirname(bin),'@electric-sql/pglite')).find(root=>existsSync(join(root,'package.json')));
if(!runtime)throw new Error('Run npm run test:rotation-ranges-db.');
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
const read=async()=>(await rows('select public.get_special_leave() r'))[0].r;
const submit=async(start,end=start)=>(await rows('select public.submit_special_leave_request($1,$2,$3,$4,$5) r',[pe,'marriage',start,end,'Agreed leave']))[0].r;
const decide=async(request,decision='approved')=>(await rows('select public.decide_special_leave_request($1,$2) r',[request,decision]))[0].r;
const annual=async()=>({profiles:await rows('select id,yearly_vacation_days,remaining_vacation_days,annual_carried_days from public.employee_profiles order by id'),ledger:await rows('select * from public.annual_balance_years order by profile_id,balance_year'),requests:await rows('select * from public.vacation_requests order by id'),sick:await rows("select * from public.schedule_overrides where status_id='sick' order by id")});
await rows("insert into public.rotation_versions(profile_id,effective_start,pattern) values($1,'2027-02-01',array['morning','night','weekend','weekend','morning','night','weekend'])",[pe]);
await rows("insert into public.schedule_overrides(profile_id,shift_date,status_id,note) values($1,'2027-03-01','weekend','Manual weekend'),($1,'2027-03-03','morning','Manual work')",[pe]);
await login(admin);const legacy=await submit('2027-03-01','2027-03-07');await decide(legacy.requestId);
assert.equal((await read()).requests.find(r=>r.id===legacy.requestId).chargedDays,7);
await db.exec('reset role');const beforeAnnual=await annual();
await db.exec(file('../supabase/migrations/050_special_leave_weekends_and_range_copies.sql'));
assert.deepEqual(await annual(),beforeAnnual);await login(admin);
let data=await read();let prior=data.requests.find(r=>r.id===legacy.requestId);
assert.equal(data.skipWeekends,true);assert.equal(data.types.find(t=>t.id==='marriage').color,'#7edc98');assert.equal(prior.chargedDays,4);
assert.deepEqual(prior.chargedDates,['2027-03-02','2027-03-03','2027-03-05','2027-03-06']);
assert.equal((await rows("select status_id from public.schedule_overrides where profile_id=$1 and shift_date='2027-03-01'",[pe]))[0].status_id,'weekend');
assert.equal((await rows("select * from public.schedule_overrides where profile_id=$1 and shift_date in('2027-03-04','2027-03-07')",[pe])).length,0);
await decide(legacy.requestId,'cancelled');assert.equal((await rows("select status_id from public.schedule_overrides where profile_id=$1 and shift_date='2027-03-03'",[pe]))[0].status_id,'morning');
const fresh=await submit('2027-03-08','2027-03-14');assert.equal(fresh.specialLeave.requests.find(r=>r.id===fresh.requestId).requestedDays,4);await decide(fresh.requestId);
assert.deepEqual((await read()).requests.find(r=>r.id===fresh.requestId).chargedDates,['2027-03-08','2027-03-09','2027-03-12','2027-03-13']);
await assert.rejects(()=>submit('2027-03-17','2027-03-18'),/no eligible days/);
await decide(fresh.requestId,'cancelled');await db.exec('reset role');assert.deepEqual(await annual(),beforeAnnual);
// Automatic multi-team copies store one range, preserving distinct masks and one removal operation.
await login(admin);
const ranges=async()=>(await rows('select public.get_rotation_ranges() r'))[0].r;
const scopeSave=async(changes,scope=unit)=>(await rows('select public.save_scoped_rotation_drafts($1,$2) r',[scope,JSON.stringify(changes)]))[0].r;
const copy=async(extra={})=>({profileId:phm,leadDepartmentId:edit,effectiveStart:'2026-12-01',applyPrimary:false,action:'save',pattern:Array(7).fill('morning'),leadDays:Array(7).fill(false),expectedRanges:(await ranges()).ranges.filter(r=>r.profileId===phm),alsoRange:{start:'2026-10-01',end:'2026-10-31'},alsoLeadDaysByDepartment:{[edit]:[true,false,false,false,false,false,false],[motion]:[false,true,false,false,false,false,false]},...extra});
const saved=await scopeSave([await copy()]);assert.equal(saved.rangeState.copyLeadTeams,true);let r=saved.rangeState.ranges.find(r=>r.profileId===phm);
assert.deepEqual(r.leadDaysByDepartment[edit],[true,false,false,false,false,false,false]);assert.deepEqual(r.leadDaysByDepartment[motion],[false,true,false,false,false,false,false]);
await db.exec('reset role');assert.equal((await rows('select * from public.rotation_ranges where profile_id=$1',[phm])).length,1);assert.equal((await rows('select * from public.rotation_range_lead_teams where range_id=$1',[r.id])).length,1);
await login(manager);const limited=(await ranges()).ranges.find(row=>row.id===r.id);assert.deepEqual(Object.keys(limited.leadDaysByDepartment),[edit]);assert.ok(!JSON.stringify(limited).includes(motion));
await assert.rejects(()=>scopeSave([],unit),/Department access/);await assert.rejects(()=>rows('select * from public.rotation_range_lead_teams'),/permission denied/);
await assert.rejects(async()=>scopeSave([await copy({alsoRange:{start:'2027-07-01',end:'2027-07-31'},alsoLeadDaysByDepartment:{[edit]:Array(7).fill(false),[motion]:Array(7).fill(false)}})],edit),/outside your scope/);
await login(admin);const beforeFailed=await ranges();await assert.rejects(async()=>scopeSave([await copy({alsoLeadDaysByDepartment:{[edit]:Array(7).fill(false),[outside]:Array(7).fill(false)}})]),/outside your scope/);assert.deepEqual(await ranges(),beforeFailed);
const edited=await scopeSave([{profileId:phm,leadDepartmentId:edit,action:'save',sourceRangeId:r.id,effectiveStart:r.effectiveStart,effectiveEnd:r.effectiveEnd,pattern:Array(7).fill('night'),leadDays:[false,false,true,false,false,false,false],expectedRanges:(await ranges()).ranges.filter(row=>row.profileId===phm)}]);
r=edited.rangeState.ranges.find(row=>row.id===r.id);assert.deepEqual(r.leadDaysByDepartment[motion],[false,true,false,false,false,false,false]);assert.deepEqual(r.leadDaysByDepartment[edit],[false,false,true,false,false,false,false]);
await rows('select public.remove_rotation_range($1,$2)',[r.id,r.revision]);assert.ok(!(await ranges()).ranges.some(row=>row.id===r.id));await db.exec('reset role');assert.equal((await rows('select * from public.rotation_range_lead_teams where range_id=$1',[r.id])).length,0);
await login(admin);
const beforeVersions=await rows('select * from public.rotation_versions order by id');
const mixed=await copy({applyPrimary:true,effectiveStart:'2027-04-01',effectiveEnd:'2027-04-30',leadDays:Array(7).fill(false),alsoRange:{start:'2027-05-01',end:'2027-05-31'}});
await scopeSave([mixed]);assert.equal((await ranges()).ranges.filter(row=>row.profileId===phm).length,2);assert.deepEqual(await rows('select * from public.rotation_versions order by id'),beforeVersions);
const initialRanges=await ranges();await assert.rejects(()=>scopeSave([mixed]),/ranges changed/);assert.deepEqual(await ranges(),initialRanges);
await rows('select public.reset_person_rotation($1)',[phm]);assert.ok(!(await ranges()).ranges.some(row=>row.profileId===phm));
await db.exec('reset role');assert.equal((await rows('select * from public.rotation_range_lead_teams')).length,0);assert.deepEqual(await annual(),beforeAnnual);
const checks=await rows(file('../supabase/audit/040_special_weekends_and_range_copies_audit.sql'));assert.equal(checks.length,5);assert.ok(checks.every(r=>r.passed),JSON.stringify(checks));
await db.exec('set role anon');await assert.rejects(()=>scopeSave([]),/permission denied/);
console.log('Special Leave weekends, approved-history restoration, green Marriage, balance isolation, automatic distinct-team copies, scope, atomic saves and removal passed.');
await db.close();
