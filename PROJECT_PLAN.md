# Bloom Ops — Master Project Plan

This is the canonical roadmap for Bloom Ops. It defines scope, delivery order, acceptance criteria, and validation records for the first six phases. Update it as work progresses; mark a phase `COMPLETE` only after satisfying its acceptance criteria and validation checklist.

Allowed statuses: `NOT STARTED`, `IN PROGRESS`, `BLOCKED`, and `COMPLETE`.

## Project principles

1. Do not initially replace Bloom's booking engine, website, payments, or guest self-check-in.
2. Build operations functionality first.
3. Enforce security and tenant/user authorization server-side and database-side, not only in the UI.
4. Make all database changes through migrations.
5. Avoid destructive schema changes without explicit justification.
6. Build responsive interfaces.
7. Give employees simpler, mobile-first workflows than managers.
8. Keep business logic separated from presentation code.
9. Avoid premature integrations.
10. Validate every phase before marking it complete.

## Phase 1 — Foundation

**Status:** COMPLETE

**Goal:** Establish the secure technical and organizational foundation for all operational workflows.

### Scope

- Establish the Next.js application foundation with strict TypeScript conventions.
- Integrate Supabase for persistent data and authentication.
- Implement server-side/database-side role-based access for Owner/Admin, Manager, Housekeeping, and Maintenance.
- Create employee profiles with role and active/inactive information appropriate to operations.
- Create apartment records with ID, apartment number/name, apartment type, floor, operational status, notes, and an active/inactive flag.
- Support the initial apartment statuses: Vacant, Occupied, Cleaning Required, Cleaning, Inspection, Ready, and Maintenance.
- Provide a responsive application shell for information-dense manager screens and simple mobile employee workflows.
- Establish versioned database migrations, appropriate Row Level Security (RLS), and an audit-friendly architecture.
- Supply safe development/demo data clearly separated from production data.
- Define consistent loading, empty, success, and error states.

### Acceptance criteria

- Authenticated users can access only pages and records permitted by their role.
- Owner/Admin and Manager permissions are distinct from Housekeeping and Maintenance permissions and enforced beyond the UI.
- Employee and apartment records support all required initial fields and statuses.
- Database state can be reproduced from committed migrations and optional development seed data.
- RLS policies cover every exposed operational table and pass allowed and denied access tests.
- The application shell works at representative mobile and desktop widths with accessible navigation and state feedback.
- Sensitive changes retain enough actor, timestamp, and before/after context for audit requirements.
- Lint, type checks, relevant tests, production build, migration validation, and security checks pass.

### Validation checklist

- [x] Review installed Next.js documentation for all conventions used.
- [x] Run ESLint and TypeScript checks.
- [x] Run automated tests and a production build.
- [x] Apply migrations to a clean local database.
- [x] Verify RLS with allowed and denied role scenarios.
- [x] Confirm no service-role credentials or other secrets reach the browser or repository.
- [x] Test authentication, authorization, apartment, and employee flows on mobile and desktop.
- [x] Confirm loading, empty, success, and error states.
- [x] Run `git diff --check`.

### Completion notes

Phase 1 completed locally on 2026-08-17. Added Supabase SSR authentication utilities, protected routing and application shell, role-aware apartment and employee screens, database enums/tables/constraints, audit triggers, RLS policies, safe seed data, an idempotent local-only Auth bootstrap, pgTAP security tests, domain unit tests, and Playwright browser acceptance tests.

Final validation passed from a clean local database for both migrations and seed data, two consecutive bootstrap runs for five fake Auth users, Supabase schema lint, 13 pgTAP RLS tests, 10 domain tests, ESLint, TypeScript, the documented Webpack production build, secret/repository hygiene checks, and `git diff --check`.

