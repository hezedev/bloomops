# Bloom Ops Architecture

## Purpose

This document describes the implemented Bloom Ops technical foundation, its trust boundaries, and the decisions that keep operational records secure and auditable. It should evolve through versioned changes as later phases are approved.

## System context through Phase 6

Bloom Ops is an internal Next.js application backed by Supabase Auth, Postgres, the Supabase Data API, and a private Supabase Storage bucket. It currently owns staff profiles, employee records, apartment records, operational tasks, task collaboration/history, and their audit records.

The booking engine, public website, payments, guest self-check-in, reservations, payroll, inventory, and external notifications remain outside the system.

## Application architecture

- Next.js 16 App Router pages and layouts are Server Components by default.
- A root `proxy.ts` refreshes Supabase authentication cookies. It performs no role authorization and is not a security boundary.
- The `(auth)` route group provides login and inactive-account handling without public registration.
- The `(protected)` route group requires an authenticated, active profile and renders the responsive application shell.
- Data access modules under `src/lib/data` query only the fields needed by Phase 1 screens.
- Server Actions validate every mutation, repeat role authorization, perform the database write, and revalidate affected routes.
- Small Client Components are used only for form state, pending feedback, active navigation, and destructive-action confirmation.

## Domain boundaries

### Profiles and authentication

`auth.users` is Supabase's authentication identity. `public.profiles` is the application authorization record and carries the Bloom Ops role and active state. A valid Supabase session alone does not grant operational access.

### Employees

`public.employees` is the employment/operations record. It is intentionally separate from authentication and may optionally link to one profile. Phase 1 employee forms cannot create login accounts, change roles, or create identity links.

### Apartments

`public.apartments` is the current operational directory. It stores status but does not model reservations or later-phase work items.

### Tasks

`public.tasks` is the reusable Phase 2 work engine. It stores current assignment and lifecycle state while append-only `task_activity` preserves material events. Checklist, comment, and attachment metadata are task-owned child records. A task may reference an apartment, but Phase 2 never changes apartment status automatically.

Assignment remains flexible across departments in Phase 2 so the engine can support general operations. Database triggers reject inactive employees. Later workflow phases may add department-specific eligibility without replacing the task model.

### Housekeeping

`housekeeping_jobs` is a one-to-one workflow extension of `tasks`, not a parallel work system. It adds apartment, cleaning type, source-template snapshot, prior apartment state, final-photo requirement, and inspection result. Assignment, due time, priority, instructions, checklist instances, comments, attachments, and activity remain task-owned.

Reusable `housekeeping_checklist_templates` and ordered template items are manager-maintained standards. Creating a job copies the current items into `task_checklist_items`; later template edits cannot rewrite historical jobs. Housekeeping photos reuse the private task bucket and add optional operational context such as bathroom, damage, or final condition.

### Maintenance

`maintenance_issues` is a one-to-one workflow extension of `tasks`. It owns maintenance-specific category, severity, reporter, operational impact, optional restoration state, housekeeping source, repair record, and verification/closure metadata. Assignment, priority, due time, instructions, comments, private evidence, and immutable activity remain task-owned.

Severity expresses fault seriousness separately from task priority; critical issues require High or Urgent scheduling. Only management can assign work or declare an apartment out of service. Other authorized reporters create an unassigned, nonblocking issue through the same atomic database workflow. Categorized maintenance photos reuse the private task bucket.

### Time and attendance

`attendance_sessions` is a first-class operational record rather than a task extension: attendance is not work assignment, and mixing it with `task_activity` semantics would blur two different audit stories. A session owns clock-in, optional clock-out, state, source, and an optional link to the schedule it satisfied. `attendance_breaks` are session-scoped intervals. Multiple historical sessions per employee per day are supported; the invariant is at most one open session per employee at a time, enforced by a partial unique index.

`work_schedules` is a deliberately small planning record — employee, date, absolute start/end, unpaid break, notes, and state. It is not a rota engine: there is no recurrence, availability, open shift, swap, forecasting, or automatic assignment.

`timesheets` anchors a Monday-to-Sunday approval period per employee. Weekly and monthly figures are always derived from the underlying sessions and schedules rather than stored as totals, so a correction cannot leave a summary stale.

`attendance_events` is the append-only attendance history, separate from both `audit_log` and `task_activity`. Row-level snapshots still reach `audit_log` through the shared trigger; `attendance_events` additionally records the operational meaning of each change with its actor, reason, and before/after values.

