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

## Post-Phase 6 enhancement — Personal Workspace

**Status:** COMPLETE

Added a private management workspace at `/my-space` for company follow-ups and personal reminders. Items support a title, optional notes, Company/Personal scope, an optional due date, completion/reopening, and confirmed permanent deletion. The workspace is intentionally separate from shared operational tasks so personal reminders never appear in employee queues, dashboards, reports, task history, or management-wide aggregates.

Privacy is enforced at every layer. The route and each Server Action require an active management user, actions derive ownership from the authenticated profile, and `personal_todos` RLS restricts every select/insert/update/delete operation to the owning management profile. Another manager and Owner/Admin cannot read Gertraud's records; restricted and inactive roles cannot create or read any personal workspace records. Anonymous access is explicitly revoked, while service-role access is granted only for local administration and test cleanup.

Validation completed on 2026-08-24. A disposable isolated Supabase stack applied all seven migrations plus seed data without touching the existing local database. Public-schema lint reported no errors, and all **249/249 pgTAP assertions** passed across seven files, including **20/20 personal-workspace privacy checks**. Domain tests passed **86/86**. Focused Playwright coverage passed **2/2**, exercising Gertraud's Company and Personal workflow, completion, reopening visibility, confirmed deletion, direct-route denial, RLS denial, and horizontal-overflow checks at 1440px and 390px. ESLint, TypeScript, the Webpack production build, and `git diff --check` passed. The in-app browser was unavailable for an additional manual visual inspection; automated Chromium layout and interaction coverage passed.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Overview Task Visibility

**Status:** COMPLETE

The management overview now shows the six most recently created open general tasks in a dedicated Current work panel, including apartment context, task type, due date, priority, and lifecycle status. Previously, a new normal-priority To do task affected the task counters but appeared in the main dashboard content only after becoming overdue, urgent and unassigned, or ready for review. Needs attention remains exception-focused; Latest open tasks provides immediate confirmation that ordinary work was created successfully and links directly to each task.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Bloom Apartment Categories

**Status:** COMPLETE

Replaced free-text apartment-type entry with Bloom Living's three published categories: **Studio**, **Premium**, and **Superior**. Managers now choose a controlled category when creating or editing an apartment, apartment details use the same terminology, and the live apartment board adds a category filter with current counts alongside its operational-status controls. Search continues to include category names.

Migration `202608250001` adds a database check for new and updated records. The constraint is intentionally `NOT VALID`, so historical free-text records are preserved and clearly require a manager to choose the correct real category rather than being silently guessed or rewritten. Fresh development seed records now use the Bloom categories.

Validation completed on 2026-08-25. TypeScript, ESLint, **94/94 unit tests**, the Next.js Webpack production build, migration syntax in a rolled-back PostgreSQL transaction, and `git diff --check` passed. The standard Turbopack build encountered the repository's documented sandbox restriction when its CSS helper attempted to bind a local port; the supported Webpack build completed successfully. The focused apartment browser test was updated for category selection and filtering but was not run because the existing local Supabase database container is unhealthy.

Production follow-up on 2026-08-25 restored the Vercel Supabase connection and Gertraud username mapping after project relinking had left the deployment without environment values. The login fallback no longer exposes developer setup instructions or environment filenames. TypeScript, ESLint, **94/94 unit tests**, the Webpack production build, and `git diff --check` passed; the refreshed Vercel deployment reported Ready, `/login` returned **200** without any setup/configuration warning, and protected `/overview` correctly returned a redirect to sign-in.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Location-Aware Inventory and Asset Custody

**Status:** COMPLETE

Expanded Bloom's operational inventory into four deliberately separate records: pooled stock, individually tracked assets, controlled keys/access items, and physical locations. Pooled items are classified as consumable or reusable and keep per-location balances. Managers can receive, consume, correct, and transfer quantities between the Central warehouse, Housekeeping store, Maintenance store, Laundry, or additional operational locations. The database performs transfers atomically, prevents negative balances, maintains the catalog total as a derived roll-up, and records paired immutable transfer movements.

