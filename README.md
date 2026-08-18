# Bloom Ops

Bloom Ops is an internal operations platform for Bloom Living's serviced apartments/aparthotel operation. It will coordinate apartments, employees, tasks, housekeeping, maintenance, time and attendance, and operational reporting without initially replacing the booking engine, website, payments, or guest self-check-in.

## Current status

All six roadmap phases are implemented: Foundation, Task Management, Housekeeping, Maintenance, Time & Attendance, and the Management Dashboard & Reporting layer. The repository contains the secure Supabase/Next.js foundation, auditable operational tasks, controlled apartment-cleaning, maintenance reporting through verified resolution, trustworthy attendance with reasoned corrections and weekly approval, and a management dashboard that aggregates all of it without redefining any of it.

The canonical six-phase roadmap, acceptance criteria, and validation record live in [`PROJECT_PLAN.md`](PROJECT_PLAN.md).

## Phase 1 capabilities

- Internal email/password authentication with no public registration
- Owner/Admin, Manager, Housekeeping, and Maintenance roles
- Active/inactive application access enforced by server checks and database RLS
- Apartment directory and manager CRUD with operational statuses
- Separate employee records with manager CRUD and protected identity links
- Responsive manager sidebar and employee-friendly mobile navigation
- Database audit log for Phase 1 record changes
- Safe local seed data and pgTAP RLS tests
- Idempotent local-only Auth test-user bootstrap and Playwright acceptance tests
- Loading, empty, validation, success, and error states

## Phase 2 capabilities

- Manager task creation, editing, active-employee assignment/reassignment, filtering, review, rejection, completion, cancellation, and terminal archiving
- Mobile-first assigned task lists for Housekeeping and Maintenance
- Database-enforced `todo → in_progress → review → completed` lifecycle with rejection/reopen and management-only cancellation
- Required and optional checklist items with database-enforced review gates
- Task-scoped comments and immutable activity history
- Private Supabase Storage image attachments with signed access and task/user isolation
- Optional apartment association and recent tasks on apartment details

## Phase 3 capabilities

- Dedicated manager housekeeping queue, cleaner workload visibility, and focused mobile cleaner queue
- Checkout, routine, deep-clean, and linen-service jobs built on the Phase 2 task engine
- Reusable manager-maintained checklist templates whose ordered required/optional items snapshot into each job
- Database-synchronized `Cleaning Required → Cleaning → Inspection → Ready` apartment lifecycle
- Active-housekeeping conflict prevention, housekeeping-department assignment enforcement, and protected direct-update/RPC paths
- Private categorized cleaning photos with a configurable final-condition evidence gate
- Manager inspection approval or actionable rejection, cleaner rework/resubmission, and cancellation restoration rules
- Apartment housekeeping summary plus retained task activity, comments, checklist history, photos, and inspection actor/time

## Phase 4 capabilities

- Maintenance reporting by management, Maintenance, and Housekeeping, with apartment or internal-location context
- Dedicated management triage queue, severity/impact filters, worker workload, and focused mobile assigned-work view
- Task-linked category, severity, reporter/time, impact, diagnosis, repair, resolution, and verification metadata
- Maintenance-only assignment, controlled repair/review/rework/verification transitions, and categorized private evidence
- Manager-only out-of-service decisions with atomic apartment state and safe restoration after the last blocker
- Housekeeping-context reporting and deterministic cleaning coexistence without granting management access
- Apartment maintenance history, visible safety notices, generic task activity, and database audit snapshots

## Phase 5 capabilities

- Mobile-first employee console for clock in, break start, break end, and clock out, showing current state, today's schedule, worked and break duration, and recent sessions
- Clock times taken from trusted database time inside controlled functions; no browser-supplied timestamp is ever accepted for a normal clock action
- `Europe/Vienna` operational timezone with absolute-instant storage, DST-safe durations, and database-owned local-time conversion
- Lightweight manager-defined work schedules with unpaid break allowance, overnight support, and database-rejected overlaps
- Management attendance board covering working now, on break, not clocked in, worked and break duration, late indicators, exceptions, and pending timesheets
- Deterministic scheduled-versus-actual calculations for late arrival, early departure, overtime and shortfall against schedule, with explicit company-policy grace tolerances
- Exception detection for missing clock-out, unfinished break, rostered-but-absent, and unscheduled work, surfaced for review rather than silently repaired
- Reasoned manager corrections and missing-punch recording that preserve original values, actor, and timestamp in an append-only history
- Weekly `open → submitted → approved` timesheets with return and reasoned reopen, self-review refused and blocking exceptions enforced
- Weekly and monthly summaries derived from the underlying sessions rather than stored totals

