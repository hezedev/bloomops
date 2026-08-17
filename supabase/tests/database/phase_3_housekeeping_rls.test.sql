begin;

select plan(37);

select ok((select relrowsecurity from pg_class where oid = 'public.housekeeping_jobs'::regclass), 'housekeeping jobs has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.housekeeping_checklist_templates'::regclass), 'housekeeping templates has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.housekeeping_checklist_template_items'::regclass), 'housekeeping template items has RLS enabled');
select results_eq('select count(*)::bigint from public.housekeeping_checklist_templates', array[4::bigint], 'representative templates are seeded');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '50000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase3-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '50000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase3-cleaner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '50000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase3-maintenance@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = '50000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = '50000000-0000-4000-8000-000000000002';
update public.profiles set role = 'maintenance', is_active = true where id = '50000000-0000-4000-8000-000000000003';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('51000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 'Phase', 'Cleaner', 'housekeeping', 'Housekeeper', true),
  ('51000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003', 'Phase', 'Maintainer', 'maintenance', 'Technician', true);

create temp table phase3_ids (name text primary key, task_id uuid not null);
grant select, insert on phase3_ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000001', true);

insert into phase3_ids values ('main', public.create_housekeeping_job(
  '10000000-0000-4000-8000-000000000003', 'checkout',
  '30000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001',
  'high', now() + interval '4 hours', 'Focus on the bathroom.', true
));

select results_eq('select count(*)::bigint from public.housekeeping_jobs', array[1::bigint], 'manager creates a housekeeping job');
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000003'$$, array['cleaning_required'], 'creation sets apartment cleaning required');
select results_eq('select count(*)::bigint from public.task_checklist_items where task_id = (select task_id from phase3_ids where name = ''main'')', array[5::bigint], 'template items snapshot into the task checklist');
select results_eq('select count(*)::bigint from public.task_checklist_items where task_id = (select task_id from phase3_ids where name = ''main'') and not is_required', array[1::bigint], 'optional checklist semantics are preserved');

select throws_ok(
  $$select public.create_housekeeping_job('10000000-0000-4000-8000-000000000003', 'checkout', '30000000-0000-4000-8000-000000000001', null, 'normal', null, '', true)$$,
  '23505', 'This apartment already has active housekeeping work', 'conflicting active turnover jobs are rejected'
);
select throws_ok(
  $$update public.apartments set status = 'ready' where id = '10000000-0000-4000-8000-000000000003'$$,
  '42501', 'Apartment status is controlled by its active housekeeping job', 'manual apartment status bypass is blocked'
);
select throws_ok(
  $$update public.tasks set assigned_employee_id = '51000000-0000-4000-8000-000000000002' where id = (select task_id from phase3_ids where name = 'main')$$,
  '23514', 'Housekeeping work can only be assigned to an active cleaner', 'maintenance cannot be assigned housekeeping work'
);
select throws_ok(
  $$select public.transition_task((select task_id from phase3_ids where name = 'main'), 'in_progress', null)$$,
  '42501', 'Use the housekeeping workflow for this task', 'generic task RPC cannot bypass housekeeping synchronization'
);

select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000003', true);
select results_eq('select count(*)::bigint from public.housekeeping_jobs', array[0::bigint], 'maintenance cannot read housekeeping jobs');
select throws_ok(
  $$select public.create_housekeeping_job('10000000-0000-4000-8000-000000000002', 'routine', '30000000-0000-4000-8000-000000000002', null, 'normal', null, '', true)$$,
  '42501', 'Only active management can create housekeeping work', 'maintenance cannot create housekeeping work'
);

select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000002', true);
select results_eq('select count(*)::bigint from public.housekeeping_jobs', array[1::bigint], 'assigned cleaner reads its housekeeping job');
select throws_ok(
  $$update public.tasks set status = 'in_progress' where id = (select task_id from phase3_ids where name = 'main')$$,
  '42501', 'Use the housekeeping workflow to change this task status', 'direct task status bypass is blocked'
);
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'in_progress', null)$$,
  'assigned cleaner can start cleaning'
);
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000003'$$, array['cleaning'], 'starting work sets apartment cleaning');
update public.task_checklist_items set is_completed = true where task_id = (select task_id from phase3_ids where name = 'main') and is_required;
select throws_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'review', null)$$,
  '23514', 'Add a final-condition image before submitting for inspection', 'final-condition evidence gates inspection submission'
);
insert into public.task_attachments (task_id, uploader_user_id, storage_path, file_name, mime_type, size_bytes, housekeeping_context)
values ((select task_id from phase3_ids where name = 'main'), '50000000-0000-4000-8000-000000000002',
  (select task_id::text from phase3_ids where name = 'main') || '/50000000-0000-4000-8000-000000000002/final.jpg',
  'final.jpg', 'image/jpeg', 200, 'final_condition');
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'review', null)$$,
  'cleaner can submit complete work with final evidence'
);
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000003'$$, array['inspection'], 'submission sets apartment inspection');
select throws_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'completed', null)$$,
  '42501', 'Only management can inspect housekeeping work', 'cleaner cannot self-approve readiness'
);

