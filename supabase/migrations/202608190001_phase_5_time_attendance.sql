-- Phase 5 — Time & Attendance
-- Operational timezone is Europe/Vienna. All moments are stored as timestamptz (UTC
-- internally); business dates are derived by converting to the configured timezone.
-- Normal employee clock actions take their time from clock_timestamp() inside
-- SECURITY DEFINER RPCs, never from a client-supplied value. clock_timestamp() is
-- used rather than now() so each event records the real moment it happened instead
-- of the enclosing transaction's start time. Manager corrections accept an explicit
-- moment but require a reason and are recorded with before/after snapshots.

create extension if not exists btree_gist with schema extensions;

create type public.work_schedule_status as enum ('scheduled', 'cancelled');
create type public.attendance_session_status as enum ('open', 'on_break', 'closed');
create type public.attendance_source as enum ('employee', 'manager_correction');
create type public.timesheet_status as enum ('open', 'submitted', 'approved', 'returned');
create type public.attendance_event_type as enum (
  'clocked_in', 'break_started', 'break_ended', 'clocked_out',
  'session_corrected', 'break_corrected', 'missing_punch_resolved',
  'timesheet_submitted', 'timesheet_approved', 'timesheet_returned', 'timesheet_reopened',
  'schedule_created', 'schedule_updated', 'schedule_cancelled', 'settings_updated'
);

-- Minimal company-policy configuration. Grace values are explicit operational policy,
-- not a legal or payroll determination.
create table public.attendance_settings (
  id boolean primary key default true check (id),
  timezone text not null default 'Europe/Vienna' check (char_length(timezone) between 1 and 64),
  late_grace_minutes integer not null default 5 check (late_grace_minutes between 0 and 120),
  early_departure_grace_minutes integer not null default 5 check (early_departure_grace_minutes between 0 and 120),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.attendance_settings (id) values (true);

create or replace function public.attendance_timezone()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select timezone from public.attendance_settings where id), 'Europe/Vienna');
$$;

create or replace function public.attendance_business_date(moment timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (moment at time zone public.attendance_timezone())::date;
$$;

-- Converts a 'YYYY-MM-DDTHH:MM' wall-clock value entered by a manager into an
-- absolute instant using the operational timezone, so the database remains the
-- single authority on timezone and DST conversion.
create or replace function public.attendance_local_to_instant(local_moment text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when local_moment is null or btrim(local_moment) = '' then null
    else (replace(btrim(local_moment), 'T', ' ')::timestamp) at time zone public.attendance_timezone()
  end;
$$;

create or replace function public.timesheet_period_start(target_date date)
returns date
language sql
immutable
set search_path = ''
as $$
  select target_date - (extract(isodow from target_date)::integer - 1);
$$;

create or replace function public.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id
  from public.employees
  where profile_id = (select auth.uid())
    and is_active;
$$;

-- Lightweight manager-defined schedule. Not a rota engine: no recurrence, no
-- availability, no shift exchange, no automatic assignment.
create table public.work_schedules (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  work_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unpaid_break_minutes integer not null default 0 check (unpaid_break_minutes between 0 and 480),
  notes text check (notes is null or char_length(notes) <= 1000),
  status public.work_schedule_status not null default 'scheduled',
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_schedules_end_after_start check (ends_at > starts_at),
  constraint work_schedules_max_span check (ends_at <= starts_at + interval '24 hours'),
  constraint work_schedules_break_fits
    check (unpaid_break_minutes * interval '1 minute' < ends_at - starts_at)
);

create index work_schedules_employee_idx on public.work_schedules (employee_id, work_date desc);
create index work_schedules_date_idx on public.work_schedules (work_date desc) where status = 'scheduled';

-- Overnight schedules are supported because starts_at/ends_at are absolute moments;
-- overlapping active schedules for one employee are rejected by the database.
alter table public.work_schedules
  add constraint work_schedules_no_overlap
  exclude using gist (
    employee_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status = 'scheduled');

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  work_date date not null,
  clocked_in_at timestamptz not null,
  clocked_out_at timestamptz,
  status public.attendance_session_status not null default 'open',
  source public.attendance_source not null default 'employee',
  schedule_id uuid references public.work_schedules (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_sessions_out_after_in
    check (clocked_out_at is null or clocked_out_at > clocked_in_at),
  constraint attendance_sessions_closed_consistency
    check ((status = 'closed') = (clocked_out_at is not null)),
  constraint attendance_sessions_max_span
    check (clocked_out_at is null or clocked_out_at <= clocked_in_at + interval '24 hours')
);

-- At most one open session per employee, regardless of calendar day.
create unique index attendance_sessions_single_open
  on public.attendance_sessions (employee_id)
  where status in ('open', 'on_break');
create index attendance_sessions_employee_idx
  on public.attendance_sessions (employee_id, clocked_in_at desc);
create index attendance_sessions_date_idx on public.attendance_sessions (work_date desc);

create table public.attendance_breaks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  source public.attendance_source not null default 'employee',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_breaks_end_after_start check (ended_at is null or ended_at > started_at)
);

create unique index attendance_breaks_single_open
  on public.attendance_breaks (session_id)
  where ended_at is null;
create index attendance_breaks_session_idx on public.attendance_breaks (session_id, started_at);

create table public.timesheets (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status public.timesheet_status not null default 'open',
  submitted_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, period_start),
  constraint timesheets_weekly_period check (period_end = period_start + 6),
  constraint timesheets_period_is_monday check (extract(isodow from period_start) = 1),
  constraint timesheets_submitted_consistency check ((submitted_by is null) = (submitted_at is null)),
  constraint timesheets_reviewed_consistency check ((reviewed_by is null) = (reviewed_at is null))
);

