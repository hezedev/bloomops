begin;

select plan(42);

select ok((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass), 'tasks has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.task_checklist_items'::regclass), 'task checklist has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.task_comments'::regclass), 'task comments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.task_attachments'::regclass), 'task attachments has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.task_activity'::regclass), 'task activity has RLS enabled');
select ok(not (select public from storage.buckets where id = 'task-attachments'), 'task attachment bucket is private');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '40000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase2-owner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '40000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase2-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '40000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase2-house@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '40000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'phase2-maint@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-8000-000000000005', '40000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'phase2-other@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-8000-000000000006', '40000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'phase2-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'owner_admin', is_active = true where id = '40000000-0000-4000-8000-000000000001';
update public.profiles set role = 'manager', is_active = true where id = '40000000-0000-4000-8000-000000000002';
update public.profiles set role = 'housekeeping', is_active = true where id in ('40000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000005');
update public.profiles set role = 'maintenance', is_active = true where id = '40000000-0000-4000-8000-000000000004';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'Assigned', 'Housekeeper', 'housekeeping', 'Housekeeper', true),
  ('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000004', 'Assigned', 'Maintainer', 'maintenance', 'Technician', true),
  ('41000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000005', 'Other', 'Worker', 'housekeeping', 'Housekeeper', true),
  ('41000000-0000-4000-8000-000000000004', null, 'Inactive', 'Worker', 'operations', 'Assistant', false);

set local role anon;
select throws_ok('select count(*) from public.tasks', '42501', 'permission denied for table tasks', 'anonymous cannot read tasks');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000006', true);
select results_eq('select count(*)::bigint from public.tasks', array[0::bigint], 'inactive users cannot read tasks');

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
insert into public.tasks (id, title, task_type, created_by, assigned_employee_id, apartment_id, due_at)
values
  ('42000000-0000-4000-8000-000000000001', 'House task', 'General', '40000000-0000-4000-8000-000000000002', '41000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', now() + interval '1 day'),
  ('42000000-0000-4000-8000-000000000002', 'Maintenance task', 'General', '40000000-0000-4000-8000-000000000002', '41000000-0000-4000-8000-000000000002', null, null),
  ('42000000-0000-4000-8000-000000000003', 'Other worker task', 'General', '40000000-0000-4000-8000-000000000002', '41000000-0000-4000-8000-000000000003', null, null),
  ('42000000-0000-4000-8000-000000000004', 'Manager lifecycle', 'General', '40000000-0000-4000-8000-000000000002', null, null, null),
  ('42000000-0000-4000-8000-000000000005', 'Cancellation task', 'General', '40000000-0000-4000-8000-000000000002', null, null, null),
  ('42000000-0000-4000-8000-000000000006', 'Rejection task', 'General', '40000000-0000-4000-8000-000000000002', null, null, null);
select results_eq('select count(*)::bigint from public.tasks', array[6::bigint], 'manager can create and read tasks');

select throws_ok(
  $$insert into public.tasks (title, task_type, created_by, assigned_employee_id)
    values ('Bad assignment', 'General', '40000000-0000-4000-8000-000000000002', '41000000-0000-4000-8000-000000000004')$$,
  '23514', 'Tasks can only be assigned to active employees', 'inactive employees cannot be assigned'
);

