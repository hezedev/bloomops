-- Expand operational stock into a location-aware stock and asset system.
-- Quantity-based stock, individually tracked assets, and controlled keys use
-- separate workflows while sharing a common operational inventory module.

drop function if exists public.adjust_inventory_stock(uuid, public.inventory_movement_type, integer, text);
alter table public.inventory_movements drop constraint inventory_movement_direction;

create type public.inventory_movement_type_v2 as enum (
  'received', 'consumed', 'correction', 'transfer_out', 'transfer_in'
);
alter table public.inventory_movements
  alter column movement_type type public.inventory_movement_type_v2
  using movement_type::text::public.inventory_movement_type_v2;
drop type public.inventory_movement_type;
alter type public.inventory_movement_type_v2 rename to inventory_movement_type;

create type public.inventory_category_v2 as enum (
  'linen_bedding', 'towels', 'guest_consumables', 'cleaning_supplies',
  'housekeeping_equipment', 'kitchen_inventory', 'bathroom_inventory',
  'furniture_apartment_equipment', 'electronics_appliances', 'maintenance_stock',
  'keys_access', 'safety_equipment', 'laundry_stock', 'welcome_guest_items',
  'office_staff_supplies', 'other'
);
alter table public.inventory_items
  alter column category type public.inventory_category_v2
  using (
    case category::text
      when 'housekeeping' then 'cleaning_supplies'
      when 'maintenance' then 'maintenance_stock'
      when 'guest_supplies' then 'guest_consumables'
      when 'linen' then 'linen_bedding'
      when 'office' then 'office_staff_supplies'
      else 'other'
    end
  )::public.inventory_category_v2;
drop type public.inventory_category;
alter type public.inventory_category_v2 rename to inventory_category;

create type public.inventory_item_kind as enum ('consumable', 'reusable');
create type public.inventory_location_type as enum (
  'central_store', 'housekeeping_store', 'maintenance_store', 'laundry',
  'apartment', 'employee', 'repair', 'retired', 'other'
);
create type public.inventory_asset_type as enum (
  'equipment', 'appliance', 'furniture', 'safety', 'key_access', 'other'
);
create type public.inventory_asset_condition as enum ('new', 'good', 'fair', 'poor', 'damaged');
create type public.inventory_asset_status as enum ('available', 'assigned', 'in_repair', 'lost', 'retired');
create type public.inventory_asset_event_type as enum (
  'registered', 'assigned', 'returned', 'moved', 'condition_changed',
  'sent_to_repair', 'returned_from_repair', 'reported_lost', 'retired'
);

create table public.inventory_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  location_type public.inventory_location_type not null,
  apartment_id uuid references public.apartments (id) on delete restrict,
  employee_id uuid references public.employees (id) on delete restrict,
  notes text check (notes is null or char_length(notes) <= 1000),
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((location_type = 'apartment') = (apartment_id is not null)),
  check ((location_type = 'employee') = (employee_id is not null))
);
create unique index inventory_locations_name_unique_idx on public.inventory_locations (lower(name));
create unique index inventory_locations_apartment_unique_idx on public.inventory_locations (apartment_id) where apartment_id is not null;
create unique index inventory_locations_employee_unique_idx on public.inventory_locations (employee_id) where employee_id is not null;

insert into public.inventory_locations (id, name, location_type) values
  ('a1000000-0000-4000-8000-000000000001', 'Central warehouse', 'central_store'),
  ('a1000000-0000-4000-8000-000000000002', 'Housekeeping store', 'housekeeping_store'),
  ('a1000000-0000-4000-8000-000000000003', 'Maintenance store', 'maintenance_store'),
  ('a1000000-0000-4000-8000-000000000004', 'Laundry', 'laundry');

alter table public.inventory_items
  add column item_kind public.inventory_item_kind not null default 'consumable',
  add column default_location_id uuid references public.inventory_locations (id) on delete restrict;
update public.inventory_items
set default_location_id = case
  when category in ('linen_bedding', 'towels', 'cleaning_supplies', 'guest_consumables', 'laundry_stock', 'welcome_guest_items') then 'a1000000-0000-4000-8000-000000000002'::uuid
  when category = 'maintenance_stock' then 'a1000000-0000-4000-8000-000000000003'::uuid
  else 'a1000000-0000-4000-8000-000000000001'::uuid
