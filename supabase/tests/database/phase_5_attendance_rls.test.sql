begin;

select plan(63);

select ok((select relrowsecurity from pg_class where oid = 'public.work_schedules'::regclass), 'work schedules has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance_sessions'::regclass), 'attendance sessions has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance_breaks'::regclass), 'attendance breaks has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.timesheets'::regclass), 'timesheets has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance_events'::regclass), 'attendance events has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.attendance_settings'::regclass), 'attendance settings has RLS enabled');
select is((select count(*)::bigint from information_schema.role_table_grants where grantee = 'anon' and table_name in ('attendance_sessions', 'attendance_breaks', 'work_schedules', 'timesheets', 'attendance_events')), 0::bigint, 'anonymous holds no attendance privileges');

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'phase5-manager@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'phase5-worker@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'phase5-coworker@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'phase5-inactive@example.test', '', now(), '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'phase5-owner@example.test', '', now(), '{}', '{}', now(), now());

update public.profiles set role = 'manager', is_active = true where id = 'b0000000-0000-4000-8000-000000000001';
update public.profiles set role = 'housekeeping', is_active = true where id = 'b0000000-0000-4000-8000-000000000002';
update public.profiles set role = 'maintenance', is_active = true where id = 'b0000000-0000-4000-8000-000000000003';
update public.profiles set role = 'housekeeping', is_active = false where id = 'b0000000-0000-4000-8000-000000000004';
update public.profiles set role = 'owner_admin', is_active = true where id = 'b0000000-0000-4000-8000-000000000005';

insert into public.employees (id, profile_id, first_name, last_name, department, job_title, is_active)
values
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'Phase5', 'Worker', 'housekeeping', 'Housekeeper', true),
  ('b1000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003', 'Phase5', 'Coworker', 'maintenance', 'Technician', true),
  ('b1000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004', 'Phase5', 'Inactive', 'housekeeping', 'Housekeeper', false),
  ('b1000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'Phase5', 'Manager', 'management', 'Operations Manager', true);

create temp table phase5_ids (name text primary key, value uuid);
grant select, insert on phase5_ids to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);

-- Inactive users are denied before any attendance state is touched.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000004', true);
select throws_ok($$select public.attendance_clock_in()$$, '42501', 'Only an active user can record attendance', 'inactive users cannot clock in');

