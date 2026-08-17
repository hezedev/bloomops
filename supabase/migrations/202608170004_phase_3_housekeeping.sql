create type public.cleaning_type as enum ('checkout', 'routine', 'deep', 'linen_service');
create type public.housekeeping_photo_context as enum (
  'general', 'bedroom', 'bathroom', 'kitchen', 'damage', 'final_condition'
);

alter table public.task_attachments
  add column housekeeping_context public.housekeeping_photo_context;

create table public.housekeeping_checklist_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 120),
  cleaning_type public.cleaning_type not null,
  description text check (description is null or char_length(description) <= 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.housekeeping_checklist_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.housekeeping_checklist_templates (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 500),
  position integer not null check (position >= 0),
  is_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (template_id, position)
);

create table public.housekeeping_jobs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null unique references public.tasks (id) on delete cascade,
  apartment_id uuid not null references public.apartments (id) on delete restrict,
  cleaning_type public.cleaning_type not null,
  template_id uuid references public.housekeeping_checklist_templates (id) on delete set null,
  template_name_snapshot text not null check (char_length(template_name_snapshot) between 1 and 120),
  previous_apartment_status public.apartment_status not null,
  requires_final_photo boolean not null default true,
  inspected_by uuid references public.profiles (id) on delete set null,
  inspected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index housekeeping_jobs_apartment_idx on public.housekeeping_jobs (apartment_id, created_at desc);
create index housekeeping_templates_type_idx on public.housekeeping_checklist_templates (cleaning_type, is_active);

create trigger housekeeping_templates_set_updated_at
before update on public.housekeeping_checklist_templates
for each row execute function public.set_updated_at();

create trigger housekeeping_template_items_set_updated_at
before update on public.housekeeping_checklist_template_items
for each row execute function public.set_updated_at();

create trigger housekeeping_jobs_set_updated_at
before update on public.housekeeping_jobs
for each row execute function public.set_updated_at();