Nine Playwright Chromium scenarios passed for logged-out, Owner/Admin, Manager, Housekeeping, Maintenance, and inactive-user flows; direct-navigation/request abuse; CRUD; empty, validation, authentication-failure, and access-denied states; and responsive coverage at 1440px desktop and 390px mobile. Generated screenshots were visually inspected and remained ignored by Git. The standard Turbopack build remains blocked only by the execution sandbox's prohibition on binding an internal helper port; it did not report an application defect. Phase 2 remains `NOT STARTED`.

**Commit SHA:** `8e4d14b`

## Phase 2 — Task Management

**Status:** COMPLETE

**Goal:** Deliver an auditable task system through which managers direct work and employees execute it clearly.

### Scope

- Let managers create tasks and assign or reassign employees.
- Associate tasks with an apartment or another operational location.
- Record task type, priority, due date/time, instructions, checklists, attachments/photos, and comments.
- Support task states: To Do, In Progress, Review, Completed, Rejected/Reopened, and Cancelled.
- Require manager approval where appropriate and retain task history across assignment, status, checklist, comment, and approval changes.
- Provide role-appropriate employee task views plus manager filtering and searching.
- Preserve an audit trail for sensitive task actions.

### Acceptance criteria

- Authorized managers can create, assign, reassign, approve, reject/reopen, and cancel tasks.
- Employees can see permitted tasks, follow instructions/checklists, add permitted evidence or comments, and submit work for review.
- Apartment/location, type, priority, and due date/time are stored and filterable/searchable.
- Invalid state transitions and unauthorized task actions are rejected server-side/database-side.
- Attachments and photos have access controls consistent with their tasks.
- Every material change appears in task history with actor and timestamp.
- Responsive views expose clear loading, empty, success, and error states.

### Validation checklist

- [x] Test every valid task transition and representative invalid transitions.
- [x] Test manager, assigned employee, unassigned employee, and cross-role permissions.
- [x] Verify assignment/reassignment, review, rejection/reopening, cancellation, and audit history.
- [x] Verify checklist, comment, attachment, photo, filter, and search behavior.
- [x] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [x] Test representative mobile employee and desktop manager workflows.
- [x] Run `git diff --check`.

### Completion notes

Phase 2 completed locally on 2026-08-17. Added a reusable task model with optional apartment association, active-employee assignment/reassignment, priorities, due dates, lifecycle timestamps, terminal archiving, ordered required/optional checklists, immutable comments and task activity, and private task image metadata/Storage. Department assignment remains intentionally flexible in Phase 2; later workflow phases may add eligibility rules without replacing this engine.

Database triggers and RLS enforce active assignment, the documented `todo → in_progress → review → completed` lifecycle, `review → rejected → in_progress`, management-only cancellation/review/reassignment, required-checklist gates, assigned-employee isolation, private Storage access, terminal immutability, and append-only history. The responsive application now provides manager task filters/create/edit/review controls, mobile-first employee work, task collaboration/evidence/history, overview indicators, and apartment task links without automatic apartment-status changes.

Final clean validation passed all three migrations and seed data, local fake-user bootstrap, schema lint, 55 pgTAP checks (13 Phase 1 + 42 Phase 2), 16 domain tests (10 Phase 1 + 6 Phase 2), ESLint, TypeScript, the Webpack production build, 14 Playwright Chromium scenarios (9 Phase 1 + 5 Phase 2), screenshot inspection at 1440px and 390px, secret/boundary scans, repository inspection, and `git diff --check`. The standard Turbopack build remains blocked only by the documented sandbox prohibition on binding its internal helper port; the Webpack build reports no application defect. Phase 3 remains `NOT STARTED`.

**Commit SHA:** `86f18d6`

## Phase 3 — Housekeeping

**Status:** COMPLETE

**Goal:** Coordinate apartment cleaning from checkout through inspection and readiness with clear ownership and history.

### Scope

- Provide a cleaning queue for checkout cleaning, routine cleaning, and deep cleaning.
- Support apartment-specific cleaning checklists.
- Let cleaners start and finish cleaning, submit photo evidence, and send work to inspection.
- Provide an inspection workflow with manager rejection and rework.
- Track apartment readiness, cleaning history, and cleaner workload visibility.
- Apply automatic apartment status transitions where operationally safe and appropriate.
- Implement: Checkout → Cleaning Required → Assigned → Cleaning → Review/Inspection → Ready.