Every Phase 5 write goes through a `SECURITY DEFINER` workflow function. Application roles hold only `SELECT` on the attendance tables, so the trust boundary for attendance is the database function, not the client.

### Management dashboard and reporting

Phase 6 adds no tables, no enums, and no database functions. It is an aggregation and
presentation layer over Phases 1-5, so there is exactly one definition of every
operational concept:

- Task lifecycle, overdue, and due-today come from `src/lib/domain/task-lifecycle.ts`.
- Housekeeping and maintenance semantics come from their Phase 3 and Phase 4 domain modules.
- Worked, break, scheduled, overtime, and exception semantics come from `src/lib/domain/attendance.ts`.
- Apartment status remains the Phase 1/3/4 apartment record.

`src/lib/domain/dashboard.ts` holds the only genuinely new logic: the attention rules,
report-period resolution, business-day boundary maths, and CSV encoding. It is pure and
unit tested. `src/lib/data/dashboard.ts` performs the server-side aggregation.

The dashboard reads the operational tables in one pass with narrow column projections
and never fetches per-record detail; task children such as checklists, comments,
attachments, and activity belong to detail screens. Because reads go through the same
RLS-scoped client as every other screen, a restricted role's aggregate is naturally
scoped to what that role may see — the dashboard cannot become a privilege escalation.

Each task is classified exactly once as housekeeping, maintenance, or generic, which is
what keeps a single record from producing two alerts or being counted in two summaries.

## Authentication and authorization

1. Staff sign in with email and password through Supabase Auth.
2. The login action validates credentials on the server and loads the matching profile.
3. Missing profiles are denied access. Inactive profiles retain only enough session context to render the disabled-account experience and remain denied all operational data by RLS.
4. Protected pages re-check the current Auth user and active profile in the server-only data access layer.
5. Every Server Action independently requires an active user and, for mutations, an Owner/Admin or Manager.
6. Postgres RLS and protected-field triggers enforce the final data boundary even if a client bypasses the interface.

The UI adapts to roles, but hiding controls is never treated as authorization.

## Role capabilities through Phase 6

| Capability | Owner/Admin | Manager | Housekeeping | Maintenance |
| --- | --- | --- | --- | --- |
| View apartments | Yes | Yes | Yes | Yes |
| Create/edit/activate apartments | Yes | Yes | No | No |
| View/manage employee directory | Yes | Yes | Own linked record only | Own linked record only |
| Change profile roles or active access | Yes | No | No | No |
| Link employee and Auth identities | Yes | No | No | No |
| Read Phase 1 audit history | Yes | Yes | No | No |
| Create/edit/assign/reassign tasks | Yes | Yes | No | No |
| Review/reject/complete/cancel/archive tasks | Yes | Yes | No | No |
| View tasks | All | All | Assigned only | Assigned only |
| Start/reopen/submit assigned tasks | Yes | Yes | Yes | Yes |
| Update checklist/add comments/images | All permitted tasks | All permitted tasks | Assigned only | Assigned only |
| Create/assign/inspect housekeeping jobs | Yes | Yes | No | No |
| Execute assigned housekeeping workflow | Yes | Yes | Yes | No |
| Maintain housekeeping templates | Yes | Yes | No | No |
| Report maintenance issues | Yes | Yes | Yes, scoped context | Yes |
| Assign/triage/set out of service | Yes | Yes | No | No |
| Execute assigned maintenance work | Yes | Yes | No | Yes |
| Verify/reject/close maintenance | Yes | Yes | No | No |
| Clock in/out and manage own breaks | Yes, if linked | Yes, if linked | Yes | Yes |
| View own schedule, hours, and timesheets | Yes | Yes | Yes | Yes |
| View all staff attendance | Yes | Yes | No | No |
| Create/cancel work schedules | Yes | Yes | No | No |
| Correct attendance records | Yes | Yes, except own | No | No |
| Submit own timesheet | Yes | Yes | Yes | Yes |
| Approve/return/reopen timesheets | Yes, except own | Yes, except own | No | No |
| Change attendance grace policy | Yes | Yes | No | No |
| See the management dashboard | Yes | Yes | No | No |
| See a personal operational overview | Yes | Yes | Yes | Yes |
| Open management reports and CSV export | Yes | Yes | No | No |

## Data flow and business logic

Zod schemas in `src/lib/domain/validation.ts` define application input constraints. Domain role helpers contain UI and server-action capability checks. Database enums, constraints, triggers, grants, and RLS repeat critical integrity and authorization rules close to the data.

