begin;

select plan(39);

-- Phase 6 adds no tables. It aggregates Phase 1-5 records, so the security question is
-- whether those sources stay correctly scoped and whether aggregates reconcile.
select ok((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass), 'tasks retains RLS for reporting');
select ok((select relrowsecurity from pg_class where oid = 'public.housekeeping_jobs'::regclass), 'housekeeping jobs retains RLS for reporting');
select ok((select relrowsecurity from pg_class where oid = 'public.maintenance_issues'::regclass), 'maintenance issues retains RLS for reporting');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance_sessions'::regclass), 'attendance sessions retains RLS for reporting');
select ok((select relrowsecurity from pg_class where oid = 'public.timesheets'::regclass), 'timesheets retains RLS for reporting');
select ok((select relrowsecurity from pg_class where oid = 'public.apartments'::regclass), 'apartments retains RLS for reporting');
select is(
  (select count(*)::bigint from information_schema.role_table_grants
   where grantee = 'anon'
     and table_name in ('tasks', 'housekeeping_jobs', 'maintenance_issues', 'attendance_sessions', 'timesheets', 'apartments')),
  0::bigint,
  'anonymous holds no privilege on any reporting source table');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase6-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase6-cleaner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase6-worker@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'phase6-owner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'phase6-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = 'c0000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = 'c0000000-0000-4000-8000-000000000002';
update public.profiles set role = 'maintenance', is_active = true where id = 'c0000000-0000-4000-8000-000000000003';
update public.profiles set role = 'owner_admin', is_active = true where id = 'c0000000-0000-4000-8000-000000000004';
update public.profiles set role = 'manager', is_active = false where id = 'c0000000-0000-4000-8000-000000000005';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'Phase6', 'Cleaner', 'housekeeping', 'Housekeeper', true),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003', 'Phase6', 'Worker', 'maintenance', 'Technician', true);

create temp table phase6_ids (name text primary key, value uuid);
grant select, insert on phase6_ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);

-- Fixtures created through the owning phase workflows, never by direct insert.
select lives_ok($$
  insert into phase6_ids values ('cleaning', public.create_housekeeping_job(
    '10000000-0000-4000-8000-000000000001', 'checkout',
    (select id from public.housekeeping_checklist_templates where cleaning_type = 'checkout' and is_active limit 1),
    'c1000000-0000-4000-8000-000000000001', 'normal', null, 'Phase 6 reconciliation cleaning.', false))
$$, 'management can create the housekeeping fixture');

select lives_ok($$
  insert into phase6_ids values ('critical', public.create_maintenance_issue(
    'Phase 6 critical leak', 'Water escaping in the riser cupboard.',
    '10000000-0000-4000-8000-000000000002', '', 'plumbing', 'critical', 'out_of_service', 'urgent',
    'c1000000-0000-4000-8000-000000000002', null, null))
$$, 'management can create the blocking critical maintenance fixture');

select lives_ok($$
  insert into phase6_ids values ('minor', public.create_maintenance_issue(
    'Phase 6 minor squeak', 'A cupboard door squeaks.', null, 'Back office',
    'general', 'minor', 'none', 'normal', null, null, null))
$$, 'management can create an unassigned minor maintenance fixture');

select lives_ok($$
  insert into phase6_ids values ('generic', public.create_task_with_checklist(
    'Phase 6 generic task', 'Reconciliation task.', null, 'Operations', 'urgent', null, null, array[]::text[]))
$$, 'management can create the generic task fixture');

-- Reconciliation: dashboard counts must equal the underlying operational queues.
select results_eq(
  $$select count(*)::bigint from public.maintenance_issues issue
    join public.tasks task on task.id = issue.task_id
    where issue.severity = 'critical' and task.status not in ('completed', 'cancelled')$$,
  array[1::bigint],
  'open critical maintenance aggregate matches the maintenance queue');
select results_eq(
  $$select count(*)::bigint from public.maintenance_issues issue
    join public.tasks task on task.id = issue.task_id
    where issue.operational_impact = 'out_of_service' and task.status not in ('completed', 'cancelled')$$,
  array[1::bigint],
  'blocking maintenance aggregate matches the maintenance queue');
select results_eq(
  $$select count(*)::bigint from public.maintenance_issues issue
    join public.tasks task on task.id = issue.task_id
    where task.assigned_employee_id is null and task.status not in ('completed', 'cancelled')$$,
  array[1::bigint],
  'unassigned maintenance aggregate matches the maintenance queue');
select results_eq(
  $$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000002'$$,
  array['maintenance'],
  'a blocking issue is reconcilable with the apartment maintenance count');