select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000001', true);
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'rejected', 'Re-polish the bathroom mirror.')$$,
  'manager can reject inspection with a reason'
);
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000003'$$, array['cleaning_required'], 'rejection returns apartment to cleaning required');
select results_eq($$select body from public.task_comments where task_id = (select task_id from phase3_ids where name = 'main') order by created_at desc limit 1$$, array['Re-polish the bathroom mirror.'], 'rework reason is retained on the task');

select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000002', true);
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'in_progress', null)$$,
  'cleaner can resume rejected work'
);
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'review', null)$$,
  'cleaner can resubmit corrected work'
);

select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000001', true);
select lives_ok(
  $$select public.transition_housekeeping_job((select task_id from phase3_ids where name = 'main'), 'completed', null)$$,
  'manager can approve inspected work'
);
select results_eq($$select status::text from public.apartments where id = '10000000-0000-4000-8000-000000000003'$$, array['ready'], 'approval marks apartment ready');
select results_eq('select count(*)::bigint from public.housekeeping_jobs where task_id = (select task_id from phase3_ids where name = ''main'') and inspected_by = ''50000000-0000-4000-8000-000000000001'' and inspected_at is not null', array[1::bigint], 'inspection actor and timestamp are retained');
select results_eq('select count(*)::bigint from public.task_activity where task_id = (select task_id from phase3_ids where name = ''main'') and event_type in (''created'', ''assigned'', ''started'', ''submitted_review'', ''rejected'', ''reopened'', ''completed'')', array[8::bigint], 'generic task activity preserves the full cleaning history');
select throws_ok(
  $$update public.housekeeping_jobs set inspected_at = now() + interval '1 minute' where task_id = (select task_id from phase3_ids where name = 'main')$$,
  '42501', 'Inspection metadata is workflow managed', 'manager cannot forge inspection metadata directly'
);

insert into public.tasks (id, title, apartment_id, task_type, created_by)
values ('52000000-0000-4000-8000-000000000001', 'Bypass attempt', '10000000-0000-4000-8000-000000000002', 'Housekeeping', '50000000-0000-4000-8000-000000000001');
select throws_ok(
  $$insert into public.housekeeping_jobs (task_id, apartment_id, cleaning_type, template_id, template_name_snapshot, previous_apartment_status)
    values ('52000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'routine', '30000000-0000-4000-8000-000000000002', 'Routine refresh', 'occupied')$$,
  '42501', 'Use the housekeeping creation workflow to create jobs', 'manager cannot bypass atomic housekeeping creation with direct inserts'
);

insert into phase3_ids values ('template', public.create_housekeeping_template(
  'Phase 3 custom template', 'routine', 'Test template',
  array['Required first', 'Required second'], array['Optional last']
));
select results_eq('select count(*)::bigint from public.housekeeping_checklist_templates where id = (select task_id from phase3_ids where name = ''template'')', array[1::bigint], 'manager can create a reusable checklist template');
select results_eq('select count(*)::bigint from public.housekeeping_checklist_template_items where template_id = (select task_id from phase3_ids where name = ''template'')', array[3::bigint], 'template creation keeps all checklist items');
select results_eq('select string_agg(position::text || '':'' || is_required::text, '','' order by position) from public.housekeeping_checklist_template_items where template_id = (select task_id from phase3_ids where name = ''template'')', array['0:true,1:true,2:false'], 'template item ordering and required semantics are stable');
update public.housekeeping_checklist_template_items set description = 'Updated future standard' where id = '31000000-0000-4000-8000-000000000001';
select results_eq('select count(*)::bigint from public.task_checklist_items where task_id = (select task_id from phase3_ids where name = ''main'') and description = ''Strip used linen and remove waste''', array[1::bigint], 'later template edits do not rewrite instantiated job history');

select * from finish();
rollback;