end;

create table public.inventory_stock_balances (
  item_id uuid not null references public.inventory_items (id) on delete cascade,
  location_id uuid not null references public.inventory_locations (id) on delete restrict,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (item_id, location_id)
);
insert into public.inventory_stock_balances (item_id, location_id, quantity)
select id, default_location_id, current_quantity
from public.inventory_items
where default_location_id is not null and current_quantity > 0;

alter table public.inventory_movements
  add column location_id uuid references public.inventory_locations (id) on delete restrict,
  add column related_location_id uuid references public.inventory_locations (id) on delete restrict,
  add constraint inventory_movement_direction check (
    (movement_type in ('received', 'transfer_in') and quantity_change > 0)
    or (movement_type in ('consumed', 'transfer_out') and quantity_change < 0)
    or movement_type = 'correction'
  );
alter table public.inventory_movements disable trigger inventory_movements_immutable;
update public.inventory_movements movement
set location_id = item.default_location_id
from public.inventory_items item
where item.id = movement.item_id;
alter table public.inventory_movements enable trigger inventory_movements_immutable;

create table public.inventory_transfers (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items (id) on delete restrict,
  from_location_id uuid not null references public.inventory_locations (id) on delete restrict,
  to_location_id uuid not null references public.inventory_locations (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  actor_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  check (from_location_id <> to_location_id)
);
create index inventory_transfers_item_created_idx on public.inventory_transfers (item_id, created_at desc);

create table public.inventory_assets (
  id uuid primary key default gen_random_uuid(),
  asset_tag text not null check (char_length(btrim(asset_tag)) between 1 and 60),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  asset_type public.inventory_asset_type not null,
  category public.inventory_category not null,
  serial_number text check (serial_number is null or char_length(serial_number) <= 120),
  key_code text check (key_code is null or char_length(key_code) <= 120),
  access_scope text check (access_scope is null or char_length(access_scope) <= 240),
  condition public.inventory_asset_condition not null default 'good',
  status public.inventory_asset_status not null default 'available',
  current_location_id uuid references public.inventory_locations (id) on delete restrict,
  assigned_employee_id uuid references public.employees (id) on delete restrict,
  purchase_date date,
  purchase_price numeric(12,2) check (purchase_price is null or purchase_price >= 0),
  warranty_expires_on date,
  notes text check (notes is null or char_length(notes) <= 2000),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_type = 'key_access' or (key_code is null and access_scope is null)),
  check (status <> 'assigned' or assigned_employee_id is not null or current_location_id is not null)
);
create unique index inventory_assets_tag_unique_idx on public.inventory_assets (lower(asset_tag));
create index inventory_assets_status_idx on public.inventory_assets (asset_type, status, condition) where is_active;

