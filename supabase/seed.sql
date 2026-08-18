-- Phase 1 development/demo records only. This seed contains no credentials and
-- is safe to recreate with `supabase db reset` in a local Supabase environment.

insert into public.apartments (
  id,
  name,
  apartment_type,
  floor,
  status,
  notes,
  is_active
)
values
  ('10000000-0000-4000-8000-000000000001', 'A-101', 'Studio', '1', 'ready', 'Courtyard-facing studio.', true),
  ('10000000-0000-4000-8000-000000000002', 'A-204', 'One bedroom', '2', 'occupied', null, true),
  ('10000000-0000-4000-8000-000000000003', 'B-305', 'Two bedroom', '3', 'cleaning_required', 'Demo turnover record.', true),
  ('10000000-0000-4000-8000-000000000004', 'B-402', 'Studio', '4', 'maintenance', 'Out-of-service maintenance scenario.', true),
  ('10000000-0000-4000-8000-000000000005', 'Archive-01', 'Studio', 'Ground', 'vacant', 'Inactive demo apartment.', false),
  ('10000000-0000-4000-8000-000000000006', 'HK-501', 'One bedroom', '5', 'vacant', 'Housekeeping inspection demo.', true),
  ('10000000-0000-4000-8000-000000000007', 'HK-502', 'Two bedroom', '5', 'occupied', 'Housekeeping rework demo.', true)
on conflict (id) do nothing;

insert into public.employees (
  id,
  first_name,
  last_name,
  email,
  phone,
  department,
  job_title,
  is_active,
  start_date,
  notes
)
values
  ('20000000-0000-4000-8000-000000000001', 'Maya', 'Klein', 'maya.klein@example.test', '+43 555 0101', 'management', 'Operations Manager', true, '2025-02-03', 'Development data only.'),
  ('20000000-0000-4000-8000-000000000002', 'Elena', 'Rossi', 'elena.rossi@example.test', '+43 555 0102', 'housekeeping', 'Housekeeping Specialist', true, '2025-05-12', null),
  ('20000000-0000-4000-8000-000000000003', 'Noah', 'Huber', 'noah.huber@example.test', '+43 555 0103', 'maintenance', 'Maintenance Technician', true, '2024-11-18', null),
  ('20000000-0000-4000-8000-000000000004', 'Iris', 'Bauer', null, null, 'operations', 'Operations Assistant', false, null, 'Inactive demo employee.'),
  ('20000000-0000-4000-8000-000000000005', 'David', 'Novak', 'david.novak@example.test', '+43 555 0105', 'maintenance', 'Maintenance Engineer', true, '2025-01-15', 'Unlinked workload demo employee.')
on conflict (id) do nothing;