create index timesheets_employee_idx on public.timesheets (employee_id, period_start desc);
create index timesheets_review_idx on public.timesheets (status, period_start desc);

-- Append-only attendance history. Deliberately separate from task_activity so
-- attendance semantics never mix with operational task semantics.
-- Identifiers are stored without foreign keys, matching `audit_log`: an append-only
-- history must survive deletion of the record it describes, and a referential action
-- such as ON DELETE SET NULL would itself be a forbidden rewrite of history.
create table public.attendance_events (
  id bigint generated always as identity primary key,
  employee_id uuid not null,
  session_id uuid,
  timesheet_id uuid,
  event_type public.attendance_event_type not null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  reason text check (reason is null or char_length(reason) <= 1000),
  old_data jsonb,
  new_data jsonb,
  occurred_at timestamptz not null default now()
);

create index attendance_events_employee_idx on public.attendance_events (employee_id, occurred_at desc);
create index attendance_events_session_idx on public.attendance_events (session_id, occurred_at);

create trigger attendance_settings_set_updated_at
before update on public.attendance_settings
for each row execute function public.set_updated_at();
create trigger work_schedules_set_updated_at
before update on public.work_schedules
for each row execute function public.set_updated_at();
create trigger attendance_sessions_set_updated_at
before update on public.attendance_sessions
for each row execute function public.set_updated_at();
create trigger attendance_breaks_set_updated_at
before update on public.attendance_breaks
for each row execute function public.set_updated_at();
create trigger timesheets_set_updated_at
before update on public.timesheets
for each row execute function public.set_updated_at();

create or replace function public.block_attendance_event_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Attendance history is append-only' using errcode = '42501';
end;
$$;

create trigger attendance_events_immutable
before update or delete on public.attendance_events
for each row execute function public.block_attendance_event_mutation();

-- ---------------------------------------------------------------------------
-- Trusted clock workflow. Employee-facing actions never accept a client moment.
-- ---------------------------------------------------------------------------

create or replace function public.attendance_actor_employee()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  resolved uuid;
begin
  if not public.is_active_user() then
    raise exception 'Only an active user can record attendance' using errcode = '42501';
  end if;
  select id into resolved
  from public.employees
  where profile_id = (select auth.uid()) and is_active;
  if resolved is null then
    raise exception 'Only an active linked employee can record attendance' using errcode = '42501';
  end if;
  return resolved;
end;
$$;

create or replace function public.attendance_open_session(target_employee_id uuid)
returns public.attendance_sessions
language sql
stable
security definer
set search_path = ''
as $$
  select *
  from public.attendance_sessions
  where employee_id = target_employee_id and status in ('open', 'on_break')
  limit 1;
$$;

create or replace function public.attendance_clock_in()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_employee uuid := public.attendance_actor_employee();
  moment timestamptz := clock_timestamp();
  matched_schedule uuid;
  new_session_id uuid;