create table public.inventory_asset_events (
  id bigint generated always as identity primary key,
  asset_id uuid not null references public.inventory_assets (id) on delete cascade,
  event_type public.inventory_asset_event_type not null,
  from_location_id uuid references public.inventory_locations (id) on delete restrict,
  to_location_id uuid references public.inventory_locations (id) on delete restrict,
  from_employee_id uuid references public.employees (id) on delete restrict,
  to_employee_id uuid references public.employees (id) on delete restrict,
  condition public.inventory_asset_condition,
  notes text not null check (char_length(btrim(notes)) between 3 and 1000),
  actor_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index inventory_asset_events_asset_created_idx on public.inventory_asset_events (asset_id, created_at desc, id desc);

create trigger inventory_locations_set_updated_at before update on public.inventory_locations
for each row execute function public.set_updated_at();
create trigger inventory_assets_set_updated_at before update on public.inventory_assets
for each row execute function public.set_updated_at();
create trigger inventory_locations_audit after insert or update or delete on public.inventory_locations
for each row execute function public.write_audit_log();
create trigger inventory_assets_audit after insert or update or delete on public.inventory_assets
for each row execute function public.write_audit_log();

create or replace function public.record_inventory_asset_registration()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inventory_asset_events (asset_id, event_type, to_location_id, to_employee_id, condition, notes, actor_user_id)
  values (new.id, 'registered', new.current_location_id, new.assigned_employee_id, new.condition, 'Asset registered in Bloom.', new.created_by);
  return new;
end;
$$;
create trigger inventory_assets_record_registration after insert on public.inventory_assets
for each row execute function public.record_inventory_asset_registration();

create or replace function public.prevent_inventory_ledger_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Inventory ledger history is immutable.' using errcode = '42501';
end;
$$;
create trigger inventory_transfers_immutable before update or delete on public.inventory_transfers
for each row execute function public.prevent_inventory_ledger_changes();
create trigger inventory_asset_events_immutable before update or delete on public.inventory_asset_events
for each row execute function public.prevent_inventory_ledger_changes();

create or replace function public.refresh_inventory_total(target_item_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare selected_total integer;
begin
  select coalesce(sum(quantity), 0)::integer into selected_total
  from public.inventory_stock_balances where item_id = target_item_id;
  perform set_config('app.inventory_adjustment', 'allowed', true);
  update public.inventory_items set current_quantity = selected_total where id = target_item_id;
  return selected_total;
end;
$$;

create or replace function public.adjust_inventory_stock_at_location(
  target_item_id uuid,
  target_location_id uuid,
  selected_movement_type public.inventory_movement_type,
  quantity_change integer,
  movement_reason text
)
returns integer language plpgsql security definer set search_path = '' as $$
declare old_balance integer; new_balance integer;
begin
  if not public.can_manage_operations() then raise exception 'Only active management can adjust inventory.' using errcode = '42501'; end if;
  if selected_movement_type not in ('received', 'consumed', 'correction') then raise exception 'Invalid direct stock movement.' using errcode = '22023'; end if;
  if quantity_change is null or quantity_change = 0 then raise exception 'Quantity change must not be zero.' using errcode = '22023'; end if;
  if selected_movement_type = 'received' and quantity_change < 0 then raise exception 'Received stock must increase the balance.' using errcode = '22023'; end if;
  if selected_movement_type = 'consumed' and quantity_change > 0 then raise exception 'Consumed stock must decrease the balance.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(movement_reason, ''))) not between 3 and 500 then raise exception 'A reason is required.' using errcode = '22023'; end if;
  if not exists (select 1 from public.inventory_items where id = target_item_id and is_active) then raise exception 'Active inventory item not found.' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.inventory_locations where id = target_location_id and is_active) then raise exception 'Active inventory location not found.' using errcode = 'P0002'; end if;

  insert into public.inventory_stock_balances (item_id, location_id, quantity)
  values (target_item_id, target_location_id, 0) on conflict do nothing;
  select quantity into old_balance from public.inventory_stock_balances
  where item_id = target_item_id and location_id = target_location_id for update;
  new_balance := old_balance + quantity_change;
  if new_balance < 0 then raise exception 'Stock cannot fall below zero.' using errcode = '23514'; end if;
  update public.inventory_stock_balances set quantity = new_balance, updated_at = now()
  where item_id = target_item_id and location_id = target_location_id;
  insert into public.inventory_movements (item_id, movement_type, quantity_change, balance_after, reason, actor_user_id, location_id)
  values (target_item_id, selected_movement_type, quantity_change, new_balance, btrim(movement_reason), (select auth.uid()), target_location_id);
  perform public.refresh_inventory_total(target_item_id);
  return new_balance;
end;
$$;

create or replace function public.adjust_inventory_stock(
  target_item_id uuid,
  selected_movement_type public.inventory_movement_type,
  quantity_change integer,
  movement_reason text
)
returns integer language plpgsql security definer set search_path = '' as $$
declare selected_location uuid;
begin
  select default_location_id into selected_location from public.inventory_items where id = target_item_id;
  if selected_location is null then raise exception 'Choose a default inventory location first.' using errcode = 'P0002'; end if;
  return public.adjust_inventory_stock_at_location(target_item_id, selected_location, selected_movement_type, quantity_change, movement_reason);
end;
$$;

create or replace function public.transfer_inventory_stock(
  target_item_id uuid, source_location_id uuid, destination_location_id uuid,
  transfer_quantity integer, transfer_reason text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare source_balance integer; destination_balance integer; created_id uuid;
begin
  if not public.can_manage_operations() then raise exception 'Only active management can transfer inventory.' using errcode = '42501'; end if;
  if source_location_id = destination_location_id then raise exception 'Choose two different locations.' using errcode = '22023'; end if;
  if transfer_quantity is null or transfer_quantity <= 0 then raise exception 'Transfer quantity must be positive.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(transfer_reason, ''))) not between 3 and 500 then raise exception 'A transfer reason is required.' using errcode = '22023'; end if;
  insert into public.inventory_stock_balances (item_id, location_id, quantity)
  values (target_item_id, destination_location_id, 0) on conflict do nothing;
  select quantity into source_balance from public.inventory_stock_balances where item_id = target_item_id and location_id = source_location_id for update;
  if source_balance is null or source_balance < transfer_quantity then raise exception 'Not enough stock at the source location.' using errcode = '23514'; end if;
  select quantity into destination_balance from public.inventory_stock_balances where item_id = target_item_id and location_id = destination_location_id for update;
  update public.inventory_stock_balances set quantity = source_balance - transfer_quantity, updated_at = now() where item_id = target_item_id and location_id = source_location_id;
  update public.inventory_stock_balances set quantity = destination_balance + transfer_quantity, updated_at = now() where item_id = target_item_id and location_id = destination_location_id;
  insert into public.inventory_transfers (item_id, from_location_id, to_location_id, quantity, reason, actor_user_id)
  values (target_item_id, source_location_id, destination_location_id, transfer_quantity, btrim(transfer_reason), (select auth.uid())) returning id into created_id;
  insert into public.inventory_movements (item_id, movement_type, quantity_change, balance_after, reason, actor_user_id, location_id, related_location_id)
  values
    (target_item_id, 'transfer_out', -transfer_quantity, source_balance - transfer_quantity, btrim(transfer_reason), (select auth.uid()), source_location_id, destination_location_id),
    (target_item_id, 'transfer_in', transfer_quantity, destination_balance + transfer_quantity, btrim(transfer_reason), (select auth.uid()), destination_location_id, source_location_id);
  perform public.refresh_inventory_total(target_item_id);
  return created_id;
end;
$$;

create or replace function public.transition_inventory_asset(
  target_asset_id uuid, next_status public.inventory_asset_status,
  next_condition public.inventory_asset_condition, next_location_id uuid,
  next_employee_id uuid, transition_note text
)
returns void language plpgsql security definer set search_path = '' as $$
declare previous public.inventory_assets%rowtype; event public.inventory_asset_event_type;
begin
  if not public.can_manage_operations() then raise exception 'Only active management can manage assets.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(transition_note, ''))) not between 3 and 1000 then raise exception 'An asset movement note is required.' using errcode = '22023'; end if;
  select * into previous from public.inventory_assets where id = target_asset_id and is_active for update;
  if previous.id is null then raise exception 'Active asset not found.' using errcode = 'P0002'; end if;
  if next_location_id is not null and not exists (select 1 from public.inventory_locations where id = next_location_id and is_active) then raise exception 'Active location not found.' using errcode = 'P0002'; end if;
  if next_employee_id is not null and not exists (select 1 from public.employees where id = next_employee_id and is_active) then raise exception 'Active employee not found.' using errcode = 'P0002'; end if;
  event := (case
    when next_status = 'lost' then 'reported_lost'
    when next_status = 'retired' then 'retired'
    when next_status = 'in_repair' then 'sent_to_repair'
    when previous.status = 'in_repair' and next_status <> 'in_repair' then 'returned_from_repair'
    when next_employee_id is not null and next_employee_id is distinct from previous.assigned_employee_id then 'assigned'
    when previous.assigned_employee_id is not null and next_employee_id is null then 'returned'
    when next_location_id is distinct from previous.current_location_id then 'moved'
    else 'condition_changed'
  end)::public.inventory_asset_event_type;
  update public.inventory_assets set status = next_status, condition = next_condition,
    current_location_id = next_location_id, assigned_employee_id = next_employee_id
  where id = target_asset_id;
  insert into public.inventory_asset_events (asset_id, event_type, from_location_id, to_location_id, from_employee_id, to_employee_id, condition, notes, actor_user_id)
  values (target_asset_id, event, previous.current_location_id, next_location_id, previous.assigned_employee_id, next_employee_id, next_condition, btrim(transition_note), (select auth.uid()));
end;
$$;

alter table public.inventory_locations enable row level security;
alter table public.inventory_stock_balances enable row level security;
alter table public.inventory_transfers enable row level security;
alter table public.inventory_assets enable row level security;
alter table public.inventory_asset_events enable row level security;

create policy "active users read inventory locations" on public.inventory_locations for select to authenticated using (public.is_active_user());
create policy "management creates inventory locations" on public.inventory_locations for insert to authenticated with check (public.can_manage_operations() and created_by = (select auth.uid()));
create policy "management updates inventory locations" on public.inventory_locations for update to authenticated using (public.can_manage_operations()) with check (public.can_manage_operations());
create policy "active users read stock balances" on public.inventory_stock_balances for select to authenticated using (public.is_active_user());
create policy "active users read transfers" on public.inventory_transfers for select to authenticated using (public.is_active_user());
create policy "active users read operational assets" on public.inventory_assets for select to authenticated using (public.is_active_user() and (asset_type <> 'key_access' or public.can_manage_operations()));
create policy "management creates assets" on public.inventory_assets for insert to authenticated with check (public.can_manage_operations() and created_by = (select auth.uid()));
create policy "management updates asset catalog" on public.inventory_assets for update to authenticated using (public.can_manage_operations()) with check (public.can_manage_operations());
create policy "active users read visible asset events" on public.inventory_asset_events for select to authenticated using (public.is_active_user() and exists (select 1 from public.inventory_assets asset where asset.id = asset_id));

revoke all on public.inventory_locations, public.inventory_stock_balances, public.inventory_transfers, public.inventory_assets, public.inventory_asset_events from anon, authenticated;
grant select on public.inventory_locations, public.inventory_stock_balances, public.inventory_transfers, public.inventory_assets, public.inventory_asset_events to authenticated;
grant insert (id, name, location_type, apartment_id, employee_id, notes, is_active, created_by) on public.inventory_locations to authenticated;
grant update (name, notes, is_active) on public.inventory_locations to authenticated;
grant insert (id, asset_tag, name, asset_type, category, serial_number, key_code, access_scope, condition, status, current_location_id, assigned_employee_id, purchase_date, purchase_price, warranty_expires_on, notes, is_active, created_by) on public.inventory_assets to authenticated;
grant update (name, serial_number, key_code, access_scope, purchase_date, purchase_price, warranty_expires_on, notes, is_active) on public.inventory_assets to authenticated;
grant all on public.inventory_locations, public.inventory_stock_balances, public.inventory_transfers, public.inventory_assets, public.inventory_asset_events to service_role;

revoke all on function public.refresh_inventory_total(uuid) from public;
revoke all on function public.adjust_inventory_stock_at_location(uuid, uuid, public.inventory_movement_type, integer, text) from public;
revoke all on function public.adjust_inventory_stock(uuid, public.inventory_movement_type, integer, text) from public;
revoke all on function public.transfer_inventory_stock(uuid, uuid, uuid, integer, text) from public;
revoke all on function public.transition_inventory_asset(uuid, public.inventory_asset_status, public.inventory_asset_condition, uuid, uuid, text) from public;
grant execute on function public.adjust_inventory_stock_at_location(uuid, uuid, public.inventory_movement_type, integer, text) to authenticated, service_role;
grant execute on function public.adjust_inventory_stock(uuid, public.inventory_movement_type, integer, text) to authenticated, service_role;
grant execute on function public.transfer_inventory_stock(uuid, uuid, uuid, integer, text) to authenticated, service_role;
grant execute on function public.transition_inventory_asset(uuid, public.inventory_asset_status, public.inventory_asset_condition, uuid, uuid, text) to authenticated, service_role;
