import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { HousekeepingQaBoard } from "@/components/housekeeping-qa-board";
import { TaskStatusPill } from "@/components/task-status";
import { SectionHead } from "@/components/workflow-ui";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { CLEANING_TYPES, CLEANING_TYPE_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/domain/constants";
import {
  cleanerWorkload,
  listHousekeepingJobs,
  listHousekeepingOptions,
  type HousekeepingJobSummary,
} from "@/lib/data/housekeeping";
import type { CleaningType, TaskStatus } from "@/types/database";

export const metadata: Metadata = { title: "Housekeeping" };
export const dynamic = "force-dynamic";
type Query = { [key: string]: string | string[] | undefined };
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

const isOpen = (status: TaskStatus) => !["completed", "cancelled"].includes(status);

/**
 * Operational groups built from the canonical Phase 3 statuses. First match wins, so a
 * job appears exactly once and no new lifecycle is invented.
 */
const GROUPS: Array<{ label: string; match: (job: HousekeepingJobSummary) => boolean }> = [
  {
    label: "Needs assignment",
    match: (job) => isOpen(job.task.status) && !job.task.assigned_employee_id,
  },
  { label: "Rework requested", match: (job) => job.task.status === "rejected" },
  { label: "To clean", match: (job) => job.task.status === "todo" },
  { label: "Cleaning now", match: (job) => job.task.status === "in_progress" },
  { label: "Waiting for inspection", match: (job) => job.task.status === "review" },
  { label: "Ready", match: (job) => job.task.status === "completed" },
];

function timeLabel(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, query] = await Promise.all([requireActiveUser(), searchParams]);
  if (user.role === "maintenance") redirect("/access-denied");
  const canManage = canManageOperations(user.role);
  const rawStatus = one(query.status);
  const rawType = one(query.type);
  const filters = {
    status: TASK_STATUSES.includes(rawStatus as TaskStatus) ? (rawStatus as TaskStatus) : undefined,
    cleaningType: CLEANING_TYPES.includes(rawType as CleaningType) ? (rawType as CleaningType) : undefined,
    apartment: one(query.apartment),
    cleaner: canManage ? one(query.cleaner) : undefined,
  };
  const [jobs, allJobs, options] = await Promise.all([
    listHousekeepingJobs(filters),
    listHousekeepingJobs(),
    listHousekeepingOptions(),
  ]);
  const workloads = canManage ? cleanerWorkload(allJobs, options.cleaners) : [];
  const activeFilters = Object.values(filters).some(Boolean);

  const openJobs = allJobs.filter((job) => isOpen(job.task.status));
  const today = new Date().toDateString();
  const stats: Array<{ label: string; value: number; href?: string; tone?: string; active?: boolean }> = [
    { label: "Unassigned", value: openJobs.filter((job) => !job.task.assigned_employee_id).length },
    {
      label: "To clean",
      value: allJobs.filter((job) => job.task.status === "todo").length,
      href: "/housekeeping?status=todo",
      active: filters.status === "todo",
    },
    {
      label: "Cleaning",
      value: allJobs.filter((job) => job.task.status === "in_progress").length,
      href: "/housekeeping?status=in_progress",
      active: filters.status === "in_progress",
    },
    {
      label: "Inspection",
      value: allJobs.filter((job) => job.task.status === "review").length,
      href: "/housekeeping?status=review",
      active: filters.status === "review",
    },
    {
      label: "Rework",
      value: allJobs.filter((job) => job.task.status === "rejected").length,
      href: "/housekeeping?status=rejected",
      tone: "is-warn",
      active: filters.status === "rejected",
    },
    {
      label: "Overdue",
      value: openJobs.filter((job) => job.task.overdue).length,
      tone: "is-alert",
    },
    {
      label: "Ready today",
      value: allJobs.filter(
        (job) => job.task.status === "completed" && job.inspected_at && new Date(job.inspected_at).toDateString() === today,
      ).length,
    },
  ];

  const grouped = GROUPS.map((group) => ({ group, matched: [] as HousekeepingJobSummary[] }));
  for (const job of jobs) {
    const entry = grouped.find(({ group }) => group.match(job));
    entry?.matched.push(job);
  }

  return (
    <div className={`page-shell module-shell housekeeping-shell${canManage ? " is-management" : " is-employee"}`}>
      <header className="page-header">
        <div>
          <p className="eyebrow">{canManage ? "Live floor" : "Today's work"}</p>
          <h1>{canManage ? "Housekeeping" : "My cleaning queue"}</h1>
          <p>
            {canManage
              ? "Cleaning and room-readiness operations"
              : "Start, document, and submit the apartments assigned to you"}
          </p>
        </div>
        {canManage && (
          <div className="header-actions">
            <Link className="button button-secondary" href="/housekeeping/templates" prefetch={false}>
              Templates
            </Link>
            <Link className="button button-primary" href="/housekeeping/new" prefetch={false}>
              + Create cleaning job
            </Link>
          </div>
        )}
      </header>

      <section className="ops-strip" aria-label="Housekeeping summary">
        {stats.map((stat) =>
          stat.href ? (
            <Link
              aria-current={stat.active ? "true" : undefined}
              className={`ops-stat ${stat.tone ?? ""}`.trim()}
              href={stat.href}
              key={stat.label}
            >
              <strong>{stat.value}</strong>
              {stat.label}
            </Link>
          ) : (
            <span className={`ops-stat ${stat.tone ?? ""}`.trim()} key={stat.label}>
              <strong>{stat.value}</strong>
              {stat.label}
            </span>
          ),
        )}
      </section>

      {canManage && <HousekeepingQaBoard jobs={allJobs} />}

      {canManage && (
        <section className="panel">
          <SectionHead eyebrow="Live capacity" title="Cleaner workload" />
          <div className="workload-grid">
            {workloads.map(({ cleaner, active, inspection }) => (
              <div key={cleaner.id}>
                <span className="avatar" aria-hidden="true">{cleaner.first_name.charAt(0)}{cleaner.last_name.charAt(0)}</span>
                <span className="workload-person"><strong>{cleaner.first_name} {cleaner.last_name}</strong><small>{active} active · {inspection} inspection</small></span>
                <strong className="workload-count">{active}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      <form className="ops-filters ops-filters-5" method="get" aria-label="Housekeeping filters">
        <div className="field-group filter-field">
          <label htmlFor="status">Status</label>
          <select defaultValue={filters.status ?? ""} id="status" name="status">
            <option value="">All statuses</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group filter-field">
          <label htmlFor="type">Cleaning type</label>
          <select defaultValue={filters.cleaningType ?? ""} id="type" name="type">
            <option value="">All types</option>
            {CLEANING_TYPES.map((type) => (
              <option key={type} value={type}>
                {CLEANING_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
        {canManage && (
          <div className="field-group filter-field">
            <label htmlFor="cleaner">Cleaner</label>
            <select defaultValue={filters.cleaner ?? ""} id="cleaner" name="cleaner">
              <option value="">All cleaners</option>
              {options.cleaners.map((cleaner) => (
                <option key={cleaner.id} value={cleaner.id}>
                  {cleaner.first_name} {cleaner.last_name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field-group filter-field">
          <label htmlFor="apartment">Apartment</label>
          <select defaultValue={filters.apartment ?? ""} id="apartment" name="apartment">
            <option value="">All apartments</option>
            {options.apartments.map((apartment) => (
              <option key={apartment.id} value={apartment.id}>
                {apartment.name}
              </option>
            ))}
          </select>
        </div>
        <div className="ops-filter-actions">
          <button className="button button-primary" type="submit">
            Apply filters
          </button>
          {activeFilters && (
            <Link className="button button-quiet" href="/housekeeping">
              Clear
            </Link>
          )}
        </div>
      </form>

      {jobs.length === 0 ? (
        <EmptyState
          eyebrow="Housekeeping"
          title={canManage ? "No cleaning work matches" : "No cleaning work assigned"}
          description={
            canManage
              ? "Create a cleaning job or adjust the queue filters."
              : "Assigned apartment cleaning will appear here."
          }
          action={
            canManage ? (
              <Link className="button button-primary" href="/housekeeping/new" prefetch={false}>
                Create cleaning job
              </Link>
            ) : undefined
          }
        />
      ) : (
        grouped
          .filter((entry) => entry.matched.length > 0)
          .map((entry, groupIndex) => (
            <section className="queue-group" key={entry.group.label} aria-label={entry.group.label}>
              <div className="queue-group-head">
                <h2>{entry.group.label}</h2>
                <span className="count">{entry.matched.length}</span>
              </div>
              <div className="queue-panel housekeeping-card-grid">
                {/* Column labels appear once; repeating them per group is noise. */}
                {groupIndex === 0 && (
                  <div className="queue-head hk-queue-row">
                    <span>Apartment</span>
                    <span>Status</span>
                    <span>Cleaner</span>
                    <span>Checklist</span>
                    <span>Due</span>
                  </div>
                )}
                {entry.matched.map((job) => {
                  const done = job.task.checklist.filter((item) => item.is_completed).length;
                  const due = timeLabel(job.task.due_at);
                  const reworkReason =
                    job.task.status === "rejected"
                      ? [...job.task.comments].reverse().find((comment) => comment.body.trim())?.body
                      : undefined;
                  return (
                    <Link
                      className={`queue-row hk-queue-row hk-status-${job.task.status}${job.task.overdue ? " is-overdue" : ""}`}
                      href={`/housekeeping/${job.task_id}`}
                      key={job.id}
                      prefetch={false}
                    >
                      <span className="queue-primary">
                        <strong className="hk-apartment">{job.task.apartment?.name ?? "Apartment"}</strong>
                        <small>
                          {CLEANING_TYPE_LABELS[job.cleaning_type]}
                          {job.task.priority === "urgent" ? " · Urgent" : ""}
                        </small>
                        {reworkReason && <small className="queue-reason">“{reworkReason}”</small>}
                      </span>
                      <span className="queue-meta">
                        <span className="queue-cell">
                          <TaskStatusPill status={job.task.status} />
                        </span>
                        <span className={job.task.assignee ? "queue-cell" : "queue-cell is-muted"}>
                          {job.task.assignee
                            ? `${job.task.assignee.first_name} ${job.task.assignee.last_name}`
                            : "Unassigned"}
                        </span>
                        <span className="queue-cell">
                          {job.task.checklist.length > 0 ? `${done} / ${job.task.checklist.length}` : "—"}
                        </span>
                        <span className={job.task.overdue ? "queue-due is-overdue" : "queue-due"}>
                          {due ? (
                            <>
                              <strong>{due}</strong>
                              <small>{job.task.overdue ? "Overdue" : "Due"}</small>
                            </>
                          ) : (
                            <small>No due date</small>
                          )}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))
      )}
    </div>
  );
}
