-- Grant the new catalog columns explicitly and keep the asset event enum cast
-- visible to the schema linter on databases upgraded from the earlier ledger.

revoke insert, update on public.inventory_items from authenticated;
grant insert (
  id, name, sku, category, item_kind, unit, storage_location,
  default_location_id, reorder_level, notes, is_active, created_by
) on public.inventory_items to authenticated;
grant update (
  name, sku, category, item_kind, unit, storage_location,
  default_location_id, reorder_level, notes, is_active
) on public.inventory_items to authenticated;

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

revoke all on function public.transition_inventory_asset(uuid, public.inventory_asset_status, public.inventory_asset_condition, uuid, uuid, text) from public;
grant execute on function public.transition_inventory_asset(uuid, public.inventory_asset_status, public.inventory_asset_condition, uuid, uuid, text) to authenticated, service_role;