### Acceptance criteria

- Eligible apartments enter the cleaning queue with the correct cleaning type and status.
- Managers can assign work and see cleaner workload; cleaners see a focused mobile queue.
- Required checklist items and photo evidence are enforced before inspection submission when configured.
- Inspection can approve readiness or reject work with actionable rework details.
- Apartment and cleaning states stay consistent through the full workflow and rejection/rework paths.
- Cleaning history identifies actors, timestamps, evidence, inspection outcomes, and status changes.
- Automatic transitions are documented, deterministic, and guarded against invalid or stale updates.

### Validation checklist

- [x] Test checkout, routine, and deep-cleaning paths end to end.
- [x] Test assignment, start/finish, photo evidence, inspection, rejection/rework, and readiness.
- [x] Verify apartment-specific checklists and workload calculations.
- [x] Verify automatic and invalid apartment/cleaning status transitions.
- [x] Test manager and cleaner access controls, including RLS.
- [x] Run lint, type checks, automated tests, production build, and migration validation.
- [x] Test representative mobile and desktop layouts and state feedback.
- [x] Run `git diff --check`.

### Completion notes

Phase 3 completed locally on 2026-08-17. Added a task-linked housekeeping job extension, checkout/routine/deep/linen cleaning types, reusable manager-maintained checklist templates with immutable job snapshots, categorized private photo evidence, active-job conflict protection, Housekeeping-only assignment, and atomic apartment synchronization across cleaning, inspection, rejection/rework, approval, and cancellation.

The responsive application now provides a dedicated manager queue, filters, cleaner workload, job creation/reassignment, checklist-template management, inspection controls, a focused cleaner mobile queue/detail flow, apartment notes and housekeeping history, final-condition evidence gating, and explicit actionable rework. Generic task transitions and direct task/apartment/job/inspection writes cannot bypass the workflow; Maintenance remains isolated and later-phase scope remains untouched.

Final clean validation passed all four migrations and seed data, two consecutive idempotent local bootstrap runs, Supabase schema lint, 92 pgTAP checks (13 Phase 1 + 42 Phase 2 + 37 Phase 3), 19 domain tests, ESLint, TypeScript, the Webpack production build, and 19 Playwright Chromium scenarios (9 Phase 1 + 5 Phase 2 + 5 Phase 3). Phase 3 screenshots at 1440px and 390px were visually inspected, secret and later-phase boundary scans were clean, and `git diff --check` passed. The standard Turbopack build remains blocked only by this execution environment prohibiting its internal CSS helper from binding a local port; the documented Webpack production build reports no application defect.

**Commit SHA:** `4eadc3b`

## Phase 4 — Maintenance

**Status:** COMPLETE

**Goal:** Manage maintenance issues from reporting through verified resolution while protecting apartment availability and repair history.

### Scope

- Report maintenance issues with apartment association, description, photos, and severity/priority.
- Support assignment, in-progress state, repair notes, completion, verification, reopening, and maintenance history.
- Set an apartment to Maintenance/out-of-service when issue severity or operational rules require it.
- Implement: Reported → Assigned → In Progress → Completed → Verified → Closed.

### Acceptance criteria

- Authorized users can report an issue with required context and evidence.
- Managers can prioritize and assign issues; maintenance employees can update permitted work details and status.
- Completion requires adequate repair notes and can be verified or reopened by an authorized role.
- State transitions are enforced server-side/database-side and recorded with actor and timestamp.
- Apartment status updates consistently for qualifying issues and is restored only through an authorized verified path.
- Permitted users can review complete issue and apartment maintenance histories.

### Validation checklist

