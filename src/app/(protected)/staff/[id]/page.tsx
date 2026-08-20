import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setEmployeeActiveAction } from "@/app/(protected)/staff/actions";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { SectionHead } from "@/components/workflow-ui";
import { requireManager } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS } from "@/lib/domain/constants";
import { getEmployee } from "@/lib/data/employees";

export const metadata: Metadata = { title: "Employee details" };

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
}) {
  await requireManager();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const employee = await getEmployee(id);
  if (!employee) notFound();
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setEmployeeActiveAction.bind(null, employee.id, !employee.is_active);

  return (
    <div className="page-shell detail-shell page-narrow">
      <SavedBanner value={saved} />

      <header className="page-header detail-header">
        <div>
          <p className="eyebrow">Employee record</p>
          <h1>
            {employee.first_name} {employee.last_name}
          </h1>
          <div className="detail-flags">
            <ActivePill isActive={employee.is_active} />
            <span className="active-pill is-neutral">{DEPARTMENT_LABELS[employee.department]}</span>
          </div>
        </div>
        <div className="header-actions">
          <Link className="button button-quiet" href="/staff">
            Back to staff
          </Link>
          <Link className="button button-secondary" href={`/staff/${employee.id}/edit`}>
            Edit record
          </Link>
        </div>
      </header>

      <section className="panel">
        <SectionHead eyebrow="Profile" title="Employment details" />
        <dl className="fact-grid">
          <div>
            <dt>Job title</dt>
            <dd>{employee.job_title}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{DEPARTMENT_LABELS[employee.department]}</dd>
          </div>
          <div className="fact-wide">
            <dt>Email</dt>
            <dd>{employee.email || "Not provided"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{employee.phone || "Not provided"}</dd>
          </div>
          <div>
            <dt>Start date</dt>
            <dd>
              {employee.start_date
                ? new Date(`${employee.start_date}T00:00:00`).toLocaleDateString("en-GB")
                : "Not provided"}
            </dd>
          </div>
          <div className="fact-block">
            <span className="fact-key">Internal notes</span>
            <p>{employee.notes || "No notes have been added."}</p>
          </div>
        </dl>
      </section>

      <section className="panel">
        <SectionHead eyebrow="Operational access" title="Account and availability" />
        <dl className="fact-grid">
          <div>
            <dt>Login identity</dt>
            <dd>{employee.profile_id ? "Linked" : "Not linked"}</dd>
          </div>
          <div>
            <dt>Assignable to work</dt>
            <dd>{employee.is_active ? "Yes" : "No"}</dd>
          </div>
        </dl>
        <p className="section-help">
          Employee records and login identities are deliberately separate. Only an Owner/Admin can create or
          change the link, and deactivating this record does not disable a linked login.
        </p>
      </section>

      <section className="panel archive-panel">
        <div>
          <p className="eyebrow">Employment status</p>
          <h2>{employee.is_active ? "Deactivate this employee" : "Reactivate this employee"}</h2>
          <p>
            {employee.is_active
              ? "The record remains in history but is removed from active staffing lists."
              : "The employee will return to the active staff directory."}
          </p>
        </div>
        <form action={toggleAction}>
          <ConfirmSubmitButton
            className={employee.is_active ? "button button-danger" : "button button-secondary"}
            confirmMessage={`Are you sure you want to ${employee.is_active ? "deactivate" : "reactivate"} ${employee.first_name} ${employee.last_name}?`}
          >
            {employee.is_active ? "Deactivate" : "Reactivate"}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