create or replace function public.can_access_housekeeping_job(target_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and exists (
    select 1
    from public.housekeeping_jobs job
    join public.tasks task on task.id = job.task_id
    where job.id = target_job_id
      and (
        public.can_manage_operations()
        or task.assigned_employee_id = public.current_employee_id()
      )
  );
$$;

create or replace function public.housekeeping_task_id(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.housekeeping_jobs where task_id = target_task_id);
$$;

revoke all on function public.can_access_housekeeping_job(uuid) from public;
revoke all on function public.housekeeping_task_id(uuid) from public;
grant execute on function public.can_access_housekeeping_job(uuid) to authenticated;
grant execute on function public.housekeeping_task_id(uuid) to authenticated;

create or replace function public.protect_housekeeping_task_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  transition_context text := current_setting('app.housekeeping_task_id', true);
begin
  if caller is null or not exists (
    select 1 from public.housekeeping_jobs where task_id = old.id
  ) then
    return new;
  end if;

  if old.apartment_id is distinct from new.apartment_id
    or old.task_type is distinct from new.task_type
  then
    raise exception 'Housekeeping task location and type are workflow managed'
      using errcode = '42501';
  end if;

  if new.assigned_employee_id is not null and not exists (
    select 1 from public.employees
    where id = new.assigned_employee_id
      and is_active = true
      and department = 'housekeeping'
  ) then
    raise exception 'Housekeeping work can only be assigned to an active cleaner'
      using errcode = '23514';
  end if;

  if old.status is distinct from new.status
    and transition_context is distinct from old.id::text
  then
    raise exception 'Use the housekeeping workflow to change this task status'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tasks_protect_housekeeping
before update on public.tasks
for each row execute function public.protect_housekeeping_task_write();

create or replace function public.protect_active_housekeeping_apartment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  apartment_context text := current_setting('app.housekeeping_apartment_id', true);
begin
  if caller is null or old.status is not distinct from new.status then
    return new;
  end if;
  if apartment_context is distinct from old.id::text and exists (
    select 1
    from public.housekeeping_jobs job
    join public.tasks task on task.id = job.task_id
    where job.apartment_id = old.id
      and task.status not in ('completed', 'cancelled')
  ) then
    raise exception 'Apartment status is controlled by its active housekeeping job'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger apartments_protect_active_housekeeping
before update on public.apartments
for each row execute function public.protect_active_housekeeping_apartment();

create or replace function public.enforce_housekeeping_job_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  linked_task public.tasks%rowtype;
  caller uuid := (select auth.uid());
  create_context text := current_setting('app.housekeeping_create_task_id', true);
  inspection_context text := current_setting('app.housekeeping_inspection_job_id', true);
begin
  if tg_op = 'INSERT' then
    if caller is not null and create_context is distinct from new.task_id::text then
      raise exception 'Use the housekeeping creation workflow to create jobs'
        using errcode = '42501';
    end if;
    select * into linked_task from public.tasks where id = new.task_id;
    if linked_task.id is null
      or linked_task.apartment_id is distinct from new.apartment_id
      or linked_task.task_type <> 'Housekeeping'
    then
      raise exception 'Housekeeping jobs must link a matching housekeeping task and apartment'
        using errcode = '23514';
    end if;
    if linked_task.assigned_employee_id is not null and not exists (
      select 1 from public.employees
      where id = linked_task.assigned_employee_id and is_active and department = 'housekeeping'
    ) then
      raise exception 'Housekeeping work can only be assigned to an active cleaner'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from public.housekeeping_jobs job
      join public.tasks task on task.id = job.task_id
      where job.apartment_id = new.apartment_id
        and job.task_id <> new.task_id
        and task.status not in ('completed', 'cancelled')
    ) then
      raise exception 'This apartment already has active housekeeping work'
        using errcode = '23505';
    end if;
  elsif old.task_id is distinct from new.task_id
    or old.apartment_id is distinct from new.apartment_id
    or old.cleaning_type is distinct from new.cleaning_type
    or old.template_id is distinct from new.template_id
    or old.template_name_snapshot is distinct from new.template_name_snapshot
    or old.previous_apartment_status is distinct from new.previous_apartment_status
    or old.requires_final_photo is distinct from new.requires_final_photo
  then
    raise exception 'Housekeeping job definition is immutable after creation'
      using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (
    old.inspected_by is distinct from new.inspected_by
    or old.inspected_at is distinct from new.inspected_at
  ) and caller is not null and inspection_context is distinct from old.id::text then
    raise exception 'Inspection metadata is workflow managed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger housekeeping_jobs_enforce_write
before insert or update on public.housekeeping_jobs
for each row execute function public.enforce_housekeeping_job_write();

