# Bloom Ops Architecture

## Purpose

This document describes the implemented Bloom Ops technical foundation, its trust boundaries, and the decisions that keep operational records secure and auditable. It should evolve through versioned changes as later phases are approved.

## Phase 1 system context

Bloom Ops is an internal Next.js application backed by Supabase Auth, Postgres, and the Supabase Data API. It currently owns staff profiles, employee records, apartment records, and their audit history.

The booking engine, public website, payments, guest self-check-in, reservations, task workflows, housekeeping workflows, maintenance issues, attendance, payroll, inventory, and reporting remain outside the system.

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

## Authentication and authorization

1. Staff sign in with email and password through Supabase Auth.
2. The login action validates credentials on the server and loads the matching profile.
3. Missing profiles are denied access. Inactive profiles retain only enough session context to render the disabled-account experience and remain denied all operational data by RLS.
4. Protected pages re-check the current Auth user and active profile in the server-only data access layer.
5. Every Server Action independently requires an active user and, for mutations, an Owner/Admin or Manager.
6. Postgres RLS and protected-field triggers enforce the final data boundary even if a client bypasses the interface.

The UI adapts to roles, but hiding controls is never treated as authorization.

## Role capabilities in Phase 1

| Capability | Owner/Admin | Manager | Housekeeping | Maintenance |
| --- | --- | --- | --- | --- |
| View apartments | Yes | Yes | Yes | Yes |
| Create/edit/activate apartments | Yes | Yes | No | No |
| View/manage employee directory | Yes | Yes | Own linked record only | Own linked record only |
| Change profile roles or active access | Yes | No | No | No |
| Link employee and Auth identities | Yes | No | No | No |
| Read Phase 1 audit history | Yes | Yes | No | No |

## Data flow and business logic

Zod schemas in `src/lib/domain/validation.ts` define application input constraints. Domain role helpers contain UI and server-action capability checks. Database enums, constraints, triggers, grants, and RLS repeat critical integrity and authorization rules close to the data.

Server-rendered pages return explicit, limited records. Browser Supabase utilities are available for future justified client use, but current operational data is fetched on the server.

## Auditability and observability

Database triggers append insert, update, and delete snapshots for profiles, employees, and apartments to `audit_log`, including the authenticated actor when available. Application roles cannot update or delete audit entries. Owner/Admin and Manager may read them through RLS; no audit-log screen is in Phase 1.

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

## Current limitations

- No Supabase project or deployment is configured by repository code.
- User invitation and role administration have no application UI; they use trusted Supabase administration plus database updates.
- Audit history is stored but has no interface.
- Browser acceptance is automated with Playwright against local Supabase, including multi-role authorization abuse checks and 1440px/390px responsive coverage.
- All later-phase navigation is a transparent placeholder and contains no simulated workflow.

## Architecture decisions

1. Use Supabase SSR cookie clients and Next.js `proxy.ts`; do secure identity/profile checks in the data access layer rather than Proxy.
2. Keep employee records separate from authentication identities.
3. Default newly created Auth users to inactive Housekeeping profiles so creation never grants access.
4. Use database RLS and triggers for authorization-sensitive invariants.
5. Preserve operational records through active/inactive flags rather than routine deletion.
6. Use system fonts so production builds do not depend on fetching third-party fonts.
