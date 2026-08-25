-- Bloom-specific apartment contents, expected setups, and immutable turnover counts.
-- Pooled stock, individually tracked assets, and controlled keys remain in their
-- existing ledgers; this layer answers what each apartment should contain and
-- what housekeeping actually found.

create type public.inventory_area as enum (
  'bedroom', 'living_area', 'kitchen', 'bathroom', 'laundry', 'cleaning',
  'guest_consumables', 'electronics', 'safety', 'access_keys',
  'balcony_outdoor', 'pet_equipment', 'maintenance', 'linen_store',
  'housekeeping_store', 'property_building'
);

create type public.inventory_record_type as enum (
  'fixed_asset', 'reusable_stock', 'consumable', 'maintenance_part', 'safety_access'
);

create table public.inventory_catalog_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  area public.inventory_area not null,
  record_type public.inventory_record_type not null,
  unit public.inventory_unit not null default 'each',
  description text check (description is null or char_length(description) <= 500),
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index inventory_catalog_items_name_unique_idx on public.inventory_catalog_items (lower(name));
create index inventory_catalog_items_area_idx on public.inventory_catalog_items (area, name) where is_active;

create table public.apartment_inventory_standards (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid not null references public.inventory_catalog_items (id) on delete restrict,
  apartment_category text,
  apartment_id uuid references public.apartments (id) on delete cascade,
  expected_quantity integer not null check (expected_quantity between 1 and 1000),
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((apartment_category is not null)::integer + (apartment_id is not null)::integer = 1),
  check (apartment_category is null or apartment_category in ('Studio', 'Premium', 'Superior'))
);
create unique index apartment_inventory_standard_category_unique_idx
  on public.apartment_inventory_standards (apartment_category, catalog_item_id)
  where apartment_category is not null;
create unique index apartment_inventory_standard_apartment_unique_idx
  on public.apartment_inventory_standards (apartment_id, catalog_item_id)
  where apartment_id is not null;
create index apartment_inventory_standards_apartment_idx on public.apartment_inventory_standards (apartment_id);

create table public.apartment_inventory_checks (
  id uuid primary key default gen_random_uuid(),
  apartment_id uuid not null references public.apartments (id) on delete restrict,
  checked_by uuid not null references public.profiles (id),
  notes text check (notes is null or char_length(notes) <= 2000),
  checked_at timestamptz not null default now()
);
create index apartment_inventory_checks_apartment_idx
  on public.apartment_inventory_checks (apartment_id, checked_at desc);

create table public.apartment_inventory_check_items (
  id bigint generated always as identity primary key,
  check_id uuid not null references public.apartment_inventory_checks (id) on delete cascade,
  catalog_item_id uuid not null references public.inventory_catalog_items (id) on delete restrict,
  source_standard_id uuid not null references public.apartment_inventory_standards (id) on delete restrict,
  item_name text not null,
  area public.inventory_area not null,
  record_type public.inventory_record_type not null,
  unit public.inventory_unit not null,
  expected_quantity integer not null check (expected_quantity between 1 and 1000),
  present_quantity integer not null check (present_quantity >= 0),
  missing_quantity integer not null check (missing_quantity >= 0),
  damaged_quantity integer not null check (damaged_quantity >= 0),
  needs_replacement_quantity integer not null check (needs_replacement_quantity >= 0),
  notes text check (notes is null or char_length(notes) <= 500),
  unique (check_id, catalog_item_id),
  check (present_quantity + missing_quantity = expected_quantity),
  check (damaged_quantity <= present_quantity),
  check (needs_replacement_quantity <= present_quantity)
);
create index apartment_inventory_check_items_exceptions_idx
  on public.apartment_inventory_check_items (check_id)
  where missing_quantity > 0 or damaged_quantity > 0 or needs_replacement_quantity > 0;

create trigger inventory_catalog_items_set_updated_at before update on public.inventory_catalog_items
for each row execute function public.set_updated_at();
create trigger apartment_inventory_standards_set_updated_at before update on public.apartment_inventory_standards
for each row execute function public.set_updated_at();
create trigger inventory_catalog_items_audit after insert or update or delete on public.inventory_catalog_items
for each row execute function public.write_audit_log();
create trigger apartment_inventory_standards_audit after insert or update or delete on public.apartment_inventory_standards
for each row execute function public.write_audit_log();

