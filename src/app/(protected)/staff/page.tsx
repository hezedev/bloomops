import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { ActivePill } from "@/components/status-pill";
import { requireManager } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS } from "@/lib/domain/constants";
import { listEmployees } from "@/lib/data/employees";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

export default async function StaffPage() {
  await requireManager();
  const employees = await listEmployees();

  return (
    <div className="page-shell">
      <header className="page-header">
        <div><p className="eyebrow">People directory</p><h1>Staff</h1><p>Manage employee records separately from protected authentication identities.</p></div>
        <Link className="button button-primary" href="/staff/new">+ Add employee</Link>
      </header>

      {employees.length === 0 ? (
        <EmptyState eyebrow="Staff" title="No employee records yet" description="Add the first employee to establish the operations directory." action={<Link className="button button-primary" href="/staff/new">Add employee</Link>} />
      ) : (
        <section className="table-panel" aria-label="Staff directory">
          <div className="table-summary"><strong>{employees.length} employees</strong><span>{employees.filter((item) => item.is_active).length} active</span></div>
          <div className="data-table staff-table">
            <div className="table-row table-head"><span>Employee</span><span>Department</span><span>Job title</span><span>Contact</span><span>Record</span><span /></div>
            {employees.map((employee) => (
              <Link className="table-row" href={`/staff/${employee.id}`} key={employee.id}>
                <span className="primary-cell" data-label="Employee"><strong>{employee.first_name} {employee.last_name}</strong><small>{employee.profile_id ? "Linked account" : "Employee record"}</small></span>
                <span data-label="Department">{DEPARTMENT_LABELS[employee.department]}</span>
                <span data-label="Job title">{employee.job_title}</span>
                <span data-label="Contact">{employee.email || employee.phone || "—"}</span>
                <span data-label="Record"><ActivePill isActive={employee.is_active} /></span>
                <span className="row-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