Phase 5 records operational time only. It performs no payroll, wage, statutory overtime, holiday-pay, or legal-compliance calculation. "Overtime" means time worked beyond the schedule recorded in Bloom Ops.

## Phase 6 capabilities

- Role-split `/overview`: a management dashboard for Owner/Admin and Manager, a concise personal summary for Housekeeping and Maintenance
- Apartment, task, housekeeping, maintenance, and attendance summaries derived from the owning phase rather than redefined
- Deterministic "Needs attention" list with documented rules, one alert per underlying record, and stable ordering
- "Today" strip and a "Working now" table showing who is actually on shift, with clock-in, worked, and break duration
- Role-aware quick actions that link into existing Phase 1-5 workflows instead of duplicating their forms
- `/reports` for management only, covering apartment state, tasks, housekeeping, maintenance, and attendance
- Today / this week / this month / validated custom periods using Europe/Vienna business dates
- CSV export of each report, honouring the selected period and the same management authorization
- Distribution bars that always carry their own numeric and percentage labels

Phase 6 aggregates existing operational truth. It has no reservation source, so guest arrivals, departures, occupancy, and revenue are deliberately absent rather than estimated, and it performs no payroll, wage, or statutory labour calculation.

## Requirements

- Node.js compatible with Next.js 16
- npm
- Supabase CLI
- Docker Desktop or another Docker-compatible runtime for the local Supabase stack

## Local setup

Install dependencies:

```bash
npm install
```

Start the local Supabase services and apply migrations plus seed data:

```bash
supabase start
npm run db:reset
```

Copy the environment template and populate it with the local Project URL and Publishable key printed by `supabase status`:

```bash
cp .env.example .env.local
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

These are the only application variables required in Phase 1. Do not add a service-role key to browser-facing configuration. `.env.local` is ignored by Git.

For ordinary manual development, create the first local Auth user using the safe procedure in [`docs/database.md`](docs/database.md#safe-local-auth-bootstrap). For acceptance testing, use the documented local-only automated bootstrap below. No demo password or production credential is stored in the repository.

Start Bloom Ops:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Local acceptance accounts

With the local Supabase stack running, supply an uncommitted local password of at least 12 characters and create/update the five fake acceptance accounts:

```bash
BLOOM_OPS_TEST_PASSWORD='choose-a-local-only-password' npm run bootstrap:test-users
```

The script discovers the local API and service-role key from `supabase status`, refuses non-loopback Supabase URLs, and never sends the service-role key to Next.js or browser code. It is idempotent and creates Owner/Admin, Manager, Housekeeping, Maintenance, and inactive profiles; the restricted users are linked to their seeded employee records. It also creates deterministic local housekeeping and maintenance examples, including unassigned, assigned, critical, blocking, in-progress, review, rework, and completed states.

Run the complete browser acceptance suite against a temporary local app on port 3100:

```bash
BLOOM_OPS_TEST_PASSWORD='choose-a-local-only-password' npm run test:e2e:local
```

Playwright artifacts and screenshots are written beneath ignored test-output directories. To run the local app on the same acceptance configuration for manual inspection, use `npm run dev:local`.

## Validation commands

```bash
npm run lint
npm run typecheck
npm test
npm run db:test
npm run test:e2e:local
npm run build
git diff --check
```

The normal Next.js build uses Turbopack. In restricted sandboxes where Turbopack cannot bind its internal helper port, use the documented Next.js fallback to validate the same production application:

```bash
npm run build -- --webpack
```

## Roadmap

1. Foundation — complete
2. Task Management — complete
3. Housekeeping — complete
4. Maintenance — complete
5. Time & Attendance — complete
6. Management Dashboard & Reporting — complete

## Repository guidance

- [`PROJECT_PLAN.md`](PROJECT_PLAN.md) is the canonical roadmap and phase record.
- [`AGENTS.md`](AGENTS.md) contains required instructions for coding agents.
- [`docs/architecture.md`](docs/architecture.md) describes the application and trust boundaries.
- [`docs/database.md`](docs/database.md) documents schema, RLS, audit behavior, and local bootstrap.
- [`docs/workflows.md`](docs/workflows.md) distinguishes implemented Phase 1 lifecycles from planned workflows.

Do not add credentials or real personal data to the repository. Do not use the local reset or security-test commands against production.
