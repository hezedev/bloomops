create type public.task_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.task_status as enum (
  'todo',
  'in_progress',
  'review',
  'completed',
  'rejected',
  'cancelled'
);
create type public.task_activity_type as enum (
  'created',
  'assigned',
  'reassigned',
  'unassigned',
  'started',
  'submitted_review',
  'rejected',
  'reopened',
  'completed',
  'cancelled',
  'checklist_completed',
  'comment_added',
  'attachment_added'
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  instructions text check (instructions is null or char_length(instructions) <= 5000),
  apartment_id uuid references public.apartments (id) on delete set null,
  task_type text not null check (char_length(task_type) between 1 and 80),
  priority public.task_priority not null default 'normal',
  status public.task_status not null default 'todo',
  created_by uuid not null references public.profiles (id) on delete restrict,
  assigned_employee_id uuid references public.employees (id) on delete set null,
  due_at timestamptz,
  started_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_status_due_idx on public.tasks (status, due_at) where not is_archived;
create index tasks_assignee_idx on public.tasks (assigned_employee_id, status) where not is_archived;
create index tasks_apartment_idx on public.tasks (apartment_id, created_at desc);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 500),
  position integer not null default 0 check (position >= 0),
  is_required boolean not null default true,
  is_completed boolean not null default false,
  completed_at timestamptz,
  completed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, position)
);

create index task_checklist_task_idx
  on public.task_checklist_items (task_id, position);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_user_id uuid not null references public.profiles (id) on delete restrict,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index task_comments_task_idx on public.task_comments (task_id, created_at);

create table public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  uploader_user_id uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique check (char_length(storage_path) between 1 and 1000),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 5242880),
  created_at timestamptz not null default now()
);

create index task_attachments_task_idx on public.task_attachments (task_id, created_at);

create table public.task_activity (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  event_type public.task_activity_type not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index task_activity_task_idx on public.task_activity (task_id, created_at desc);

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create trigger task_checklist_items_set_updated_at
before update on public.task_checklist_items
for each row execute function public.set_updated_at();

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
    and is_active = true;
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
      )
  );
$$;

create or replace function public.is_assigned_task_worker(target_task_id uuid)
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
      and task.assigned_employee_id = public.current_employee_id()
  );
$$;

