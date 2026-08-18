# Bloom Ops Workflows

## Purpose

This document records canonical operational workflows, their actors, states, transitions, exceptions, and audit requirements. Exact permissions and automation rules will be refined during implementation and validated before a phase is complete.

The Phase 1 foundation, Phase 2 task lifecycle, Phase 3 apartment turnover, and Phase 4 maintenance workflow below are implemented. Attendance remains a roadmap definition and must not be inferred from task categories, apartment statuses, or navigation placeholders.

## Phase 1 access lifecycle

**Primary actors:** Supabase administrator, Owner/Admin, and staff user.

1. A trusted administrator creates an email/password Auth user; there is no public registration.
2. A database trigger creates an inactive Housekeeping profile regardless of user-provided metadata.
3. An Owner/Admin assigns the intended role and explicitly activates the profile through a trusted administrative path.
4. The user signs in. Bloom Ops validates the Auth user and active profile before opening protected routes.
5. Every data request remains subject to RLS; every mutation repeats server authorization.
6. Deactivating the profile removes normal operational access even if an Auth session still exists; the user sees the disabled-account route and direct protected navigation remains denied.

Role and active-state changes are audited. Employee-record activation is a separate operational decision and does not implicitly grant or revoke login access.

## Phase 1 apartment record lifecycle

**Primary actors:** Owner/Admin, Manager, Housekeeping, and Maintenance.

1. Owner/Admin or Manager creates an apartment record with its initial operational status.
2. Any active role may view apartment records; employee roles receive read-only access.
3. Owner/Admin or Manager may edit details and status.
4. Owner/Admin or Manager may deactivate or reactivate the record after an explicit confirmation.
5. Database triggers preserve all changes in audit history.

Status updates in Phase 1 are manual record maintenance. They do not create housekeeping, maintenance, reservation, or task workflows.

## Phase 1 employee record lifecycle

**Primary actors:** Owner/Admin and Manager.

1. Owner/Admin or Manager creates an employee operations record without credentials or application access.
2. Owner/Admin or Manager may view and edit allowed employment fields or activate/deactivate the record. A linked Housekeeping or Maintenance user may view only their own employee information through the read-only `My profile` route.
3. Only Owner/Admin may link the employee record to an Auth profile through a trusted path.
4. Database triggers preserve changes in audit history.

Schedules, attendance, timesheets, payroll, and task assignment are not part of this lifecycle.

## Apartment turnover

**Primary actors:** Manager, Housekeeping employee, and inspector/authorized manager.

**Core flow:** Checkout → Cleaning Required → Assigned → Cleaning → Review/Inspection → Ready

### Implemented Phase 3 behavior

1. A checkout or authorized manual action marks the apartment `Cleaning Required` and queues required cleaning work.
2. A manager assigns the work to an eligible cleaner.
3. The cleaner starts work, changing the apartment to `Cleaning`, and completes the configured checklist and photo evidence.
4. Submission moves the work to review and the apartment to `Inspection`.
5. Approval marks the cleaning complete and the apartment `Ready`.
6. Rejection records a reason, returns the work for rework, and prevents the apartment from becoming `Ready`.

Management manually creates checkout, routine, deep, or linen-service work; reservation/checkout automation is intentionally absent. Creation snapshots a reusable checklist into the generic task, rejects a second active cleaning job for the apartment, and moves the apartment to `Cleaning Required`. Only active Housekeeping employees are eligible assignees.

Required checklist steps and configured final-condition evidence gate inspection submission. A rejected cleaner resumes through the existing `rejected → in_progress` task transition. Cancelling an unstarted job restores the captured prior apartment state; cancelling after work starts leaves it `Cleaning Required`. Generic task transitions, direct task status writes, and apartment-status overrides cannot bypass the synchronized workflow.

### Future decisions and exceptions

Reservation/checkout triggers, external notifications, and exceptional manual-override policy remain out of scope. Phase 4 defines concurrent maintenance coordination.

### Audit requirements

Assignments, task/apartment state changes, checklist completion, evidence, comments, rejection reasons, and inspection actor/time are retained through task activity and database audit records.

## Task lifecycle

**Primary actors:** Manager and assigned employee.

**Core states:** To Do → In Progress → Review → Completed

**Exception states:** Rejected/Reopened and Cancelled