create or replace function public.create_housekeeping_job(
  target_apartment_id uuid,
  selected_cleaning_type public.cleaning_type,
  selected_template_id uuid,
  assigned_cleaner_id uuid,
  task_priority_value public.task_priority,
  task_due_at timestamptz,
  task_instructions text,
  final_photo_required boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  apartment_record public.apartments%rowtype;
  template_record public.housekeeping_checklist_templates%rowtype;
  created_task_id uuid;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can create housekeeping work'
      using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(target_apartment_id::text, 0));

  select * into apartment_record from public.apartments
  where id = target_apartment_id and is_active for update;
  if apartment_record.id is null then
    raise exception 'Choose an active apartment' using errcode = '23514';
  end if;
  if apartment_record.status not in ('occupied', 'vacant', 'ready', 'cleaning_required') then
    raise exception 'This apartment cannot enter housekeeping from its current status'
      using errcode = '23514';
  end if;
  if exists (
    select 1 from public.housekeeping_jobs job
    join public.tasks task on task.id = job.task_id
    where job.apartment_id = target_apartment_id
      and task.status not in ('completed', 'cancelled')
  ) then
    raise exception 'This apartment already has active housekeeping work'
      using errcode = '23505';
  end if;

  select * into template_record from public.housekeeping_checklist_templates
  where id = selected_template_id and is_active and cleaning_type = selected_cleaning_type;
  if template_record.id is null then
    raise exception 'Choose an active checklist template for this cleaning type'
      using errcode = '23514';
  end if;
  if assigned_cleaner_id is not null and not exists (
    select 1 from public.employees
    where id = assigned_cleaner_id and is_active and department = 'housekeeping'
  ) then
    raise exception 'Choose an active housekeeping employee'
      using errcode = '23514';
  end if;

  insert into public.tasks (
    title, instructions, apartment_id, task_type, priority, created_by,
    assigned_employee_id, due_at
  ) values (
    initcap(replace(selected_cleaning_type::text, '_', ' ')) || ' cleaning · ' || apartment_record.name,
    nullif(btrim(task_instructions), ''), target_apartment_id, 'Housekeeping',
    task_priority_value, (select auth.uid()), assigned_cleaner_id, task_due_at
  ) returning id into created_task_id;

  perform set_config('app.housekeeping_create_task_id', created_task_id::text, true);
  insert into public.housekeeping_jobs (
    task_id, apartment_id, cleaning_type, template_id, template_name_snapshot,
    previous_apartment_status, requires_final_photo
  ) values (
    created_task_id, target_apartment_id, selected_cleaning_type, template_record.id,
    template_record.name, apartment_record.status, final_photo_required
  );
  perform set_config('app.housekeeping_create_task_id', '', true);

  insert into public.task_checklist_items (task_id, description, position, is_required)
  select created_task_id, item.description, item.position, item.is_required
  from public.housekeeping_checklist_template_items item
  where item.template_id = template_record.id
  order by item.position;

  perform set_config('app.housekeeping_apartment_id', target_apartment_id::text, true);
  update public.apartments set status = 'cleaning_required' where id = target_apartment_id;
  perform set_config('app.housekeeping_apartment_id', '', true);
  return created_task_id;
end;
$$;

