begin;

select plan(13);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.employees'::regclass),
  'employees has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.apartments'::regclass),
  'apartments has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass),
  'audit log has RLS enabled'
);

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
)
values
  ('00000000-0000-0000-0000-000000000000', '30000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '30000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000003', '30000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'housekeeping@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000004', '30000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles
set role = 'owner_admin', is_active = true
where id = '30000000-0000-4000-8000-000000000001';

update public.profiles
set role = 'manager', is_active = true
where id = '30000000-0000-4000-8000-000000000002';

update public.profiles
set role = 'housekeeping', is_active = true
where id = '30000000-0000-4000-8000-000000000003';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
select results_eq(
  'select count(*)::bigint from public.apartments',
  array[7::bigint],
  'owner/admin can read apartments'
);
select results_eq(
  $$with inserted as (
    insert into public.employees (first_name, last_name, department, job_title)
    values ('Test', 'Employee', 'operations', 'Tester')
    returning id
  ) select count(*)::bigint from inserted$$,
  array[1::bigint],
  'owner/admin can create employees'
);

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
select results_eq(
  $$with changed as (
    update public.apartments set floor = 'G' where name = 'A-101' returning id
  ) select count(*)::bigint from changed$$,
  array[1::bigint],
  'manager can update apartments'
);
select throws_ok(
  $$update public.employees
    set profile_id = '30000000-0000-4000-8000-000000000002'
    where email = 'maya.klein@example.test'$$,
  '42501',
  'Only an active owner/admin can link employee identities',
  'managers cannot link protected employee identities'
);

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000003', true);
select results_eq(
  'select count(*)::bigint from public.apartments',
  array[7::bigint],
  'housekeeping can read apartments'
);
select results_eq(
  $$with changed as (
    update public.apartments set floor = '9' where name = 'A-101' returning id
  ) select count(*)::bigint from changed$$,
  array[0::bigint],
  'housekeeping cannot update apartments'
);
select throws_ok(
  $$update public.profiles
    set role = 'owner_admin'
    where id = '30000000-0000-4000-8000-000000000003'$$,
  '42501',
  'Only an active owner/admin can change protected profile fields',
  'normal users cannot promote themselves'
);
select results_eq(
  'select count(*)::bigint from public.employees',
  array[0::bigint],
  'housekeeping cannot browse the staff directory'
);

select set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000004', true);
select results_eq(
  'select count(*)::bigint from public.apartments',
  array[0::bigint],
  'inactive users cannot read operational apartment data'
);

select * from finish();
rollback;
