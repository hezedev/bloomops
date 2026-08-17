import type { Metadata } from "next";

import { ActivePill } from "@/components/status-pill";
import { requireActiveUser } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS, ROLE_LABELS } from "@/lib/domain/constants";
import { getMyEmployeeRecord } from "@/lib/data/employees";

export const metadata: Metadata = { title: "My profile" };
export const dynamic = "force-dynamic";

export default async function MyProfilePage() {
  const [user, employee] = await Promise.all([
    requireActiveUser(),
    getMyEmployeeRecord(),
  ]);

  return (
    <div className="page-shell page-narrow">
      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">My employee profile</p>
          <h1>{user.displayName}</h1>
          <div className="header-pills">
            <span className="active-pill is-neutral">{ROLE_LABELS[user.role]}</span>
            {employee && <ActivePill isActive={employee.is_active} />}
          </div>
        </div>
      </header>

      {employee ? (
        <section className="detail-grid panel">
          <div><span>Job title</span><strong>{employee.job_title}</strong></div>
          <div><span>Department</span><strong>{DEPARTMENT_LABELS[employee.department]}</strong></div>
          <div><span>Email</span><strong>{employee.email || "Not provided"}</strong></div>
          <div><span>Phone</span><strong>{employee.phone || "Not provided"}</strong></div>
          <div><span>Start date</span><strong>{employee.start_date ? new Date(`${employee.start_date}T00:00:00`).toLocaleDateString("en-GB") : "Not provided"}</strong></div>
          <div><span>Application access</span><strong>{ROLE_LABELS[user.role]}</strong></div>
          <div className="detail-wide"><span>Internal notes</span><p>{employee.notes || "No notes have been added."}</p></div>
        </section>
      ) : (
        <div className="notice notice-neutral" role="status">
          Your active login is not linked to an employee record. Ask a Bloom Ops owner or administrator if this should be corrected.
        </div>
      )}
    </div>
  );
}