create or replace function public.create_housekeeping_template(
  template_name text,
  template_cleaning_type public.cleaning_type,
  template_description text,
  required_items text[],
  optional_items text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_template_id uuid;
  required_count integer;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can create housekeeping templates'
      using errcode = '42501';
  end if;
  if char_length(btrim(template_name)) not between 1 and 120 then
    raise exception 'Enter a template name' using errcode = '23514';
  end if;
  if coalesce(array_length(required_items, 1), 0) = 0 then
    raise exception 'Add at least one required checklist item' using errcode = '23514';
  end if;

  insert into public.housekeeping_checklist_templates (name, cleaning_type, description)
  values (btrim(template_name), template_cleaning_type, nullif(btrim(template_description), ''))
  returning id into created_template_id;

  insert into public.housekeeping_checklist_template_items (template_id, description, position, is_required)
  select created_template_id, btrim(item.description), item.ordinality::integer - 1, true
  from unnest(required_items) with ordinality as item(description, ordinality)
  where char_length(btrim(item.description)) between 1 and 500;
  get diagnostics required_count = row_count;
  if required_count = 0 then
    raise exception 'Add at least one valid required checklist item' using errcode = '23514';
  end if;

  insert into public.housekeeping_checklist_template_items (template_id, description, position, is_required)
  select created_template_id, btrim(item.description), required_count + item.ordinality::integer - 1, false
  from unnest(coalesce(optional_items, array[]::text[])) with ordinality as item(description, ordinality)
  where char_length(btrim(item.description)) between 1 and 500;
  return created_template_id;
end;
$$;

create or replace function public.transition_housekeeping_job(
  target_task_id uuid,
  next_status public.task_status,
  transition_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  job_record public.housekeeping_jobs%rowtype;
  task_record public.tasks%rowtype;
begin
  select * into job_record from public.housekeeping_jobs where task_id = target_task_id;
  select * into task_record from public.tasks where id = target_task_id for update;
  if job_record.id is null or task_record.id is null then
    raise exception 'Housekeeping job is unavailable' using errcode = '42501';
  end if;

  if next_status = 'rejected' and char_length(btrim(coalesce(transition_note, ''))) = 0 then
    raise exception 'A rejection reason is required' using errcode = '23514';
  end if;
  if next_status = 'review' and job_record.requires_final_photo and not exists (
    select 1 from public.task_attachments
    where task_id = target_task_id and housekeeping_context = 'final_condition'
  ) then
    raise exception 'Add a final-condition image before submitting for inspection'
      using errcode = '23514';
  end if;
  if next_status in ('completed', 'rejected') and not public.can_manage_operations() then
    raise exception 'Only management can inspect housekeeping work' using errcode = '42501';
  end if;

  perform set_config('app.housekeeping_task_id', target_task_id::text, true);
  perform set_config('app.housekeeping_apartment_id', job_record.apartment_id::text, true);
  update public.tasks set status = next_status where id = target_task_id;

  if next_status = 'in_progress' then
    update public.apartments set status = 'cleaning' where id = job_record.apartment_id;
  elsif next_status = 'review' then
    update public.apartments set status = 'inspection' where id = job_record.apartment_id;
  elsif next_status = 'completed' then
    update public.apartments set status = 'ready' where id = job_record.apartment_id;
    perform set_config('app.housekeeping_inspection_job_id', job_record.id::text, true);
    update public.housekeeping_jobs
      set inspected_by = (select auth.uid()), inspected_at = now()
      where id = job_record.id;
    perform set_config('app.housekeeping_inspection_job_id', '', true);
  elsif next_status = 'rejected' then
    update public.apartments set status = 'cleaning_required' where id = job_record.apartment_id;
  elsif next_status = 'cancelled' then
    update public.apartments
      set status = case
        when task_record.status = 'todo' then job_record.previous_apartment_status
        else 'cleaning_required'::public.apartment_status
      end
      where id = job_record.apartment_id;
  end if;

  perform set_config('app.housekeeping_task_id', '', true);
  perform set_config('app.housekeeping_apartment_id', '', true);

  if char_length(btrim(coalesce(transition_note, ''))) > 0 then
    insert into public.task_comments (task_id, author_user_id, body)
    values (target_task_id, (select auth.uid()), btrim(transition_note));
  end if;
end;
$$;

create or replace function public.transition_task(
  target_task_id uuid,
  next_status public.task_status,
  transition_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if public.housekeeping_task_id(target_task_id) then
    raise exception 'Use the housekeeping workflow for this task' using errcode = '42501';
  end if;
  if next_status = 'rejected' and char_length(btrim(coalesce(transition_note, ''))) = 0 then
    raise exception 'A rejection reason is required' using errcode = '23514';
  end if;
  update public.tasks set status = next_status where id = target_task_id;
  if not found then raise exception 'Task is unavailable' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(transition_note, ''))) > 0 then
    insert into public.task_comments (task_id, author_user_id, body)
    values (target_task_id, (select auth.uid()), btrim(transition_note));
  end if;
end;
$$;

revoke all on function public.create_housekeeping_job(uuid, public.cleaning_type, uuid, uuid, public.task_priority, timestamptz, text, boolean) from public;
revoke all on function public.create_housekeeping_template(text, public.cleaning_type, text, text[], text[]) from public;
revoke all on function public.transition_housekeeping_job(uuid, public.task_status, text) from public;
grant execute on function public.create_housekeeping_job(uuid, public.cleaning_type, uuid, uuid, public.task_priority, timestamptz, text, boolean) to authenticated;
grant execute on function public.create_housekeeping_template(text, public.cleaning_type, text, text[], text[]) to authenticated;
grant execute on function public.transition_housekeeping_job(uuid, public.task_status, text) to authenticated;

alter table public.housekeeping_checklist_templates enable row level security;
alter table public.housekeeping_checklist_template_items enable row level security;
alter table public.housekeeping_jobs enable row level security;

create policy "active staff can read housekeeping templates"
on public.housekeeping_checklist_templates for select to authenticated
using (public.is_active_user());
create policy "management can create housekeeping templates"
on public.housekeeping_checklist_templates for insert to authenticated
with check (public.can_manage_operations());
create policy "management can update housekeeping templates"
on public.housekeeping_checklist_templates for update to authenticated
using (public.can_manage_operations()) with check (public.can_manage_operations());

create policy "active staff can read housekeeping template items"
on public.housekeeping_checklist_template_items for select to authenticated
using (public.is_active_user());
create policy "management can create housekeeping template items"
on public.housekeeping_checklist_template_items for insert to authenticated
with check (public.can_manage_operations());
create policy "management can update housekeeping template items"
on public.housekeeping_checklist_template_items for update to authenticated
using (public.can_manage_operations()) with check (public.can_manage_operations());
create policy "management can delete housekeeping template items"
on public.housekeeping_checklist_template_items for delete to authenticated
using (public.can_manage_operations());

create policy "authorized users can read housekeeping jobs"
on public.housekeeping_jobs for select to authenticated
using (
  public.is_active_user() and (
    public.can_manage_operations()
    or exists (
      select 1 from public.tasks task
      where task.id = task_id and task.assigned_employee_id = public.current_employee_id()
    )
  )
);
create policy "management can create housekeeping jobs"
on public.housekeeping_jobs for insert to authenticated
with check (public.can_manage_operations());
create policy "management can update housekeeping jobs"
on public.housekeeping_jobs for update to authenticated
using (public.can_manage_operations()) with check (public.can_manage_operations());

revoke all on public.housekeeping_checklist_templates,
  public.housekeeping_checklist_template_items,
  public.housekeeping_jobs from anon;
grant select, insert, update on public.housekeeping_checklist_templates to authenticated;
grant select, insert, update, delete on public.housekeeping_checklist_template_items to authenticated;
grant select, insert, update on public.housekeeping_jobs to authenticated;
grant all on public.housekeeping_checklist_templates,
  public.housekeeping_checklist_template_items,
  public.housekeeping_jobs to service_role;

create trigger housekeeping_templates_audit
after insert or update or delete on public.housekeeping_checklist_templates
for each row execute function public.write_audit_log();
create trigger housekeeping_template_items_audit
after insert or update or delete on public.housekeeping_checklist_template_items
for each row execute function public.write_audit_log();
create trigger housekeeping_jobs_audit
after insert or update or delete on public.housekeeping_jobs
for each row execute function public.write_audit_log();

insert into public.housekeeping_checklist_templates (id, name, cleaning_type, description)
values
  ('30000000-0000-4000-8000-000000000001', 'Checkout turnover', 'checkout', 'Full guest-turnover checklist.'),
  ('30000000-0000-4000-8000-000000000002', 'Routine refresh', 'routine', 'Light occupied or ready-apartment refresh.'),
  ('30000000-0000-4000-8000-000000000003', 'Deep clean', 'deep', 'Extended detail cleaning checklist.'),
  ('30000000-0000-4000-8000-000000000004', 'Linen service', 'linen_service', 'Linen replacement and presentation check.')
on conflict (id) do nothing;

insert into public.housekeeping_checklist_template_items
  (id, template_id, description, position, is_required)
values
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Strip used linen and remove waste', 0, true),
  ('31000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'Sanitize bathroom and replenish supplies', 1, true),
  ('31000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'Clean kitchen and inspect appliances', 2, true),
  ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'Make beds and complete final presentation', 3, true),
  ('31000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'Record minibar notes', 4, false),
  ('31000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', 'Refresh bathroom and towels', 0, true),
  ('31000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000002', 'Dust surfaces and vacuum floors', 1, true),
  ('31000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000002', 'Check guest supplies', 2, false),
  ('31000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000003', 'Move and clean beneath accessible furniture', 0, true),
  ('31000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000003', 'Descale bathroom and kitchen fixtures', 1, true),
  ('31000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000003', 'Clean vents, edges, and high surfaces', 2, true),
  ('31000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000003', 'Inspect and report damage', 3, true),
  ('31000000-0000-4000-8000-000000000013', '30000000-0000-4000-8000-000000000004', 'Replace bed linen', 0, true),
  ('31000000-0000-4000-8000-000000000014', '30000000-0000-4000-8000-000000000004', 'Replace towels and bath mat', 1, true),
  ('31000000-0000-4000-8000-000000000015', '30000000-0000-4000-8000-000000000004', 'Check linen presentation', 2, true)
on conflict (id) do nothing;
