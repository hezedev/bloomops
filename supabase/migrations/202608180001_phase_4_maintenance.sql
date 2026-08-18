create type public.maintenance_category as enum (
  'plumbing', 'electrical', 'heating_cooling', 'appliance', 'furniture',
  'access_lock', 'internet_wifi', 'structural', 'bathroom', 'kitchen',
  'safety', 'general', 'other'
);
create type public.maintenance_severity as enum ('minor', 'moderate', 'major', 'critical');
create type public.maintenance_impact as enum ('none', 'degraded', 'out_of_service');
create type public.maintenance_photo_context as enum (
  'reported_problem', 'diagnostic', 'during_repair', 'repaired_condition', 'damage', 'other'
);

alter table public.task_attachments
  add column maintenance_context public.maintenance_photo_context;

create table public.maintenance_issues (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null unique references public.tasks (id) on delete cascade,
  apartment_id uuid references public.apartments (id) on delete restrict,
  location_description text check (
    location_description is null or char_length(location_description) between 1 and 240
  ),
  category public.maintenance_category not null,
  severity public.maintenance_severity not null,
  reported_by uuid not null references public.profiles (id) on delete restrict,
  reported_at timestamptz not null default now(),
  operational_impact public.maintenance_impact not null default 'none',
  restoration_status public.apartment_status,
  source_housekeeping_job_id uuid references public.housekeeping_jobs (id) on delete set null,
  diagnostic_notes text check (diagnostic_notes is null or char_length(diagnostic_notes) <= 5000),
  work_performed text check (work_performed is null or char_length(work_performed) <= 5000),
  parts_notes text check (parts_notes is null or char_length(parts_notes) <= 3000),
  resolution_summary text check (resolution_summary is null or char_length(resolution_summary) <= 3000),
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (apartment_id is not null or location_description is not null),
  check (operational_impact <> 'out_of_service' or apartment_id is not null),
  check ((verified_by is null) = (verified_at is null))
);

create index maintenance_issues_apartment_idx
  on public.maintenance_issues (apartment_id, created_at desc);
create index maintenance_issues_queue_idx
  on public.maintenance_issues (severity, operational_impact, created_at desc);
create index maintenance_issues_reporter_idx
  on public.maintenance_issues (reported_by, created_at desc);

create trigger maintenance_issues_set_updated_at
before update on public.maintenance_issues
for each row execute function public.set_updated_at();

create or replace function public.maintenance_task_id(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.maintenance_issues where task_id = target_task_id);
$$;

