begin;

select plan(39);

select ok((select relrowsecurity from pg_class where oid = 'public.inventory_locations'::regclass), 'inventory locations has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_stock_balances'::regclass), 'stock balances has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_transfers'::regclass), 'stock transfers has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_assets'::regclass), 'assets has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_asset_events'::regclass), 'asset events has RLS enabled');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'inventory_locations'), 0::bigint, 'anonymous has no location privileges');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'inventory_assets'), 0::bigint, 'anonymous has no asset privileges');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'asset-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'asset-house@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'asset-inactive@example.test', '', now(), '{}', '{}', now(), now());
update public.profiles set role = 'manager', is_active = true where id = 'b0000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = 'b0000000-0000-4000-8000-000000000002';
update public.profiles set role = 'manager', is_active = false where id = 'b0000000-0000-4000-8000-000000000003';
insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'Klara', 'Moser', 'housekeeping', 'Housekeeper', true);

set local role anon;
select throws_ok('select count(*) from public.inventory_assets', '42501', 'permission denied for table inventory_assets', 'anonymous cannot read assets');

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000003', true);
select results_eq('select count(*)::bigint from public.inventory_locations', array[0::bigint], 'inactive management cannot read locations');
select results_eq('select count(*)::bigint from public.inventory_assets', array[0::bigint], 'inactive management cannot read assets');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', true);
select lives_ok($$insert into public.inventory_locations (id, name, location_type, created_by) values ('b2000000-0000-4000-8000-000000000001', 'Floor one store', 'other', 'b0000000-0000-4000-8000-000000000001')$$, 'management can create a stock location');
select lives_ok($$insert into public.inventory_items (id, name, sku, category, item_kind, unit, default_location_id, reorder_level, created_by) values ('b3000000-0000-4000-8000-000000000001', 'Toilet paper', 'TP-001', 'guest_consumables', 'consumable', 'roll', 'a1000000-0000-4000-8000-000000000002', 10, 'b0000000-0000-4000-8000-000000000001')$$, 'management can create location-aware consumable stock');
select results_eq($$select public.adjust_inventory_stock_at_location('b3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'received', 20, 'Opening stock')$$, array[20], 'receiving stock updates its selected location');
select lives_ok($$select public.transfer_inventory_stock('b3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 6, 'Floor replenishment')$$, 'management can transfer stock atomically');
select results_eq($$select quantity from public.inventory_stock_balances where item_id = 'b3000000-0000-4000-8000-000000000001' and location_id = 'a1000000-0000-4000-8000-000000000002'$$, array[14], 'source location decreases');
select results_eq($$select quantity from public.inventory_stock_balances where item_id = 'b3000000-0000-4000-8000-000000000001' and location_id = 'b2000000-0000-4000-8000-000000000001'$$, array[6], 'destination location increases');
select results_eq($$select current_quantity from public.inventory_items where id = 'b3000000-0000-4000-8000-000000000001'$$, array[20], 'transfer preserves the aggregate balance');
select results_eq($$select count(*)::bigint from public.inventory_transfers where item_id = 'b3000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'transfer ledger records the movement');
select results_eq($$select count(*)::bigint from public.inventory_movements where item_id = 'b3000000-0000-4000-8000-000000000001' and movement_type in ('transfer_out', 'transfer_in')$$, array[2::bigint], 'both location balances receive movement entries');
select throws_ok($$select public.transfer_inventory_stock('b3000000-0000-4000-8000-000000000001', 'b2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 7, 'Impossible transfer')$$, '23514', null, 'transfer cannot exceed source stock');

select lives_ok($$insert into public.inventory_assets (id, asset_tag, name, asset_type, category, condition, status, current_location_id, created_by) values ('b4000000-0000-4000-8000-000000000001', 'VAC-001', 'Housekeeping vacuum', 'equipment', 'housekeeping_equipment', 'good', 'assigned', 'a1000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001')$$, 'management can register an individual asset');
select results_eq($$select count(*)::bigint from public.inventory_asset_events where asset_id = 'b4000000-0000-4000-8000-000000000001' and event_type = 'registered'$$, array[1::bigint], 'asset registration creates lifecycle history');
select lives_ok($$insert into public.inventory_assets (id, asset_tag, name, asset_type, category, key_code, access_scope, condition, status, current_location_id, created_by) values ('b4000000-0000-4000-8000-000000000002', 'KEY-A101-01', 'A-101 spare key', 'key_access', 'keys_access', 'A101-S1', 'Apartment A-101', 'good', 'assigned', 'a1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001')$$, 'management can register a controlled key');
select results_eq($$select count(*)::bigint from public.inventory_asset_events where asset_id = 'b4000000-0000-4000-8000-000000000002' and event_type = 'registered'$$, array[1::bigint], 'key registration creates custody history');
select lives_ok($$select public.transition_inventory_asset('b4000000-0000-4000-8000-000000000002', 'assigned', 'good', null, 'b1000000-0000-4000-8000-000000000001', 'Issued for cleaning access')$$, 'management can issue a controlled key to an employee');
select results_eq($$select assigned_employee_id from public.inventory_assets where id = 'b4000000-0000-4000-8000-000000000002'$$, array['b1000000-0000-4000-8000-000000000001'::uuid], 'key record stores its current holder');
select results_eq($$select count(*)::bigint from public.inventory_asset_events where asset_id = 'b4000000-0000-4000-8000-000000000002' and event_type = 'assigned'$$, array[1::bigint], 'key issue is recorded in immutable custody history');
select throws_ok($$update public.inventory_assets set status = 'lost' where id = 'b4000000-0000-4000-8000-000000000002'$$, '42501', null, 'asset lifecycle cannot be changed outside the controlled workflow');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
select results_eq($$select count(*)::bigint from public.inventory_locations where id = 'b2000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'active staff can read operational locations');
select results_eq($$select count(*)::bigint from public.inventory_items where id = 'b3000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'active staff can read stock catalog');
select results_eq($$select count(*)::bigint from public.inventory_transfers where item_id = 'b3000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'active staff can read transfer history');
select results_eq($$select count(*)::bigint from public.inventory_assets where id in ('b4000000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-000000000002')$$, array[1::bigint], 'frontline staff sees operational equipment but not controlled keys');
select results_eq($$select count(*)::bigint from public.inventory_assets where asset_type = 'key_access'$$, array[0::bigint], 'frontline staff cannot read controlled key custody');
select results_eq($$select count(*)::bigint from public.inventory_asset_events where asset_id = 'b4000000-0000-4000-8000-000000000002'$$, array[0::bigint], 'frontline staff cannot read controlled key history');
select throws_ok($$select public.transfer_inventory_stock('b3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'b2000000-0000-4000-8000-000000000001', 1, 'Forged transfer')$$, '42501', null, 'frontline staff cannot transfer stock');
select throws_ok($$select public.transition_inventory_asset('b4000000-0000-4000-8000-000000000001', 'lost', 'good', null, null, 'Forged loss')$$, '42501', null, 'frontline staff cannot change asset lifecycle');
select throws_ok($$insert into public.inventory_locations (name, location_type, created_by) values ('Forged store', 'other', 'b0000000-0000-4000-8000-000000000002')$$, '42501', null, 'frontline staff cannot create locations');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000003', true);
select results_eq('select count(*)::bigint from public.inventory_assets', array[0::bigint], 'inactive management cannot read any assets');
select results_eq('select count(*)::bigint from public.inventory_stock_balances', array[0::bigint], 'inactive management cannot read stock balances');

select * from finish();
rollback;
