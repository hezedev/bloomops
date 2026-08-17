<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Bloom Ops Engineering Rules

## Repository discipline

- Read `PROJECT_PLAN.md` before significant work.
- Work only on the requested phase unless a prerequisite requires otherwise.
- Do not silently broaden scope.
- Keep commits logically focused.
- Keep the working tree understandable.
- Never mark a phase complete without validation.

## Next.js

Respect the generated warning above: inspect the installed Next.js documentation before relying on conventions that may be outdated.

## TypeScript

- Maintain strict typing.
- Avoid `any` unless it is absolutely necessary and documented.
- Prefer explicit domain types.

## Database and Supabase

- Make all schema changes through migrations.
- Enable appropriate Row Level Security (RLS).
- Do not rely solely on client-side authorization.
- Validate ownership and permissions server-side and database-side.
- Do not expose privileged service-role credentials to the browser.
- Preserve auditability for sensitive operational changes.

## Security

- Follow least privilege.
- Validate user input.
- Protect role changes.
- Protect employee attendance records.
- Protect task assignment and approval actions.
- Do not commit secrets.
- Keep `.env.local` untracked.
- Never invent production credentials.

## Testing and validation

Before considering meaningful work complete, run the applicable checks:

- ESLint
- TypeScript
- Tests
- Production build
- Migration validation
- RLS/security tests where applicable
- `git diff --check`

Record important validation in `PROJECT_PLAN.md`.

## UX

- The manager experience can be information-dense.
- The employee experience should be mobile-first and simple.
- Accessibility matters.
- Always provide loading, empty, success, and error states where appropriate.
- Destructive actions need safeguards.

## Product boundaries

For the first six phases, do not build any of the following unless explicitly instructed later:

- A booking engine
- Payment processing
- Guest self-check-in replacement
- Full payroll
- A public guest portal
- AI features
- An inventory system