-- A maintenance or housekeeping task must never also be counted as a generic task.
select results_eq(
  $$select count(*)::bigint from public.tasks task
    where task.is_archived = false
      and not exists (select 1 from public.housekeeping_jobs job where job.task_id = task.id)
      and not exists (select 1 from public.maintenance_issues issue where issue.task_id = task.id)$$,
  array[1::bigint],
  'exactly one task is generic, so workflow tasks are never double counted');
select results_eq(
  $$select count(*)::bigint from public.tasks task
    join public.housekeeping_jobs job on job.task_id = task.id
    join public.maintenance_issues issue on issue.task_id = task.id$$,
  array[0::bigint],
  'no task belongs to both housekeeping and maintenance');

-- Reporting relies on immutable lifecycle timestamps rather than recomputation.
select lives_ok($$select public.transition_housekeeping_job((select value from phase6_ids where name = 'cleaning'), 'in_progress', null)$$, 'the cleaning fixture can start');
select ok((select started_at is not null from public.tasks where id = (select value from phase6_ids where name = 'cleaning')), 'starting work records a start timestamp for reporting');
select lives_ok($$update public.task_checklist_items set is_completed = true where task_id = (select value from phase6_ids where name = 'cleaning') and is_required$$, 'required checklist items can be completed');
select lives_ok($$select public.transition_housekeeping_job((select value from phase6_ids where name = 'cleaning'), 'review', null)$$, 'the cleaning fixture can be submitted');
select ok((select submitted_at is not null from public.tasks where id = (select value from phase6_ids where name = 'cleaning')), 'submission records a timestamp so inspection duration is derivable');
select results_eq(
  $$select count(*)::bigint from public.housekeeping_jobs job
    join public.tasks task on task.id = job.task_id where task.status = 'review'$$,
  array[1::bigint],
  'awaiting-inspection aggregate matches the housekeeping queue');
select lives_ok($$select public.transition_housekeeping_job((select value from phase6_ids where name = 'cleaning'), 'completed', null)$$, 'the cleaning fixture can be approved');
select ok((select completed_at is not null from public.tasks where id = (select value from phase6_ids where name = 'cleaning')), 'completion records a timestamp so completed-in-period is derivable');
select ok((select completed_at >= started_at from public.tasks where id = (select value from phase6_ids where name = 'cleaning')), 'lifecycle timestamps are ordered, so durations are never negative');

-- Restricted roles must not gain a management-wide view through aggregation.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000002', true);
select results_eq(
  $$select count(*)::bigint from public.tasks where is_archived = false$$,
  array[1::bigint],
  'housekeeping aggregates only its own assigned work, not the whole estate');
select results_eq(
  $$select count(*)::bigint from public.maintenance_issues$$,
  array[0::bigint],
  'housekeeping cannot aggregate maintenance issues it did not report');
select results_eq(
  $$select count(*)::bigint from public.attendance_sessions where employee_id <> public.current_employee_id()$$,
  array[0::bigint],
  'housekeeping cannot aggregate coworker attendance');
select results_eq(
  $$select count(*)::bigint from public.timesheets where employee_id <> public.current_employee_id()$$,
  array[0::bigint],
  'housekeeping cannot aggregate coworker timesheets');

select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000003', true);
select results_eq(
  $$select count(*)::bigint from public.housekeeping_jobs$$,
  array[0::bigint],
  'maintenance cannot aggregate housekeeping jobs');
select results_eq(
  $$select count(*)::bigint from public.attendance_sessions where employee_id <> public.current_employee_id()$$,
  array[0::bigint],
  'maintenance cannot aggregate coworker attendance');

-- Management and ownership retain the full reporting view.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000004', true);
select results_eq($$select count(*)::bigint from public.tasks where is_archived = false$$, array[4::bigint], 'owner/admin aggregates every operational task');
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);
select results_eq($$select count(*)::bigint from public.tasks where is_archived = false$$, array[4::bigint], 'manager aggregates every operational task');

-- Inactive management is denied the reporting sources entirely.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000005', true);
select results_eq($$select count(*)::bigint from public.tasks$$, array[0::bigint], 'an inactive manager aggregates no tasks');
select results_eq($$select count(*)::bigint from public.attendance_sessions$$, array[0::bigint], 'an inactive manager aggregates no attendance');
select results_eq($$select count(*)::bigint from public.apartments$$, array[0::bigint], 'an inactive manager aggregates no apartments');

-- Reporting must not be able to rewrite the history it reads.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);
select throws_ok($$update public.task_activity set details = '{}'::jsonb where task_id = (select value from phase6_ids where name = 'cleaning')$$, '42501', NULL, 'task activity remains immutable under reporting roles');
select throws_ok($$delete from public.attendance_events where true$$, '42501', NULL, 'attendance history remains immutable under reporting roles');

select * from finish();
rollback;