create or replace function public.prevent_apartment_inventory_check_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Apartment inventory checks are immutable.' using errcode = '42501';
end;
$$;
create trigger apartment_inventory_checks_immutable before update or delete on public.apartment_inventory_checks
for each row execute function public.prevent_apartment_inventory_check_changes();
create trigger apartment_inventory_check_items_immutable before update or delete on public.apartment_inventory_check_items
for each row execute function public.prevent_apartment_inventory_check_changes();

create or replace function public.replace_apartment_inventory_standard(
  selected_category text,
  selected_apartment_id uuid,
  standard_rows jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  inserted_count integer;
begin
  if not public.can_manage_operations() then
    raise exception 'Only active management can manage apartment inventory standards.' using errcode = '42501';
  end if;
  if (selected_category is not null)::integer + (selected_apartment_id is not null)::integer <> 1 then
    raise exception 'Choose either an apartment category or one apartment.' using errcode = '22023';
  end if;
  if selected_category is not null and selected_category not in ('Studio', 'Premium', 'Superior') then
    raise exception 'Unknown apartment category.' using errcode = '22023';
  end if;
  if selected_apartment_id is not null and not exists (
    select 1 from public.apartments where id = selected_apartment_id and is_active
  ) then
    raise exception 'Choose an active apartment.' using errcode = '22023';
  end if;
  if jsonb_typeof(standard_rows) <> 'array' or jsonb_array_length(standard_rows) > 500 then
    raise exception 'Invalid apartment standard.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(standard_rows) as row(catalog_item_id uuid, expected_quantity integer, notes text)
    where row.expected_quantity is null or row.expected_quantity < 1 or row.expected_quantity > 1000
      or char_length(coalesce(row.notes, '')) > 500
  ) then
    raise exception 'Every expected quantity must be between 1 and 1000.' using errcode = '22023';
  end if;
  if exists (
    select row.catalog_item_id
    from jsonb_to_recordset(standard_rows) as row(catalog_item_id uuid, expected_quantity integer, notes text)
    group by row.catalog_item_id having count(*) > 1
  ) then
    raise exception 'The apartment standard contains duplicate items.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(standard_rows) as row(catalog_item_id uuid, expected_quantity integer, notes text)
    left join public.inventory_catalog_items item on item.id = row.catalog_item_id and item.is_active
    where item.id is null
  ) then
    raise exception 'The apartment standard contains an unavailable catalog item.' using errcode = '22023';
  end if;

  delete from public.apartment_inventory_standards standard
  where (selected_category is not null and standard.apartment_category = selected_category)
     or (selected_apartment_id is not null and standard.apartment_id = selected_apartment_id);

  insert into public.apartment_inventory_standards (
    catalog_item_id, apartment_category, apartment_id, expected_quantity, notes, created_by
  )
  select row.catalog_item_id, selected_category, selected_apartment_id,
    row.expected_quantity, nullif(btrim(coalesce(row.notes, '')), ''), actor_id
  from jsonb_to_recordset(standard_rows) as row(catalog_item_id uuid, expected_quantity integer, notes text);
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

