import type { Metadata } from "next";
import Link from "next/link";

import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { APARTMENT_STATUS_LABELS, ROLE_LABELS } from "@/lib/domain/constants";
import { getApartmentCounts } from "@/lib/data/apartments";
import { taskCounts } from "@/lib/data/tasks";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const [user, counts, tasks] = await Promise.all([requireActiveUser(), getApartmentCounts(), taskCounts()]);
  const needsAttention = counts.byStatus.cleaning_required + counts.byStatus.inspection + counts.byStatus.maintenance;

  return (
    <div className="page-shell">
      <header className="page-header overview-header">
        <div>
          <p className="eyebrow">Monday operations</p>
          <h1>Good to see you, {user.firstName || user.displayName}.</h1>
          <p>Here is the current view of Bloom Living’s apartments and operational work.</p>
        </div>
        <div className="identity-card">
          <span>Signed in as</span>
          <strong>{user.email}</strong>
          <small>{ROLE_LABELS[user.role]}</small>
        </div>
      </header>

      <section className="metric-grid" aria-label="Apartment summary">
        <article className="metric-card metric-featured">
          <span className="metric-icon">A</span>
          <div><p>Active apartments</p><strong>{counts.active}</strong></div>
          <small>{counts.total - counts.active} inactive records</small>
        </article>
        <article className="metric-card">
          <span className="metric-icon is-green">R</span>
          <div><p>Ready</p><strong>{counts.byStatus.ready}</strong></div>
          <small>From live apartment data</small>
        </article>
        <article className="metric-card">
          <span className="metric-icon is-blue">O</span>
          <div><p>Occupied</p><strong>{counts.byStatus.occupied}</strong></div>
          <small>Current operational status</small>
        </article>
        <article className="metric-card">
          <span className="metric-icon is-amber">!</span>
          <div><p>Needs attention</p><strong>{needsAttention}</strong></div>
          <small>Cleaning, inspection, or maintenance</small>
        </article>
      </section>

      <section className="task-overview-strip panel" aria-label="Task summary">
        <div><p className="eyebrow">Task management</p><h2>{tasks.total} active task records</h2></div>
        <div className="task-overview-metrics"><span><strong>{tasks.dueToday}</strong> due today</span><span className={tasks.overdue ? "text-overdue" : ""}><strong>{tasks.overdue}</strong> overdue</span><span><strong>{tasks.inProgress}</strong> in progress</span><span><strong>{tasks.review}</strong> waiting review</span></div>
        <Link className="button button-secondary" href="/tasks">{canManageOperations(user.role) ? "Manage tasks" : "Open my tasks"}</Link>
      </section>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-header">
            <div><p className="eyebrow">Live records</p><h2>Apartment status</h2></div>
            <Link href="/apartments">View apartments</Link>
          </div>
          <div className="status-summary">
            {Object.entries(counts.byStatus).map(([status, value]) => (
              <div key={status}>
                <span className={`summary-dot status-${status}`} />
                <span>{APARTMENT_STATUS_LABELS[status as keyof typeof APARTMENT_STATUS_LABELS]}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </section>

        <aside className="panel phase-panel">
          <p className="eyebrow">Operations scope</p>
          <h2>Foundation and task management are active</h2>
          <p>Tasks now support assignment, checklists, review, comments, images, and history. Dedicated later-phase workflows remain marked as planned.</p>
          <div className="quick-actions">
            <Link className="button button-secondary" href="/apartments">Browse apartments</Link>
            <Link className="button button-secondary" href="/tasks">Browse tasks</Link>
            {canManageOperations(user.role) && <Link className="button button-secondary" href="/staff">Browse staff</Link>}
          </div>
        </aside>
      </div>
    </div>
  );
}