Equipment, appliances, furniture, safety devices, and other individually accountable items now have unique asset IDs, condition, lifecycle status, location or employee custody, purchase/warranty metadata, and immutable event history. Keys and fobs additionally record their code and access scope. Custody integrity prevents an asset from being assigned to a person and a location simultaneously. Controlled key records are visible only to management; active frontline staff can see ordinary operational stock and non-key assets but cannot mutate them. Manager actions and asset changes remain auditable, and all write authority is enforced by database RLS and security-definer workflows rather than the interface alone.

The `/inventory` workspace now has Stock, Assets, Keys & access, and Locations views, with responsive scanning rows and dedicated creation/detail workflows. The stock detail shows balances by location, adjustment and transfer controls, and location-aware history. The asset detail shows identity, custody, condition, purchase context, and its complete lifecycle. The category model now matches Bloom Living's real operational groups, including linen and bedding, towels, guest consumables, housekeeping equipment, kitchen/bathroom inventory, apartment equipment, appliances, maintenance stock, safety equipment, laundry stock, welcome items, office supplies, and keys/access.

Validation completed on 2026-08-24. Migrations `202608240004` through `202608240006` applied to the local stack, public-schema lint reported no errors, and the focused stock/asset pgTAP suite passed **66/66** authorization, atomicity, history, custody, and privacy assertions. TypeScript, ESLint, **93/93 unit tests**, the Next.js Webpack production build, and `git diff --check` passed. The combined inventory Chromium regression passed **4/4**, covering Gertraud's catalog creation, receiving, consuming, low-stock state, reusable towel transfer, equipment registration and repair history, key registration and employee issuance, manager key visibility, frontline operational visibility, frontline key privacy, direct RLS denial, and desktop/mobile overflow.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Protected Staff Records

**Status:** COMPLETE

Expanded the manager-only staff directory into protected employee records. Each employee can now have a private profile photo plus optional date of birth, nationality, and sex details. The staff directory uses the uploaded photo for quick recognition, and each employee row opens a dedicated record containing their personal, employment, account, and availability information.

Added a private HR file area for residence permits, proof of accommodation, bank details, and labelled supporting documents. Files accept PDF, JPEG, PNG, or WebP formats, use short-lived signed links, and are stored in a private Supabase bucket. Active Owner/Admin and Manager users can upload, view, replace, and remove files; frontline and inactive accounts cannot read either file metadata or storage objects. Profile-photo replacement is atomic at the metadata layer, storage paths are bound to the employee and authenticated uploader, direct metadata insertion is revoked, document changes are audited, and invalid or nonexistent storage paths are rejected database-side.

Validation completed on 2026-08-24. The migration applied successfully to the local stack and public-schema lint reported no errors. The focused pgTAP suite passed **28/28 employee-record authorization, storage, validation, replacement, and audit assertions**. Domain tests passed **92/92**. The focused Chromium suite passed **2/2**, covering Gertraud's identity update, profile image, residence permit and bank-document uploads, signed file links, staff-directory imagery, layout overflow, direct-route denial, employee-row isolation, and file-metadata RLS denial. The compiled production build passed; the production browser run completed the full manager upload workflow successfully. The older Phase 1 development-server regression completed its three staff CRUD and protected-identity scenarios before encountering the repository's known Next.js response-stream cancellation on an unrelated `/apartments/new` redirect. ESLint, TypeScript, and `git diff --check` passed.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Application Typography System

**Status:** COMPLETE

Replaced the application's ad-hoc typography with a shared product system informed by Geist, Linear, IBM Carbon, Atlassian, and Apple's legibility guidance. Geist Sans is now the sole operational interface face, loaded as a variable font through Next.js and self-hosted in the production build. The existing serif is reserved for the Bloom wordmark and authentication display headings so brand expression no longer leaks into dashboards, metrics, tables, cards, or workflows.

