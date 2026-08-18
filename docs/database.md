# Bloom Ops Database

## Purpose

This document describes the Phase 1 foundation, Phase 2 task engine, Phase 3 housekeeping extension, Phase 4 maintenance extension, Phase 5 time and attendance, Phase 6 reporting access, security policies, audit behavior, Storage boundary, and safe development setup. Files in `supabase/migrations/` are the executable schema source of truth.

## Migration strategy

- All schema changes must be new, versioned SQL migrations.
- `supabase db reset` rebuilds a clean local database, applies migrations, and loads `supabase/seed.sql`.
- Do not edit an already-shared migration to change production schema; add a forward migration.
- Destructive changes require explicit justification, a data-preservation plan, and validation.

The initial migration is `202608170001_phase_1_foundation.sql`. The forward migration `202608170002_service_role_administration.sql` grants the trusted Supabase `service_role` the table and sequence privileges needed for local administrative bootstrap while RLS continues to govern application roles.

`202608170003_phase_2_task_management.sql` adds the task engine, transition/checklist enforcement, task activity, task collaboration, private attachment bucket, and all Phase 2 RLS policies.

`202608170004_phase_3_housekeeping.sql` adds cleaning types, checklist templates, the task-linked housekeeping job extension, photo context, guarded apartment synchronization, workflow RPCs, Phase 3 RLS, and representative templates.

`202608180001_phase_4_maintenance.sql` adds maintenance category/severity/impact/photo enums, the task-linked issue extension, reporter access, repair/verification workflows, multiple-blocker-safe apartment synchronization, Housekeeping coexistence, and Phase 4 RLS.

`202608190001_phase_5_time_attendance.sql` adds attendance settings, lightweight work schedules, attendance sessions and breaks, weekly timesheets, an append-only attendance event history, the trusted clock and correction/approval RPCs, and Phase 5 RLS.

Phase 6 adds **no migration**. The management dashboard and reports aggregate existing Phase 1-5 records, so they introduce no tables, enums, functions, or policies. Reporting reads through the same RLS-scoped client as every other screen, which is why a restricted role's aggregate is automatically limited to the rows that role may already see.

## Schema

### `profiles`

One-to-one application profile for `auth.users`:

- `id` references the Auth user.
- `first_name`, `last_name`, and optional `display_name` support staff presentation.
- `role` uses `app_role`: `owner_admin`, `manager`, `housekeeping`, or `maintenance`.
- `is_active` grants or removes ordinary application access independently of the Auth session.
- `created_at` and `updated_at` are database-managed timestamps.

An Auth insert trigger creates a profile as inactive Housekeeping. User-supplied metadata can populate names but cannot select the initial role or active state.

### `employees`

Employment and operations records are separate from authentication:

- Optional unique `profile_id` links an employee to a profile.
- Name, optional email/phone, department, job title, active state, optional start date, notes, and timestamps are stored.
- Department uses `employee_department`: `administration`, `management`, `housekeeping`, `maintenance`, or `operations`.
- Non-null emails are unique case-insensitively.

Only an active Owner/Admin may add or change the profile link. Phase 1 screens do not expose it.

### `apartments`

- `name` is the unique apartment number/name.
- `apartment_type`, `floor`, operational `status`, optional notes, active state, and timestamps are stored.
- Status uses `apartment_status`: `vacant`, `occupied`, `cleaning_required`, `cleaning`, `inspection`, `ready`, or `maintenance`.
- No reservation relationship exists in Phase 1.

### `audit_log`

Append-only records capture inserts, updates, and deletes for profiles, employees, and apartments. Each entry stores the table, record ID, operation, old/new JSON snapshots, authenticated actor when available, and timestamp.

Authenticated application roles receive no direct insert, update, or delete grant on this table. Security-definer triggers write audit rows.

### Phase 2 task tables

- `tasks`: title, instructions, optional apartment, flexible task type, priority, lifecycle status, creator, optional active employee assignment, due/workflow timestamps, archive state, and record timestamps.
- `task_checklist_items`: ordered required/optional steps with completion actor and timestamp.
- `task_comments`: immutable task-scoped author, text, and timestamp records.
- `task_attachments`: immutable task/uploader/file metadata for private Storage objects.
- `task_activity`: append-only material task events with actor, details, and timestamp.

