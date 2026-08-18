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

**Commit SHA:** `TBD`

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

**Commit SHA:** `TBD`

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

**Commit SHA:** `TBD`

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

**Commit SHA:** `TBD`

## Phase 5 — Time & Attendance

**Status:** NOT STARTED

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

- [ ] Test standard shifts, breaks, overnight/boundary cases, and missing or invalid events.
- [ ] Verify late, early, overtime, scheduled-hours, and actual-hours calculations against agreed examples.
- [ ] Test correction and approval permissions and immutable audit history.
- [ ] Verify weekly/monthly summaries against source events.
- [ ] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [ ] Test representative mobile employee and desktop manager workflows.
- [ ] Run `git diff --check`.

### Completion notes

_To be completed after validation._

**Commit SHA:** `TBD`

## Phase 6 — Management Dashboard & Reporting

**Status:** NOT STARTED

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

- [ ] Reconcile every metric with known source-data fixtures and boundary cases.
- [ ] Test filters, time zones/date boundaries, empty data, and partial-data/error behavior.
- [ ] Test dashboard and report permissions for every role.
- [ ] Verify alerts, drill-down links, and data freshness behavior.
- [ ] Run lint, type checks, automated tests, production build, migration validation, and RLS/security tests.
- [ ] Test representative mobile and desktop layouts and accessibility.
- [ ] Run `git diff --check`.

### Completion notes

_To be completed after validation._

**Commit SHA:** `TBD`