-- Management-only schedule control.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
select throws_ok($$select public.create_work_schedule('b1000000-0000-4000-8000-000000000001', current_date, '08:00', '16:00', 30, null)$$, '42501', 'Only active management can manage schedules', 'employees cannot create schedules');
select throws_ok($$select public.update_attendance_settings(10, 10)$$, '42501', 'Only active management can change attendance settings', 'employees cannot change attendance policy');
select throws_ok($$insert into public.work_schedules (employee_id, work_date, starts_at, ends_at, created_by) values ('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), now(), now() + interval '8 hours', 'b0000000-0000-4000-8000-000000000002')$$, '42501', NULL, 'employees hold no insert privilege on schedules');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', true);
select lives_ok($$insert into phase5_ids values ('schedule', public.create_work_schedule('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), '00:00', '23:59', 30, 'Acceptance schedule'))$$, 'management can create a scheduled period');
select throws_ok($$select public.create_work_schedule('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), '08:00', '08:00', 30, null)$$, '23514', 'Scheduled end must be after scheduled start', 'zero-length schedules are rejected');
select throws_ok($$select public.create_work_schedule('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), '08:00', '16:00', -5, null)$$, '23514', 'Break allowance cannot be negative', 'negative break allowance is rejected');
select throws_ok($$select public.create_work_schedule('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), '10:00', '18:00', 30, null)$$, '23P01', NULL, 'overlapping schedules for one employee are rejected');
select throws_ok($$select public.create_work_schedule('b1000000-0000-4000-8000-000000000003', public.attendance_business_date(now()) + 1, '08:00', '16:00', 30, null)$$, '23514', 'Choose an active employee', 'schedules require an existing active employee');

-- Trusted clock workflow.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
select lives_ok($$insert into phase5_ids values ('session', public.attendance_clock_in())$$, 'a linked active employee can clock in');
select results_eq($$select employee_id from public.attendance_sessions where id = (select value from phase5_ids where name = 'session')$$, array['b1000000-0000-4000-8000-000000000001'::uuid], 'the session belongs to the authenticated employee');
select ok((select abs(extract(epoch from (clocked_in_at - now()))) < 120 from public.attendance_sessions where id = (select value from phase5_ids where name = 'session')), 'clock-in uses trusted database time');
select results_eq($$select schedule_id from public.attendance_sessions where id = (select value from phase5_ids where name = 'session')$$, array[(select value from phase5_ids where name = 'schedule')], 'the session links to the matching schedule');
select throws_ok($$select public.attendance_clock_in()$$, '23505', 'You are already clocked in', 'duplicate clock-in is rejected');
select throws_ok($$insert into public.attendance_sessions (employee_id, work_date, clocked_in_at) values ('b1000000-0000-4000-8000-000000000002', current_date, now())$$, '42501', NULL, 'employees cannot forge a session for another employee');
select throws_ok($$update public.attendance_sessions set clocked_in_at = now() - interval '5 hours' where id = (select value from phase5_ids where name = 'session')$$, '42501', NULL, 'employees cannot rewrite their own clock time');
select throws_ok($$update public.attendance_sessions set status = 'closed', clocked_out_at = now() where id = (select value from phase5_ids where name = 'session')$$, '42501', NULL, 'employees cannot close a session by direct update');

select lives_ok($$insert into phase5_ids values ('break', public.attendance_start_break())$$, 'an employee can start a break');
select results_eq($$select status::text from public.attendance_sessions where id = (select value from phase5_ids where name = 'session')$$, array['on_break'], 'starting a break moves the session to on_break');
select throws_ok($$select public.attendance_start_break()$$, '23514', 'You are already on a break', 'a second concurrent break is rejected');
select throws_ok($$select public.attendance_clock_out()$$, '23514', 'End your break before clocking out', 'clocking out during a break is rejected rather than silently closing it');
select lives_ok($$select public.attendance_end_break()$$, 'an employee can end their break');
select ok((select ended_at > started_at from public.attendance_breaks where id = (select value from phase5_ids where name = 'break')), 'break duration is positive');
select throws_ok($$select public.attendance_end_break()$$, '23514', 'No break is currently running', 'ending a break twice is rejected');
select lives_ok($$select public.attendance_clock_out()$$, 'an employee can clock out');
select throws_ok($$select public.attendance_clock_out()$$, '23514', 'You are not clocked in', 'clocking out twice is rejected');
select throws_ok($$select public.attendance_start_break()$$, '23514', 'Clock in before starting a break', 'a break cannot start without an open session');

-- Coworker isolation.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000003', true);
select results_eq($$select count(*)::bigint from public.attendance_sessions where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, array[0::bigint], 'an employee cannot read a coworker attendance session');
select results_eq($$select count(*)::bigint from public.attendance_events where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, array[0::bigint], 'an employee cannot read coworker attendance history');
select results_eq($$select count(*)::bigint from public.work_schedules where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, array[0::bigint], 'an employee cannot read a coworker schedule');
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'session'), to_char(now(), 'YYYY-MM-DD"T"HH24:MI'), null, 'Trying to edit a coworker record')$$, '42501', 'Only active management can correct attendance', 'employees cannot correct attendance');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'session'), to_char(now(), 'YYYY-MM-DD"T"HH24:MI'), null, 'Fixing my own hours')$$, '42501', 'Only active management can correct attendance', 'employees cannot self-edit historical attendance');
select results_eq($$select count(*)::bigint from public.attendance_sessions where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'an employee can read their own attendance');

-- Append-only history.
select throws_ok($$update public.attendance_events set reason = 'rewritten' where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, '42501', NULL, 'application roles hold no update privilege on attendance history');
select throws_ok($$delete from public.attendance_events where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, '42501', NULL, 'application roles hold no delete privilege on attendance history');

-- Manager corrections are reasoned and audited.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', true);
select results_eq($$select count(*)::bigint from public.attendance_sessions where employee_id = 'b1000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'management can read staff attendance');
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'session'), to_char(now() - interval '4 hours', 'YYYY-MM-DD"T"HH24:MI'), to_char(now() - interval '1 hour', 'YYYY-MM-DD"T"HH24:MI'), 'Moving the session away from its recorded break.')$$, '23514', 'Correct the recorded breaks before moving the session outside them', 'a correction cannot orphan the recorded breaks');

select lives_ok($$insert into phase5_ids values ('missing', public.create_corrected_attendance_session('b1000000-0000-4000-8000-000000000001', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:00', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:00', 'Employee forgot to clock in for the morning shift.'))$$, 'management can record a missing session with a reason');
select results_eq($$select source::text from public.attendance_sessions where id = (select value from phase5_ids where name = 'missing')$$, array['manager_correction'], 'a manager-recorded session is marked as a correction');
select results_eq($$select count(*)::bigint from public.attendance_events where event_type = 'missing_punch_resolved' and reason = 'Employee forgot to clock in for the morning shift.' and actor_user_id = 'b0000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'recording a missing punch is audited with actor and reason');
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'missing'), to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:00', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:00', 'bad')$$, '23514', 'A correction reason is required', 'corrections require a reason');
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'missing'), to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:00', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:00', 'Reversed times should be rejected outright.')$$, '23514', 'Clock-out must be after clock-in', 'a correction cannot invert the session');
select lives_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'missing'), to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:30', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:30', 'Terminal was offline; times confirmed with the supervisor.')$$, 'management can correct a session with a reason');
select results_eq($$select count(*)::bigint from public.attendance_events where event_type = 'session_corrected' and reason = 'Terminal was offline; times confirmed with the supervisor.' and actor_user_id = 'b0000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'the correction records actor and reason');
select ok((select old_data ? 'clocked_in_at' and new_data ? 'clocked_in_at' from public.attendance_events where event_type = 'session_corrected' limit 1), 'the correction preserves before and after values');

-- Timesheet lifecycle and approval authorization.
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
select lives_ok($$insert into phase5_ids values ('timesheet', public.submit_timesheet(public.attendance_business_date(now())))$$, 'an employee can submit their own week');
select throws_ok($$select public.review_timesheet('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), 'approve', null)$$, '42501', 'Only active management can review timesheets', 'employees cannot approve their own timesheet');

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000001', true);
select throws_ok($$select public.review_timesheet('b1000000-0000-4000-8000-000000000004', public.attendance_business_date(now()), 'approve', null)$$, '42501', 'You cannot review your own timesheet', 'a manager cannot approve their own timesheet');
select lives_ok($$select public.review_timesheet('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), 'approve', null)$$, 'management can approve a submitted week');
select results_eq($$select status::text from public.timesheets where id = (select value from phase5_ids where name = 'timesheet')$$, array['approved'], 'the approved week records its status');
select throws_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'missing'), to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:45', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:45', 'Late adjustment after approval.')$$, '42501', 'Reopen the approved timesheet before correcting this record', 'approved periods are protected from silent correction');
select throws_ok($$select public.review_timesheet('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), 'reopen', null)$$, '23514', 'Record why this approved week is being reopened', 'reopening an approved week requires a reason');
select lives_ok($$select public.review_timesheet('b1000000-0000-4000-8000-000000000001', public.attendance_business_date(now()), 'reopen', 'Payroll query raised by the employee.')$$, 'management can reopen an approved week with a reason');
select lives_ok($$select public.correct_attendance_session((select value from phase5_ids where name = 'missing'), to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T08:45', to_char(public.attendance_business_date(now()), 'YYYY-MM-DD') || 'T12:45', 'Adjustment applied after the week was reopened.')$$, 'correction is allowed once the week is reopened');

reset role;
select throws_ok($$update public.attendance_events set reason = 'rewritten by a trusted role' where id = (select min(id) from public.attendance_events)$$, '42501', 'Attendance history is append-only', 'the append-only trigger blocks even a trusted role');
select throws_ok($$delete from public.attendance_events where id = (select min(id) from public.attendance_events)$$, '42501', 'Attendance history is append-only', 'attendance history cannot be deleted by a trusted role');

select * from finish();
rollback;