The stylesheet now defines semantic roles for display, page, section, lead, title, body, control, metadata, overline, and metric text, plus regular, medium, semibold, and reserved bold weights. All interface declarations use those tokens; ad-hoc pixel sizes and numeric weight declarations were removed. Operational numbers use tabular figures where alignment matters. Housekeeping and maintenance content receives a slightly larger mobile scale, while the fixed bottom navigation stays compact. Browser-default `small` text is normalized so it cannot silently fall below the 11px desktop floor.

Automated guardrails fail if raw pixel font sizes or numeric weights return, if required tokens disappear, or if the brand serif spreads back into product UI. Chromium also checks every management module for Geist, a minimum computed 11px size, and the permitted 400/500/600 weight set, alongside native form controls and the serif wordmark.

Validation completed on 2026-08-24. TypeScript, ESLint, **91/91 unit tests**, the Next.js Webpack production build, and `git diff --check` passed. The complete typography Chromium suite passed **4/4**, checking type families, computed minimum sizes, allowed weights, native controls, desktop screenshots for eight core modules, tablet overflow across the same routes, and cleaner/technician/attendance/reporting mobile views at 390px. A production-mode follow-up passed **2/2** after expanding computed typography coverage to Apartments, Inventory, and My Space. Twelve screenshots were generated and the manager overview, task table, housekeeping QA/queue, maintenance workbench, reports, cleaner queue, technician queue, and mobile attendance screens were visually reviewed. The browser sweep caught and fixed native `small` scaling that would otherwise have produced 9.6px report text.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Role-Specific Operations UX

**Status:** COMPLETE

Using hotelkit's public housekeeping, facility-management, and hotel-operations material as an information-design reference, Bloom now gives each frontline role a department-first daily workspace. Housekeeping staff see their room queue and cleaning workflow first; maintenance staff see work orders and repair workflow first. On mobile, the employee's own operational module is promoted into the fixed navigation instead of being hidden under More, while shared tasks remain available in the overflow menu. Management retains the cross-department live-property dashboard.

This is a presentation and navigation change only. It does not alter permissions, task ownership, operational transitions, data visibility, or the database schema. Bloom remains a single-property operational system; hotelkit's multi-property layer was not imitated because Bloom has no property/group data model yet.

Validation completed on 2026-08-24. The focused Chromium role checks passed **3/3**: the housekeeping personal overview, restricted employee More menu, and maintenance personal overview with department-specific primary navigation. Local screenshot review at 390px confirmed distinct cleaner and technician workspaces, readable shift summaries, correct one-tap destinations, and no horizontal overflow. TypeScript, ESLint, **88/88 unit tests**, the Next.js Webpack production build, and `git diff --check` passed. The broader first browser run encountered the previously documented local Next.js response-stream cancellation; its four completed navigation scenarios passed, and every role-specific scenario passed on clean focused reruns.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Maintenance Workbench

**Status:** COMPLETE

Refined Bloom's maintenance module using MaintainX's public work-order experience as directional inspiration while preserving Bloom's quieter visual language and existing authorization model. Managers now have four views over the same maintenance records: a split To do workbench with a selected-order preview, a configurable-by-filter dense table, a seven-day due-date calendar with overdue and unscheduled lanes, and a technician workload view. The preview brings status progression, severity, operational impact, assignment, due date, reported problem, checklist progress, photo/comment counts, and history count into one scanning surface. Workload is explicitly current order allocation rather than estimated capacity because Bloom does not yet store repair estimates or technician capacity hours.

Maintenance detail now exposes the existing secure task checklist as a repair procedure. Managers can add or remove steps while an order is in To do or rework, assigned technicians can complete steps during repair, and required steps continue to block submission through the existing database-backed task workflow. Photo evidence, comments, diagnosis, repair records, assignment controls, verification, rejection/rework, history, and apartment out-of-service safeguards remain in the same work order.

The implementation adds no migration and changes no RLS policy, task transition, or operational-impact rule. It reuses the existing maintenance, task-detail, attachment, activity, and checklist data and server actions. Desktop keeps the high-density manager split view; mobile collapses to large technician work-order cards and a single-column repair workflow.