begin
  if exists (
    select 1 from public.attendance_sessions
    where employee_id = actor_employee and status in ('open', 'on_break')
  ) then
    raise exception 'You are already clocked in' using errcode = '23505';
  end if;

  select id into matched_schedule
  from public.work_schedules
  where employee_id = actor_employee
    and status = 'scheduled'
    and moment >= starts_at - interval '6 hours'
    and moment <= ends_at + interval '6 hours'
  order by abs(extract(epoch from (starts_at - moment)))
  limit 1;

  insert into public.attendance_sessions (
    employee_id, work_date, clocked_in_at, status, source, schedule_id
  ) values (
    actor_employee, public.attendance_business_date(moment), moment, 'open', 'employee', matched_schedule
  ) returning id into new_session_id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, new_data
  ) values (
    actor_employee, new_session_id, 'clocked_in', (select auth.uid()),
    jsonb_build_object('clocked_in_at', moment, 'schedule_id', matched_schedule)
  );
  return new_session_id;
end;
$$;

create or replace function public.attendance_start_break()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_employee uuid := public.attendance_actor_employee();
  moment timestamptz := clock_timestamp();
  session_record public.attendance_sessions%rowtype;
  new_break_id uuid;
begin
  select * into session_record
  from public.attendance_sessions
  where employee_id = actor_employee and status in ('open', 'on_break')
  for update;
  if session_record.id is null then
    raise exception 'Clock in before starting a break' using errcode = '23514';
  end if;
  if session_record.status = 'on_break' then
    raise exception 'You are already on a break' using errcode = '23514';
  end if;

  insert into public.attendance_breaks (session_id, started_at, source)
  values (session_record.id, moment, 'employee')
  returning id into new_break_id;

  update public.attendance_sessions set status = 'on_break' where id = session_record.id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, new_data
  ) values (
    actor_employee, session_record.id, 'break_started', (select auth.uid()),
    jsonb_build_object('break_id', new_break_id, 'started_at', moment)
  );
  return new_break_id;
end;
$$;

create or replace function public.attendance_end_break()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_employee uuid := public.attendance_actor_employee();
  moment timestamptz := clock_timestamp();
  session_record public.attendance_sessions%rowtype;
  break_record public.attendance_breaks%rowtype;
begin
  select * into session_record
  from public.attendance_sessions
  where employee_id = actor_employee and status in ('open', 'on_break')
  for update;
  if session_record.id is null then
    raise exception 'You are not clocked in' using errcode = '23514';
  end if;
  select * into break_record
  from public.attendance_breaks
  where session_id = session_record.id and ended_at is null
  for update;
  if break_record.id is null then
    raise exception 'No break is currently running' using errcode = '23514';
  end if;

  update public.attendance_breaks set ended_at = moment where id = break_record.id;
  update public.attendance_sessions set status = 'open' where id = session_record.id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, new_data
  ) values (
    actor_employee, session_record.id, 'break_ended', (select auth.uid()),
    jsonb_build_object('break_id', break_record.id, 'started_at', break_record.started_at, 'ended_at', moment)
  );
end;
$$;

-- Clocking out while a break is running is rejected rather than silently closing
-- the break. This behaviour is deliberate and covered by tests.
create or replace function public.attendance_clock_out()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_employee uuid := public.attendance_actor_employee();
  moment timestamptz := clock_timestamp();
  session_record public.attendance_sessions%rowtype;
