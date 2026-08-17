# Bloom Ops Workflows

## Purpose

This document records canonical operational workflows, their actors, states, transitions, exceptions, and audit requirements. Exact permissions and automation rules will be refined during implementation and validated before a phase is complete.

## Apartment turnover

**Primary actors:** Manager, Housekeeping employee, and inspector/authorized manager.

**Core flow:** Checkout → Cleaning Required → Assigned → Cleaning → Review/Inspection → Ready

### Initial behavior

1. A checkout or authorized manual action marks the apartment `Cleaning Required` and queues required cleaning work.
2. A manager assigns the work to an eligible cleaner.
3. The cleaner starts work, changing the apartment to `Cleaning`, and completes the configured checklist and photo evidence.
4. Submission moves the work to review and the apartment to `Inspection`.
5. Approval marks the cleaning complete and the apartment `Ready`.
6. Rejection records a reason, returns the work for rework, and prevents the apartment from becoming `Ready`.

### Future decisions and exceptions

_Define integration triggers, reassignment, cancellation, concurrent maintenance, stale updates, manual overrides, and notifications._

### Audit requirements

_Record assignments, state changes, checklist results, evidence, inspection outcomes, actors, and timestamps._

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

### Future decisions and exceptions

_Define required fields by task type, approval rules, overdue behavior, reassignment during active work, and notifications._

### Audit requirements

_Record creation, assignment, status, priority, due-date, checklist, evidence, comment, approval, rejection, and cancellation changes._

## Maintenance lifecycle

**Primary actors:** Reporter, Manager, Maintenance employee, and verifier/authorized manager.

**Core flow:** Reported → Assigned → In Progress → Completed → Verified → Closed

### Initial behavior

1. An authorized user reports an issue with apartment/location, description, severity/priority, and optional photos.
2. A manager assesses and assigns it; qualifying issues place the apartment in `Maintenance` or out of service.
3. The assignee starts work and records repair notes and permitted evidence.
4. Completion submits the repair for verification.
5. An authorized verifier accepts and closes the issue or reopens it with a reason.
6. Apartment availability is restored only when defined safety and verification conditions are met.

### Future decisions and exceptions

_Define emergency escalation, vendor work, parts dependencies, cancellation, apartment restoration, and notifications._

### Audit requirements

_Record reports, severity, assignments, state and apartment-status changes, repair notes, evidence, verification, reopening, actors, and timestamps._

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