Priorities are `low`, `normal`, `high`, and `urgent`. Statuses are `todo`, `in_progress`, `review`, `completed`, `rejected`, and `cancelled`.

### Phase 3 housekeeping tables

- `housekeeping_checklist_templates`: reusable active/inactive standards keyed by cleaning type.
- `housekeeping_checklist_template_items`: stable ordered required/optional template steps.
- `housekeeping_jobs`: one-to-one task extension with required apartment, cleaning type, template identity/name snapshot, prior apartment state, evidence setting, and inspection actor/time.

Cleaning types are `checkout`, `routine`, `deep`, and `linen_service`. Instantiated steps live in `task_checklist_items`, so template changes never mutate existing work. `task_attachments.housekeeping_context` optionally classifies cleaning evidence while retaining Phase 2 Storage security.

### Phase 4 maintenance table

- `maintenance_issues`: one-to-one task extension with apartment/internal location, category, severity, reporter/time, operational impact/restoration state, optional housekeeping source, repair record, and verification/closure metadata.

Categories cover the principal property systems plus general/other. Severity is `minor`, `moderate`, `major`, or `critical`; operational impact is `none`, `degraded`, or `out_of_service`. `task_attachments.maintenance_context` classifies reported, diagnostic, during-repair, repaired-condition, damage, or other evidence while retaining the existing private bucket and policies.

### Phase 5 attendance tables

- `attendance_settings`: single-row company policy holding the operational timezone and the late-arrival/early-departure grace minutes.
- `work_schedules`: employee, work date, absolute start/end, unpaid break minutes, notes, `scheduled`/`cancelled` state, creator, and timestamps.
- `attendance_sessions`: employee, business work date, clock-in, optional clock-out, `open`/`on_break`/`closed` state, `employee`/`manager_correction` source, and an optional matched schedule.
- `attendance_breaks`: session-scoped start/end with the same source classification.
- `timesheets`: employee, Monday-anchored weekly period, `open`/`submitted`/`approved`/`returned` state, submitter, reviewer, and review note.
- `attendance_events`: append-only history of clock, correction, timesheet, schedule, and settings events with actor, reason, and before/after JSON snapshots.

### Timezone and DST model

Bloom Living operates in Austria and the operational timezone is `Europe/Vienna`, stored in `attendance_settings.timezone`.

- Every moment is stored as `timestamptz`, so values are absolute instants rather than wall-clock strings.
- A business date is derived with `attendance_business_date(moment)`, which converts the instant into the operational timezone. A session opened at 23:30 UTC therefore belongs to the following Vienna day.
- Durations are computed from the difference between absolute instants, so a shift spanning a DST transition yields true elapsed time rather than wall-clock arithmetic.
- Managers enter schedules and corrections as local wall-clock values. `create_work_schedule` takes a date plus local start/end times, and the correction functions take `YYYY-MM-DDTHH:MM` text converted by `attendance_local_to_instant`. The database remains the single authority on timezone conversion; the application never performs offset arithmetic.
- Overnight work is supported because a schedule stores absolute start and end instants. When the local end time is earlier than or equal to the local start time, `create_work_schedule` rolls the end to the next day. A local end exactly equal to the local start is rejected rather than being treated as a 24-hour period.

### Trusted time

Employee clock actions never accept a client-supplied timestamp. `attendance_clock_in`, `attendance_start_break`, `attendance_end_break`, and `attendance_clock_out` take no moment argument and read `clock_timestamp()` inside a `SECURITY DEFINER` function. `clock_timestamp()` is used rather than `now()` so each event records the moment it actually happened instead of the enclosing transaction's start time.

Manager corrections intentionally accept an explicit local moment, but require a reason of at least five characters, validate ordering and span, and record before/after snapshots.

### Phase 5 integrity enforcement