- [x] Test the standard lifecycle plus reopening and invalid paths.
- [x] Verify reporting, photos, priority, assignment, notes, completion, verification, and history.
- [x] Verify Maintenance/out-of-service apartment behavior and restoration safeguards.
- [x] Test reporter, manager, maintenance employee, and unauthorized-user access scenarios.
- [x] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [x] Test representative mobile and desktop layouts and state feedback.
- [x] Run `git diff --check`.

### Completion notes

Final clean validation passed a full local closure run:

- Clean `supabase db reset` applied all five migrations plus seed data without error, rerun after the migration fixes below.
- Two consecutive `bootstrap:test-users` runs produced identical output across all five fake local accounts, confirming idempotency.
- Supabase schema lint: **no schema errors found** (0 warnings), after fixing two genuine defects rather than suppressing them.
- pgTAP/RLS: **127/127 passed** across 4 files (13 Phase 1 + 42 Phase 2 + 37 Phase 3 + 35 Phase 4).
- Domain unit tests: **22/22 passed** across 5 files.
- Playwright Chromium regression: **24/24 passed** (9 Phase 1 + 5 Phase 2 + 5 Phase 3 + 5 Phase 4).
- ESLint, TypeScript, the Webpack production build, and `git diff --check` all passed.
- Secret scan found no key material, no tracked `.env.local`, and no `service_role` reference in client bundles; the later-phase boundary scan confirmed Attendance remains an honest placeholder with no Phase 5+ tables or code.

Layout review at 1440px (manager maintenance desktop), 390px (assigned worker mobile), and 390px (Housekeeping maintenance report mobile) found no horizontal overflow, clipped controls, or unusable navigation or forms. The mobile fixed header and bottom navigation are correctly reserved by `.app-frame { padding: 64px 0 74px; }`, so the fixed bars visible mid-page in full-page screenshots are a capture artifact rather than clipping.

Defects found and fixed during closure:

1. `maintenance_restoration_status` returned bare untyped literals from a function declared `returns public.apartment_status`, producing four schema-lint warnings. The four `RETURN` statements now cast explicitly to `public.apartment_status`.
2. `create_maintenance_issue` declared `issue_id` and populated it with `returning id into issue_id`, but never read it. The variable and its `returning` clause were removed; the function still returns `created_task_id`.
3. `/planned/maintenance` still rendered "Maintenance is planned, not simulated" after Phase 4 shipped, contradicting the live `/maintenance` navigation entry. It now redirects to `/maintenance`, matching the Phase 2 `tasks` precedent, and a Playwright assertion covers the redirect.

Known limitations: the standard Turbopack build remains blocked only by this execution environment prohibiting its internal CSS helper from binding a local port; the documented Webpack production build reports no application defect. Post-Phase-4 cleanup: the stale `/planned/housekeeping` placeholder was corrected to redirect to the live `/housekeeping` route, with browser regression coverage including a negative-control verification.

**Commit SHA:** `d15101c` (Phase 4 completion). Follow-up cleanup commit `2d75b10` redirects the stale `/planned/housekeeping` placeholder.

## Phase 5 — Time & Attendance

**Status:** COMPLETE

**Goal:** Record and approve trustworthy employee attendance while making exceptions and corrections explicit and auditable.

### Scope

- Support clock in, clock out, break start, and break end.
- Record scheduled and actual working hours.
- Identify late arrival, early departure, overtime, and missing clock events.
- Provide employee timesheets and weekly/monthly summaries.
- Let authorized managers make corrections and complete an approval workflow.
- Preserve audit history and enforce role/permission boundaries.
- Implement: Clock In → Work → Break → Resume → Clock Out → Timesheet → Manager Approval.

### Acceptance criteria

- Employees can record valid clock and break events through a simple mobile workflow.
- Duplicate, out-of-order, and unauthorized events are rejected or use an explicit exception flow.
- Scheduled versus actual hours and defined exception indicators are calculated consistently.
- Employees can review their own timesheets; only authorized managers can correct or approve them.
- Corrections preserve original value, new value, actor, timestamp, and reason.
- Weekly and monthly summaries agree with underlying events and approved corrections.
- Attendance data and approval actions are protected server-side/database-side.