create or replace function public.record_apartment_inventory_check(
  target_apartment_id uuid,
  result_rows jsonb,
  check_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role public.app_role := public.current_app_role();
  apartment_record public.apartments%rowtype;
  new_check_id uuid := gen_random_uuid();
  expected_count integer;
begin
  if actor_role is null or actor_role not in ('owner_admin', 'manager', 'housekeeping') then
    raise exception 'Only active management and housekeeping can record apartment inventory checks.' using errcode = '42501';
  end if;
  if char_length(coalesce(check_notes, '')) > 2000 then
    raise exception 'Check notes are too long.' using errcode = '22023';
  end if;
  select * into apartment_record from public.apartments where id = target_apartment_id and is_active;
  if not found then raise exception 'Choose an active apartment.' using errcode = '22023'; end if;
  if jsonb_typeof(result_rows) <> 'array' or jsonb_array_length(result_rows) > 500 then
    raise exception 'Invalid apartment inventory result.' using errcode = '22023';
  end if;

  with effective as (
    select standard.* from public.apartment_inventory_standards standard
    where standard.apartment_id = target_apartment_id
    union all
    select standard.* from public.apartment_inventory_standards standard
    where standard.apartment_category = apartment_record.apartment_type
      and not exists (select 1 from public.apartment_inventory_standards own where own.apartment_id = target_apartment_id)
  ) select count(*) into expected_count from effective;
  if expected_count = 0 then raise exception 'This apartment has no inventory standard.' using errcode = '22023'; end if;
  if jsonb_array_length(result_rows) <> expected_count then
    raise exception 'The result must include every expected apartment item.' using errcode = '22023';
  end if;
  if exists (
    select row.catalog_item_id from jsonb_to_recordset(result_rows) as row(
      catalog_item_id uuid, present_quantity integer, missing_quantity integer,
      damaged_quantity integer, needs_replacement_quantity integer, notes text
    ) group by row.catalog_item_id having count(*) > 1
  ) then raise exception 'The result contains duplicate items.' using errcode = '22023'; end if;

  if exists (
    with effective as (
      select standard.* from public.apartment_inventory_standards standard
      where standard.apartment_id = target_apartment_id
      union all
      select standard.* from public.apartment_inventory_standards standard
      where standard.apartment_category = apartment_record.apartment_type
        and not exists (select 1 from public.apartment_inventory_standards own where own.apartment_id = target_apartment_id)
    )
    select 1
    from jsonb_to_recordset(result_rows) as row(
      catalog_item_id uuid, present_quantity integer, missing_quantity integer,
      damaged_quantity integer, needs_replacement_quantity integer, notes text
    )
    left join effective standard on standard.catalog_item_id = row.catalog_item_id
    where standard.id is null
      or row.present_quantity is null or row.present_quantity < 0
      or row.missing_quantity is null or row.missing_quantity < 0
      or row.present_quantity + row.missing_quantity <> standard.expected_quantity
      or row.damaged_quantity is null or row.damaged_quantity < 0 or row.damaged_quantity > row.present_quantity
      or row.needs_replacement_quantity is null or row.needs_replacement_quantity < 0 or row.needs_replacement_quantity > row.present_quantity
      or char_length(coalesce(row.notes, '')) > 500
  ) then raise exception 'One or more apartment item results are invalid.' using errcode = '22023'; end if;

  insert into public.apartment_inventory_checks (id, apartment_id, checked_by, notes)
  values (new_check_id, target_apartment_id, actor_id, nullif(btrim(coalesce(check_notes, '')), ''));

  with effective as (
    select standard.* from public.apartment_inventory_standards standard
    where standard.apartment_id = target_apartment_id
    union all
    select standard.* from public.apartment_inventory_standards standard
    where standard.apartment_category = apartment_record.apartment_type
      and not exists (select 1 from public.apartment_inventory_standards own where own.apartment_id = target_apartment_id)
  ), results as (
    select * from jsonb_to_recordset(result_rows) as row(
      catalog_item_id uuid, present_quantity integer, missing_quantity integer,
      damaged_quantity integer, needs_replacement_quantity integer, notes text
    )
  )
  insert into public.apartment_inventory_check_items (
    check_id, catalog_item_id, source_standard_id, item_name, area, record_type, unit,
    expected_quantity, present_quantity, missing_quantity, damaged_quantity,
    needs_replacement_quantity, notes
  )
  select new_check_id, item.id, standard.id, item.name, item.area, item.record_type, item.unit,
    standard.expected_quantity, results.present_quantity, results.missing_quantity,
    results.damaged_quantity, results.needs_replacement_quantity,
    nullif(btrim(coalesce(results.notes, '')), '')
  from effective standard
  join public.inventory_catalog_items item on item.id = standard.catalog_item_id
  join results on results.catalog_item_id = standard.catalog_item_id;

  return new_check_id;
end;
$$;

alter table public.inventory_catalog_items enable row level security;
alter table public.apartment_inventory_standards enable row level security;
alter table public.apartment_inventory_checks enable row level security;
alter table public.apartment_inventory_check_items enable row level security;

create policy "active users read inventory catalog" on public.inventory_catalog_items
for select to authenticated using (public.is_active_user() and (is_active or public.can_manage_operations()));
create policy "management creates inventory catalog" on public.inventory_catalog_items
for insert to authenticated with check (public.can_manage_operations() and created_by = (select auth.uid()));
create policy "management updates inventory catalog" on public.inventory_catalog_items
for update to authenticated using (public.can_manage_operations()) with check (public.can_manage_operations());
create policy "active users read apartment inventory standards" on public.apartment_inventory_standards
for select to authenticated using (public.is_active_user());
create policy "active users read apartment inventory checks" on public.apartment_inventory_checks
for select to authenticated using (public.is_active_user());
create policy "active users read apartment inventory check items" on public.apartment_inventory_check_items
for select to authenticated using (public.is_active_user() and exists (
  select 1 from public.apartment_inventory_checks check_record where check_record.id = check_id
));

revoke all on public.inventory_catalog_items, public.apartment_inventory_standards,
  public.apartment_inventory_checks, public.apartment_inventory_check_items from anon, authenticated;
grant select on public.inventory_catalog_items, public.apartment_inventory_standards,
  public.apartment_inventory_checks, public.apartment_inventory_check_items to authenticated;
grant insert (id, name, area, record_type, unit, description, is_system, is_active, created_by)
  on public.inventory_catalog_items to authenticated;
grant update (name, area, record_type, unit, description, is_active)
  on public.inventory_catalog_items to authenticated;
grant all on public.inventory_catalog_items, public.apartment_inventory_standards,
  public.apartment_inventory_checks, public.apartment_inventory_check_items to service_role;

revoke all on function public.replace_apartment_inventory_standard(text, uuid, jsonb) from public;
revoke all on function public.record_apartment_inventory_check(uuid, jsonb, text) from public;
grant execute on function public.replace_apartment_inventory_standard(text, uuid, jsonb) to authenticated, service_role;
grant execute on function public.record_apartment_inventory_check(uuid, jsonb, text) to authenticated, service_role;

insert into public.inventory_catalog_items (name, area, record_type, unit, is_system) values
  ('Bed', 'bedroom', 'fixed_asset', 'each', true),
  ('Mattress', 'bedroom', 'fixed_asset', 'each', true),
  ('Mattress protector', 'bedroom', 'reusable_stock', 'each', true),
  ('Duvet', 'bedroom', 'reusable_stock', 'each', true),
  ('Duvet cover', 'bedroom', 'reusable_stock', 'each', true),
  ('Pillow', 'bedroom', 'reusable_stock', 'each', true),
  ('Pillowcase', 'bedroom', 'reusable_stock', 'each', true),
  ('Bed sheet', 'bedroom', 'reusable_stock', 'each', true),
  ('Spare bedding set', 'bedroom', 'reusable_stock', 'each', true),
  ('Bedside table', 'bedroom', 'fixed_asset', 'each', true),
  ('Bedside lamp', 'bedroom', 'fixed_asset', 'each', true),
  ('Wardrobe / closet', 'bedroom', 'fixed_asset', 'each', true),
  ('Clothes hanger', 'bedroom', 'reusable_stock', 'each', true),
  ('Curtains / blinds', 'bedroom', 'fixed_asset', 'each', true),
  ('Sofa', 'living_area', 'fixed_asset', 'each', true),
  ('Sofa bed', 'living_area', 'fixed_asset', 'each', true),
  ('Coffee table', 'living_area', 'fixed_asset', 'each', true),
  ('Lounge chair', 'living_area', 'fixed_asset', 'each', true),
  ('Dining table', 'living_area', 'fixed_asset', 'each', true),
  ('Dining chair', 'living_area', 'fixed_asset', 'each', true),
  ('Decorative lamp', 'living_area', 'fixed_asset', 'each', true),
  ('Rug', 'living_area', 'fixed_asset', 'each', true),
  ('Cushion', 'living_area', 'reusable_stock', 'each', true),
  ('Refrigerator', 'kitchen', 'fixed_asset', 'each', true),
  ('Dishwasher', 'kitchen', 'fixed_asset', 'each', true),
  ('Oven', 'kitchen', 'fixed_asset', 'each', true),
  ('Stove / hob', 'kitchen', 'fixed_asset', 'each', true),
  ('Coffee machine', 'kitchen', 'fixed_asset', 'each', true),
  ('Nespresso machine', 'kitchen', 'fixed_asset', 'each', true),
  ('Electric kettle', 'kitchen', 'fixed_asset', 'each', true),
  ('Toaster', 'kitchen', 'fixed_asset', 'each', true),
  ('Plate', 'kitchen', 'reusable_stock', 'each', true),
  ('Bowl', 'kitchen', 'reusable_stock', 'each', true),
  ('Cup', 'kitchen', 'reusable_stock', 'each', true),
  ('Coffee cup', 'kitchen', 'reusable_stock', 'each', true),
  ('Drinking glass', 'kitchen', 'reusable_stock', 'each', true),
  ('Wine glass', 'kitchen', 'reusable_stock', 'each', true),
  ('Fork', 'kitchen', 'reusable_stock', 'each', true),
  ('Table knife', 'kitchen', 'reusable_stock', 'each', true),
  ('Spoon', 'kitchen', 'reusable_stock', 'each', true),
  ('Teaspoon', 'kitchen', 'reusable_stock', 'each', true),
  ('Pot', 'kitchen', 'reusable_stock', 'each', true),
  ('Frying pan', 'kitchen', 'reusable_stock', 'each', true),
  ('Cooking utensil', 'kitchen', 'reusable_stock', 'each', true),
  ('Kitchen knife', 'kitchen', 'reusable_stock', 'each', true),
  ('Chopping board', 'kitchen', 'reusable_stock', 'each', true),
  ('Colander', 'kitchen', 'reusable_stock', 'each', true),
  ('Bottle opener', 'kitchen', 'reusable_stock', 'each', true),
  ('Can opener', 'kitchen', 'reusable_stock', 'each', true),
  ('Serving utensil', 'kitchen', 'reusable_stock', 'each', true),
  ('Food-storage container', 'kitchen', 'reusable_stock', 'each', true),
  ('Bath towel', 'bathroom', 'reusable_stock', 'each', true),
  ('Hand towel', 'bathroom', 'reusable_stock', 'each', true),
  ('Bath mat', 'bathroom', 'reusable_stock', 'each', true),
  ('Hair dryer', 'bathroom', 'fixed_asset', 'each', true),
  ('Toilet brush', 'bathroom', 'fixed_asset', 'each', true),
  ('Bathroom waste bin', 'bathroom', 'fixed_asset', 'each', true),
  ('Rain-shower head', 'bathroom', 'fixed_asset', 'each', true),
  ('Bathroom mirror', 'bathroom', 'fixed_asset', 'each', true),
  ('Washing machine', 'laundry', 'fixed_asset', 'each', true),
  ('Dryer', 'laundry', 'fixed_asset', 'each', true),
  ('Drying rack', 'laundry', 'fixed_asset', 'each', true),
  ('Laundry basket', 'laundry', 'reusable_stock', 'each', true),
  ('Iron', 'laundry', 'fixed_asset', 'each', true),
  ('Ironing board', 'laundry', 'fixed_asset', 'each', true),
  ('Clothes peg', 'laundry', 'reusable_stock', 'each', true),
  ('Vacuum cleaner', 'cleaning', 'fixed_asset', 'each', true),
  ('Mop', 'cleaning', 'reusable_stock', 'each', true),
  ('Mop bucket', 'cleaning', 'reusable_stock', 'each', true),
  ('Broom', 'cleaning', 'reusable_stock', 'each', true),
  ('Dustpan', 'cleaning', 'reusable_stock', 'each', true),
  ('Microfiber cloth', 'cleaning', 'reusable_stock', 'each', true),
  ('Sponge', 'cleaning', 'consumable', 'each', true),
  ('Cleaning gloves', 'cleaning', 'consumable', 'each', true),
  ('Bathroom cleaner', 'cleaning', 'consumable', 'bottle', true),
  ('Glass cleaner', 'cleaning', 'consumable', 'bottle', true),
  ('Floor cleaner', 'cleaning', 'consumable', 'bottle', true),
  ('Surface cleaner', 'cleaning', 'consumable', 'bottle', true),
  ('Disinfectant', 'cleaning', 'consumable', 'bottle', true),
  ('Dishwashing liquid', 'cleaning', 'consumable', 'bottle', true),
  ('Bin bag', 'cleaning', 'consumable', 'each', true),
  ('Toilet cleaner', 'cleaning', 'consumable', 'bottle', true),
  ('Toilet paper', 'guest_consumables', 'consumable', 'roll', true),
  ('Hand soap', 'guest_consumables', 'consumable', 'bottle', true),
  ('Shampoo', 'guest_consumables', 'consumable', 'bottle', true),
  ('Shower gel', 'guest_consumables', 'consumable', 'bottle', true),
  ('Coffee capsule', 'guest_consumables', 'consumable', 'each', true),
  ('Tea', 'guest_consumables', 'consumable', 'pack', true),
  ('Sugar', 'guest_consumables', 'consumable', 'pack', true),
  ('Dishwasher tablet', 'guest_consumables', 'consumable', 'each', true),
  ('Laundry detergent', 'guest_consumables', 'consumable', 'bottle', true),
  ('Paper towel', 'guest_consumables', 'consumable', 'roll', true),
  ('Tissues', 'guest_consumables', 'consumable', 'box', true),
  ('Flat-screen TV', 'electronics', 'fixed_asset', 'each', true),
  ('TV remote', 'electronics', 'reusable_stock', 'each', true),
  ('Wi-Fi router / access point', 'electronics', 'fixed_asset', 'each', true),
  ('Air-conditioning unit', 'electronics', 'fixed_asset', 'each', true),
  ('Air purifier', 'electronics', 'fixed_asset', 'each', true),
  ('Fan', 'electronics', 'fixed_asset', 'each', true),
  ('Heating equipment', 'electronics', 'fixed_asset', 'each', true),
  ('Carbon-monoxide detector', 'safety', 'safety_access', 'each', true),
  ('Smoke detector', 'safety', 'safety_access', 'each', true),
  ('Fire extinguisher', 'safety', 'safety_access', 'each', true),
  ('Fire blanket', 'safety', 'safety_access', 'each', true),
  ('First-aid kit', 'safety', 'safety_access', 'each', true),
  ('Emergency signage', 'safety', 'safety_access', 'each', true),
  ('Emergency light', 'safety', 'safety_access', 'each', true),
  ('Apartment door lock', 'access_keys', 'safety_access', 'each', true),
  ('Apartment key card', 'access_keys', 'safety_access', 'each', true),
  ('Garage access card / control', 'access_keys', 'safety_access', 'each', true),
  ('Balcony chair', 'balcony_outdoor', 'fixed_asset', 'each', true),
  ('Balcony table', 'balcony_outdoor', 'fixed_asset', 'each', true),
  ('Outdoor cushion', 'balcony_outdoor', 'reusable_stock', 'each', true),
  ('Garden furniture', 'balcony_outdoor', 'fixed_asset', 'each', true),
  ('Plant pot', 'balcony_outdoor', 'fixed_asset', 'each', true),
  ('Outdoor light', 'balcony_outdoor', 'fixed_asset', 'each', true),
  ('Dog bed', 'pet_equipment', 'reusable_stock', 'each', true),
  ('Food bowl', 'pet_equipment', 'reusable_stock', 'each', true),
  ('Water bowl', 'pet_equipment', 'reusable_stock', 'each', true),
  ('Pet-cleaning supplies', 'pet_equipment', 'consumable', 'pack', true),
  ('Replacement light bulb', 'maintenance', 'maintenance_part', 'each', true),
  ('Battery', 'maintenance', 'maintenance_part', 'each', true),
  ('Spare shower head', 'maintenance', 'maintenance_part', 'each', true),
  ('Spare toilet seat', 'maintenance', 'maintenance_part', 'each', true),
  ('Plumbing fitting', 'maintenance', 'maintenance_part', 'each', true),
  ('Spare door handle', 'maintenance', 'maintenance_part', 'each', true),
  ('Spare lock', 'maintenance', 'maintenance_part', 'each', true),
  ('Appliance replacement part', 'maintenance', 'maintenance_part', 'each', true),
  ('HVAC filter', 'maintenance', 'maintenance_part', 'each', true),
  ('Air-purifier filter', 'maintenance', 'maintenance_part', 'each', true),
  ('Paint / wall touch-up supplies', 'maintenance', 'maintenance_part', 'pack', true),
  ('Basic tool set', 'maintenance', 'fixed_asset', 'each', true),
  ('Digital check-in terminal', 'property_building', 'safety_access', 'each', true),
  ('Key-card encoder', 'property_building', 'safety_access', 'each', true),
  ('Main entrance access system', 'property_building', 'safety_access', 'each', true),
  ('Garage access system', 'property_building', 'safety_access', 'each', true),
  ('Elevator equipment', 'property_building', 'fixed_asset', 'each', true),
  ('Common-area furniture', 'property_building', 'fixed_asset', 'each', true),
  ('Common-area lighting', 'property_building', 'fixed_asset', 'each', true),
  ('Waste-management equipment', 'property_building', 'fixed_asset', 'each', true),
  ('Bicycle-storage equipment', 'property_building', 'fixed_asset', 'each', true)
on conflict do nothing;
