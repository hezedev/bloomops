begin;

select plan(35);

select ok((select relrowsecurity from pg_class where oid = 'public.maintenance_issues'::regclass), 'maintenance issues has RLS enabled');
select has_column('public', 'task_attachments', 'maintenance_context', 'task attachments carry maintenance photo context');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '80000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase4-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '80000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase4-worker@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '80000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase4-housekeeper@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '80000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'phase4-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = '80000000-0000-4000-8000-000000000001';
update public.profiles set role = 'maintenance', is_active = true where id = '80000000-0000-4000-8000-000000000002';
update public.profiles set role = 'housekeeping', is_active = true where id = '80000000-0000-4000-8000-000000000003';
update public.profiles set role = 'maintenance', is_active = false where id = '80000000-0000-4000-8000-000000000004';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000002', 'Phase', 'Worker', 'maintenance', 'Technician', true),
  ('81000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000003', 'Phase', 'Cleaner', 'housekeeping', 'Housekeeper', true);

create temp table phase4_ids (name text primary key, task_id uuid not null);
grant select, insert on phase4_ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000002', true);

select lives_ok($$
  insert into phase4_ids values ('worker-report', public.create_maintenance_issue(
    'Workshop faucet drip', 'A slow drip was observed after closing the tap.', null, 'Maintenance workshop',
    'plumbing', 'minor', 'none', 'normal', null, null, null
  ))
$$, 'maintenance staff can report an issue');
select results_eq($$select count(*)::bigint from public.tasks where id = (select task_id from phase4_ids where name = 'worker-report') and assigned_employee_id is null$$, array[1::bigint], 'employee reports are safely unassigned');
select results_eq($$select operational_impact::text from public.maintenance_issues where task_id = (select task_id from phase4_ids where name = 'worker-report')$$, array['none'], 'employee reports cannot silently declare impact');
select results_eq($$select count(*)::bigint from public.maintenance_issues where task_id = (select task_id from phase4_ids where name = 'worker-report')$$, array[1::bigint], 'reporter can read the resulting issue');
select results_eq($$with changed as (update public.maintenance_issues set severity = 'critical' where task_id = (select task_id from phase4_ids where name = 'worker-report') returning 1) select count(*)::bigint from changed$$, array[0::bigint], 'direct severity manipulation is blocked');
select results_eq($$with changed as (update public.tasks set status = 'in_progress' where id = (select task_id from phase4_ids where name = 'worker-report') returning 1) select count(*)::bigint from changed$$, array[0::bigint], 'direct task status manipulation is blocked');
select throws_ok($$select public.transition_task((select task_id from phase4_ids where name = 'worker-report'), 'in_progress', null)$$, '42501', 'Use the maintenance workflow for this task', 'generic task workflow cannot bypass maintenance');
select throws_ok($$select public.create_maintenance_issue('Unauthorized outage', 'Attempted impact escalation.', '10000000-0000-4000-8000-000000000001', '', 'general', 'major', 'out_of_service', 'high', null, null, null)$$, '42501', 'Only management can assign or set operational impact', 'maintenance reporter cannot mark an apartment out of service');

select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000003', true);
select lives_ok($$
  insert into phase4_ids values ('housekeeping-report', public.create_maintenance_issue(
    'Loose bathroom rail', 'Rail moved during cleaning.', '10000000-0000-4000-8000-000000000002', 'Bathroom',
    'bathroom', 'moderate', 'none', 'high', null, null, null
  ))
$$, 'housekeeping can report an apartment problem');
select results_eq($$select count(*)::bigint from public.maintenance_issues where task_id = (select task_id from phase4_ids where name = 'housekeeping-report')$$, array[1::bigint], 'housekeeping can read its immediate report');
select results_eq($$with changed as (update public.maintenance_issues set operational_impact = 'out_of_service' where task_id = (select task_id from phase4_ids where name = 'housekeeping-report') returning 1) select count(*)::bigint from changed$$, array[0::bigint], 'housekeeping cannot directly manipulate operational impact');
select throws_ok($$insert into public.task_attachments (task_id, uploader_user_id, storage_path, file_name, mime_type, size_bytes, maintenance_context) values ((select task_id from phase4_ids where name = 'housekeeping-report'), '80000000-0000-4000-8000-000000000003', (select task_id::text from phase4_ids where name = 'housekeeping-report') || '/80000000-0000-4000-8000-000000000003/fake-repair.jpg', 'fake-repair.jpg', 'image/jpeg', 200, 'repaired_condition')$$, '42501', 'Reporters cannot add repair-verification evidence', 'housekeeping reporter cannot forge repaired-condition evidence');
select throws_ok($$select public.create_maintenance_issue('Assigned bypass', 'Attempt to self-direct work.', null, 'Store room', 'general', 'moderate', 'none', 'normal', '81000000-0000-4000-8000-000000000001', null, null)$$, '42501', 'Only management can assign or set operational impact', 'housekeeping cannot assign maintenance work');

