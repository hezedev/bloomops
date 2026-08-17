create extension if not exists pgcrypto with schema extensions;

create type public.app_role as enum (
  'owner_admin',
  'manager',
  'housekeeping',
  'maintenance'
);

create type public.apartment_status as enum (
  'vacant',
  'occupied',
  'cleaning_required',
  'cleaning',
  'inspection',
  'ready',
  'maintenance'
);

create type public.employee_department as enum (
  'administration',
  'management',
  'housekeeping',
  'maintenance',
  'operations'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  display_name text check (display_name is null or char_length(display_name) <= 160),
  role public.app_role not null default 'housekeeping',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null check (char_length(last_name) between 1 and 80),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  department public.employee_department not null,
  job_title text not null check (char_length(job_title) between 1 and 120),
  is_active boolean not null default true,
  start_date date,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index employees_email_unique
  on public.employees (lower(email))
  where email is not null;

create table public.apartments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  apartment_type text not null check (char_length(apartment_type) between 1 and 80),
  floor text not null check (char_length(floor) between 1 and 40),
  status public.apartment_status not null default 'vacant',
  notes text check (notes is null or char_length(notes) <= 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index apartments_name_unique on public.apartments (lower(name));
create index apartments_status_idx on public.apartments (status) where is_active;

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete set null,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_record_idx
  on public.audit_log (table_name, record_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger employees_set_updated_at
before update on public.employees
for each row execute function public.set_updated_at();

create trigger apartments_set_updated_at
before update on public.apartments
for each row execute function public.set_updated_at();

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = (select auth.uid())
    and is_active = true;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

create or replace function public.can_manage_operations()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('owner_admin', 'manager'), false);
$$;

create or replace function public.is_owner_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'owner_admin', false);
$$;

revoke all on function public.current_app_role() from public;
revoke all on function public.is_active_user() from public;
revoke all on function public.can_manage_operations() from public;
revoke all on function public.is_owner_admin() from public;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.can_manage_operations() to authenticated;
grant execute on function public.is_owner_admin() to authenticated;

create or replace function public.protect_profile_security_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.role is distinct from new.role or old.is_active is distinct from new.is_active)
    and (select auth.uid()) is not null
    and not public.is_owner_admin()
  then
    raise exception 'Only an active owner/admin can change protected profile fields'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger profiles_protect_security_fields
before update on public.profiles
for each row execute function public.protect_profile_security_fields();

create or replace function public.protect_employee_profile_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    (tg_op = 'INSERT' and new.profile_id is not null)
    or (tg_op = 'UPDATE' and old.profile_id is distinct from new.profile_id)
  )
    and (select auth.uid()) is not null
    and not public.is_owner_admin()
  then
    raise exception 'Only an active owner/admin can link employee identities'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger employees_protect_profile_link
before insert or update on public.employees
for each row execute function public.protect_employee_profile_link();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name, display_name, role, is_active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'first_name', ''),
    coalesce(new.raw_user_meta_data ->> 'last_name', ''),
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    'housekeeping',
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_id uuid;
begin
  row_id := coalesce(new.id, old.id);

  insert into public.audit_log (
    actor_user_id,
    table_name,
    record_id,
    action,
    old_data,
    new_data
  )
  values (
    (select auth.uid()),
    tg_table_name,
    row_id,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );

  return coalesce(new, old);
end;
$$;

create trigger profiles_audit
after insert or update or delete on public.profiles
for each row execute function public.write_audit_log();

create trigger employees_audit
after insert or update or delete on public.employees
for each row execute function public.write_audit_log();

create trigger apartments_audit
after insert or update or delete on public.apartments
for each row execute function public.write_audit_log();

alter table public.profiles enable row level security;
alter table public.employees enable row level security;
alter table public.apartments enable row level security;
alter table public.audit_log enable row level security;

create policy "active users can read their own profile"
on public.profiles
for select
to authenticated
using (id = (select auth.uid()));

create policy "management can read profiles"
on public.profiles
for select
to authenticated
using (public.can_manage_operations());

create policy "users can update their own non-protected profile fields"
on public.profiles
for update
to authenticated
using (id = (select auth.uid()) and public.is_active_user())
with check (id = (select auth.uid()) and public.is_active_user());

create policy "owner admin can insert profiles"
on public.profiles
for insert
to authenticated
with check (public.is_owner_admin());

create policy "owner admin can update profiles"
on public.profiles
for update
to authenticated
using (public.is_owner_admin())
with check (public.is_owner_admin());

create policy "owner admin can delete profiles"
on public.profiles
for delete
to authenticated
using (public.is_owner_admin());

create policy "management can read employees"
on public.employees
for select
to authenticated
using (public.can_manage_operations());

create policy "users can read their linked employee record"
on public.employees
for select
to authenticated
using (profile_id = (select auth.uid()) and public.is_active_user());

create policy "management can create employees"
on public.employees
for insert
to authenticated
with check (public.can_manage_operations());

create policy "management can update employees"
on public.employees
for update
to authenticated
using (public.can_manage_operations())
with check (public.can_manage_operations());

create policy "owner admin can delete employees"
on public.employees
for delete
to authenticated
using (public.is_owner_admin());

create policy "active users can read apartments"
on public.apartments
for select
to authenticated
using (public.is_active_user());

create policy "management can create apartments"
on public.apartments
for insert
to authenticated
with check (public.can_manage_operations());

create policy "management can update apartments"
on public.apartments
for update
to authenticated
using (public.can_manage_operations())
with check (public.can_manage_operations());

create policy "owner admin can delete apartments"
on public.apartments
for delete
to authenticated
using (public.is_owner_admin());

create policy "management can read audit history"
on public.audit_log
for select
to authenticated
using (public.can_manage_operations());

revoke insert, update, delete on public.audit_log from anon, authenticated;
grant select on public.profiles, public.employees, public.apartments, public.audit_log to authenticated;
grant insert, update, delete on public.profiles, public.employees, public.apartments to authenticated;
revoke all on public.profiles, public.employees, public.apartments, public.audit_log from anon;