### Validation checklist

- [x] Test standard shifts, breaks, overnight/boundary cases, and missing or invalid events.
- [x] Verify late, early, overtime, scheduled-hours, and actual-hours calculations against agreed examples.
- [x] Test correction and approval permissions and immutable audit history.
- [x] Verify weekly/monthly summaries against source events.
- [x] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [x] Test representative mobile employee and desktop manager workflows.
- [x] Run `git diff --check`.

### Completion notes

**Delivered model.** `202608190001_phase_5_time_attendance.sql` adds six tables — `attendance_settings`, `work_schedules`, `attendance_sessions`, `attendance_breaks`, `timesheets`, and the append-only `attendance_events` — plus sixteen workflow functions. Application roles hold **only `SELECT`** on every Phase 5 table; every write goes through a `SECURITY DEFINER` function, so the trust boundary is the database, not the client.

**Timezone and trusted time.** The operational timezone is `Europe/Vienna`. Moments are stored as `timestamptz`; business dates are derived by converting to that zone and durations are computed from absolute instants, so DST transitions yield true elapsed time. Employee clock actions take no moment argument and read `clock_timestamp()` inside the function — never a browser value. Manager corrections take a local `YYYY-MM-DDTHH:MM` string that the database converts, keeping timezone authority in one place.

**Deliberate design decisions.** Clocking out while a break is running is rejected rather than silently closing the break. Overnight schedules are supported by rolling a local end at or before the local start to the next day, while an end exactly equal to the start is rejected. A manager cannot correct their own record unless they are an Owner/Admin, and nobody may review their own timesheet. Submission and approval are refused while a week still holds an open session or unfinished break; a correction inside an approved week is refused until the week is reopened with a reason.

**Validation.** Clean `supabase db reset` applied all six migrations plus seed data. Supabase schema lint reported **no schema errors (0 warnings)**. Two consecutive `bootstrap:test-users` runs produced identical output and stable fixture counts. pgTAP/RLS: **190/190 passed** across 5 files (13 Phase 1 + 42 Phase 2 + 37 Phase 3 + 35 Phase 4 + 63 Phase 5), run against a freshly reset database. Domain unit tests: **53/53 passed** across 6 files (22 existing + 31 Phase 5). Playwright Chromium regression: **30/30 passed** (9 Phase 1 + 5 Phase 2 + 5 Phase 3 + 5 Phase 4 + 6 Phase 5), green on three consecutive full runs. ESLint, TypeScript, the Webpack production build, and `git diff --check` all passed. The secret scan found no key material, no tracked `.env.local`, and no `service_role` reference in client bundles; the later-phase boundary scan found no payroll, wage, statutory, geofencing, biometric, kiosk, rota-engine, leave, or AI code — every payroll/wage match is an explicit disclaimer.

Layout review at 1440px (attendance board and schedules), 1440px (correction screen), and 390px (employee clock console) found no horizontal overflow, clipped controls, or unusable forms, and confirmed loading, empty, success, and error states.

**Defects found and fixed during the phase.**

1. The clock RPCs originally used `now()`, the transaction timestamp, so two clock actions inside one transaction produced identical moments and violated the positive-duration break constraint. They now use `clock_timestamp()`, which is both correct for time tracking and still entirely server-side.
2. `attendance_events` originally carried foreign keys with `ON DELETE SET NULL`. That referential action is itself an `UPDATE`, which the append-only trigger correctly blocked, making any session deletion fail. Identifiers are now plain columns, matching `audit_log`: history survives deletion of the record it describes.
3. `create_work_schedule` treated a local end equal to the local start as a 24-hour overnight period. It is now rejected in the database, matching the application rule.
4. Three attendance tables rendered their header row with `table-head` but not `table-row`, so the grid never applied and headers collapsed into one run-together string. Caught by screenshot review, not by any assertion.
5. Three forms on the correction screen shared the label "Correction reason", making the fields ambiguous for assistive technology. The break and missing-attendance forms now carry distinct labels.
6. ESLint did not ignore generated Playwright output, so a failing run that produced trace bundles caused thousands of lint errors in vendored JavaScript. `playwright-report/**` and `test-results/**` are now ignored — a pre-existing gap that only surfaced on failure.
7. The Playwright expectation timeout of 5s was too tight for `next dev` route compilation once Phase 5 enlarged the app, producing cross-suite flakes. It is now 10s; no assertion was weakened.