create or replace function public.can_access_maintenance_issue(target_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and exists (
    select 1
    from public.maintenance_issues issue
    join public.tasks task on task.id = issue.task_id
    where issue.id = target_issue_id
      and (
        public.can_manage_operations()
        or task.assigned_employee_id = public.current_employee_id()
        or issue.reported_by = (select auth.uid())
      )
  );
$$;

create or replace function public.is_maintenance_reporter_task(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and exists (
    select 1 from public.maintenance_issues issue
    where issue.task_id = target_task_id and issue.reported_by = (select auth.uid())
  );
$$;

create or replace function public.can_access_task(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and exists (
    select 1
    from public.tasks task
    where task.id = target_task_id
      and (
        public.can_manage_operations()
        or task.assigned_employee_id = public.current_employee_id()
        or exists (
          select 1 from public.maintenance_issues issue
          where issue.task_id = task.id and issue.reported_by = (select auth.uid())
        )
      )
  );
$$;

revoke all on function public.maintenance_task_id(uuid) from public;
revoke all on function public.can_access_maintenance_issue(uuid) from public;
revoke all on function public.is_maintenance_reporter_task(uuid) from public;
grant execute on function public.maintenance_task_id(uuid) to authenticated;
grant execute on function public.can_access_maintenance_issue(uuid) to authenticated;
grant execute on function public.is_maintenance_reporter_task(uuid) to authenticated;

create policy "maintenance reporters can read their linked tasks"
on public.tasks for select to authenticated
using (
  public.is_maintenance_reporter_task(id)
);

create or replace function public.enforce_task_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  caller_is_manager boolean := public.can_manage_operations();
  maintenance_create_context text := current_setting('app.maintenance_create_task_id', true);
begin
  if new.assigned_employee_id is not null and not exists (
    select 1 from public.employees where id = new.assigned_employee_id and is_active = true
  ) then
    raise exception 'Tasks can only be assigned to active employees' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if caller is not null and not (
      (caller_is_manager and new.created_by = caller)
      or (
        maintenance_create_context = new.id::text
        and new.created_by = caller
        and new.task_type = 'Maintenance'
        and new.assigned_employee_id is null
      )
    ) then
      raise exception 'Only an authorized workflow can create this task' using errcode = '42501';
    end if;
    if new.status <> 'todo' then
      raise exception 'New tasks must begin in To Do' using errcode = '23514';
    end if;
    return new;
  end if;

  if old.status in ('completed', 'cancelled') and (
    old.title is distinct from new.title or old.instructions is distinct from new.instructions
    or old.apartment_id is distinct from new.apartment_id or old.task_type is distinct from new.task_type
    or old.priority is distinct from new.priority or old.status is distinct from new.status
    or old.created_by is distinct from new.created_by
    or old.assigned_employee_id is distinct from new.assigned_employee_id
    or old.due_at is distinct from new.due_at
  ) then
    raise exception 'Completed or cancelled tasks cannot be changed' using errcode = '23514';
  end if;
  if new.is_archived = true and new.status not in ('completed', 'cancelled') then
    raise exception 'Only completed or cancelled tasks can be archived' using errcode = '23514';
  end if;

  if caller is not null and not caller_is_manager then
    if not public.is_assigned_task_worker(old.id) then
      raise exception 'Only the assigned employee may update this task' using errcode = '42501';
    end if;
    if old.title is distinct from new.title or old.instructions is distinct from new.instructions
      or old.apartment_id is distinct from new.apartment_id or old.task_type is distinct from new.task_type
      or old.priority is distinct from new.priority or old.created_by is distinct from new.created_by
      or old.assigned_employee_id is distinct from new.assigned_employee_id
      or old.due_at is distinct from new.due_at or old.is_archived is distinct from new.is_archived
    then
      raise exception 'Assigned employees may only perform task workflow actions' using errcode = '42501';
    end if;
    if not (
      (old.status = 'todo' and new.status = 'in_progress')
      or (old.status = 'in_progress' and new.status = 'review')
      or (old.status = 'rejected' and new.status = 'in_progress')
    ) then
      raise exception 'This employee task transition is not permitted' using errcode = '42501';
    end if;
  end if;

  if old.status is distinct from new.status then
    if not public.is_valid_task_transition(old.status, new.status) then
      raise exception 'Invalid task status transition' using errcode = '23514';
    end if;
    if new.status in ('review', 'completed') and not public.task_required_checklist_complete(old.id) then
      raise exception 'Complete all required checklist items first' using errcode = '23514';
    end if;
    if new.status = 'in_progress' then
      new.started_at := coalesce(new.started_at, now()); new.submitted_at := null;
    elsif new.status = 'review' then new.submitted_at := now();
    elsif new.status = 'completed' then new.completed_at := now();
    elsif new.status = 'cancelled' then new.cancelled_at := now();
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_maintenance_task_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  workflow_context text := current_setting('app.maintenance_task_id', true);
begin
  if caller is null or not exists (select 1 from public.maintenance_issues where task_id = old.id) then
    return new;
  end if;
  if old.apartment_id is distinct from new.apartment_id or old.task_type is distinct from new.task_type then
    raise exception 'Maintenance task location and type are workflow managed' using errcode = '42501';
  end if;
  if new.assigned_employee_id is not null and not exists (
    select 1 from public.employees
    where id = new.assigned_employee_id and is_active and department = 'maintenance'
  ) then
    raise exception 'Maintenance work can only be assigned to an active maintenance employee' using errcode = '23514';
  end if;
  if exists (select 1 from public.maintenance_issues where task_id = old.id and severity = 'critical')
    and new.priority not in ('high', 'urgent')
  then
    raise exception 'Critical maintenance issues require high or urgent task priority' using errcode = '23514';
  end if;
  if old.status is distinct from new.status and workflow_context is distinct from old.id::text then
    raise exception 'Use the maintenance workflow to change this task status' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tasks_protect_maintenance
before update on public.tasks
for each row execute function public.protect_maintenance_task_write();

create or replace function public.protect_maintenance_attachment_context()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  task_state public.task_status;
begin
  if caller is null or not exists (
    select 1 from public.maintenance_issues where task_id = new.task_id
  ) then return new; end if;
  select status into task_state from public.tasks where id = new.task_id;
  if task_state in ('completed', 'cancelled') then
    raise exception 'Closed maintenance issues cannot receive new evidence' using errcode = '23514';
  end if;
  if new.maintenance_context is null then
    raise exception 'Choose a maintenance photo context' using errcode = '23514';
  end if;
  if not public.can_manage_operations() and not public.is_assigned_task_worker(new.task_id)
    and new.maintenance_context not in ('reported_problem', 'damage', 'other')
  then
    raise exception 'Reporters cannot add repair-verification evidence' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger task_attachments_protect_maintenance_context
before insert on public.task_attachments
for each row execute function public.protect_maintenance_attachment_context();

create or replace function public.enforce_maintenance_issue_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  linked_task public.tasks%rowtype;
  caller uuid := (select auth.uid());
  create_context text := current_setting('app.maintenance_create_task_id', true);
  update_context text := current_setting('app.maintenance_issue_id', true);
begin
  if tg_op = 'INSERT' then
    if caller is not null and create_context is distinct from new.task_id::text then
      raise exception 'Use the maintenance reporting workflow to create issues' using errcode = '42501';
    end if;
    select * into linked_task from public.tasks where id = new.task_id;
    if linked_task.id is null or linked_task.task_type <> 'Maintenance'
      or linked_task.apartment_id is distinct from new.apartment_id
      or linked_task.created_by is distinct from new.reported_by
    then
      raise exception 'Maintenance issues must link a matching maintenance task' using errcode = '23514';
    end if;
    if new.severity = 'critical' and linked_task.priority not in ('high', 'urgent') then
      raise exception 'Critical maintenance issues require high or urgent task priority' using errcode = '23514';
    end if;
  elsif caller is not null and update_context is distinct from old.id::text then
    raise exception 'Use the maintenance workflow to update issues' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (
    old.task_id is distinct from new.task_id or old.apartment_id is distinct from new.apartment_id
    or old.location_description is distinct from new.location_description
    or old.reported_by is distinct from new.reported_by or old.reported_at is distinct from new.reported_at
    or old.source_housekeeping_job_id is distinct from new.source_housekeeping_job_id
    or old.restoration_status is distinct from new.restoration_status
  ) then
    raise exception 'Maintenance issue identity and origin are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger maintenance_issues_enforce_write
before insert or update on public.maintenance_issues
for each row execute function public.enforce_maintenance_issue_write();

create or replace function public.maintenance_restoration_status(target_apartment_id uuid)
returns public.apartment_status
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  housekeeping_status public.task_status;
  fallback public.apartment_status;
begin
  select task.status into housekeeping_status
  from public.housekeeping_jobs job
  join public.tasks task on task.id = job.task_id
  where job.apartment_id = target_apartment_id and task.status not in ('completed', 'cancelled')
  order by job.created_at desc limit 1;
  if housekeeping_status in ('todo', 'rejected') then return 'cleaning_required'::public.apartment_status; end if;
  if housekeeping_status = 'in_progress' then return 'cleaning'::public.apartment_status; end if;
  if housekeeping_status = 'review' then return 'inspection'::public.apartment_status; end if;

  select issue.restoration_status into fallback
  from public.maintenance_issues issue
  join public.tasks task on task.id = issue.task_id
  where issue.apartment_id = target_apartment_id
    and issue.operational_impact = 'out_of_service'
    and task.status not in ('completed', 'cancelled')
    and issue.restoration_status is not null
  order by issue.reported_at limit 1;
  if fallback is null or fallback = 'maintenance' then return 'cleaning_required'::public.apartment_status; end if;
  return fallback;
end;
$$;

create or replace function public.protect_active_maintenance_apartment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  apartment_context text := current_setting('app.maintenance_apartment_id', true);
begin
  if caller is null or old.status is not distinct from new.status then return new; end if;
  if apartment_context is distinct from old.id::text and exists (
    select 1 from public.maintenance_issues issue
    join public.tasks task on task.id = issue.task_id
    where issue.apartment_id = old.id and issue.operational_impact = 'out_of_service'
      and task.status not in ('completed', 'cancelled')
  ) then
    raise exception 'Apartment status is controlled by active blocking maintenance' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger apartments_protect_active_maintenance
before update on public.apartments
for each row execute function public.protect_active_maintenance_apartment();

create or replace function public.protect_active_housekeeping_apartment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  housekeeping_context text := current_setting('app.housekeeping_apartment_id', true);
  maintenance_context text := current_setting('app.maintenance_apartment_id', true);
begin
  if caller is null or old.status is not distinct from new.status then return new; end if;
  if housekeeping_context is distinct from old.id::text
    and maintenance_context is distinct from old.id::text
    and exists (
      select 1 from public.housekeeping_jobs job
      join public.tasks task on task.id = job.task_id
      where job.apartment_id = old.id and task.status not in ('completed', 'cancelled')
    )
  then
    raise exception 'Apartment status is controlled by its active housekeeping job' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.create_maintenance_issue(
  problem_title text,
  problem_description text,
  target_apartment_id uuid,
  internal_location text,
  selected_category public.maintenance_category,
  selected_severity public.maintenance_severity,
  selected_impact public.maintenance_impact,
  task_priority_value public.task_priority,
  assigned_maintenance_id uuid,
  task_due_at timestamptz,
  housekeeping_source_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  caller_role public.app_role;
  created_task_id uuid := gen_random_uuid();
  apartment_state public.apartment_status;
  saved_restoration public.apartment_status;
begin
  select role into caller_role from public.profiles where id = caller and is_active;
  if caller_role is null or caller_role not in ('owner_admin', 'manager', 'maintenance', 'housekeeping') then
    raise exception 'Only active authorized staff can report maintenance issues' using errcode = '42501';
  end if;
  if char_length(btrim(problem_title)) not between 1 and 160
    or char_length(btrim(problem_description)) not between 1 and 5000
  then raise exception 'Enter a title and problem description' using errcode = '23514'; end if;
  if target_apartment_id is null and char_length(btrim(coalesce(internal_location, ''))) = 0 then
    raise exception 'Choose an apartment or describe the internal location' using errcode = '23514';
  end if;
  if selected_severity = 'critical' and task_priority_value not in ('high', 'urgent') then
    raise exception 'Critical maintenance issues require high or urgent task priority' using errcode = '23514';
  end if;
  if caller_role not in ('owner_admin', 'manager') and (
    selected_impact <> 'none' or assigned_maintenance_id is not null
  ) then raise exception 'Only management can assign or set operational impact' using errcode = '42501'; end if;
  if selected_impact = 'out_of_service' and target_apartment_id is null then
    raise exception 'Only an apartment issue can be out of service' using errcode = '23514';
  end if;
  if assigned_maintenance_id is not null and not exists (
    select 1 from public.employees where id = assigned_maintenance_id and is_active and department = 'maintenance'
  ) then raise exception 'Choose an active maintenance employee' using errcode = '23514'; end if;

  if target_apartment_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(target_apartment_id::text, 1));
    select status into apartment_state from public.apartments
      where id = target_apartment_id and is_active for update;
    if apartment_state is null then raise exception 'Choose an active apartment' using errcode = '23514'; end if;
  end if;
  if housekeeping_source_id is not null and not exists (
    select 1 from public.housekeeping_jobs job
    where job.id = housekeeping_source_id and job.apartment_id = target_apartment_id
      and (public.can_manage_operations() or public.can_access_housekeeping_job(job.id))
  ) then raise exception 'The housekeeping source is unavailable' using errcode = '42501'; end if;

  if selected_impact = 'out_of_service' then
    saved_restoration := case when apartment_state = 'maintenance'
      then public.maintenance_restoration_status(target_apartment_id) else apartment_state end;
  end if;

  perform set_config('app.maintenance_create_task_id', created_task_id::text, true);
  insert into public.tasks (
    id, title, instructions, apartment_id, task_type, priority, created_by,
    assigned_employee_id, due_at
  ) values (
    created_task_id, btrim(problem_title), btrim(problem_description), target_apartment_id,
    'Maintenance', task_priority_value, caller,
    case when caller_role in ('owner_admin', 'manager') then assigned_maintenance_id else null end,
    task_due_at
  );
  insert into public.maintenance_issues (
    task_id, apartment_id, location_description, category, severity, reported_by,
    operational_impact, restoration_status, source_housekeeping_job_id
  ) values (
    created_task_id, target_apartment_id, nullif(btrim(internal_location), ''), selected_category,
    selected_severity, caller, selected_impact, saved_restoration, housekeeping_source_id
  );
  perform set_config('app.maintenance_create_task_id', '', true);

  if selected_impact = 'out_of_service' then
    perform set_config('app.maintenance_apartment_id', target_apartment_id::text, true);
    update public.apartments set status = 'maintenance' where id = target_apartment_id;
    perform set_config('app.maintenance_apartment_id', '', true);
  end if;
  return created_task_id;
end;
$$;

create or replace function public.update_maintenance_issue(
  target_task_id uuid,
  selected_category public.maintenance_category,
  selected_severity public.maintenance_severity,
  selected_impact public.maintenance_impact,
  task_priority_value public.task_priority,
  assigned_maintenance_id uuid,
  task_due_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  issue_record public.maintenance_issues%rowtype;
  apartment_state public.apartment_status;
  replacement_status public.apartment_status;
  task_state public.task_status;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can manage maintenance issues' using errcode = '42501';
  end if;
  select * into issue_record from public.maintenance_issues where task_id = target_task_id for update;
  if issue_record.id is null then raise exception 'Maintenance issue is unavailable' using errcode = '42501'; end if;
  select status into task_state from public.tasks where id = target_task_id;
  if task_state in ('completed', 'cancelled') then
    raise exception 'Closed maintenance issues cannot be changed' using errcode = '23514';
  end if;
  if selected_severity = 'critical' and task_priority_value not in ('high', 'urgent') then
    raise exception 'Critical maintenance issues require high or urgent task priority' using errcode = '23514';
  end if;
  if selected_impact = 'out_of_service' and issue_record.apartment_id is null then
    raise exception 'Only an apartment issue can be out of service' using errcode = '23514';
  end if;
  if assigned_maintenance_id is not null and not exists (
    select 1 from public.employees where id = assigned_maintenance_id and is_active and department = 'maintenance'
  ) then raise exception 'Choose an active maintenance employee' using errcode = '23514'; end if;

  if issue_record.apartment_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(issue_record.apartment_id::text, 1));
    select status into apartment_state from public.apartments where id = issue_record.apartment_id for update;
  end if;
  if selected_impact = 'out_of_service' and issue_record.operational_impact <> 'out_of_service' then
    issue_record.restoration_status := case when apartment_state = 'maintenance'
      then public.maintenance_restoration_status(issue_record.apartment_id) else apartment_state end;
  end if;
  if issue_record.operational_impact = 'out_of_service' and selected_impact <> 'out_of_service' then
    replacement_status := public.maintenance_restoration_status(issue_record.apartment_id);
  end if;

  perform set_config('app.maintenance_issue_id', issue_record.id::text, true);
  update public.maintenance_issues set category = selected_category, severity = selected_severity,
    operational_impact = selected_impact, restoration_status = issue_record.restoration_status
    where id = issue_record.id;
  perform set_config('app.maintenance_issue_id', '', true);
  update public.tasks set priority = task_priority_value,
    assigned_employee_id = assigned_maintenance_id, due_at = task_due_at
    where id = target_task_id;

  if issue_record.apartment_id is not null and issue_record.operational_impact <> selected_impact then
    perform set_config('app.maintenance_apartment_id', issue_record.apartment_id::text, true);
    if selected_impact = 'out_of_service' then
      update public.apartments set status = 'maintenance' where id = issue_record.apartment_id;
    elsif not exists (
      select 1 from public.maintenance_issues other
      join public.tasks task on task.id = other.task_id
      where other.apartment_id = issue_record.apartment_id and other.task_id <> target_task_id
        and other.operational_impact = 'out_of_service' and task.status not in ('completed', 'cancelled')
    ) then
      update public.apartments set status = replacement_status where id = issue_record.apartment_id;
    end if;
    perform set_config('app.maintenance_apartment_id', '', true);
  end if;
end;
$$;

create or replace function public.update_maintenance_work(
  target_task_id uuid,
  new_diagnostic_notes text,
  new_work_performed text,
  new_parts_notes text,
  new_resolution_summary text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  issue_record public.maintenance_issues%rowtype;
  task_record public.tasks%rowtype;
begin
  select * into issue_record from public.maintenance_issues where task_id = target_task_id;
  select * into task_record from public.tasks where id = target_task_id;
  if issue_record.id is null or task_record.id is null then
    raise exception 'Maintenance issue is unavailable' using errcode = '42501';
  end if;
  if task_record.status in ('completed', 'cancelled') then
    raise exception 'Closed maintenance issues cannot be changed' using errcode = '23514';
  end if;
  if not public.can_manage_operations() and not (
    public.is_assigned_task_worker(target_task_id)
    and task_record.status in ('in_progress', 'rejected')
    and exists (
      select 1 from public.employees where id = task_record.assigned_employee_id
        and is_active and department = 'maintenance'
    )
  ) then raise exception 'Only the assigned maintenance worker may record repair details' using errcode = '42501'; end if;
  if greatest(
    char_length(coalesce(new_diagnostic_notes, '')), char_length(coalesce(new_work_performed, ''))
  ) > 5000 or char_length(coalesce(new_parts_notes, '')) > 3000
    or char_length(coalesce(new_resolution_summary, '')) > 3000
  then raise exception 'Repair notes are too long' using errcode = '23514'; end if;

  perform set_config('app.maintenance_issue_id', issue_record.id::text, true);
  update public.maintenance_issues set
    diagnostic_notes = nullif(btrim(new_diagnostic_notes), ''),
    work_performed = nullif(btrim(new_work_performed), ''),
    parts_notes = nullif(btrim(new_parts_notes), ''),
    resolution_summary = nullif(btrim(new_resolution_summary), '')
  where id = issue_record.id;
  perform set_config('app.maintenance_issue_id', '', true);
end;
$$;

create or replace function public.transition_maintenance_issue(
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
  issue_record public.maintenance_issues%rowtype;
  task_record public.tasks%rowtype;
  replacement_status public.apartment_status;
begin
  select * into issue_record from public.maintenance_issues where task_id = target_task_id;
  select * into task_record from public.tasks where id = target_task_id for update;
  if issue_record.id is null or task_record.id is null then
    raise exception 'Maintenance issue is unavailable' using errcode = '42501';
  end if;
  if next_status = 'rejected' and char_length(btrim(coalesce(transition_note, ''))) = 0 then
    raise exception 'A rejection reason is required' using errcode = '23514';
  end if;
  if next_status = 'review' and char_length(btrim(coalesce(issue_record.resolution_summary, ''))) = 0 then
    raise exception 'Add a repair resolution summary before review' using errcode = '23514';
  end if;
  if next_status = 'review' and (
    issue_record.operational_impact = 'out_of_service' or issue_record.severity = 'critical'
  ) and not exists (
    select 1 from public.task_attachments
    where task_id = target_task_id and maintenance_context = 'repaired_condition'
  ) then raise exception 'Add repaired-condition evidence before review' using errcode = '23514'; end if;
  if next_status in ('completed', 'rejected', 'cancelled') and not public.can_manage_operations() then
    raise exception 'Only management can verify or cancel maintenance work' using errcode = '42501';
  end if;

  if next_status in ('completed', 'cancelled') and issue_record.operational_impact = 'out_of_service'
    and issue_record.apartment_id is not null
  then
    if next_status = 'cancelled' and task_record.status <> 'todo' and not exists (
      select 1 from public.housekeeping_jobs job
      join public.tasks housekeeping_task on housekeeping_task.id = job.task_id
      where job.apartment_id = issue_record.apartment_id
        and housekeeping_task.status not in ('completed', 'cancelled')
    ) then
      replacement_status := 'cleaning_required';
    else
      replacement_status := public.maintenance_restoration_status(issue_record.apartment_id);
    end if;
  end if;

  perform set_config('app.maintenance_task_id', target_task_id::text, true);
  update public.tasks set status = next_status where id = target_task_id;
  perform set_config('app.maintenance_task_id', '', true);

  if next_status = 'completed' then
    perform set_config('app.maintenance_issue_id', issue_record.id::text, true);
    update public.maintenance_issues set verified_by = (select auth.uid()), verified_at = now(), closed_at = now()
      where id = issue_record.id;
    perform set_config('app.maintenance_issue_id', '', true);
  elsif next_status = 'cancelled' then
    perform set_config('app.maintenance_issue_id', issue_record.id::text, true);
    update public.maintenance_issues set closed_at = now() where id = issue_record.id;
    perform set_config('app.maintenance_issue_id', '', true);
  end if;

  if next_status in ('completed', 'cancelled') and issue_record.operational_impact = 'out_of_service'
    and issue_record.apartment_id is not null and not exists (
      select 1 from public.maintenance_issues other
      join public.tasks task on task.id = other.task_id
      where other.apartment_id = issue_record.apartment_id and other.task_id <> target_task_id
        and other.operational_impact = 'out_of_service' and task.status not in ('completed', 'cancelled')
    )
  then
    perform set_config('app.maintenance_apartment_id', issue_record.apartment_id::text, true);
    update public.apartments set status = replacement_status where id = issue_record.apartment_id;
    perform set_config('app.maintenance_apartment_id', '', true);
  end if;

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
  if public.maintenance_task_id(target_task_id) then
    raise exception 'Use the maintenance workflow for this task' using errcode = '42501';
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

-- Housekeeping can keep progressing while an apartment remains held by blocking maintenance.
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
  blocked boolean;
begin
  select * into job_record from public.housekeeping_jobs where task_id = target_task_id;
  select * into task_record from public.tasks where id = target_task_id for update;
  if job_record.id is null or task_record.id is null then raise exception 'Housekeeping job is unavailable' using errcode = '42501'; end if;
  if next_status = 'rejected' and char_length(btrim(coalesce(transition_note, ''))) = 0 then raise exception 'A rejection reason is required' using errcode = '23514'; end if;
  if next_status = 'review' and job_record.requires_final_photo and not exists (
    select 1 from public.task_attachments where task_id = target_task_id and housekeeping_context = 'final_condition'
  ) then raise exception 'Add a final-condition image before submitting for inspection' using errcode = '23514'; end if;
  if next_status in ('completed', 'rejected') and not public.can_manage_operations() then raise exception 'Only management can inspect housekeeping work' using errcode = '42501'; end if;
  select exists (
    select 1 from public.maintenance_issues issue join public.tasks task on task.id = issue.task_id
    where issue.apartment_id = job_record.apartment_id and issue.operational_impact = 'out_of_service'
      and task.status not in ('completed', 'cancelled')
  ) into blocked;

  perform set_config('app.housekeeping_task_id', target_task_id::text, true);
  update public.tasks set status = next_status where id = target_task_id;
  if not blocked then
    perform set_config('app.housekeeping_apartment_id', job_record.apartment_id::text, true);
    if next_status = 'in_progress' then update public.apartments set status = 'cleaning' where id = job_record.apartment_id;
    elsif next_status = 'review' then update public.apartments set status = 'inspection' where id = job_record.apartment_id;
    elsif next_status = 'completed' then update public.apartments set status = 'ready' where id = job_record.apartment_id;
    elsif next_status = 'rejected' then update public.apartments set status = 'cleaning_required' where id = job_record.apartment_id;
    elsif next_status = 'cancelled' then update public.apartments set status = case when task_record.status = 'todo' then job_record.previous_apartment_status else 'cleaning_required'::public.apartment_status end where id = job_record.apartment_id;
    end if;
    perform set_config('app.housekeeping_apartment_id', '', true);
  end if;
  if next_status = 'completed' then
    perform set_config('app.housekeeping_inspection_job_id', job_record.id::text, true);
    update public.housekeeping_jobs set inspected_by = (select auth.uid()), inspected_at = now() where id = job_record.id;
    perform set_config('app.housekeeping_inspection_job_id', '', true);
  end if;
  perform set_config('app.housekeeping_task_id', '', true);
  if char_length(btrim(coalesce(transition_note, ''))) > 0 then
    insert into public.task_comments (task_id, author_user_id, body) values (target_task_id, (select auth.uid()), btrim(transition_note));
  end if;
end;
$$;

revoke all on function public.create_maintenance_issue(text, text, uuid, text, public.maintenance_category, public.maintenance_severity, public.maintenance_impact, public.task_priority, uuid, timestamptz, uuid) from public;
revoke all on function public.update_maintenance_issue(uuid, public.maintenance_category, public.maintenance_severity, public.maintenance_impact, public.task_priority, uuid, timestamptz) from public;
revoke all on function public.update_maintenance_work(uuid, text, text, text, text) from public;
revoke all on function public.transition_maintenance_issue(uuid, public.task_status, text) from public;
grant execute on function public.create_maintenance_issue(text, text, uuid, text, public.maintenance_category, public.maintenance_severity, public.maintenance_impact, public.task_priority, uuid, timestamptz, uuid) to authenticated;
grant execute on function public.update_maintenance_issue(uuid, public.maintenance_category, public.maintenance_severity, public.maintenance_impact, public.task_priority, uuid, timestamptz) to authenticated;
grant execute on function public.update_maintenance_work(uuid, text, text, text, text) to authenticated;
grant execute on function public.transition_maintenance_issue(uuid, public.task_status, text) to authenticated;

alter table public.maintenance_issues enable row level security;
create policy "authorized users can read maintenance issues"
on public.maintenance_issues for select to authenticated
using (
  public.can_access_maintenance_issue(id)
);
create policy "management can create maintenance issues"
on public.maintenance_issues for insert to authenticated
with check (public.can_manage_operations());
create policy "management can update maintenance issues"
on public.maintenance_issues for update to authenticated
using (public.can_manage_operations()) with check (public.can_manage_operations());

revoke all on public.maintenance_issues from anon;
grant select, insert, update on public.maintenance_issues to authenticated;
grant all on public.maintenance_issues to service_role;

create trigger maintenance_issues_audit
after insert or update or delete on public.maintenance_issues
for each row execute function public.write_audit_log();