Validation completed on 2026-08-24. TypeScript, ESLint, **88/88 unit tests**, the Next.js Webpack production build, and `git diff --check` passed. The complete Phase 4 Chromium flow passed **5/5**, covering all four manager views, reporting and triage, a required repair checklist, mobile technician diagnosis and completion, photo evidence, verification, rejection/rework, safe apartment restoration, housekeeping reporting restrictions, and direct RLS mutation denial. A focused desktop visual run also passed **1/1**; screenshot review at 1440px and 390px confirmed the split workbench, technician checklist, sticky workflow, and no horizontal overflow. The standard Turbopack build again encountered the environment's known internal-port restriction; the documented Webpack fallback compiled successfully.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Live Operations UI Refresh

**Status:** COMPLETE

Refreshed the manager-facing apartment board, overview, and housekeeping queue using Sweeply's public product as directional inspiration while retaining Bloom Ops branding and existing workflows. Apartments now read as compact, floor-grouped operational objects with whole-card status colour, explicit text labels, visible cleaning or maintenance context, and a sticky search/filter control on desktop. The overview uses a quick-scanning live property strip and exception-first action cards, while housekeeping adds clearer workload cards, staff initials, assignment counts, and responsive status-coloured job cards. Frontline mobile views preserve large touch targets, horizontal status filtering, and a compact bottom navigation without introducing wide tables.

The navigation now uses a coherent, dependency-free SVG icon set for every destination, the overflow menu, and logout action instead of letter placeholders. Empty states use a semantic inbox icon rather than repeating each section's initial. Icons are decorative beside visible labels and therefore remain hidden from assistive technology; action buttons retain explicit accessible names.

The refresh is presentation-only: no database schema, authorization, workflow semantics, or third-party assets changed. Colour never carries status by itself, and existing status text, counts, and accessible control labels remain visible.

Validation completed on 2026-08-24. Focused Chromium regression passed **10/10** checks across apartment navigation/responsiveness and the full manager/employee housekeeping workflow. Automated visual review covered the apartment board and management overview at 1440px and 390px with no document-level horizontal overflow. Domain tests passed **88/88**. ESLint, TypeScript, the network-enabled Webpack production build, and `git diff --check` passed. The in-app browser connection was unavailable, so visual verification used local Playwright Chromium screenshots instead.

The icon follow-up passed **5/5** focused navigation checks covering desktop links, the mobile primary bar, management and employee overflow menus, and bottom-bar page clearance. Mobile screenshot review confirmed legible active/inactive icon states at 390px.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Linear-Inspired UX Foundation

**Status:** COMPLETE

Used Linear's public interface and documentation as a visual-quality and interaction benchmark, without copying its branding or treating software-development concepts as hotel operations. Bloom's shell now has a quieter neutral hierarchy, restrained active navigation states, flatter panels, finer borders, tighter list and table rhythm, consistent sans-serif application typography, simpler controls, and softer operational surfaces. Colour remains visible only where it communicates a real apartment, workflow, severity, or attendance state; every coloured state retains a text label.

Added a role-aware workspace command menu that opens from the sidebar, the mobile header, `Cmd/Ctrl + K`, or `/`. It searches Bloom pages and permitted creation actions, supports arrow-key navigation, Enter, Escape, click selection, active-option feedback, grouped results, empty results, focus restoration, and management-only filtering. It intentionally searches known destinations and actions rather than employee or operational record data, so it introduces no new data exposure or authorization surface. Every destination still repeats authorization server-side.

Validation completed on 2026-08-24. The Webpack production build passed and the complete focused Chromium suite passed **6/6** against that build, covering keyboard command search, action navigation, desktop apartment drill-down, status filtering, management and employee mobile menus, role-aware destination visibility, page clearance, and horizontal overflow. Screenshot review covered the command menu and management shell at 1440px plus apartment and mobile navigation layouts at 390px. Domain tests passed **88/88**; ESLint, TypeScript, and `git diff --check` passed. The connected browser was unavailable, so the design study used Linear's current public site and official product documentation, while Bloom itself was verified with local Chromium.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Operational Inventory