Server-rendered pages return explicit, limited records. Browser Supabase utilities are available for future justified client use, but current operational data is fetched on the server.

## Auditability and observability

Database triggers append insert, update, and delete snapshots for profiles, employees, apartments, tasks, checklist items, comments, and attachment metadata to `audit_log`, including the authenticated actor when available. Application roles cannot update or delete audit entries. Owner/Admin and Manager may read them through RLS; no global audit-log screen is implemented.

Task lifecycle events are additionally written to append-only `task_activity`. Assignment/reassignment, start, review submission, rejection, reopen, completion, cancellation, checklist completion, comments, and attachments retain actor and timestamp context. Application users receive read-only access to activity for tasks they may see.

Application errors intentionally avoid exposing database details to staff. Production logging and monitoring are not configured in this local foundation and must be chosen before deployment.

## Reliability and user states

- Route-level loading skeletons cover protected navigation.
- Directory screens include empty states.
- Server Action forms include validation, pending, and failure feedback.
- Protected routes have a retryable error boundary.
- Login detects missing local configuration and disables submission with setup guidance.
- Deactivation actions require explicit browser confirmation and preserve records rather than deleting them.
- Restricted employees use a read-only `My profile` route for their linked employee information.

## Environments and secrets

Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required. These identify the project and use RLS-limited public access; they are not privileged service credentials. `.env.local` remains ignored and `.env.example` contains blank placeholders.

No service-role key is used by application code. The local-only bootstrap obtains its administrative key from the running local Supabase CLI and keeps it in its Node process; the acceptance runner passes only the public URL and publishable key to Next.js.

Task images use the non-public `task-attachments` bucket. Object names begin with task ID and uploader profile ID. Storage RLS repeats task access checks, uploads accept only JPEG/PNG/WebP up to 5 MB, and pages expose short-lived signed URLs rather than public object URLs.

## Current limitations

- No Supabase project or deployment is configured by repository code.
- User invitation and role administration have no application UI; they use trusted Supabase administration plus database updates.
- The global audit log has no interface; task-specific activity is visible on task details.
- Browser acceptance is automated with Playwright against local Supabase, including multi-role authorization abuse checks and 1440px/390px responsive coverage.
- Reporting derives from current records and immutable lifecycle timestamps. Bloom Ops keeps no apartment-status history, so apartment distribution is a current snapshot rather than a period measure, and the interface says so.
- There is no reservation source, so guest arrivals, departures, occupancy forecasting, and revenue reporting are deliberately absent rather than estimated.
- Reporting performs no payroll, wage, statutory-overtime, or labour-compliance calculation.
- Aggregation is computed per request against the live tables. There are no materialised views or stored summary rows, so a report can never drift from its source; the trade-off is that very large estates would eventually need database-side rollups.
- Attendance records operational time only. It performs no payroll, wage, statutory overtime, holiday-pay, or legal-compliance calculation, and has no external payroll export.
- "Overtime" in Phase 5 means time worked beyond the scheduled duration recorded in Bloom Ops. It is an operational variance, not a legal or payroll determination.
- Clocking is browser-based. There is no geofencing, GPS, biometric, kiosk, QR, or NFC capture, and no offline queueing.

## Architecture decisions

1. Use Supabase SSR cookie clients and Next.js `proxy.ts`; do secure identity/profile checks in the data access layer rather than Proxy.
2. Keep employee records separate from authentication identities.
3. Default newly created Auth users to inactive Housekeeping profiles so creation never grants access.
4. Use database RLS and triggers for authorization-sensitive invariants.
5. Preserve operational records through active/inactive flags rather than routine deletion.
6. Use Manrope as the primary operational UI font, loaded through `next/font/google`. This
   supersedes the earlier decision to depend only on system fonts, and is a conscious
   visual-design trade-off accepted for Bloom Ops.

   - Next.js fetches Manrope at build time and self-hosts it in the resulting application. No
     font binary is committed to the repository.
   - Users' browsers therefore make no runtime request to Google Fonts; the font is served from
     the application's own origin.
   - The build environment consequently requires network access when a build fetches the font. A
     fully offline build environment would fail, which the earlier system-font decision avoided.
   - The Bloom wordmark keeps its deliberate serif treatment as brand contrast. The serif face is
     reserved for that wordmark and for page display headings, never for operational values.
   - System fonts remain the fallback stack behind Manrope.
