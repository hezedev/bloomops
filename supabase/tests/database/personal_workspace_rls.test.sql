begin;

select plan(20);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.personal_todos'::regclass),
  'personal todos has RLS enabled'
);
select is(
  (select count(*)::bigint from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public' and table_name = 'personal_todos'),
  0::bigint,
  'anonymous holds no personal todo privileges'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'space-manager-a@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'space-manager-b@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'space-owner@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'space-housekeeping@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'space-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true
where id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');
update public.profiles set role = 'owner_admin', is_active = true
where id = 'd0000000-0000-4000-8000-000000000003';
update public.profiles set role = 'housekeeping', is_active = true
where id = 'd0000000-0000-4000-8000-000000000004';
update public.profiles set role = 'manager', is_active = false
where id = 'd0000000-0000-4000-8000-000000000005';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000001', true);

select lives_ok(
  $$insert into public.personal_todos (id, owner_id, title, scope)
    values ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Private manager note', 'personal')$$,
  'a manager can create their own personal todo'
);
select results_eq(
  $$select title from public.personal_todos where id = 'd1000000-0000-4000-8000-000000000001'$$,
  array['Private manager note'],
  'a manager can read their own personal todo'
);
select results_eq(
  $$with changed as (
      update public.personal_todos
      set is_completed = true, completed_at = now()
      where id = 'd1000000-0000-4000-8000-000000000001'
      returning id
    ) select count(*)::bigint from changed$$,
  array[1::bigint],
  'a manager can complete their own todo'
);
select throws_ok(
  $$insert into public.personal_todos (owner_id, title)
    values ('d0000000-0000-4000-8000-000000000002', 'Forged ownership')$$,
  '42501', null,
  'a manager cannot create a todo for another manager'
);

select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[0::bigint],
  'another manager cannot read the first manager personal space'
);
select results_eq(
  $$with changed as (
      update public.personal_todos set title = 'Read by colleague'
      where id = 'd1000000-0000-4000-8000-000000000001' returning id
    ) select count(*)::bigint from changed$$,
  array[0::bigint],
  'another manager cannot update the first manager todo'
);
select results_eq(
  $$with removed as (
      delete from public.personal_todos
      where id = 'd1000000-0000-4000-8000-000000000001' returning id
    ) select count(*)::bigint from removed$$,
  array[0::bigint],
  'another manager cannot delete the first manager todo'
);
select lives_ok(
  $$insert into public.personal_todos (id, owner_id, title, scope)
    values ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'Second manager company item', 'company')$$,
  'another manager has an independent personal space'
);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[1::bigint],
  'a manager sees only their own row when multiple spaces exist'
);

select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000003', true);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[0::bigint],
  'owner admin cannot read either manager personal space'
);
select lives_ok(
  $$insert into public.personal_todos (id, owner_id, title)
    values ('d1000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000003', 'Owner private item')$$,
  'owner admin can create only an independent personal item'
);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[1::bigint],
  'owner admin sees only their own item'
);

select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[0::bigint],
  'housekeeping cannot read management personal todos'
);
select throws_ok(
  $$insert into public.personal_todos (owner_id, title)
    values ('d0000000-0000-4000-8000-000000000004', 'Restricted role item')$$,
  '42501', null,
  'housekeeping cannot create a personal todo'
);

select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000005', true);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[0::bigint],
  'inactive management cannot read personal todos'
);
select throws_ok(
  $$insert into public.personal_todos (owner_id, title)
    values ('d0000000-0000-4000-8000-000000000005', 'Inactive item')$$,
  '42501', null,
  'inactive management cannot create personal todos'
);

select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000001', true);
select results_eq(
  $$with removed as (
      delete from public.personal_todos
      where id = 'd1000000-0000-4000-8000-000000000001' returning id
    ) select count(*)::bigint from removed$$,
  array[1::bigint],
  'the owner can delete their own personal todo'
);
select results_eq(
  $$select count(*)::bigint from public.personal_todos$$,
  array[0::bigint],
  'the deleted personal todo is no longer visible to its owner'
);

select * from finish();
rollback;