### Initial behavior

1. A manager creates a task with location, type, priority, due date/time, instructions, and an optional checklist.
2. A manager assigns or reassigns an eligible employee; the employee sees it in their permitted view.
3. The employee starts work, records progress, completes checklist items, and adds permitted comments or evidence.
4. Work requiring approval is submitted to `Review`.
5. A manager approves it as `Completed` or rejects/reopens it with an actionable reason.
6. Authorized cancellation closes work without presenting it as completed.

Only active employees can be assigned. Assignment is intentionally department-flexible during Phase 2. Employees can see only tasks assigned through their linked employee identity; management sees all tasks. Management may create unassigned tasks, reassign active work, and archive only completed/cancelled records.

The enforced transitions are:

- `todo → in_progress`
- `in_progress → review`
- `review → completed`
- `review → rejected → in_progress`
- `todo`, `in_progress`, `review`, or `rejected → cancelled` by management

Completed and cancelled tasks cannot return to active work. Required checklist items gate review/completion. Rejection requires a comment reason. Task activity is append-only and records assignment and material workflow events. Comments and private images are visible only to task-authorized users.

### Future decisions and exceptions

_Define department-specific eligibility, automatic assignment, notification delivery, workflow-specific evidence rules, and any deliberate terminal reopen policy in later phases._

### Audit requirements

Creation, assignment/reassignment, lifecycle transitions, checklist completion, comments, and attachments are recorded in task activity. Task-row and child-record mutations also retain database audit snapshots.

## Maintenance lifecycle

**Primary actors:** Reporter, Manager, Maintenance employee, and verifier/authorized manager.

**Core flow:** Reported/To Do → Assigned → In Progress → Review → Verified/Completed → Closed

### Implemented Phase 4 behavior

1. Management, Maintenance, or Housekeeping reports an issue with apartment or internal location, category, severity, description, priority, and optional evidence. Employee reports begin unassigned with no out-of-service declaration.
2. Management triages severity, task priority, operational impact, due time, and an active Maintenance assignee. Only management may place an apartment out of service; that atomically sets it to `maintenance`.
3. The assigned worker starts or resumes work, records diagnosis, work performed, parts/materials, comments, and categorized private evidence.
4. A nonempty repair resolution summary gates review. Critical or out-of-service repairs also require repaired-condition evidence.
5. Management verifies and closes the repair, rejects it with an actionable rework reason, or cancels it. The worker cannot self-verify or set apartment readiness.
6. A closed blocker restores the apartment only if no other active blocker remains. Restoration respects active housekeeping state and otherwise uses the preserved pre-maintenance state; ambiguous maintenance state falls back to `cleaning_required`, never an assumed `ready` state.

Category includes plumbing, electrical, heating/cooling, appliance, furniture, access/lock, internet/Wi-Fi, structural, bathroom, kitchen, safety, general, and other. Severity (`minor` through `critical`) describes seriousness separately from scheduling priority. Operational impact is none, degraded, or out of service.

### Future decisions and exceptions

Vendor work, parts dependencies, external notifications, emergency-service integration, and formal legal/safety automation remain out of scope. Safety reports receive a prominent operational notice but do not replace professional assessment or the property’s emergency procedures.

### Audit requirements

Reports, severity/impact changes, assignments, task/apartment state changes, repair notes, evidence, rejection reasons, verification, actors, and timestamps are retained through task activity and database audit snapshots.

## Attendance lifecycle

**Primary actors:** Employee and authorized Manager.

**Core flow:** Clock In → Work → Break → Resume → Clock Out → Timesheet → Manager Approval

### Initial behavior

1. An employee clocks in through an authorized mobile-first flow.
2. Break start and end events delimit break time according to future policy.
3. Clock out ends the working session and contributes to actual-hours calculations.
4. The system identifies late arrival, early departure, overtime, and missing events relative to scheduled hours and defined rules.
5. The employee reviews their timesheet.
6. An authorized manager resolves exceptions, records reasoned corrections, and approves the timesheet.

### Future decisions and exceptions

_Define time-zone policy, overnight shifts, rounding, grace periods, breaks, offline behavior, correction windows, and payroll export boundaries._

### Audit requirements

_Preserve original clock events and record every correction and approval with actor, timestamp, reason, and before/after values._
