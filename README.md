# Bloom Ops

Bloom Ops is an internal operations platform for Bloom Living's serviced apartments/aparthotel operation. It is intended to coordinate apartments, employees, tasks, housekeeping, maintenance, time and attendance, and operational reporting without initially replacing the existing booking engine, website, payments, or guest self-check-in.

## Project status

The repository is in the foundation-planning stage. The permanent roadmap and engineering documentation are being established; application features have not yet been implemented. All six roadmap phases currently have a status of `NOT STARTED`.

## Roadmap

1. Foundation
2. Task Management
3. Housekeeping
4. Maintenance
5. Time & Attendance
6. Management Dashboard & Reporting

See [`PROJECT_PLAN.md`](PROJECT_PLAN.md) for the canonical scope, acceptance criteria, validation checklist, and completion record for every phase.

## Local development

Install dependencies and run the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Available project checks and production commands:

```bash
npm run lint
npm run build
npm run start
```

## Repository guidance

- [`PROJECT_PLAN.md`](PROJECT_PLAN.md) is the canonical roadmap and phase record.
- [`AGENTS.md`](AGENTS.md) contains instructions for coding agents working in this repository.
- [`docs/architecture.md`](docs/architecture.md), [`docs/database.md`](docs/database.md), and [`docs/workflows.md`](docs/workflows.md) hold the evolving engineering documentation.

Do not add credentials to the repository. Local secrets belong in the untracked `.env.local` file.