select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000001', true);
select lives_ok($$
  insert into phase4_ids values ('blocker-one', public.create_maintenance_issue(
    'Primary water leak', 'Supply line is leaking.', '10000000-0000-4000-8000-000000000001', 'Bathroom',
    'plumbing', 'major', 'out_of_service', 'urgent', '81000000-0000-4000-8000-000000000001', now() + interval '1 hour', null
  ))
$$, 'manager can create assigned blocking maintenance');
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000001'$$, array['maintenance'], 'blocking issue places apartment in maintenance');
select lives_ok($$
  insert into phase4_ids values ('blocker-two', public.create_maintenance_issue(
    'Unsafe outlet', 'Outlet face is cracked.', '10000000-0000-4000-8000-000000000001', 'Kitchen',
    'electrical', 'major', 'out_of_service', 'high', '81000000-0000-4000-8000-000000000001', now() + interval '2 hours', null
  ))
$$, 'multiple blocking issues can coexist');
select throws_ok($$update public.apartments set status = 'ready' where id = '10000000-0000-4000-8000-000000000001'$$, '42501', 'Apartment status is controlled by active blocking maintenance', 'manual readiness bypass is blocked');
select throws_ok($$select public.update_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'plumbing', 'major', 'out_of_service', 'urgent', '81000000-0000-4000-8000-000000000002', null)$$, '23514', 'Choose an active maintenance employee', 'housekeeping cannot be assigned maintenance work');
select throws_ok($$select public.create_maintenance_issue('Critical low', 'Critical priority bypass.', null, 'Plant room', 'safety', 'critical', 'none', 'normal', null, null, null)$$, '23514', 'Critical maintenance issues require high or urgent task priority', 'critical severity cannot carry ordinary priority');

select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000002', true);
select lives_ok($$select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'in_progress', null)$$, 'assigned maintenance worker can start repair');
select lives_ok($$select public.update_maintenance_work((select task_id from phase4_ids where name = 'blocker-one'), 'Failed compression fitting.', 'Fitting replaced and line pressure tested.', 'Compression fitting', 'Leak repaired; pressure remained stable for 20 minutes.')$$, 'assigned worker can save diagnosis and repair record');
select throws_ok($$select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'review', null)$$, '23514', 'Add repaired-condition evidence before review', 'blocking repair requires repaired-condition evidence');
insert into public.task_attachments (task_id, uploader_user_id, storage_path, file_name, mime_type, size_bytes, maintenance_context)
values ((select task_id from phase4_ids where name = 'blocker-one'), '80000000-0000-4000-8000-000000000002', (select task_id::text from phase4_ids where name = 'blocker-one') || '/80000000-0000-4000-8000-000000000002/repaired.jpg', 'repaired.jpg', 'image/jpeg', 250, 'repaired_condition');
select lives_ok($$select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'review', null)$$, 'worker can submit documented repair for review');
select throws_ok($$select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'completed', null)$$, '42501', 'Only management can verify or cancel maintenance work', 'worker cannot self-verify completion');

select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000001', true);
select lives_ok($$select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-one'), 'completed', null)$$, 'manager can verify and close repaired work');
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000001'$$, array['maintenance'], 'one completion cannot restore while another blocker remains');
select results_eq($$select count(*)::bigint from public.maintenance_issues where task_id = (select task_id from phase4_ids where name = 'blocker-one') and verified_by = '80000000-0000-4000-8000-000000000001' and verified_at is not null and closed_at is not null$$, array[1::bigint], 'verification actor and closure timestamps are retained');

select lives_ok($$
  select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-two'), 'in_progress', null);
  select public.update_maintenance_work((select task_id from phase4_ids where name = 'blocker-two'), 'Cracked faceplate.', 'Outlet and faceplate replaced.', 'Outlet, faceplate', 'Outlet replaced and tester confirms correct wiring.');
  insert into public.task_attachments (task_id, uploader_user_id, storage_path, file_name, mime_type, size_bytes, maintenance_context)
  values ((select task_id from phase4_ids where name = 'blocker-two'), '80000000-0000-4000-8000-000000000001', (select task_id::text from phase4_ids where name = 'blocker-two') || '/80000000-0000-4000-8000-000000000001/repaired.jpg', 'repaired.jpg', 'image/jpeg', 250, 'repaired_condition');
  select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-two'), 'review', null);
  select public.transition_maintenance_issue((select task_id from phase4_ids where name = 'blocker-two'), 'completed', null)
$$, 'manager can complete the remaining documented blocker');
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000001'$$, array['ready'], 'last blocker restores the preserved prior apartment state');
select results_eq($$select count(*)::bigint from public.task_activity where task_id = (select task_id from phase4_ids where name = 'blocker-one') and event_type in ('created', 'assigned', 'started', 'submitted_review', 'completed')$$, array[5::bigint], 'generic task activity retains maintenance workflow history');

select throws_ok($$insert into public.maintenance_issues (task_id, location_description, category, severity, reported_by) values ((select task_id from phase4_ids where name = 'worker-report'), 'Bypass', 'general', 'minor', '80000000-0000-4000-8000-000000000001')$$, '42501', 'Use the maintenance reporting workflow to create issues', 'manager cannot bypass atomic reporting with direct inserts');

select set_config('request.jwt.claim.sub', '80000000-0000-4000-8000-000000000004', true);
select throws_ok($$select public.create_maintenance_issue('Inactive report', 'Should be denied.', null, 'Office', 'general', 'minor', 'none', 'normal', null, null, null)$$, '42501', 'Only active authorized staff can report maintenance issues', 'inactive staff cannot report issues');
select results_eq('select count(*)::bigint from public.maintenance_issues', array[0::bigint], 'inactive staff cannot read maintenance issues');

select * from finish();
rollback;