insert into public.task_checklist_items (id, task_id, description, position, is_required)
values
  ('43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', 'First required step', 0, true),
  ('43000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000001', 'Second required step', 1, true);

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);
select results_eq('select count(*)::bigint from public.tasks', array[6::bigint], 'owner/admin can read every task');

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000003', true);
select results_eq('select count(*)::bigint from public.tasks', array[1::bigint], 'assigned housekeeping sees its task');
select results_eq($$select count(*)::bigint from public.tasks where id = '42000000-0000-4000-8000-000000000003'$$, array[0::bigint], 'housekeeping cannot see unrelated tasks');
select throws_ok(
  $$update public.tasks set assigned_employee_id = '41000000-0000-4000-8000-000000000003' where id = '42000000-0000-4000-8000-000000000001'$$,
  '42501', 'Assigned employees may only perform task workflow actions', 'housekeeping cannot reassign tasks'
);
select throws_ok(
  $$update public.tasks set status = 'cancelled' where id = '42000000-0000-4000-8000-000000000001'$$,
  '42501', 'This employee task transition is not permitted', 'housekeeping cannot cancel tasks'
);
select results_eq(
  $$with changed as (update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  array[1::bigint], 'assigned housekeeping can start work'
);
select results_eq(
  $$with changed as (update public.task_checklist_items set is_completed = true where id = '43000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  array[1::bigint], 'assigned housekeeping can complete a checklist item'
);
select throws_ok(
  $$update public.tasks set status = 'review' where id = '42000000-0000-4000-8000-000000000001'$$,
  '23514', 'Complete all required checklist items first', 'required checklist blocks review'
);
update public.task_checklist_items set is_completed = true where id = '43000000-0000-4000-8000-000000000002';
select results_eq(
  $$with changed as (update public.tasks set status = 'review' where id = '42000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  array[1::bigint], 'assigned housekeeping can submit completed work for review'
);
select throws_ok(
  $$update public.tasks set status = 'completed' where id = '42000000-0000-4000-8000-000000000001'$$,
  '42501', 'This employee task transition is not permitted', 'assigned housekeeping cannot approve completion'
);
select results_eq(
  $$with inserted as (insert into public.task_comments (task_id, author_user_id, body) values ('42000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'Work is ready.') returning id) select count(*)::bigint from inserted$$,
  array[1::bigint], 'assigned housekeeping can add comments'
);
select results_eq(
  $$with inserted as (insert into public.task_attachments (task_id, uploader_user_id, storage_path, file_name, mime_type, size_bytes) values ('42000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', '42000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000003/photo.jpg', 'photo.jpg', 'image/jpeg', 100) returning id) select count(*)::bigint from inserted$$,
  array[1::bigint], 'assigned housekeeping can add attachment metadata'
);
select results_eq(
  $$with inserted as (insert into storage.objects (bucket_id, name, owner_id, metadata) values ('task-attachments', '42000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000003/upload.jpg', '40000000-0000-4000-8000-000000000003', '{}'::jsonb) returning id) select count(*)::bigint from inserted$$,
  array[1::bigint], 'assigned housekeeping can upload into its task path'
);

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000005', true);
select results_eq('select count(*)::bigint from public.task_comments', array[0::bigint], 'unrelated employee cannot read task comments');
select results_eq('select count(*)::bigint from public.task_attachments', array[0::bigint], 'unrelated employee cannot read attachment metadata');
select results_eq($$select count(*)::bigint from storage.objects where bucket_id = 'task-attachments'$$, array[0::bigint], 'unrelated employee cannot read private task objects');
select results_eq(
  $$with changed as (update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$,
  array[0::bigint], 'unrelated employee cannot update another task'
);

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000004', true);
select results_eq('select count(*)::bigint from public.tasks', array[1::bigint], 'assigned maintenance sees only its task');
select results_eq(
  $$with changed as (update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000002' returning id) select count(*)::bigint from changed$$,
  array[1::bigint], 'assigned maintenance can start its task'
);

select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
select results_eq(
  $$with changed as (update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000004' returning status) select status::text from changed$$,
  array['in_progress'], 'manager can start an unassigned task'
);
select results_eq(
  $$with changed as (update public.tasks set status = 'review' where id = '42000000-0000-4000-8000-000000000004' returning status) select status::text from changed$$,
  array['review'], 'manager can submit work for review'
);
select results_eq(
  $$with changed as (update public.tasks set status = 'completed' where id = '42000000-0000-4000-8000-000000000004' returning status) select status::text from changed$$,
  array['completed'], 'manager can complete reviewed work'
);
select throws_ok(
  $$update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000004'$$,
  '23514', 'Completed or cancelled tasks cannot be changed', 'completed tasks cannot return to in progress'
);
select results_eq(
  $$with changed as (update public.tasks set status = 'cancelled' where id = '42000000-0000-4000-8000-000000000005' returning status) select status::text from changed$$,
  array['cancelled'], 'management can cancel a task'
);
select results_eq(
  $$with changed as (update public.tasks set is_archived = true where id = '42000000-0000-4000-8000-000000000005' returning id) select count(*)::bigint from changed$$,
  array[1::bigint], 'management can archive a terminal task'
);
select throws_ok(
  $$update public.tasks set is_archived = true where id = '42000000-0000-4000-8000-000000000006'$$,
  '23514', 'Only completed or cancelled tasks can be archived', 'active work cannot be archived'
);
update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000006';
update public.tasks set status = 'review' where id = '42000000-0000-4000-8000-000000000006';
select results_eq(
  $$with changed as (update public.tasks set status = 'rejected' where id = '42000000-0000-4000-8000-000000000006' returning status) select status::text from changed$$,
  array['rejected'], 'management can reject reviewed work'
);
select results_eq(
  $$with changed as (update public.tasks set status = 'in_progress' where id = '42000000-0000-4000-8000-000000000006' returning status) select status::text from changed$$,
  array['in_progress'], 'management can reopen rejected work'
);
select throws_ok(
  $$update public.tasks set status = 'completed' where id = '42000000-0000-4000-8000-000000000006'$$,
  '23514', 'Invalid task status transition', 'management cannot skip review to completed'
);
select results_eq(
  $$select count(*)::bigint from public.task_activity where task_id = '42000000-0000-4000-8000-000000000006' and event_type in ('created', 'started', 'submitted_review', 'rejected', 'reopened')$$,
  array[5::bigint], 'important task transitions are recorded in history'
);
select throws_ok(
  $$insert into public.task_activity (task_id, event_type) values ('42000000-0000-4000-8000-000000000006', 'created')$$,
  '42501', 'permission denied for table task_activity', 'application users cannot forge task history'
);
select throws_ok(
  $$update public.task_activity set details = '{"forged":true}' where task_id = '42000000-0000-4000-8000-000000000006'$$,
  '42501', 'permission denied for table task_activity', 'application users cannot edit task history'
);

select * from finish();
rollback;