**Known limitations.** The standard Turbopack build remains blocked only by this execution environment prohibiting its internal CSS helper from binding a local port; the documented Webpack production build reports no application defect. Phase 5 records operational time only and makes no payroll, wage, statutory-overtime, holiday-pay, or legal-compliance determination — "overtime" means time worked beyond the schedule recorded in Bloom Ops. Clocking is browser-based with no geofencing, biometric, kiosk, QR/NFC, or offline capture. Schedules are deliberately not a rota engine: no recurrence, availability, open shifts, swaps, or automatic assignment. Phase 5 e2e fixtures are rebuilt inside the spec because the Phase 1 employee-lifecycle test deletes and restores every employee record, which cascade-deletes attendance rows. Browser coverage is Chromium only.

**Commit SHA:** `34b50bd`

## Phase 6 — Management Dashboard & Reporting

**Status:** COMPLETE

**Goal:** Give management a responsive, trustworthy view of current operations and performance.

### Scope

- Show apartments occupied, vacant, cleaning required, cleaning in progress, ready, and in maintenance, plus maintenance issues.
- Add arrivals/departures when reservation integration exists.
- Show staff currently working, tasks due, overdue tasks, tasks in progress, and operational alerts.
- Report housekeeping performance, maintenance performance, staff hours, overtime, and apartment readiness metrics.
- Provide reporting filters and responsive desktop/mobile dashboard layouts.

### Acceptance criteria

- Dashboard values reconcile with source records for agreed test fixtures.
- Users can distinguish current status, exceptions, and trends without seeing records beyond their permissions.
- Filters consistently affect relevant metrics and show active scope and time range.
- Operational alerts have documented conditions and link to relevant permitted records.
- Arrivals/departures remain absent or explicitly unavailable until a supported reservation integration exists.
- The dashboard works at representative desktop and mobile widths with accessible state feedback.

### Validation checklist

- [x] Reconcile every metric with known source-data fixtures and boundary cases.
- [x] Test filters, time zones/date boundaries, empty data, and partial-data/error behavior.
- [x] Test dashboard and report permissions for every role.
- [x] Verify alerts, drill-down links, and data freshness behavior.
- [x] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [x] Test representative mobile and desktop layouts and accessibility.
- [x] Run `git diff --check`.

### Completion notes

**Delivered model.** Phase 6 adds **no migration**: no tables, enums, functions, or policies. It is an aggregation and presentation layer, so every operational concept keeps exactly one definition in the phase that owns it. Task lifecycle, overdue, and due-today come from `task-lifecycle.ts`; housekeeping and maintenance semantics from their Phase 3 and Phase 4 modules; worked, break, scheduled, overtime, and exception semantics from `attendance.ts`; apartment status from the apartment record. The only new logic lives in `src/lib/domain/dashboard.ts` — attention rules, report-period resolution, Vienna business-day boundaries, and CSV encoding — all pure and unit tested.

**Dashboard.** `/overview` splits by role: Owner/Admin and Manager get the management dashboard; Housekeeping and Maintenance get a personal summary of their own attendance, schedule, and assigned work, with `Reports` filtered out of their navigation entirely rather than merely hidden. The dashboard covers apartments by status, tasks, housekeeping, maintenance, attendance, a Today strip, a Working-now table, and role-aware quick actions that link into existing Phase 1-5 workflows.

