begin;

select plan(27);

select ok((select relrowsecurity from pg_class where oid = 'public.inventory_items'::regclass), 'inventory items has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_movements'::regclass), 'inventory movements has RLS enabled');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'inventory_items'), 0::bigint, 'anonymous has no item privileges');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and table_name = 'inventory_movements'), 0::bigint, 'anonymous has no movement privileges');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'inventory-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'inventory-housekeeping@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'inventory-inactive@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = 'e0000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = 'e0000000-0000-4000-8000-000000000002';
update public.profiles set role = 'manager', is_active = false where id = 'e0000000-0000-4000-8000-000000000003';

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);

select lives_ok($$insert into public.inventory_items (id, name, sku, category, unit, reorder_level, default_location_id, created_by) values ('e1000000-0000-4000-8000-000000000001', 'Bathroom cleaner', 'HK-001', 'cleaning_supplies', 'bottle', 5, 'a1000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001')$$, 'management can create an inventory item');
select results_eq($$select current_quantity from public.inventory_items where id = 'e1000000-0000-4000-8000-000000000001'$$, array[0], 'new items start at zero stock');
select throws_ok($$update public.inventory_items set current_quantity = 9 where id = 'e1000000-0000-4000-8000-000000000001'$$, '42501', null, 'management cannot edit a balance directly');
select results_eq($$select public.adjust_inventory_stock('e1000000-0000-4000-8000-000000000001', 'received', 10, 'Opening delivery')$$, array[10], 'receiving stock returns the new balance');
select results_eq($$select current_quantity from public.inventory_items where id = 'e1000000-0000-4000-8000-000000000001'$$, array[10], 'received stock updates the item balance');
select results_eq($$select movement_type::text || ':' || quantity_change::text from public.inventory_movements where item_id = 'e1000000-0000-4000-8000-000000000001'$$, array['received:10'], 'receipt movement is recorded');
select results_eq($$select public.adjust_inventory_stock('e1000000-0000-4000-8000-000000000001', 'consumed', -3, 'Used for apartment cleaning')$$, array[7], 'consumption reduces stock');
select results_eq($$select public.adjust_inventory_stock('e1000000-0000-4000-8000-000000000001', 'correction', -2, 'Count correction')$$, array[5], 'a correction can reduce stock');
select results_eq($$select count(*)::bigint from public.inventory_movements where item_id = 'e1000000-0000-4000-8000-000000000001'$$, array[3::bigint], 'every stock change creates a movement');
select throws_ok($$select public.adjust_inventory_stock('e1000000-0000-4000-8000-000000000001', 'consumed', -6, 'Impossible consumption')$$, '23514', null, 'stock cannot fall below zero');
select results_eq($$select current_quantity from public.inventory_items where id = 'e1000000-0000-4000-8000-000000000001'$$, array[5], 'a rejected adjustment leaves the balance unchanged');
select throws_ok($$update public.inventory_movements set reason = 'Changed' where item_id = 'e1000000-0000-4000-8000-000000000001'$$, '42501', null, 'movement history cannot be updated');
select throws_ok($$delete from public.inventory_movements where item_id = 'e1000000-0000-4000-8000-000000000001'$$, '42501', null, 'movement history cannot be deleted');
select lives_ok($$update public.inventory_items set storage_location = 'Main store' where id = 'e1000000-0000-4000-8000-000000000001'$$, 'management can update catalog details');

select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
select results_eq($$select name from public.inventory_items where id = 'e1000000-0000-4000-8000-000000000001'$$, array['Bathroom cleaner'], 'active staff can read active stock');
select results_eq($$select count(*)::bigint from public.inventory_movements where item_id = 'e1000000-0000-4000-8000-000000000001'$$, array[3::bigint], 'active staff can read movement history');
select throws_ok($$insert into public.inventory_items (name, sku, category, created_by) values ('Forged', 'BAD-1', 'other', 'e0000000-0000-4000-8000-000000000002')$$, '42501', null, 'restricted staff cannot create items');
select results_eq($$with changed as (update public.inventory_items set notes = 'Forged' where id = 'e1000000-0000-4000-8000-000000000001' returning id) select count(*)::bigint from changed$$, array[0::bigint], 'restricted staff cannot update items');
select throws_ok($$select public.adjust_inventory_stock('e1000000-0000-4000-8000-000000000001', 'received', 1, 'Forged receipt')$$, '42501', null, 'restricted staff cannot adjust stock');

select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
select lives_ok($$update public.inventory_items set is_active = false where id = 'e1000000-0000-4000-8000-000000000001'$$, 'management can deactivate an item without deleting history');

select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);
select results_eq($$select count(*)::bigint from public.inventory_items where id = 'e1000000-0000-4000-8000-000000000001'$$, array[0::bigint], 'restricted staff cannot see inactive items');

select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000003', true);
select results_eq($$select count(*)::bigint from public.inventory_items$$, array[0::bigint], 'inactive users cannot read inventory items');
select results_eq($$select count(*)::bigint from public.inventory_movements$$, array[0::bigint], 'inactive users cannot read movement history');

select * from finish();
rollback;
