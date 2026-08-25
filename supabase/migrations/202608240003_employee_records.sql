create type public.employee_sex as enum ('female', 'male', 'diverse', 'not_specified');
create type public.employee_file_type as enum (
  'profile_photo',
  'residence_permit',
  'proof_of_accommodation',
  'bank_details',
  'other'
);

alter table public.employees
  add column date_of_birth date,
  add column nationality text check (nationality is null or char_length(nationality) between 1 and 80),
  add column sex public.employee_sex;

create or replace function public.validate_employee_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date_of_birth is not null and new.date_of_birth > current_date then
    raise exception 'Date of birth cannot be in the future' using errcode = '23514';
  end if;
  if new.date_of_birth is not null and new.date_of_birth < date '1900-01-01' then
    raise exception 'Date of birth is outside the supported range' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_validate_identity
before insert or update of date_of_birth on public.employees
for each row execute function public.validate_employee_identity();

create table public.employee_files (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  file_type public.employee_file_type not null,
  label text check (label is null or char_length(label) between 1 and 120),
  storage_path text not null unique check (char_length(storage_path) between 1 and 500),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  ),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  check (file_type <> 'other' or label is not null)
);

create index employee_files_employee_idx
  on public.employee_files (employee_id, file_type, created_at desc);
create unique index employee_files_one_profile_photo
  on public.employee_files (employee_id)
  where file_type = 'profile_photo';

create trigger employee_files_audit
after insert or update or delete on public.employee_files
for each row execute function public.write_audit_log();

alter table public.employee_files enable row level security;

create policy "management can read employee files"
on public.employee_files for select to authenticated
using (public.can_manage_operations());

create policy "management can delete employee files"
on public.employee_files for delete to authenticated
using (public.can_manage_operations());

grant select, delete on public.employee_files to authenticated;
revoke insert, update on public.employee_files from authenticated;
revoke all on public.employee_files from anon;
grant all on public.employee_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-files',
  'employee-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_employee_id(object_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

revoke all on function public.storage_employee_id(text) from public;
grant execute on function public.storage_employee_id(text) to authenticated;

create or replace function public.register_employee_file(
  target_employee_id uuid,
  selected_file_type public.employee_file_type,
  selected_label text,
  selected_storage_path text,
  selected_file_name text,
  selected_mime_type text,
  selected_size_bytes bigint
)
returns table (file_id uuid, replaced_storage_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_path text;
  created_id uuid;
begin
  if not public.can_manage_operations() then
    raise exception 'Only management can add employee files' using errcode = '42501';
  end if;
  if not exists (select 1 from public.employees where id = target_employee_id) then
    raise exception 'Employee not found' using errcode = '23503';
  end if;
  if public.storage_employee_id(selected_storage_path) is distinct from target_employee_id
     or split_part(selected_storage_path, '/', 2) <> (select auth.uid())::text then
    raise exception 'Invalid employee file path' using errcode = '42501';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'employee-files' and name = selected_storage_path
  ) then
    raise exception 'Stored employee file not found' using errcode = '23503';
  end if;

  if selected_file_type = 'profile_photo' then
    delete from public.employee_files
    where employee_id = target_employee_id and file_type = 'profile_photo'
    returning storage_path into previous_path;
  end if;

  insert into public.employee_files (
    employee_id, file_type, label, storage_path, file_name, mime_type, size_bytes, uploaded_by
  ) values (
    target_employee_id,
    selected_file_type,
    nullif(btrim(selected_label), ''),
    selected_storage_path,
    selected_file_name,
    selected_mime_type,
    selected_size_bytes,
    (select auth.uid())
  )
  returning id into created_id;

  return query select created_id, previous_path;
end;
$$;

revoke all on function public.register_employee_file(
  uuid, public.employee_file_type, text, text, text, text, bigint
) from public;
grant execute on function public.register_employee_file(
  uuid, public.employee_file_type, text, text, text, text, bigint
) to authenticated;

create policy "management can read private employee files"
on storage.objects for select to authenticated
using (
  bucket_id = 'employee-files'
  and public.can_manage_operations()
  and exists (
    select 1 from public.employees where id = public.storage_employee_id(name)
  )
);

create policy "management can upload private employee files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'employee-files'
  and public.can_manage_operations()
  and exists (
    select 1 from public.employees where id = public.storage_employee_id(name)
  )
  and split_part(name, '/', 2) = (select auth.uid())::text
);

create policy "management can remove private employee files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'employee-files'
  and public.can_manage_operations()
  and exists (
    select 1 from public.employees where id = public.storage_employee_id(name)
  )
);
