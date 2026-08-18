# Bloom Ops Workflows

## Purpose

This document records canonical operational workflows, their actors, states, transitions, exceptions, and audit requirements. Exact permissions and automation rules will be refined during implementation and validated before a phase is complete.

The Phase 1 foundation, Phase 2 task lifecycle, Phase 3 apartment turnover, Phase 4 maintenance workflow, Phase 5 attendance lifecycle, and Phase 6 management dashboard and reporting below are implemented. Reservation, revenue, and payroll workflows are not part of Bloom Ops and must not be inferred from apartment statuses or reporting screens.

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

### Implemented Phase 5 behavior

1. Management creates a lightweight scheduled working period for an employee: date, local start and end, unpaid break minutes, and notes. Overlapping active periods for one employee are rejected by the database. A local end at or before the local start is treated as overnight work finishing the next day; an end exactly equal to the start is rejected.
2. An employee clocks in from a mobile-first console. The clock-in moment comes from trusted database time, is refused if a session is already open, and links itself to a matching scheduled period when one is within six hours.
3. Break start and break end delimit unpaid time inside the open session. A second concurrent break is refused, ending a break with none running is refused, and a break can never belong to another employee or fall outside its session.
4. Clocking out while a break is running is refused rather than silently closing the break. The employee must end the break first. This is a deliberate design decision so no unattributed time is invented.
5. Scheduled and actual hours, break time, late arrival, early departure, overtime and shortfall against schedule are derived deterministically from the stored instants. Work with no schedule is reported as unscheduled and is never labelled late, early, or in overtime.
6. Exceptions are surfaced for management review rather than repaired automatically: a session left open past the configured threshold, an unfinished break, a rostered employee who never clocked in, and unscheduled work.
7. Management corrects a record through a controlled flow that requires a reason, validates ordering and span, keeps the correction inside the session's recorded breaks, and preserves the original values in the append-only history with actor and timestamp. Missing attendance can be recorded outright as a manager-sourced session. A manager cannot correct their own record unless they are an Owner/Admin.
8. Timesheets run Monday to Sunday: `open → submitted → approved`, with `submitted → returned → open` and a reasoned management reopen of an approved week. An employee submits only their own week; nobody reviews their own timesheet. Submission and approval are refused while the week still contains an open session or unfinished break, and a correction inside an approved week is refused until the week is reopened.

Grace tolerances for late arrival and early departure are explicit company-policy values held in attendance settings and changeable only by management. They are operational tolerances, not legal thresholds.

### Timezone rule

The operational timezone is `Europe/Vienna`. Moments are stored as absolute instants; business dates and displayed times are derived in that timezone, and durations are computed from the instants so DST transitions yield true elapsed time. Employee clock actions never accept a browser-supplied time. Manager corrections accept a local wall-clock value which the database converts.

### Future decisions and exceptions

Rounding policy, correction windows, offline capture, recurring rota templates, shift exchange, availability, leave and vacation, and any payroll export boundary remain out of scope. Phase 5 makes no legal, statutory, wage, or payroll determination of any kind.

### Audit requirements

Clock-in, break start, break end, clock-out, corrections, missing-punch resolution, timesheet submission, approval, return, reopen, schedule creation and cancellation, and policy changes are recorded in the append-only attendance history with actor, timestamp, reason where applicable, and before/after values. Row-level snapshots are additionally retained in the database audit log. No application or trusted role can rewrite or delete attendance history.

## Management dashboard and reporting

**Primary actors:** Owner/Admin and Manager, with a separate personal view for every other role.

**Core flow:** Observe current operations → act on the highest-priority exception → review a period report

### Implemented Phase 6 behavior

1. `/overview` splits by role. Owner/Admin and Manager receive the management dashboard; Housekeeping and Maintenance receive a concise personal summary of their own attendance state, today's schedule, and assigned work. Employees never see management-wide analytics, and `Reports` is absent from their navigation.
2. The dashboard summarises apartments by operational status, generic tasks, housekeeping jobs, maintenance issues, and attendance, and lists who is working now with clock-in, worked, and break duration.
3. Every figure is derived from the phase that owns it. Phase 6 defines no second meaning for apartment status, task status, housekeeping progress, maintenance severity or impact, attendance state, worked hours, overtime, or timesheet status.
4. A "Today" strip shows staff working now, staff scheduled today, work due today, work completed today, and attendance exceptions. Guest arrivals, departures, and occupancy forecasts are deliberately absent because Bloom Ops has no reservation source.
5. Quick actions link into the existing Phase 1-5 creation workflows rather than duplicating their forms, and only actions permitted for the signed-in role are offered.

### Attention rules

Each underlying record produces **at most one** alert, chosen as the most important matching rule, so a critical out-of-service issue is never also listed as merely unassigned. A task is classified once as housekeeping, maintenance, or generic, so a workflow task never also raises a generic task alert.

| Rule | Severity | Condition |
| --- | --- | --- |
| Apartment out of service | Critical | Open maintenance issue with out-of-service impact |
| Critical maintenance issue | Critical | Open maintenance issue with critical severity |
| Missing clock event | High | Attendance session past the open threshold, or an unfinished break |
| Maintenance overdue | High | Open maintenance issue past its due time |
| Maintenance unassigned | High | Open maintenance issue with no assignee |
| Cleaning overdue | High | Open housekeeping job past its due time |
| Task overdue | High | Open generic task past its due time |
| Urgent task unassigned | High | Open urgent generic task with no assignee |
| Cleaning returned for rework | High | Housekeeping job in the rejected state |
| Cleaning unassigned | High | Open housekeeping job with no assignee |
| Repair awaiting verification | Normal | Maintenance issue submitted for verification |
| Cleaning awaiting inspection | Normal | Housekeeping job submitted for inspection |
| Task awaiting review | Normal | Generic task submitted for review |
| Attendance exception | Normal | Any other Phase 5 exception, such as late arrival or unscheduled work |
| Timesheet awaiting approval | Normal | Submitted weekly timesheet |

Ordering is deterministic: severity, then the rule order above, then title, then record identifier. There is no scoring model, no prioritisation heuristic, and no AI.

### Reports

`/reports` is Owner/Admin and Manager only, enforced server-side; direct navigation by any other role is denied rather than hidden. It covers apartment state, task operations, housekeeping, maintenance, and attendance for a chosen period, with CSV export of each report honouring the same period and the same authorization.

### Period and timezone semantics

Periods are Today, This week (Monday to Sunday), This month, or a validated custom range of at most 366 days. All boundaries use Europe/Vienna business dates converted to absolute instants, so a record created at 23:30 Vienna belongs to that Vienna day rather than the UTC day. An invalid custom range is reported and falls back to today rather than being silently corrected.

### Current state versus history

Counts of work created, completed, reported, and closed come from immutable lifecycle timestamps and are true period measures. Apartment distribution, "blocking now", "awaiting inspection now", and "overdue open now" are **current state**, because Bloom Ops stores no apartment-status history. The interface labels this distinction rather than implying historical occupancy.

### Future decisions and exceptions

Reservation-derived arrivals and departures, occupancy and revenue analytics, payroll and statutory labour reporting, forecasting, and predictive analytics remain out of scope and are not approximated.

### Audit requirements

Phase 6 is read-only. It creates no summary records, rewrites no history, and derives every figure from the auditable records already produced by Phases 1-5.
