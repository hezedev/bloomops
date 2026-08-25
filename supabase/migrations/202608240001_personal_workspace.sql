-- Post-Phase-6 personal workspace.
-- These records are deliberately separate from operational tasks: they may contain
-- private notes and are visible only to the management user who owns them.

create type public.personal_todo_scope as enum ('company', 'personal');

create table public.personal_todos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  scope public.personal_todo_scope not null default 'company',
  due_on date,
  is_completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint personal_todos_completion_consistency check (
    (is_completed and completed_at is not null)
    or (not is_completed and completed_at is null)
  )
);

create index personal_todos_owner_open_idx
  on public.personal_todos (owner_id, due_on, created_at desc)
  where not is_completed;

create trigger personal_todos_set_updated_at
before update on public.personal_todos
for each row execute function public.set_updated_at();

alter table public.personal_todos enable row level security;

create policy "management can read only their personal todos"
on public.personal_todos
for select
to authenticated
using (
  owner_id = (select auth.uid())
  and public.can_manage_operations()
);

create policy "management can create only their personal todos"
on public.personal_todos
for insert
to authenticated
with check (
  owner_id = (select auth.uid())
  and public.can_manage_operations()
);

create policy "management can update only their personal todos"
on public.personal_todos
for update
to authenticated
using (
  owner_id = (select auth.uid())
  and public.can_manage_operations()
)
with check (
  owner_id = (select auth.uid())
  and public.can_manage_operations()
);

create policy "management can delete only their personal todos"
on public.personal_todos
for delete
to authenticated
using (
  owner_id = (select auth.uid())
  and public.can_manage_operations()
);

revoke all on public.personal_todos from anon;
grant select, insert, update, delete on public.personal_todos to authenticated;
grant all on public.personal_todos to service_role;
