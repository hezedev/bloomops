-- An individually tracked asset is either held by an employee or stored at a
-- location. Keeping both would make controlled-key custody ambiguous.
alter table public.inventory_assets
  add constraint inventory_assets_one_custodian
  check (assigned_employee_id is null or current_location_id is null);
