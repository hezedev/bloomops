-- Post-Phase-6 operational inventory.
-- Stock balances may only change through adjust_inventory_stock so every change
-- has an immutable actor, reason, timestamp, and resulting balance.

create type public.inventory_category as enum (
  'housekeeping', 'maintenance', 'guest_supplies', 'linen', 'office', 'other'
);

create type public.inventory_unit as enum (
  'each', 'pack', 'box', 'bottle', 'roll', 'litre', 'kilogram'
);

create type public.inventory_movement_type as enum ('received', 'consumed', 'correction');

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  sku text not null check (char_length(btrim(sku)) between 1 and 60),
  category public.inventory_category not null,
  unit public.inventory_unit not null default 'each',
  storage_location text check (storage_location is null or char_length(storage_location) <= 160),
  current_quantity integer not null default 0 check (current_quantity >= 0),
  reorder_level integer not null default 0 check (reorder_level >= 0),
  notes text check (notes is null or char_length(notes) <= 2000),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index inventory_items_sku_unique_idx on public.inventory_items (lower(sku));
create index inventory_items_active_category_idx on public.inventory_items (category, name) where is_active;
create index inventory_items_low_stock_idx on public.inventory_items (current_quantity, reorder_level) where is_active;

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.inventory_items (id),
  movement_type public.inventory_movement_type not null,
  quantity_change integer not null check (quantity_change <> 0),
  balance_after integer not null check (balance_after >= 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  actor_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint inventory_movement_direction check (
    (movement_type = 'received' and quantity_change > 0)
    or (movement_type = 'consumed' and quantity_change < 0)
    or movement_type = 'correction'
  )
);

create index inventory_movements_item_created_idx
  on public.inventory_movements (item_id, created_at desc, id desc);

create trigger inventory_items_set_updated_at
before update on public.inventory_items
for each row execute function public.set_updated_at();

create trigger inventory_items_audit
after insert or update or delete on public.inventory_items
for each row execute function public.write_audit_log();

create or replace function public.prevent_inventory_movement_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Inventory movement history is immutable.' using errcode = '42501';
end;
$$;

create trigger inventory_movements_immutable
before update or delete on public.inventory_movements
for each row execute function public.prevent_inventory_movement_changes();

create or replace function public.protect_inventory_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.current_quantity is distinct from new.current_quantity
     and coalesce(current_setting('app.inventory_adjustment', true), '') <> 'allowed' then
    raise exception 'Stock balances may only change through the inventory adjustment workflow.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger inventory_items_protect_balance
before update on public.inventory_items
for each row execute function public.protect_inventory_balance();

create or replace function public.adjust_inventory_stock(
  target_item_id uuid,
  selected_movement_type public.inventory_movement_type,
  quantity_change integer,
  movement_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  old_balance integer;
  new_balance integer;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can adjust inventory.' using errcode = '42501';
  end if;
  if quantity_change is null or quantity_change = 0 then
    raise exception 'Quantity change must not be zero.' using errcode = '22023';
  end if;
  if selected_movement_type = 'received' and quantity_change < 0 then
    raise exception 'Received stock must increase the balance.' using errcode = '22023';
  end if;
  if selected_movement_type = 'consumed' and quantity_change > 0 then
    raise exception 'Consumed stock must decrease the balance.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(movement_reason, ''))) not between 3 and 500 then
    raise exception 'An adjustment reason between 3 and 500 characters is required.' using errcode = '22023';
  end if;

  select current_quantity into old_balance
  from public.inventory_items
  where id = target_item_id and is_active
  for update;

  if old_balance is null then
    raise exception 'Active inventory item not found.' using errcode = 'P0002';
  end if;

  new_balance := old_balance + quantity_change;
  if new_balance < 0 then
    raise exception 'Stock cannot fall below zero.' using errcode = '23514';
  end if;

  perform set_config('app.inventory_adjustment', 'allowed', true);
  update public.inventory_items set current_quantity = new_balance where id = target_item_id;

  insert into public.inventory_movements (
    item_id, movement_type, quantity_change, balance_after, reason, actor_user_id
  ) values (
    target_item_id, selected_movement_type, quantity_change, new_balance, btrim(movement_reason), actor_id
  );

  return new_balance;
end;
$$;

alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;

create policy "active users can read active inventory items"
on public.inventory_items for select to authenticated
using (public.is_active_user() and (is_active or public.can_manage_operations()));

create policy "management can create inventory items"
on public.inventory_items for insert to authenticated
with check (public.can_manage_operations() and created_by = (select auth.uid()) and current_quantity = 0);

create policy "management can update inventory item details"
on public.inventory_items for update to authenticated
using (public.can_manage_operations()) with check (public.can_manage_operations());

create policy "active users can read inventory movements"
on public.inventory_movements for select to authenticated
using (public.is_active_user());

revoke all on public.inventory_items, public.inventory_movements from anon;
revoke all on public.inventory_items, public.inventory_movements from authenticated;
grant select on public.inventory_items, public.inventory_movements to authenticated;
grant insert (id, name, sku, category, unit, storage_location, reorder_level, notes, is_active, created_by)
  on public.inventory_items to authenticated;
grant update (name, sku, category, unit, storage_location, reorder_level, notes, is_active)
  on public.inventory_items to authenticated;
grant all on public.inventory_items, public.inventory_movements to service_role;

revoke all on function public.adjust_inventory_stock(uuid, public.inventory_movement_type, integer, text) from public;
grant execute on function public.adjust_inventory_stock(uuid, public.inventory_movement_type, integer, text) to authenticated, service_role;
