import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setEmployeeActiveAction } from "@/app/(protected)/staff/actions";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { requireManager } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS } from "@/lib/domain/constants";
import { getEmployee } from "@/lib/data/employees";

export const metadata: Metadata = { title: "Employee details" };

export default async function EmployeeDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string | string[] }> }) {
  await requireManager();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const employee = await getEmployee(id);
  if (!employee) notFound();
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setEmployeeActiveAction.bind(null, employee.id, !employee.is_active);

  return (
    <div className="page-shell page-narrow">
      <SavedBanner value={saved} />
      <header className="page-header detail-header">
        <div><p className="eyebrow">Employee record</p><h1>{employee.first_name} {employee.last_name}</h1><div className="header-pills"><ActivePill isActive={employee.is_active} /><span className="active-pill is-neutral">{DEPARTMENT_LABELS[employee.department]}</span></div></div>
        <div className="header-actions"><Link className="button button-secondary" href={`/staff/${employee.id}/edit`}>Edit record</Link></div>
      </header>

      <section className="detail-grid panel">
        <div><span>Job title</span><strong>{employee.job_title}</strong></div>
        <div><span>Department</span><strong>{DEPARTMENT_LABELS[employee.department]}</strong></div>
        <div><span>Email</span><strong>{employee.email || "Not provided"}</strong></div>
        <div><span>Phone</span><strong>{employee.phone || "Not provided"}</strong></div>
        <div><span>Start date</span><strong>{employee.start_date ? new Date(`${employee.start_date}T00:00:00`).toLocaleDateString("en-GB") : "Not provided"}</strong></div>
        <div><span>Login identity</span><strong>{employee.profile_id ? "Linked" : "Not linked"}</strong></div>
        <div className="detail-wide"><span>Internal notes</span><p>{employee.notes || "No notes have been added."}</p></div>
      </section>

      <section className="panel safeguard-panel">
        <div><p className="eyebrow">Employment status</p><h2>{employee.is_active ? "Deactivate this employee" : "Reactivate this employee"}</h2><p>{employee.is_active ? "The record remains in history but is removed from active staffing lists." : "The employee will return to the active staff directory."}</p></div>
        <form action={toggleAction}>
          <ConfirmSubmitButton confirmMessage={`Are you sure you want to ${employee.is_active ? "deactivate" : "reactivate"} ${employee.first_name} ${employee.last_name}?`} className={employee.is_active ? "button button-danger" : "button button-secondary"}>
            {employee.is_active ? "Deactivate" : "Reactivate"}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
