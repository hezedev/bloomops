import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { ActivePill } from "@/components/status-pill";
import { requireManager } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS } from "@/lib/domain/constants";
import { listEmployees } from "@/lib/data/employees";
import type { EmployeeDepartment } from "@/types/database";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

function initials(first: string, last: string): string {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export default async function StaffPage() {
  await requireManager();
  const employees = await listEmployees();
  const active = employees.filter((employee) => employee.is_active);
  const byDepartment = (department: EmployeeDepartment) =>
    active.filter((employee) => employee.department === department).length;

  // Every figure counts the directory that is already loaded; no new metric exists.
  const stats: Array<{ label: string; value: number }> = [
    { label: "Active", value: active.length },
    { label: "Housekeeping", value: byDepartment("housekeeping") },
    { label: "Maintenance", value: byDepartment("maintenance") },
    { label: "Management", value: byDepartment("management") + byDepartment("administration") },
    { label: "Inactive", value: employees.length - active.length },
  ];

  return (
    <div className="page-shell module-shell">
      <header className="page-header">
        <div>
          <h1>Staff</h1>
          <p>Team members and operational access</p>
        </div>
        <Link className="button button-primary" href="/staff/new">
          + Add employee
        </Link>
      </header>

      {employees.length === 0 ? (
        <EmptyState
          eyebrow="Staff"
          title="No employee records yet"
          description="Add the first employee to establish the operations directory."
          action={
            <Link className="button button-primary" href="/staff/new">
              Add employee
            </Link>
          }
        />
      ) : (
        <>
          <section className="ops-strip" aria-label="Staff summary" tabIndex={0}>
            {stats.map((stat) => (
              <span className="ops-stat" key={stat.label}>
                <strong>{stat.value}</strong>
                {stat.label}
              </span>
            ))}
          </section>

          <section className="queue-panel" aria-label="Staff directory">
            <div className="queue-caption">
              <strong>
                {employees.length} {employees.length === 1 ? "employee" : "employees"}
              </strong>
              <span>{active.length} active</span>
            </div>
            <div className="queue-head staff-queue-row">
              <span>Employee</span>
              <span>Department</span>
              <span>Role</span>
              <span>Contact</span>
              <span>Account</span>
              <span>Status</span>
            </div>
            {employees.map((employee) => (
              <Link
                className={`queue-row staff-queue-row${employee.is_active ? "" : " is-inactive"}`}
                href={`/staff/${employee.id}`}
                key={employee.id}
              >
                <span className="person-cell">
                  <span
                    className={employee.profilePhotoUrl ? "avatar staff-avatar has-photo" : "avatar staff-avatar"}
                    style={employee.profilePhotoUrl ? { backgroundImage: `url("${employee.profilePhotoUrl}")` } : undefined}
                    aria-hidden="true"
                  >
                    {initials(employee.first_name, employee.last_name)}
                  </span>
                  <span className="queue-primary">
                    <strong>
                      {employee.first_name} {employee.last_name}
                    </strong>
                  </span>
                </span>
                <span className="queue-meta">
                  <span className="queue-cell" data-label="Department">
                    {DEPARTMENT_LABELS[employee.department]}
                  </span>
                  <span className="queue-cell" data-label="Role">
                    {employee.job_title}
                  </span>
                  <span
                    className={employee.email || employee.phone ? "queue-cell" : "queue-cell is-muted"}
                    data-label="Contact"
                  >
                    {employee.email || employee.phone || "No contact"}
                  </span>
                  <span
                    className={employee.profile_id ? "queue-cell" : "queue-cell is-muted"}
                    data-label="Account"
                  >
                    {employee.profile_id ? "Linked" : "Not linked"}
                  </span>
                  <span className="queue-cell" data-label="Status">
                    <ActivePill isActive={employee.is_active} />
                  </span>
                </span>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