- A partial unique index allows at most one `open` or `on_break` session per employee, independent of calendar day.
- A partial unique index allows at most one unfinished break per session.
- Check constraints reject a clock-out at or before its clock-in, a session longer than 24 hours, a break ending at or before it starts, an inconsistent closed state, a negative or oversized unpaid break, and a weekly period that is not a Monday-anchored seven days.
- A GiST exclusion constraint rejects overlapping `scheduled` periods for the same employee.
- Clocking out while a break is running is rejected rather than silently closing the break. This behaviour is deliberate and covered by tests.
- A break is always created against the caller's own open session, so it can never belong to another employee or fall outside its session.
- Corrections cannot move a session outside its recorded breaks, and a corrected break must stay inside its session.
- A correction is refused while the covering week is `approved`; management must reopen the week first, with a reason.
- Approval is refused while the week still contains an open session or unfinished break, and nobody may review their own timesheet.
- A manager cannot correct their own attendance record unless they are an Owner/Admin.
- `attendance_events` rejects every update and delete through a trigger, so even a trusted role cannot rewrite history. Its identifiers are plain columns rather than foreign keys, matching `audit_log`, because an append-only history must survive deletion of the record it describes and a referential action such as `ON DELETE SET NULL` would itself be a forbidden rewrite.

## Row Level Security

RLS is enabled on all Phase 1 public tables. Anonymous receives no table privileges or policies.

| Table | Owner/Admin | Manager | Housekeeping / Maintenance |
| --- | --- | --- | --- |
| `profiles` | Read all; insert/update/delete | Read all; update own non-protected fields | Read and update own non-protected fields |
| `employees` | Read/create/update/delete | Read/create/update | Read own linked record only |
| `apartments` | Read/create/update/delete | Read/create/update | Read only while active |
| `audit_log` | Read | Read | No access |
| `tasks` | All visible; create/update | All visible; create/update | Assigned active tasks plus own maintenance reports; workflow update only |
| `task_checklist_items` | Manage/read permitted tasks | Manage/read permitted tasks | Read assigned; complete while in progress |
| `task_comments` | Read/add on permitted tasks | Read/add on permitted tasks | Read/add on assigned tasks |
| `task_attachments` | Read/add/remove on permitted tasks | Read/add/remove on permitted tasks | Read/add assigned; remove own |
| `task_activity` | Read all task activity | Read all task activity | Read assigned task activity |
| Housekeeping templates/items | Read/manage | Read/manage | Read only while active |
| `housekeeping_jobs` | Read/create/update | Read/create/update | Assigned Housekeeping only; Maintenance none |
| `maintenance_issues` | Read/manage | Read/manage | Assigned Maintenance or own report only; workflow RPCs constrain writes |
| `work_schedules` | Read all; manage via RPC | Read all; manage via RPC | Read own only |
| `attendance_sessions` | Read all | Read all | Read own only |
| `attendance_breaks` | Read all | Read all | Read own session breaks only |
| `timesheets` | Read all; review via RPC | Read all; review via RPC | Read own; submit own via RPC |
| `attendance_events` | Read all | Read all | Read own only |
| `attendance_settings` | Read; update via RPC | Read; update via RPC | Read only |

Application roles hold **no** insert, update, or delete privilege on any Phase 5 table. Every Phase 5 write goes through a `SECURITY DEFINER` workflow function, so a client cannot forge an employee reference, a clock time, or an approval field even with a valid session.

Helper functions (`current_app_role`, `is_active_user`, `can_manage_operations`, and `is_owner_admin`) are `SECURITY DEFINER`, use an empty search path, and are executable only by `authenticated`. This avoids recursive profile-policy evaluation while keeping the logic centralized.

### Protected-field enforcement

RLS row access alone cannot restrict individual columns safely for all update paths, so triggers provide additional enforcement:

- Non-owner users cannot change `profiles.role` or `profiles.is_active`, including on their own profile.
- Managers cannot link or unlink `employees.profile_id`.
- Trusted database/administrative operations with no end-user JWT may perform bootstrap work.

Application Server Actions also enforce roles. These checks improve error handling but do not replace RLS or triggers.

### Task integrity enforcement