begin
  select * into session_record
  from public.attendance_sessions
  where employee_id = actor_employee and status in ('open', 'on_break')
  for update;
  if session_record.id is null then
    raise exception 'You are not clocked in' using errcode = '23514';
  end if;
  if session_record.status = 'on_break' then
    raise exception 'End your break before clocking out' using errcode = '23514';
  end if;

  update public.attendance_sessions
  set clocked_out_at = moment, status = 'closed'
  where id = session_record.id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, new_data
  ) values (
    actor_employee, session_record.id, 'clocked_out', (select auth.uid()),
    jsonb_build_object('clocked_in_at', session_record.clocked_in_at, 'clocked_out_at', moment)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Manager-defined schedules. Local wall-clock input is converted in the business
-- timezone so overnight work and DST transitions resolve correctly.
-- ---------------------------------------------------------------------------

create or replace function public.create_work_schedule(
  target_employee_id uuid,
  target_date date,
  start_local time,
  end_local time,
  break_minutes integer default 0,
  schedule_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  zone text := public.attendance_timezone();
  starts timestamptz;
  ends timestamptz;
  new_schedule_id uuid;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can manage schedules' using errcode = '42501';
  end if;
  if not exists (select 1 from public.employees where id = target_employee_id and is_active) then
    raise exception 'Choose an active employee' using errcode = '23514';
  end if;
  if coalesce(break_minutes, 0) < 0 then
    raise exception 'Break allowance cannot be negative' using errcode = '23514';
  end if;
  if end_local = start_local then
    raise exception 'Scheduled end must be after scheduled start' using errcode = '23514';
  end if;

  starts := (target_date + start_local) at time zone zone;
  ends := (case when end_local <= start_local then target_date + 1 else target_date end + end_local) at time zone zone;
  if ends <= starts then
    raise exception 'Scheduled end must be after scheduled start' using errcode = '23514';
  end if;

  insert into public.work_schedules (
    employee_id, work_date, starts_at, ends_at, unpaid_break_minutes, notes, created_by
  ) values (
    target_employee_id, target_date, starts, ends, coalesce(break_minutes, 0),
    nullif(btrim(coalesce(schedule_notes, '')), ''), (select auth.uid())
  ) returning id into new_schedule_id;

  insert into public.attendance_events (
    employee_id, event_type, actor_user_id, new_data
  ) values (
    target_employee_id, 'schedule_created', (select auth.uid()),
    jsonb_build_object('schedule_id', new_schedule_id, 'work_date', target_date,
                       'starts_at', starts, 'ends_at', ends, 'unpaid_break_minutes', coalesce(break_minutes, 0))
  );
  return new_schedule_id;
end;
$$;

create or replace function public.cancel_work_schedule(target_schedule_id uuid, cancel_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  schedule_record public.work_schedules%rowtype;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can manage schedules' using errcode = '42501';
  end if;
  select * into schedule_record from public.work_schedules where id = target_schedule_id for update;
  if schedule_record.id is null then
    raise exception 'The schedule is unavailable' using errcode = '42501';
  end if;
  if schedule_record.status = 'cancelled' then
    raise exception 'The schedule is already cancelled' using errcode = '23514';
  end if;

  update public.work_schedules set status = 'cancelled' where id = target_schedule_id;

  insert into public.attendance_events (
    employee_id, event_type, actor_user_id, reason, old_data, new_data
  ) values (
    schedule_record.employee_id, 'schedule_cancelled', (select auth.uid()),
    nullif(btrim(coalesce(cancel_reason, '')), ''),
    jsonb_build_object('schedule_id', target_schedule_id, 'status', 'scheduled'),
    jsonb_build_object('schedule_id', target_schedule_id, 'status', 'cancelled')
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Manager corrections. Reason required; original values preserved in the
-- append-only event history; approved periods must be reopened first.
-- ---------------------------------------------------------------------------

create or replace function public.attendance_period_status(target_employee_id uuid, target_date date)
returns public.timesheet_status
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select status from public.timesheets
     where employee_id = target_employee_id
       and period_start = public.timesheet_period_start(target_date)),
    'open'::public.timesheet_status
  );
$$;

create or replace function public.attendance_correction_guard(
  target_employee_id uuid,
  target_date date,
  correction_reason text
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_profile uuid;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can correct attendance' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(correction_reason, ''))) < 5 then
    raise exception 'A correction reason is required' using errcode = '23514';
  end if;
  select profile_id into target_profile from public.employees where id = target_employee_id;
  if target_profile is not null and target_profile = (select auth.uid()) and not public.is_owner_admin() then
    raise exception 'You cannot correct your own attendance record' using errcode = '42501';
  end if;
  if public.attendance_period_status(target_employee_id, target_date) = 'approved' then
    raise exception 'Reopen the approved timesheet before correcting this record' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.correct_attendance_session(
  target_session_id uuid,
  new_clocked_in_local text,
  new_clocked_out_local text,
  correction_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_record public.attendance_sessions%rowtype;
  next_status public.attendance_session_status;
  new_clocked_in_at timestamptz := public.attendance_local_to_instant(new_clocked_in_local);
  new_clocked_out_at timestamptz := public.attendance_local_to_instant(new_clocked_out_local);
begin
  select * into session_record from public.attendance_sessions where id = target_session_id for update;
  if session_record.id is null then
    raise exception 'The attendance record is unavailable' using errcode = '42501';
  end if;
  perform public.attendance_correction_guard(session_record.employee_id, session_record.work_date, correction_reason);

  if new_clocked_in_at is null then
    raise exception 'A clock-in time is required' using errcode = '23514';
  end if;
  if new_clocked_out_at is not null and new_clocked_out_at <= new_clocked_in_at then
    raise exception 'Clock-out must be after clock-in' using errcode = '23514';
  end if;
  if new_clocked_out_at is not null and new_clocked_out_at > new_clocked_in_at + interval '24 hours' then
    raise exception 'A corrected session cannot exceed 24 hours' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.attendance_breaks
    where session_id = target_session_id
      and (started_at < new_clocked_in_at
        or (new_clocked_out_at is not null and coalesce(ended_at, started_at) > new_clocked_out_at))
  ) then
    raise exception 'Correct the recorded breaks before moving the session outside them' using errcode = '23514';
  end if;

  next_status := case when new_clocked_out_at is null then 'open'::public.attendance_session_status
                      else 'closed'::public.attendance_session_status end;

  update public.attendance_sessions
  set clocked_in_at = new_clocked_in_at,
      clocked_out_at = new_clocked_out_at,
      status = next_status,
      source = 'manager_correction',
      work_date = public.attendance_business_date(new_clocked_in_at)
  where id = target_session_id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, reason, old_data, new_data
  ) values (
    session_record.employee_id, target_session_id,
    case when session_record.clocked_out_at is null and new_clocked_out_at is not null
         then 'missing_punch_resolved'::public.attendance_event_type
         else 'session_corrected'::public.attendance_event_type end,
    (select auth.uid()), btrim(correction_reason),
    jsonb_build_object('clocked_in_at', session_record.clocked_in_at,
                       'clocked_out_at', session_record.clocked_out_at,
                       'status', session_record.status),
    jsonb_build_object('clocked_in_at', new_clocked_in_at,
                       'clocked_out_at', new_clocked_out_at,
                       'status', next_status)
  );
end;
$$;

create or replace function public.correct_attendance_break(
  target_break_id uuid,
  new_started_local text,
  new_ended_local text,
  correction_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  break_record public.attendance_breaks%rowtype;
  session_record public.attendance_sessions%rowtype;
  new_started_at timestamptz := public.attendance_local_to_instant(new_started_local);
  new_ended_at timestamptz := public.attendance_local_to_instant(new_ended_local);
begin
  select * into break_record from public.attendance_breaks where id = target_break_id for update;
  if break_record.id is null then
    raise exception 'The break record is unavailable' using errcode = '42501';
  end if;
  select * into session_record from public.attendance_sessions where id = break_record.session_id for update;
  perform public.attendance_correction_guard(session_record.employee_id, session_record.work_date, correction_reason);

  if new_started_at is null or new_ended_at is null then
    raise exception 'A corrected break needs a start and an end' using errcode = '23514';
  end if;
  if new_ended_at <= new_started_at then
    raise exception 'Break end must be after break start' using errcode = '23514';
  end if;
  if new_started_at < session_record.clocked_in_at
    or (session_record.clocked_out_at is not null and new_ended_at > session_record.clocked_out_at) then
    raise exception 'A break must stay inside its attendance session' using errcode = '23514';
  end if;

  update public.attendance_breaks
  set started_at = new_started_at, ended_at = new_ended_at, source = 'manager_correction'
  where id = target_break_id;

  if session_record.status = 'on_break' then
    update public.attendance_sessions set status = 'open' where id = session_record.id;
  end if;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, reason, old_data, new_data
  ) values (
    session_record.employee_id, session_record.id, 'break_corrected', (select auth.uid()),
    btrim(correction_reason),
    jsonb_build_object('break_id', target_break_id, 'started_at', break_record.started_at, 'ended_at', break_record.ended_at),
    jsonb_build_object('break_id', target_break_id, 'started_at', new_started_at, 'ended_at', new_ended_at)
  );
end;
$$;

create or replace function public.create_corrected_attendance_session(
  target_employee_id uuid,
  new_clocked_in_local text,
  new_clocked_out_local text,
  correction_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_session_id uuid;
  business date;
  new_clocked_in_at timestamptz := public.attendance_local_to_instant(new_clocked_in_local);
  new_clocked_out_at timestamptz := public.attendance_local_to_instant(new_clocked_out_local);
begin
  if new_clocked_in_at is null then
    raise exception 'A clock-in time is required' using errcode = '23514';
  end if;
  business := public.attendance_business_date(new_clocked_in_at);
  perform public.attendance_correction_guard(target_employee_id, business, correction_reason);
  if not exists (select 1 from public.employees where id = target_employee_id and is_active) then
    raise exception 'Choose an active employee' using errcode = '23514';
  end if;
  if new_clocked_out_at is null or new_clocked_out_at <= new_clocked_in_at then
    raise exception 'Clock-out must be after clock-in' using errcode = '23514';
  end if;
  if new_clocked_out_at > new_clocked_in_at + interval '24 hours' then
    raise exception 'A corrected session cannot exceed 24 hours' using errcode = '23514';
  end if;

  insert into public.attendance_sessions (
    employee_id, work_date, clocked_in_at, clocked_out_at, status, source
  ) values (
    target_employee_id, business, new_clocked_in_at, new_clocked_out_at, 'closed', 'manager_correction'
  ) returning id into new_session_id;

  insert into public.attendance_events (
    employee_id, session_id, event_type, actor_user_id, reason, new_data
  ) values (
    target_employee_id, new_session_id, 'missing_punch_resolved', (select auth.uid()), btrim(correction_reason),
    jsonb_build_object('clocked_in_at', new_clocked_in_at, 'clocked_out_at', new_clocked_out_at, 'source', 'manager_correction')
  );
  return new_session_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Weekly timesheets: open -> submitted -> approved, with return and reopen.
-- ---------------------------------------------------------------------------

create or replace function public.timesheet_blocking_exceptions(target_employee_id uuid, period date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.attendance_sessions session
  where session.employee_id = target_employee_id
    and session.work_date between period and period + 6
    and (
      session.status in ('open', 'on_break')
      or exists (
        select 1 from public.attendance_breaks brk
        where brk.session_id = session.id and brk.ended_at is null
      )
    );
$$;

create or replace function public.ensure_timesheet(target_employee_id uuid, period date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved uuid;
begin
  select id into resolved from public.timesheets
  where employee_id = target_employee_id and period_start = period;
  if resolved is not null then return resolved; end if;
  insert into public.timesheets (employee_id, period_start, period_end)
  values (target_employee_id, period, period + 6)
  on conflict (employee_id, period_start) do nothing
  returning id into resolved;
  if resolved is null then
    select id into resolved from public.timesheets
    where employee_id = target_employee_id and period_start = period;
  end if;
  return resolved;
end;
$$;

create or replace function public.submit_timesheet(target_period date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_employee uuid := public.attendance_actor_employee();
  period date := public.timesheet_period_start(target_period);
  timesheet_record public.timesheets%rowtype;
  resolved uuid;
begin
  if period > public.attendance_business_date(now()) then
    raise exception 'A future week cannot be submitted' using errcode = '23514';
  end if;
  if public.timesheet_blocking_exceptions(actor_employee, period) > 0 then
    raise exception 'Resolve open sessions or breaks before submitting this week' using errcode = '23514';
  end if;
  resolved := public.ensure_timesheet(actor_employee, period);
  select * into timesheet_record from public.timesheets where id = resolved for update;
  if timesheet_record.status not in ('open', 'returned') then
    raise exception 'This week has already been submitted' using errcode = '23514';
  end if;

  update public.timesheets
  set status = 'submitted', submitted_by = (select auth.uid()), submitted_at = now(),
      reviewed_by = null, reviewed_at = null
  where id = resolved;

  insert into public.attendance_events (
    employee_id, timesheet_id, event_type, actor_user_id, old_data, new_data
  ) values (
    actor_employee, resolved, 'timesheet_submitted', (select auth.uid()),
    jsonb_build_object('status', timesheet_record.status),
    jsonb_build_object('status', 'submitted', 'period_start', period)
  );
  return resolved;
end;
$$;

create or replace function public.review_timesheet(
  target_employee_id uuid,
  target_period date,
  review_action text,
  note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  period date := public.timesheet_period_start(target_period);
  timesheet_record public.timesheets%rowtype;
  target_profile uuid;
  resolved uuid;
  next_status public.timesheet_status;
  event_kind public.attendance_event_type;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can review timesheets' using errcode = '42501';
  end if;
  if review_action not in ('approve', 'return', 'reopen') then
    raise exception 'Unsupported timesheet action' using errcode = '23514';
  end if;
  select profile_id into target_profile from public.employees where id = target_employee_id;
  if target_profile is not null and target_profile = (select auth.uid()) then
    raise exception 'You cannot review your own timesheet' using errcode = '42501';
  end if;

  resolved := public.ensure_timesheet(target_employee_id, period);
  select * into timesheet_record from public.timesheets where id = resolved for update;

  if review_action = 'approve' then
    if timesheet_record.status <> 'submitted' then
      raise exception 'Only a submitted week can be approved' using errcode = '23514';
    end if;
    if public.timesheet_blocking_exceptions(target_employee_id, period) > 0 then
      raise exception 'Resolve open sessions or breaks before approving this week' using errcode = '23514';
    end if;
    next_status := 'approved'; event_kind := 'timesheet_approved';
  elsif review_action = 'return' then
    if timesheet_record.status <> 'submitted' then
      raise exception 'Only a submitted week can be returned' using errcode = '23514';
    end if;
    if char_length(btrim(coalesce(note, ''))) < 5 then
      raise exception 'Explain what the employee should correct' using errcode = '23514';
    end if;
    next_status := 'returned'; event_kind := 'timesheet_returned';
  else
    if timesheet_record.status <> 'approved' then
      raise exception 'Only an approved week can be reopened' using errcode = '23514';
    end if;
    if char_length(btrim(coalesce(note, ''))) < 5 then
      raise exception 'Record why this approved week is being reopened' using errcode = '23514';
    end if;
    next_status := 'open'; event_kind := 'timesheet_reopened';
  end if;

  update public.timesheets
  set status = next_status,
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_note = nullif(btrim(coalesce(note, '')), '')
  where id = resolved;

  insert into public.attendance_events (
    employee_id, timesheet_id, event_type, actor_user_id, reason, old_data, new_data
  ) values (
    target_employee_id, resolved, event_kind, (select auth.uid()),
    nullif(btrim(coalesce(note, '')), ''),
    jsonb_build_object('status', timesheet_record.status),
    jsonb_build_object('status', next_status, 'period_start', period)
  );
end;
$$;

create or replace function public.update_attendance_settings(
  late_minutes integer,
  early_minutes integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.attendance_settings%rowtype;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can change attendance settings' using errcode = '42501';
  end if;
  if late_minutes is null or late_minutes < 0 or late_minutes > 120
    or early_minutes is null or early_minutes < 0 or early_minutes > 120 then
    raise exception 'Grace values must be between 0 and 120 minutes' using errcode = '23514';
  end if;
  select * into previous from public.attendance_settings where id for update;

  update public.attendance_settings
  set late_grace_minutes = late_minutes,
      early_departure_grace_minutes = early_minutes,
      updated_by = (select auth.uid())
  where id;

  insert into public.attendance_events (
    employee_id, event_type, actor_user_id, old_data, new_data
  )
  select employee.id, 'settings_updated', (select auth.uid()),
         jsonb_build_object('late_grace_minutes', previous.late_grace_minutes,
                            'early_departure_grace_minutes', previous.early_departure_grace_minutes),
         jsonb_build_object('late_grace_minutes', late_minutes,
                            'early_departure_grace_minutes', early_minutes)
  from public.employees employee
  where employee.profile_id = (select auth.uid())
  limit 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- Audit, RLS, and grants. Application roles receive SELECT only: every Phase 5
-- write goes through a SECURITY DEFINER workflow function.
-- ---------------------------------------------------------------------------

create or replace function public.write_attendance_settings_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (actor_user_id, table_name, record_id, action, old_data, new_data)
  values (
    (select auth.uid()), 'attendance_settings',
    '00000000-0000-4000-8000-000000000005'::uuid, tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );
  return coalesce(new, old);
end;
$$;

create trigger attendance_settings_audit
after update or delete on public.attendance_settings
for each row execute function public.write_attendance_settings_audit();

create trigger work_schedules_audit
after insert or update or delete on public.work_schedules
for each row execute function public.write_audit_log();
create trigger attendance_sessions_audit
after insert or update or delete on public.attendance_sessions
for each row execute function public.write_audit_log();
create trigger attendance_breaks_audit
after insert or update or delete on public.attendance_breaks
for each row execute function public.write_audit_log();
create trigger timesheets_audit
after insert or update or delete on public.timesheets
for each row execute function public.write_audit_log();

revoke all on function public.attendance_timezone() from public;
revoke all on function public.attendance_business_date(timestamptz) from public;
revoke all on function public.timesheet_period_start(date) from public;
revoke all on function public.current_employee_id() from public;
revoke all on function public.attendance_actor_employee() from public;
revoke all on function public.attendance_open_session(uuid) from public;
revoke all on function public.attendance_clock_in() from public;
revoke all on function public.attendance_start_break() from public;
revoke all on function public.attendance_end_break() from public;
revoke all on function public.attendance_clock_out() from public;
revoke all on function public.create_work_schedule(uuid, date, time, time, integer, text) from public;
revoke all on function public.cancel_work_schedule(uuid, text) from public;
revoke all on function public.attendance_period_status(uuid, date) from public;
revoke all on function public.attendance_correction_guard(uuid, date, text) from public;
revoke all on function public.attendance_local_to_instant(text) from public;
revoke all on function public.correct_attendance_session(uuid, text, text, text) from public;
revoke all on function public.correct_attendance_break(uuid, text, text, text) from public;
revoke all on function public.create_corrected_attendance_session(uuid, text, text, text) from public;
revoke all on function public.timesheet_blocking_exceptions(uuid, date) from public;
revoke all on function public.ensure_timesheet(uuid, date) from public;
revoke all on function public.submit_timesheet(date) from public;
revoke all on function public.review_timesheet(uuid, date, text, text) from public;
revoke all on function public.update_attendance_settings(integer, integer) from public;

-- Read helpers required by RLS policies and presentation, plus the guarded workflow RPCs.
grant execute on function public.attendance_timezone() to authenticated;
grant execute on function public.attendance_business_date(timestamptz) to authenticated;
grant execute on function public.timesheet_period_start(date) to authenticated;
grant execute on function public.current_employee_id() to authenticated;
grant execute on function public.attendance_clock_in() to authenticated;
grant execute on function public.attendance_start_break() to authenticated;
grant execute on function public.attendance_end_break() to authenticated;
grant execute on function public.attendance_clock_out() to authenticated;
grant execute on function public.create_work_schedule(uuid, date, time, time, integer, text) to authenticated;
grant execute on function public.cancel_work_schedule(uuid, text) to authenticated;
grant execute on function public.correct_attendance_session(uuid, text, text, text) to authenticated;
grant execute on function public.correct_attendance_break(uuid, text, text, text) to authenticated;
grant execute on function public.create_corrected_attendance_session(uuid, text, text, text) to authenticated;
grant execute on function public.submit_timesheet(date) to authenticated;
grant execute on function public.review_timesheet(uuid, date, text, text) to authenticated;
grant execute on function public.update_attendance_settings(integer, integer) to authenticated;

alter table public.attendance_settings enable row level security;
alter table public.work_schedules enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_breaks enable row level security;
alter table public.timesheets enable row level security;
alter table public.attendance_events enable row level security;

create policy "active staff can read attendance settings"
on public.attendance_settings for select to authenticated
using (public.is_active_user());

create policy "staff read own schedules and management reads all"
on public.work_schedules for select to authenticated
using (public.can_manage_operations() or employee_id = public.current_employee_id());

create policy "staff read own sessions and management reads all"
on public.attendance_sessions for select to authenticated
using (public.can_manage_operations() or employee_id = public.current_employee_id());

create policy "staff read own breaks and management reads all"
on public.attendance_breaks for select to authenticated
using (
  public.can_manage_operations()
  or exists (
    select 1 from public.attendance_sessions session
    where session.id = attendance_breaks.session_id
      and session.employee_id = public.current_employee_id()
  )
);

create policy "staff read own timesheets and management reads all"
on public.timesheets for select to authenticated
using (public.can_manage_operations() or employee_id = public.current_employee_id());

create policy "staff read own attendance history and management reads all"
on public.attendance_events for select to authenticated
using (public.can_manage_operations() or employee_id = public.current_employee_id());

revoke all on public.attendance_settings from anon;
revoke all on public.work_schedules from anon;
revoke all on public.attendance_sessions from anon;
revoke all on public.attendance_breaks from anon;
revoke all on public.timesheets from anon;
revoke all on public.attendance_events from anon;

grant select on public.attendance_settings, public.work_schedules, public.attendance_sessions,
  public.attendance_breaks, public.timesheets, public.attendance_events to authenticated;

grant all on public.attendance_settings, public.work_schedules, public.attendance_sessions,
  public.attendance_breaks, public.timesheets to service_role;
grant select, insert on public.attendance_events to service_role;
grant usage, select on all sequences in schema public to service_role;