**Attention rules.** Fifteen documented rules across four domains. Each underlying record yields **at most one** alert — the most important matching rule — so a critical out-of-service issue is never also listed as unassigned, and each task is classified once as housekeeping, maintenance, or generic so a workflow task never also raises a generic alert. Ordering is deterministic: severity, then rule order, then title, then record id. No scoring model, no heuristics, no AI.

**Reports.** `/reports` is management-only, enforced server-side. It covers apartment state, task operations, housekeeping, maintenance, and attendance across Today / This week / This month / a validated custom range of at most 366 days, all on Europe/Vienna business dates. CSV export repeats authorization in the route handler, respects the selected period, escapes separators and quotes, and neutralises spreadsheet formula prefixes.

**Current state versus history.** Counts of work created, completed, reported, and closed derive from immutable lifecycle timestamps and are true period measures. Apartment distribution, "blocking now", "awaiting inspection now", and "overdue open now" are current state, because Bloom Ops stores no apartment-status history; the interface labels the distinction rather than implying historical occupancy.

**Performance.** Aggregation is server-side with narrow column projections in a single pass; no per-record detail fetches and no client-side aggregation of full history. Reads use the same RLS-scoped client as every other screen, so a restricted role's aggregate is inherently limited to what that role may see and reporting cannot become a privilege escalation. No materialised views or stored summaries exist, so a report can never drift from its source.

**Validation.** Clean `supabase db reset` applied all six migrations plus seed data. Supabase schema lint reported **no schema errors (0 warnings)**. Two consecutive `bootstrap:test-users` runs produced identical output and stable fixtures. pgTAP/RLS: **229/229 passed** across 6 files (13 Phase 1 + 42 Phase 2 + 37 Phase 3 + 35 Phase 4 + 63 Phase 5 + 39 Phase 6), on a freshly reset database. Domain unit tests: **84/84 passed** across 7 files (53 existing + 31 Phase 6). Playwright Chromium regression: **36/36 passed** (9 + 5 + 5 + 5 + 6 + 6). ESLint, TypeScript, the Webpack production build, and `git diff --check` all passed. The secret scan over 139 files found no key material and no tracked `.env.local`; the boundary scan found no reservation, booking, revenue, occupancy-forecast, payroll, geofencing, biometric, predictive, or AI code — the only matches are Phase 5 attendance grace terms and explicit disclaimers.

Layout review at 1440px (dashboard and reports) and 390px (employee overview) found no horizontal overflow, no clipped controls, and readable attention items. Distribution bars always carry their own numeric and percentage labels, so no figure depends on reading a bar.

**Defects found and fixed during the phase.**

1. The navigation's `managerOnly` flag *substitutes* an item with the personal profile link. Marking Reports that way would have produced two `/my-profile` entries and a duplicate React key, so a separate `managementOnly` flag was added that filters the item out instead.
2. The Phase 5 pgTAP schedule fixture used a fixed 08:00-16:00 window, which falls outside the RPC's ±6 hour matching window when the suite runs after 22:00 Vienna. It became an hour-independent full-day fixture; this was a latent flake in previously delivered work, surfaced by running the suite late in the evening.
3. Three attention pills reused the Phase 4 `severity-*` classes, whose scale is minor..critical rather than critical/high/normal. They now use a distinct `attention-pill-*` scale.

**Known limitations.** The standard Turbopack build remains blocked only by this execution environment prohibiting its internal CSS helper from binding a local port; the documented Webpack production build reports no application defect. Running `npm run build` immediately before the Playwright suite leaves a production `.next/` that slows `next dev` enough to cause timeouts — run the browser suite before the production build, or clear `.next` between them. Under heavy machine load the browser suite also times out; a settled machine produced 36/36. Bloom Ops has no reservation source, so arrivals, departures, occupancy, and revenue are absent by design. Reporting makes no payroll, wage, statutory-overtime, or labour-compliance determination — "overtime" means time worked beyond the schedule recorded in Bloom Ops. Aggregation is computed per request; a substantially larger estate would eventually justify database-side rollups. Browser coverage is Chromium only.

**Commit SHA:** `fc301c3`