- Only active employees may be assigned; Phase 2 does not restrict assignment by department.
- New tasks begin in `todo`.
- Valid transitions are enforced by `is_valid_task_transition` and `enforce_task_write`, not arbitrary client updates.
- Assigned employees can only start, submit for review, or resume rejected work on their own tasks.
- Only management can review, reject, complete, cancel, reassign, edit task fields, or archive terminal work.
- Required checklist items must be complete before review or completion.
- Checklist structure is editable by management only before work or after rejection; completion metadata is database managed.
- Completed/cancelled task content is immutable. Only terminal tasks may be archived.

### Private task image storage

The `task-attachments` bucket is private. Its Storage RLS reads the task ID and uploader ID from `<task-id>/<uploader-id>/<unique-file-name>`, repeats task access checks, and prevents cross-task reads. JPEG, PNG, and WebP files are limited to 5 MB. The application stores metadata separately and creates short-lived signed URLs only after task authorization succeeds.

### Housekeeping integrity enforcement

- Job creation is management-only, takes a transaction advisory lock per apartment, rejects conflicting active jobs, snapshots the selected active same-type template, and sets the apartment to `cleaning_required` atomically.
- Only active Housekeeping employees may be assigned to housekeeping jobs.
- Housekeeping task status changes must use `transition_housekeeping_job`; the generic task RPC and direct updates are blocked.
- Start, inspection submission, approval, rejection, and cancellation synchronize apartment state in the same database transaction.
- Required checklist completion and, when configured, a `final_condition` image gate inspection submission.
- Only management may approve/reject inspection. Cleaners cannot self-approve or set an apartment Ready.
- Manual apartment status changes are blocked while an active housekeeping job controls that apartment.
- Cancelling an unstarted job restores its recorded prior state; cancelling started work leaves the apartment `cleaning_required`.

### Phase 4 maintenance table and integrity enforcement

`maintenance_issues` links uniquely to a generic task and stores optional apartment/internal location, category, severity, reporter/time, operational impact, safe restoration status, optional source housekeeping job, diagnostic/work/parts notes, resolution summary, and verifier/closure metadata. It does not duplicate task assignment, priority, due time, instructions, lifecycle, comments, evidence, or activity.

- Management, Maintenance, and Housekeeping report through `create_maintenance_issue`; nonmanagement reports are database-forced to unassigned and nonblocking.
- Only active Maintenance employees are eligible assignees. Critical severity requires High or Urgent task priority.
- Linked task location/type/status and issue origin, impact, severity, repair, and verification fields are protected from arbitrary writes.
- Assigned Maintenance workers may start/resume, record repair fields, attach evidence, and submit for review. A resolution summary gates review; critical/out-of-service repairs also require repaired-condition evidence.
- Only management may set operational impact, reject with a reason, verify completion, cancel, or close. Workers cannot self-verify.
- Out-of-service updates take an apartment transaction lock. The apartment remains `maintenance` while any blocker is active and restores only after the final blocker closes.
- Restoration respects active housekeeping state (`cleaning_required`, `cleaning`, or `inspection`) and otherwise uses the preserved pre-maintenance state; ambiguous maintenance state falls back to `cleaning_required` rather than assuming `ready`.
- Cleaning may progress while blocking maintenance continues to hold the apartment unavailable.

## Active-user behavior

Inactive profiles may read only their own profile so the application can determine that access is paused. They cannot read apartments or other operational records. The server data access layer redirects such sessions to the inactive-account screen.

Deactivating an employee record does not automatically deactivate a linked login profile. They are deliberately separate security and employment decisions; access changes must be made explicitly by an Owner/Admin.

## Local seed data

`supabase/seed.sql` contains deterministic `.test` employee emails, apartments covering operational states, and four reusable housekeeping templates. It contains no passwords, Auth users, secrets, or reservations. The local Auth bootstrap adds task-linked housekeeping and maintenance scenarios after the fake workflow identities exist, plus representative attendance scenarios: an employee working now, an employee on break, a rostered employee who never clocked in, a completed late/overtime day, a session missing its clock-out, a submitted week awaiting approval, and an approved historical week. Those fixtures use employees without a login or closed historical sessions, so the linked acceptance identities stay free to clock in during browser testing.

Recreate it with:

```bash
supabase db reset
```

## Safe local Auth bootstrap

### Automated acceptance bootstrap