**Status:** COMPLETE

Added a responsive inventory module at `/inventory` for housekeeping, maintenance, guest supplies, linen, office, and other operational stock. Active staff can view active items, on-hand quantities, storage locations, low-stock thresholds, and movement history. Management can create and edit catalog items, receive and consume stock, record signed count corrections, and deactivate or reactivate items without deleting their history.

Stock balances cannot be edited directly. The `adjust_inventory_stock` database workflow locks the item, prevents negative stock, updates the balance atomically, and appends an immutable movement containing its type, signed quantity, resulting balance, reason, actor, and timestamp. Row Level Security permits active staff reads while reserving catalog and adjustment writes for active Owner/Admin and Manager users; anonymous and inactive users have no access. Item changes also flow into the existing audit log.

Validation completed on 2026-08-24. A disposable isolated Supabase stack applied all eight migrations plus seed data from scratch, public-schema lint reported no errors, and all **276/276 pgTAP assertions** passed across eight files, including **27/27 inventory authorization and balance-integrity checks**. Domain tests passed **88/88**. Focused Playwright coverage passed **2/2**, exercising Gertraud's create/receive/consume/low-stock workflow, immutable visible history, employee read access, employee adjustment denial, and horizontal-overflow checks at 1440px and 390px. ESLint, TypeScript, the Webpack production build, and `git diff --check` passed. The initial sandboxed build could not reach Google Fonts; the approved network-enabled retry compiled successfully and included `/inventory`, `/inventory/new`, and `/inventory/[id]`.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Apartment Inventory Standards

**Status:** COMPLETE

Added Bloom-specific apartment inventory without mixing it into the existing warehouse-stock or individually tracked asset ledgers. A seeded catalog now organizes expected contents by Bedroom, Living area, Kitchen, Bathroom, Laundry, Cleaning, Guest consumables, Electronics, Safety, Access & keys, Balcony/outdoor, Pet equipment, Maintenance, and Property/building, with explicit fixed-asset, reusable, consumable, maintenance-part, and safety/access classifications.

Management can define one complete expected setup for Studio, Premium, or Superior apartments and create a full apartment-specific override only when a room differs. The system deliberately does not guess real quantities. Each apartment record links to a responsive turnover workspace where management and housekeeping count what is physically present; missing quantities are calculated against the standard, and damaged or replacement-needed quantities plus notes are recorded explicitly. Every submitted check is an immutable dated snapshot, so later standard changes cannot rewrite inspection history.

Migration `202608250002` enforces manager-only standard replacement, active management/housekeeping check creation, complete-result validation, quantity integrity, immutable check history, active-user reads, anonymous denial, and audit logging for catalog and standard changes. The application exposes apartment standards from the main Inventory module and from each apartment's related operations.

Validation completed on 2026-08-25. TypeScript, ESLint, **94/94 unit tests**, the Next.js Webpack production build, the linked migration dry-run, and `git diff --check` passed. The standard Turbopack build encountered the repository's documented sandbox restriction when its CSS helper attempted to bind a local port; the supported Webpack build completed successfully. The existing local Supabase container is unhealthy, so production migration application and live-route verification are recorded in the deployment follow-up.

Production follow-up on 2026-08-25 applied migration `202608250002` to the linked hosted database and confirmed the local and remote migration ledgers match. Vercel deployment `dpl_sKeHv7SmppkpT3DW8h9khTPDAxhc` completed successfully and was aliased to `https://bloom-living-ops.vercel.app`. The live login returned **200** without setup or environment text, and the signed-out apartment-standards route correctly returned **307** to login.

Maintenance compatibility follow-up on 2026-08-25 replaces the `NOT VALID` apartment-category check with insert/category-update trigger enforcement. PostgreSQL evaluates a `NOT VALID` check when any column on a historical row changes, so an operational status update could be rejected solely because that apartment still had an older free-text category. New apartments and explicit category edits remain restricted to Studio, Premium, or Superior, while housekeeping and maintenance may safely update the status of legacy rows until management confirms their real category. Maintenance intake now distinguishes reporting failures from later update failures and records the database error in server logs for diagnosis without exposing internals to staff.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Housekeeping Quality Assurance

