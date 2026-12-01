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
const login=async(who)=>{await db.exec('reset role');await rows("select set_config('app.uid',$1,false)",[who]);await db.exec('set role authenticated');};
const ranges=async()=>(await rows('select public.get_rotation_ranges() r'))[0].r.ranges;
const save=async(changes,team=edit)=>(await rows('select public.save_bounded_rotation_drafts($1,$2) r',[team,JSON.stringify(changes)]))[0].r;
const draft=(profileId,start,end,extra={})=>({profileId,effectiveStart:start,effectiveEnd:end,pattern:Array(7).fill('night'),leadDays:Array(7).fill(false),expectedRanges:[],...extra});
const status=async(date)=>(await rows('select public.rotation_status_on($1,$2) status',[pe,date]))[0].status;
await rows("insert into public.rotation_versions(profile_id,effective_start,pattern) values($1,'2026-12-01',array_fill('night'::text,array[7]))",[pe]);
const baseline=(await rows('select * from public.rotation_versions order by id'));
const exceptions=await rows('select * from public.schedule_overrides order by id');
const annual=await rows('select * from public.annual_balance_years order by profile_id,balance_year');
await login(admin);
// Copy October without touching any ongoing records, including the December version.
let result=await save([draft(pe,'2026-11-01',null,{applyPrimary:false,alsoRange:{start:'2026-10-01',end:'2026-10-31'},leadDays:[true,false,false,false,false,false,false]})]);
assert.equal(result.rotations.length,0);assert.equal(result.rangeState.ranges.length,1);
await db.exec('reset role');assert.deepEqual(await rows('select * from public.rotation_versions order by id'),baseline);assert.equal(await status('2026-09-30'),null);assert.equal(await status('2026-10-01'),'night');assert.equal(await status('2026-10-31'),'night');assert.equal(await status('2026-11-01'),'morning');assert.equal(await status('2026-12-01'),'night');
await login(admin);
let existing=await ranges();
await assert.rejects(()=>save([draft(pe,'2026-10-05','2026-10-10')]),/ranges changed/);
// A second bounded change wins inside its dates, then reveals October's prior range again.
await save([draft(pe,'2026-10-05','2026-10-10',{pattern:Array(7).fill('midday'),expectedRanges:existing})]);
await db.exec('reset role');assert.equal(await status('2026-10-04'),'night');assert.equal(await status('2026-10-05'),'midday');assert.equal(await status('2026-10-11'),'night');
await login(admin);existing=await ranges();const inner=existing.at(-1);
result=await save([draft(pe,'2026-10-06','2026-10-08',{sourceRangeId:inner.id,pattern:Array(7).fill('morning'),expectedRanges:existing})]);
await db.exec('reset role');assert.equal(await status('2026-10-05'),'night');assert.equal(await status('2026-10-06'),'morning');assert.equal(await status('2026-10-09'),'night');
await login(admin);
const revised=(await ranges()).find(r=>r.id===inner.id);
await assert.rejects(()=>rows('select public.remove_rotation_range($1,$2)',[inner.id,inner.revision]),/changed/);
await rows('select public.remove_rotation_range($1,$2)',[revised.id,revised.revision]);
existing=await ranges();const nonworking=await save([draft(pe,'2026-10-14','2026-10-16',{pattern:Array(7).fill('weekend'),expectedRanges:existing})]);
await db.exec('reset role');assert.equal((await rows("select * from public.annual_eligible_dates($1,'2026-10-14','2026-10-16')",[pe])).length,0);
await login(admin);const offRange=(await ranges()).at(-1);await rows('select public.remove_rotation_range($1,$2)',[offRange.id,offRange.revision]);
await db.exec('reset role');assert.equal((await rows("select * from public.annual_eligible_dates($1,'2026-10-14','2026-10-16')",[pe])).length,3);await login(admin);
// Base saves and additional ranges commit together and roll back together on errors.
existing=await ranges();
const beforeFailure=await rows('select * from public.rotation_versions order by id');
await assert.rejects(()=>save([draft(pe,'2027-01-01',null,{alsoRange:{start:'2026-10-20',end:'2026-10-01'},expectedRanges:existing})]),/valid rotation range/);
assert.deepEqual(await rows('select * from public.rotation_versions order by id'),beforeFailure);
await save([draft(pe,'2027-01-01',null,{alsoRange:{start:'2026-09-01',end:'2026-09-30'},expectedRanges:existing})]);
await db.exec('reset role');assert.equal(await status('2026-09-01'),'night');assert.equal(await status('2027-01-01'),'night');assert.deepEqual(await rows('select * from public.schedule_overrides order by id'),exceptions);assert.deepEqual(await rows('select * from public.annual_balance_years order by profile_id,balance_year'),annual);
await login(admin);await save([draft(hybrid,'2027-03-01','2027-03-31')],motion);
await login(lead);const hidden=(await ranges()).find(r=>r.profileId===hybrid);assert.equal(hidden.departmentId,null);assert.equal(hidden.leadDays,null);
await assert.rejects(()=>rows('select public.remove_rotation_range($1,$2)',[hidden.id,hidden.revision]),/access denied/);
await login(artist);assert.ok((await ranges()).every(r=>[pe,hybrid].includes(r.profileId)));await assert.rejects(()=>save([draft(pe,'2027-02-01','2027-02-28')]),/Not allowed/);await assert.rejects(()=>rows('select * from public.rotation_ranges'),/permission denied/);
await login(lead);await assert.rejects(async()=>save([draft(pe,'2026-10-01','2026-10-31',{expectedRanges:(await ranges()).filter(r=>r.profileId===pe)})]),/past/);
await assert.rejects(()=>save([draft(outsider,'2027-01-01','2027-01-31')]),/outside/);
await login(admin);const snapshot=(await rows("select public.get_schedule_analytics(2026,null,false) r"))[0].r;
assert.ok(snapshot.rotationRanges.length);assert.ok(snapshot.rotationRanges.some(r=>r.effectiveStart==='2026-10-01'));
// Conflicting staged range Leads are rejected atomically.
await assert.rejects(async()=>save([draft(pe,'2027-02-01','2027-02-28',{leadDays:Array(7).fill(true),expectedRanges:(await ranges()).filter(r=>r.profileId===pe)}),draft(pm,'2027-02-01','2027-02-28',{leadDays:Array(7).fill(true)})]),/Only one person/);
await rows('select public.reset_person_rotation($1)',[pe]);assert.equal((await ranges()).filter(r=>r.profileId===pe).length,0);
await login(id(999));await assert.rejects(ranges,/Profile access/);await login(admin);await db.exec('reset role');
const auditRows=await rows(file('../supabase/audit/038_bounded_rotation_ranges_audit.sql'));assert.equal(auditRows.length,5);assert.ok(auditRows.every(r=>r.passed),JSON.stringify(auditRows));
await db.exec('set role anon');await assert.rejects(ranges,/permission denied/);
console.log('Bounded rotation backfill, inclusive ends, overlap priority, updates, removal, stale guards, mixed atomic saves, Analytics, role scope and outside-range preservation passed.');await db.exec('reset role');
await rows("insert into public.rotation_ranges(profile_id,department_id,effective_start,effective_end,pattern,lead_days) values($1,$2,'2026-10-01','2026-10-31',array_fill('morning'::text,array[7]),array[true,true,true,true,true,false,false]),($3,$2,'2026-10-01','2026-10-31',array_fill('morning'::text,array[7]),array[false,false,false,false,false,true,true])",[pm,unit,phm]);
await rows("insert into public.department_lead_rotation_versions(department_id,effective_start,pattern) values($1,'2026-09-01',$2)",[unit,JSON.stringify(Array(7).fill(pm))]);
const historyTables=['rotation_versions','rotation_ranges','department_lead_rotation_versions','schedule_overrides','annual_balance_years'];
const history=await Promise.all(historyTables.map(t=>rows(`select * from public.${t} order by 1`)));
await db.exec(file('../supabase/migrations/049_rotation_team_scopes.sql'));
for(let i=0;i<historyTables.length;i++)assert.deepEqual(await rows(`select * from public.${historyTables[i]} order by 1`),history[i],'Migration must not rewrite saved history');
await login(admin);
const tools=(await rows('select public.get_rotation_ranges() r'))[0].r;assert.equal(tools.teamScopes,true);
assert.deepEqual(tools.ranges.find(r=>r.profileId===pm).leadDepartmentIds,[edit]);assert.deepEqual(tools.ranges.find(r=>r.profileId===phm).leadDepartmentIds,[edit,motion]);
assert.ok(tools.inheritedLeads.find(r=>r.departmentId===edit).pattern.includes(pm));assert.ok(!tools.inheritedLeads.find(r=>r.departmentId===motion).pattern.includes(pm));
const scoped=async(changes,team=unit)=>(await rows('select public.save_scoped_rotation_drafts($1,$2) r',[team,JSON.stringify(changes)]))[0].r;
const current=async(profile)=>(await ranges()).filter(r=>r.profileId===profile);
const snapshotBefore=await ranges(),bad=await current(phm);
await assert.rejects(()=>scoped([draft(pm,'2027-07-01','2027-07-31',{leadDepartmentId:edit,expectedRanges:snapshotBefore.filter(r=>r.profileId===pm),leadDays:Array(7).fill(true)}),draft(phm,'2027-07-01','2027-07-31',{leadDepartmentId:motion,sourceRangeId:snapshotBefore.find(r=>r.profileId===pm).id,expectedRanges:bad})]),/access denied/);
assert.deepEqual(await ranges(),snapshotBefore,'All teams roll back when one target fails');
const savedScoped=await scoped([draft(pm,'2027-07-01','2027-07-31',{leadDepartmentId:edit,expectedRanges:await current(pm),leadDays:Array(7).fill(true)}),draft(phm,'2027-07-01','2027-07-31',{leadDepartmentId:motion,expectedRanges:await current(phm),leadDays:Array(7).fill(true)})]);
assert.deepEqual(savedScoped.lead_department_ids.sort(),[edit,motion]);assert.equal(savedScoped.rangeState.ranges.filter(r=>r.effectiveStart==='2027-07-01').length,2);
assert.deepEqual(savedScoped.rangeState.ranges.filter(r=>r.effectiveStart==='2027-07-01').map(r=>r.departmentId).sort(),[edit,motion]);
await assert.rejects(async()=>scoped([draft(phm,'2027-08-01','2027-08-31',{expectedRanges:await current(phm)})]),/Choose an assigned/);
await assert.rejects(()=>scoped([draft(pm,'2027-08-01','2027-08-31',{leadDepartmentId:motion})]),/Choose an assigned/);
await login(manager);const limited=(await rows('select public.get_rotation_ranges() r'))[0].r;
assert.equal(limited.ranges.find(r=>r.profileId===pm&&r.effectiveStart==='2026-10-01').departmentId,null);
assert.deepEqual(limited.ranges.find(r=>r.profileId===phm&&r.effectiveStart==='2026-10-01').leadDepartmentIds,[edit]);
assert.ok(limited.inheritedLeads.every(r=>r.departmentId===edit));assert.ok(!JSON.stringify(limited).includes(motion));
await assert.rejects(()=>scoped([draft(pm,'2027-08-01','2027-08-31',{leadDepartmentId:edit})]),/Department access/);
await assert.rejects(()=>scoped([draft(phm,'2027-08-01','2027-08-31',{leadDepartmentId:motion})],edit),/Choose an assigned/);
await scoped([draft(pm,'2027-08-01','2027-08-31',{leadDepartmentId:edit,expectedRanges:await current(pm)})],edit);
const scopedAnalytics=(await rows('select public.get_schedule_analytics(2026,$1,false) r',[edit]))[0].r;assert.ok(scopedAnalytics.inheritedLeadRotations.every(r=>r.departmentId===edit));
await login(artist);await assert.rejects(()=>scoped([draft(pe,'2027-08-01','2027-08-31',{leadDepartmentId:edit})],edit),/Department access/);
await assert.rejects(()=>rows('select public.inherited_rotation_leads()'),/permission denied/);
await login(id(999));await assert.rejects(ranges,/Profile access/);await login(admin);await db.exec('reset role');
const scopeAudit=await rows(file('../supabase/audit/039_rotation_team_scopes_audit.sql'));assert.equal(scopeAudit.length,5);assert.ok(scopeAudit.every(r=>r.passed),JSON.stringify(scopeAudit));
assert.deepEqual(await rows('select * from public.schedule_overrides order by 1'),history[3]);assert.deepEqual(await rows('select * from public.annual_balance_years order by 1'),history[4]);
console.log('Combined-team saves, inherited Lead history, hidden-scope redaction, atomic rollback and untouched exceptions/balances passed.');
await db.close();