The preferred repeatable acceptance setup is:

```bash
BLOOM_OPS_TEST_PASSWORD='choose-a-local-only-password' npm run bootstrap:test-users
```

This development/test-only command reads the local URL, publishable key, and service-role key from `supabase status -o env` at runtime. It refuses any non-loopback Supabase URL, requires an explicitly supplied password of at least 12 characters, and does not print or persist that password or the service-role key. Re-running it updates the same fake users and profiles instead of creating duplicates.

It provisions:

| Email | Role | State / employee link |
| --- | --- | --- |
| `owner@bloom-ops.local` | Owner/Admin | Active |
| `manager@bloom-ops.local` | Manager | Active |
| `housekeeping@bloom-ops.local` | Housekeeping | Active; linked to seeded Elena Rossi |
| `maintenance@bloom-ops.local` | Maintenance | Active; linked to seeded Noah Huber |
| `inactive@bloom-ops.local` | Housekeeping | Inactive |

The bootstrap service-role key exists only in the Node process performing trusted local administration. It is never passed to the application server environment or browser bundle.

### Manual first-owner bootstrap

Signup is disabled. To create the first local Owner/Admin:

1. Start the local Supabase stack and reset the database.
2. Open local Supabase Studio and use Authentication → Users → Add user. Choose a local-only email and password; do not commit either.
3. The database trigger creates an inactive Housekeeping profile.
4. In the local Studio SQL editor, run the following after replacing the example email:

```sql
update public.profiles
set
  first_name = 'Local',
  last_name = 'Owner',
  display_name = 'Local Owner',
  role = 'owner_admin',
  is_active = true
where id = (
  select id
  from auth.users
  where lower(email) = lower('owner@example.test')
);
```

5. Confirm exactly one row changed, then sign in through Bloom Ops.

Additional users can be created by a trusted Supabase administrator. An active Owner/Admin must explicitly set their profile role and active state. No service-role credential belongs in the browser or repository.

## Security validation

The pgTAP suites verify:

- RLS is enabled on all four tables.
- Owner/Admin can read apartments and create employees.
- Manager can update apartments but cannot link employee identities.
- Housekeeping can read apartments, cannot update them, cannot browse staff, and cannot self-promote.
- Inactive users cannot read operational apartment data.
- Phase 2 RLS on all five task tables and the private bucket.
- Owner/manager capabilities, active assignment, Housekeeping/Maintenance isolation, protected transitions, required checklists, comment/attachment/object isolation, archiving, and immutable history.
- Phase 3 template snapshots, active-job conflicts, cleaner eligibility, direct-bypass protection, photo/checklist gates, apartment-state synchronization, inspection/rework, cancellation, and Maintenance isolation.
- Phase 4 reporting roles, reporter scoping, maintenance-only assignment, critical-priority coupling, protected fields/transitions, repair/evidence gates, manager-only verification, multiple blockers, safe restoration, inactive denial, and generic task history reuse.
- Phase 6 reporting-source RLS, anonymous and inactive denial across every reporting source, restricted-role aggregate scoping for tasks, maintenance, housekeeping, attendance, and timesheets, owner/manager full-estate aggregation, reconciliation between dashboard aggregates and the underlying queues, single-classification of workflow tasks, ordered lifecycle timestamps for duration reporting, and continued immutability of task activity and attendance history.
- Phase 5 anonymous and inactive denial, trusted clock time, duplicate clock-in rejection, break transition rules, clock-out protection during a break, coworker isolation, forged-session and forged-time rejection, schedule authorization and overlap rejection, reasoned and audited corrections, self-correction and self-approval refusal, approved-period protection with reasoned reopen, and append-only history for both application and trusted roles.

Run against the disposable local database with `npm run db:test`. Never point these tests at production.

Playwright request-level abuse tests complement pgTAP by exercising anonymous reads, restricted-role direct navigation and writes, manager attempts to change protected identity links, and inactive-account denial against the disposable local stack.

## Data retention and privacy

Phase 1 uses activation flags for normal removal from active operations. Audit entries preserve operational change history. Formal retention, data-subject handling, and audit archival periods remain decisions required before production deployment.