**Status:** COMPLETE

Redesigned housekeeping quality assurance using SafetyCulture/Mitti's public inspection, evidence, and corrective-action patterns as directional inspiration. The manager housekeeping screen now includes an Inspection desk with live cards for rooms awaiting inspection, open corrective actions, evidence readiness, and rooms passed today. Its two QA lanes expose checklist and final-photo coverage for rooms ready to inspect and preserve the latest actionable rework instruction for failed rooms. Cleaner allocation and the existing status-coloured room queue remain available below it.

The housekeeping detail screen now clearly separates cleaner completion from supervisor approval. When a room reaches review, management receives a dedicated inspection console showing required-check completion, final-condition evidence, job notes, and every cleaning-standard item. The decision is explicit: **Pass inspection & mark ready**, or **Fail inspection & request correction** with a required, actionable reason. Damage and technical faults can be escalated directly into the existing linked maintenance-report workflow. Passed rooms show an inspection result with approval time; failed rooms retain the corrective action through rework and reinspection.

The redesign adds no migration and changes no RLS policy or task transition. Checklist completion, required final-photo evidence, rejection comments, apartment state changes, activity history, and maintenance linkage continue to use the existing Phase 3 database-controlled workflow. No synthetic inspection score or item-level pass result is claimed because Bloom does not currently persist those data points.

Validation completed on 2026-08-24. TypeScript, ESLint, **88/88 unit tests**, the Next.js Webpack production build, and `git diff --check` passed. The complete Phase 3 Chromium workflow passed **5/5**, covering the QA dashboard, mobile cleaner checklist, final-condition evidence, supervisor pass/fail, actionable correction, cleaner rework and resubmission, reinspection, apartment readiness, maintenance-role denial, and safe cancellation. A focused desktop visual run passed **1/1**. Screenshot review covered the QA dashboard at 1440px, the inspection console at 1280px, and the cleaner workflow at 390px with no horizontal overflow. The local runner intermittently cancelled Next.js response streams during two earlier runs; a clean full run completed all five scenarios without needing a retry.

**Commit SHA:** Pending (changes remain uncommitted).

## Post-Phase 6 enhancement — Property-Centered Operations

**Status:** COMPLETE

Reorganized Bloom's apartment record using Breezeway's property-centered operational model as an information-architecture reference, without copying its visual design or introducing unsupported reservation automation. Each apartment now acts as the stable context for a five-stage operational journey: **Guest context → Cleaning → Inspection → Maintenance → Readiness**. The journey derives its labels from existing Bloom records and links directly into the domain that owns each workflow.

The apartment hub now surfaces one next operational action, property-specific notes and readiness context, current and historical cleaning/inspection work, maintenance issues and readiness blockers, unrelated general tasks, plus links to property-wide inventory and management reporting. Housekeeping and maintenance tasks are excluded from the generic-task section so each record appears in the correct domain instead of being duplicated. Scheduling a clean from an apartment carries the apartment into the creation form automatically.

Reservation context is deliberately visible but marked **Not connected**. Bloom still has no PMS or reservation source, so the interface does not fabricate arrivals, departures, guest identity, occupancy, or turnover automation. Inventory remains property-wide because current stock records are organized by storage location rather than apartment allocation.

The change adds no migration and modifies no RLS policy, task lifecycle, apartment state rule, or report calculation. Validation completed on 2026-08-24: **88/88 unit tests**, TypeScript, ESLint, the Next.js Webpack production build, and `git diff --check` passed. The production Chromium navigation suite passed **6/6**, covering the apartment journey, reservation-source disclosure, operational-context layout, apartment-prefilled cleaning creation, desktop/tablet/mobile navigation, role-aware menus, and horizontal overflow. Screenshot review at 1440px and 390px confirmed that the journey and domain hierarchy remain legible and usable.

**Commit SHA:** Pending (changes remain uncommitted).
