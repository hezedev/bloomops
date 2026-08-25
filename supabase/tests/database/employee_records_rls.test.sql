begin;

select plan(28);

select ok((select relrowsecurity from pg_class where oid = 'public.employee_files'::regclass), 'employee files has RLS enabled');
select ok(not (select public from storage.buckets where id = 'employee-files'), 'employee file bucket is private');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'employee_files'), 0::bigint, 'anonymous has no employee file privileges');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'records-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'records-housekeeping@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'records-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = 'f0000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = 'f0000000-0000-4000-8000-000000000002';
update public.profiles set role = 'manager', is_active = false where id = 'f0000000-0000-4000-8000-000000000003';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('f1000000-0000-4000-8000-000000000001', null, 'Gertraud', 'Huber', 'management', 'Manager', true),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000002', 'Klara', 'Moser', 'housekeeping', 'Housekeeper', true);

set local role anon;
select throws_ok('select count(*) from public.employee_files', '42501', 'permission denied for table employee_files', 'anonymous cannot read employee files');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000003', true);
select results_eq('select count(*)::bigint from public.employee_files', array[0::bigint], 'inactive management cannot read employee files');

select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000001', true);
select lives_ok($$update public.employees set date_of_birth = '1984-06-12', nationality = 'Austrian', sex = 'female' where id = 'f1000000-0000-4000-8000-000000000001'$$, 'management can update employee identity details');
select results_eq($$select nationality || ':' || sex::text from public.employees where id = 'f1000000-0000-4000-8000-000000000001'$$, array['Austrian:female'], 'management can read employee identity details');
select throws_ok($$update public.employees set date_of_birth = current_date + 1 where id = 'f1000000-0000-4000-8000-000000000001'$$, '23514', null, 'future birth dates are rejected');
select throws_ok($$insert into public.employee_files (employee_id, file_type, storage_path, file_name, mime_type, size_bytes, uploaded_by) values ('f1000000-0000-4000-8000-000000000001', 'bank_details', 'forged/file.pdf', 'file.pdf', 'application/pdf', 100, 'f0000000-0000-4000-8000-000000000001')$$, '42501', null, 'application users cannot insert employee file metadata directly');

select lives_ok($$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('employee-files', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/bank.pdf', 'f0000000-0000-4000-8000-000000000001', '{}'::jsonb)$$, 'management can upload into its employee path');
select results_eq($$select count(*)::bigint from public.register_employee_file('f1000000-0000-4000-8000-000000000001', 'bank_details', '', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/bank.pdf', 'bank.pdf', 'application/pdf', 100)$$, array[1::bigint], 'management can register an uploaded employee document');
select results_eq($$select count(*)::bigint from public.employee_files where employee_id = 'f1000000-0000-4000-8000-000000000001' and file_type = 'bank_details'$$, array[1::bigint], 'management can read registered document metadata');
select results_eq($$select count(*)::bigint from public.audit_log where table_name = 'employee_files' and action = 'INSERT' and new_data ->> 'employee_id' = 'f1000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'employee document registration is audited');
select throws_ok($$select public.register_employee_file('f1000000-0000-4000-8000-000000000001', 'residence_permit', '', 'f1000000-0000-4000-8000-000000000002/f0000000-0000-4000-8000-000000000001/forged.pdf', 'forged.pdf', 'application/pdf', 100)$$, '42501', null, 'employee file registration rejects a forged employee path');
select throws_ok($$select public.register_employee_file('f1000000-0000-4000-8000-000000000001', 'residence_permit', '', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/missing.pdf', 'missing.pdf', 'application/pdf', 100)$$, '23503', null, 'employee file registration requires an uploaded object');

select lives_ok($$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('employee-files', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/photo-one.jpg', 'f0000000-0000-4000-8000-000000000001', '{}'::jsonb)$$, 'management can upload a first profile photo');
select results_eq($$select count(*)::bigint from public.register_employee_file('f1000000-0000-4000-8000-000000000001', 'profile_photo', '', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/photo-one.jpg', 'photo-one.jpg', 'image/jpeg', 100)$$, array[1::bigint], 'management can register a profile photo');
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id, metadata) values ('employee-files', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/photo-two.jpg', 'f0000000-0000-4000-8000-000000000001', '{}'::jsonb)$$, 'management can upload a replacement profile photo');
select results_eq($$select replaced_storage_path from public.register_employee_file('f1000000-0000-4000-8000-000000000001', 'profile_photo', '', 'f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/photo-two.jpg', 'photo-two.jpg', 'image/jpeg', 100)$$, array['f1000000-0000-4000-8000-000000000001/f0000000-0000-4000-8000-000000000001/photo-one.jpg'], 'profile photo replacement returns the obsolete storage path');
select results_eq($$select count(*)::bigint from public.employee_files where employee_id = 'f1000000-0000-4000-8000-000000000001' and file_type = 'profile_photo'$$, array[1::bigint], 'an employee has only one current profile photo');

select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000002', true);
select results_eq('select count(*)::bigint from public.employee_files', array[0::bigint], 'housekeeping cannot read private employee file metadata');
select results_eq($$select count(*)::bigint from storage.objects where bucket_id = 'employee-files'$$, array[0::bigint], 'housekeeping cannot read private employee objects');
select throws_ok($$select public.register_employee_file('f1000000-0000-4000-8000-000000000002', 'bank_details', '', 'f1000000-0000-4000-8000-000000000002/f0000000-0000-4000-8000-000000000002/bank.pdf', 'bank.pdf', 'application/pdf', 100)$$, '42501', null, 'housekeeping cannot register employee files');
select results_eq($$with deleted as (delete from public.employee_files where employee_id = 'f1000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from deleted$$, array[0::bigint], 'housekeeping cannot delete employee files');
select results_eq($$select count(*)::bigint from public.employees where profile_id = 'f0000000-0000-4000-8000-000000000002' and nationality is null$$, array[1::bigint], 'staff can read their own employee identity record');
select results_eq($$select count(*)::bigint from public.employees where id = 'f1000000-0000-4000-8000-000000000001'$$, array[0::bigint], 'staff cannot read another employee identity record');

select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000003', true);
select results_eq($$select count(*)::bigint from storage.objects where bucket_id = 'employee-files'$$, array[0::bigint], 'inactive management cannot read private employee objects');

select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000001', true);
select results_eq($$with deleted as (delete from public.employee_files where file_type = 'bank_details' returning id) select count(*)::bigint from deleted$$, array[1::bigint], 'management can delete employee document metadata');

select * from finish();
rollback;