create or replace function public.is_valid_task_transition(
  previous_status public.task_status,
  next_status public.task_status
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when previous_status = next_status then true
    when previous_status = 'todo' and next_status in ('in_progress', 'cancelled') then true
    when previous_status = 'in_progress' and next_status in ('review', 'cancelled') then true
    when previous_status = 'review' and next_status in ('completed', 'rejected', 'cancelled') then true
    when previous_status = 'rejected' and next_status in ('in_progress', 'cancelled') then true
    else false
  end;
$$;

create or replace function public.task_required_checklist_complete(target_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1
    from public.task_checklist_items item
    where item.task_id = target_task_id
      and item.is_required = true
      and item.is_completed = false
  );
$$;

revoke all on function public.current_employee_id() from public;
revoke all on function public.can_access_task(uuid) from public;
revoke all on function public.is_assigned_task_worker(uuid) from public;
revoke all on function public.is_valid_task_transition(public.task_status, public.task_status) from public;
revoke all on function public.task_required_checklist_complete(uuid) from public;
grant execute on function public.current_employee_id() to authenticated;
grant execute on function public.can_access_task(uuid) to authenticated;
grant execute on function public.is_assigned_task_worker(uuid) to authenticated;
grant execute on function public.is_valid_task_transition(public.task_status, public.task_status) to authenticated;
grant execute on function public.task_required_checklist_complete(uuid) to authenticated;

create or replace function public.enforce_task_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  caller_is_manager boolean := public.can_manage_operations();
begin
  if new.assigned_employee_id is not null and not exists (
    select 1 from public.employees
    where id = new.assigned_employee_id and is_active = true
  ) then
    raise exception 'Tasks can only be assigned to active employees'
      using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if caller is not null and (not caller_is_manager or new.created_by is distinct from caller) then
      raise exception 'Only active management can create tasks for itself'
        using errcode = '42501';
    end if;
    if new.status <> 'todo' then
      raise exception 'New tasks must begin in To Do'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if old.status in ('completed', 'cancelled') and (
    old.title is distinct from new.title
    or old.instructions is distinct from new.instructions
    or old.apartment_id is distinct from new.apartment_id
    or old.task_type is distinct from new.task_type
    or old.priority is distinct from new.priority
    or old.status is distinct from new.status
    or old.created_by is distinct from new.created_by
    or old.assigned_employee_id is distinct from new.assigned_employee_id
    or old.due_at is distinct from new.due_at
  ) then
    raise exception 'Completed or cancelled tasks cannot be changed'
      using errcode = '23514';
  end if;

  if new.is_archived = true and new.status not in ('completed', 'cancelled') then
    raise exception 'Only completed or cancelled tasks can be archived'
      using errcode = '23514';
  end if;

  if caller is not null and not caller_is_manager then
    if not public.is_assigned_task_worker(old.id) then
      raise exception 'Only the assigned employee may update this task'
        using errcode = '42501';
    end if;

    if old.title is distinct from new.title
      or old.instructions is distinct from new.instructions
      or old.apartment_id is distinct from new.apartment_id
      or old.task_type is distinct from new.task_type
      or old.priority is distinct from new.priority
      or old.created_by is distinct from new.created_by
      or old.assigned_employee_id is distinct from new.assigned_employee_id
      or old.due_at is distinct from new.due_at
      or old.is_archived is distinct from new.is_archived
    then
      raise exception 'Assigned employees may only perform task workflow actions'
        using errcode = '42501';
    end if;

    if not (
      (old.status = 'todo' and new.status = 'in_progress')
      or (old.status = 'in_progress' and new.status = 'review')
      or (old.status = 'rejected' and new.status = 'in_progress')
    ) then
      raise exception 'This employee task transition is not permitted'
        using errcode = '42501';
    end if;
  end if;

  if old.status is distinct from new.status then
    if not public.is_valid_task_transition(old.status, new.status) then
      raise exception 'Invalid task status transition'
        using errcode = '23514';
    end if;

    if new.status in ('review', 'completed')
      and not public.task_required_checklist_complete(old.id)
    then
      raise exception 'Complete all required checklist items first'
        using errcode = '23514';
    end if;

    if new.status = 'in_progress' then
      new.started_at := coalesce(new.started_at, now());
      new.submitted_at := null;
    elsif new.status = 'review' then
      new.submitted_at := now();
    elsif new.status = 'completed' then
      new.completed_at := now();
    elsif new.status = 'cancelled' then
      new.cancelled_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger tasks_enforce_write
before insert or update on public.tasks
for each row execute function public.enforce_task_write();

create or replace function public.enforce_task_checklist_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_task_id uuid := coalesce(new.task_id, old.task_id);
  task_state public.task_status;
  caller uuid := (select auth.uid());
begin
  select status into task_state from public.tasks where id = target_task_id;

  if caller is null then
    return coalesce(new, old);
  end if;

  if tg_op in ('INSERT', 'DELETE') then
    if not public.can_manage_operations() or task_state not in ('todo', 'rejected') then
      raise exception 'Checklist structure can only be edited by management before work or after rejection'
        using errcode = '42501';
    end if;
    return coalesce(new, old);
  end if;

  if old.task_id is distinct from new.task_id then
    raise exception 'Checklist items cannot move between tasks'
      using errcode = '23514';
  end if;

  if old.description is distinct from new.description
    or old.position is distinct from new.position
    or old.is_required is distinct from new.is_required
  then
    if not public.can_manage_operations() or task_state not in ('todo', 'rejected') then
      raise exception 'Checklist structure cannot be changed in this task state'
        using errcode = '42501';
    end if;
  end if;

  if old.is_completed is distinct from new.is_completed then
    if task_state <> 'in_progress' or not (
      public.can_manage_operations() or public.is_assigned_task_worker(target_task_id)
    ) then
      raise exception 'Checklist completion is only allowed while assigned work is in progress'
        using errcode = '42501';
    end if;

    if new.is_completed then
      new.completed_at := now();
      new.completed_by := caller;
    else
      new.completed_at := null;
      new.completed_by := null;
    end if;
  elsif old.completed_at is distinct from new.completed_at
    or old.completed_by is distinct from new.completed_by
  then
    raise exception 'Checklist completion metadata is database managed'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger task_checklist_items_enforce_write
before insert or update or delete on public.task_checklist_items
for each row execute function public.enforce_task_checklist_write();

create or replace function public.create_task_with_checklist(
  task_title text,
  task_instructions text,
  task_apartment_id uuid,
  task_type_name text,
  task_priority_value public.task_priority,
  task_assigned_employee_id uuid,
  task_due_at timestamptz,
  checklist_descriptions text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_task_id uuid;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can create tasks'
      using errcode = '42501';
  end if;

  insert into public.tasks (
    title,
    instructions,
    apartment_id,
    task_type,
    priority,
    created_by,
    assigned_employee_id,
    due_at
  )
  values (
    task_title,
    task_instructions,
    task_apartment_id,
    task_type_name,
    task_priority_value,
    (select auth.uid()),
    task_assigned_employee_id,
    task_due_at
  )
  returning id into created_task_id;

  insert into public.task_checklist_items (task_id, description, position, is_required)
  select created_task_id, item.description, item.ordinality::integer - 1, true
  from unnest(coalesce(checklist_descriptions, array[]::text[]))
    with ordinality as item(description, ordinality)
  where char_length(btrim(item.description)) between 1 and 500;

  return created_task_id;
end;
$$;

revoke all on function public.create_task_with_checklist(
  text, text, uuid, text, public.task_priority, uuid, timestamptz, text[]
) from public;
grant execute on function public.create_task_with_checklist(
  text, text, uuid, text, public.task_priority, uuid, timestamptz, text[]
) to authenticated;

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
  if next_status = 'rejected'
    and char_length(btrim(coalesce(transition_note, ''))) = 0
  then
    raise exception 'A rejection reason is required'
      using errcode = '23514';
  end if;

  update public.tasks
  set status = next_status
  where id = target_task_id;

  if not found then
    raise exception 'Task is unavailable'
      using errcode = '42501';
  end if;

  if char_length(btrim(coalesce(transition_note, ''))) > 0 then
    insert into public.task_comments (task_id, author_user_id, body)
    values (target_task_id, (select auth.uid()), btrim(transition_note));
  end if;
end;
$$;

revoke all on function public.transition_task(uuid, public.task_status, text) from public;
grant execute on function public.transition_task(uuid, public.task_status, text) to authenticated;

create or replace function public.write_task_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (
      new.id,
      actor,
      'created',
      jsonb_build_object('assigned_employee_id', new.assigned_employee_id)
    );
    if new.assigned_employee_id is not null then
      insert into public.task_activity (task_id, actor_user_id, event_type, details)
      values (new.id, actor, 'assigned', jsonb_build_object('employee_id', new.assigned_employee_id));
    end if;
    return new;
  end if;

  if old.assigned_employee_id is distinct from new.assigned_employee_id then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (
      new.id,
      actor,
      case
        when old.assigned_employee_id is null then 'assigned'::public.task_activity_type
        when new.assigned_employee_id is null then 'unassigned'::public.task_activity_type
        else 'reassigned'::public.task_activity_type
      end,
      jsonb_build_object(
        'from_employee_id', old.assigned_employee_id,
        'to_employee_id', new.assigned_employee_id
      )
    );
  end if;

  if old.status is distinct from new.status then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (
      new.id,
      actor,
      case
        when new.status = 'in_progress' and old.status = 'rejected' then 'reopened'::public.task_activity_type
        when new.status = 'in_progress' then 'started'::public.task_activity_type
        when new.status = 'review' then 'submitted_review'::public.task_activity_type
        when new.status = 'completed' then 'completed'::public.task_activity_type
        when new.status = 'rejected' then 'rejected'::public.task_activity_type
        else 'cancelled'::public.task_activity_type
      end,
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;

  return new;
end;
$$;

create trigger tasks_activity
after insert or update on public.tasks
for each row execute function public.write_task_activity();

create or replace function public.write_task_child_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'task_comments' then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (new.task_id, (select auth.uid()), 'comment_added', jsonb_build_object('comment_id', new.id));
  elsif tg_table_name = 'task_attachments' then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (new.task_id, (select auth.uid()), 'attachment_added', jsonb_build_object('attachment_id', new.id, 'file_name', new.file_name));
  elsif tg_table_name = 'task_checklist_items'
    and old.is_completed = false and new.is_completed = true
  then
    insert into public.task_activity (task_id, actor_user_id, event_type, details)
    values (new.task_id, (select auth.uid()), 'checklist_completed', jsonb_build_object('item_id', new.id));
  end if;
  return new;
end;
$$;

create trigger task_comments_activity
after insert on public.task_comments
for each row execute function public.write_task_child_activity();

create trigger task_attachments_activity
after insert on public.task_attachments
for each row execute function public.write_task_child_activity();

create trigger task_checklist_items_activity
after update on public.task_checklist_items
for each row execute function public.write_task_child_activity();

create trigger tasks_audit
after insert or update or delete on public.tasks
for each row execute function public.write_audit_log();

create trigger task_checklist_items_audit
after insert or update or delete on public.task_checklist_items
for each row execute function public.write_audit_log();

create trigger task_comments_audit
after insert or update or delete on public.task_comments
for each row execute function public.write_audit_log();

create trigger task_attachments_audit
after insert or update or delete on public.task_attachments
for each row execute function public.write_audit_log();

alter table public.tasks enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_attachments enable row level security;
alter table public.task_activity enable row level security;

create policy "authorized users can read tasks"
on public.tasks for select to authenticated
using (
  public.is_active_user()
  and (
    public.can_manage_operations()
    or assigned_employee_id = public.current_employee_id()
  )
);

create policy "management can create tasks"
on public.tasks for insert to authenticated
with check (public.can_manage_operations() and created_by = (select auth.uid()));

create policy "management or assigned employees can update tasks"
on public.tasks for update to authenticated
using (public.can_manage_operations() or public.is_assigned_task_worker(id))
with check (public.can_manage_operations() or public.is_assigned_task_worker(id));

create policy "authorized users can read task checklist"
on public.task_checklist_items for select to authenticated
using (public.can_access_task(task_id));

create policy "management can create task checklist"
on public.task_checklist_items for insert to authenticated
with check (public.can_manage_operations() and public.can_access_task(task_id));

create policy "management or assigned employees can update task checklist"
on public.task_checklist_items for update to authenticated
using (public.can_manage_operations() or public.is_assigned_task_worker(task_id))
with check (public.can_manage_operations() or public.is_assigned_task_worker(task_id));

create policy "management can delete task checklist"
on public.task_checklist_items for delete to authenticated
using (public.can_manage_operations() and public.can_access_task(task_id));

create policy "authorized users can read task comments"
on public.task_comments for select to authenticated
using (public.can_access_task(task_id));

create policy "authorized users can add task comments"
on public.task_comments for insert to authenticated
with check (public.can_access_task(task_id) and author_user_id = (select auth.uid()));

create policy "authorized users can read task attachments"
on public.task_attachments for select to authenticated
using (public.can_access_task(task_id));

create policy "authorized users can add task attachments"
on public.task_attachments for insert to authenticated
with check (public.can_access_task(task_id) and uploader_user_id = (select auth.uid()));

create policy "management or uploader can delete task attachments"
on public.task_attachments for delete to authenticated
using (
  public.can_access_task(task_id)
  and (public.can_manage_operations() or uploader_user_id = (select auth.uid()))
);

create policy "authorized users can read task activity"
on public.task_activity for select to authenticated
using (public.can_access_task(task_id));

revoke all on public.tasks,
  public.task_checklist_items,
  public.task_comments,
  public.task_attachments,
  public.task_activity
from anon;

grant select, insert, update on public.tasks to authenticated;
grant select, insert, update, delete on public.task_checklist_items to authenticated;
grant select, insert on public.task_comments to authenticated;
grant select, insert, delete on public.task_attachments to authenticated;
grant select on public.task_activity to authenticated;

revoke insert, update, delete on public.task_activity from authenticated;
revoke update, delete on public.task_comments from authenticated;

grant all on table public.tasks,
  public.task_checklist_items,
  public.task_comments,
  public.task_attachments,
  public.task_activity
to service_role;
grant usage, select on all sequences in schema public to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-attachments',
  'task-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.storage_task_id(object_name text)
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

revoke all on function public.storage_task_id(text) from public;
grant execute on function public.storage_task_id(text) to authenticated;

create policy "task users can read private task images"
on storage.objects for select to authenticated
using (
  bucket_id = 'task-attachments'
  and public.can_access_task(public.storage_task_id(name))
);

create policy "task users can upload private task images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'task-attachments'
  and public.can_access_task(public.storage_task_id(name))
  and split_part(name, '/', 2) = (select auth.uid())::text
);

create policy "task users can remove their private task images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'task-attachments'
  and public.can_access_task(public.storage_task_id(name))
  and (
    public.can_manage_operations()
    or split_part(name, '/', 2) = (select auth.uid())::text
  )
);
