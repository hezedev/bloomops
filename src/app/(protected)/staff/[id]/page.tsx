import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  deleteEmployeeFileAction,
  setEmployeeActiveAction,
  uploadEmployeeFileAction,
} from "@/app/(protected)/staff/actions";
import { EmployeeFileUpload } from "@/components/employee-file-upload";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { SectionHead } from "@/components/workflow-ui";
import { requireManager } from "@/lib/auth/dal";
import { DEPARTMENT_LABELS, EMPLOYEE_FILE_TYPE_LABELS, EMPLOYEE_SEX_LABELS } from "@/lib/domain/constants";
import { getEmployee, getEmployeeFiles } from "@/lib/data/employees";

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
  const [employee, files] = await Promise.all([getEmployee(id), getEmployeeFiles(id)]);
  if (!employee) notFound();
  const profilePhoto = files.find((file) => file.file_type === "profile_photo") ?? null;
  const documents = files.filter((file) => file.file_type !== "profile_photo");
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setEmployeeActiveAction.bind(null, employee.id, !employee.is_active);
  const uploadAction = uploadEmployeeFileAction.bind(null, employee.id);

  return (
    <div className="page-shell detail-shell page-narrow">
      <SavedBanner value={saved} />

      <header className="page-header detail-header">
        <div className="employee-detail-identity">
          <span
            aria-hidden="true"
            className={profilePhoto?.signedUrl ? "employee-profile-photo has-photo" : "employee-profile-photo"}
            style={profilePhoto?.signedUrl ? { backgroundImage: `url("${profilePhoto.signedUrl}")` } : undefined}
          >
            {employee.first_name.charAt(0)}{employee.last_name.charAt(0)}
          </span>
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
        <SectionHead eyebrow="Profile" title="Personal and employment details" />
        <dl className="fact-grid">
          <div>
            <dt>Full name</dt>
            <dd>{employee.first_name} {employee.last_name}</dd>
          </div>
          <div>
            <dt>Date of birth</dt>
            <dd>{employee.date_of_birth ? new Date(`${employee.date_of_birth}T00:00:00`).toLocaleDateString("en-GB") : "Not recorded"}</dd>
          </div>
          <div>
            <dt>Nationality</dt>
            <dd>{employee.nationality || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Sex</dt>
            <dd>{employee.sex ? EMPLOYEE_SEX_LABELS[employee.sex] : "Not recorded"}</dd>
          </div>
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

      <section className="panel employee-photo-panel">
        <SectionHead eyebrow="Profile image" title={profilePhoto ? "Replace staff photo" : "Add staff photo"} />
        <div className="employee-photo-management">
          <span
            aria-hidden="true"
            className={profilePhoto?.signedUrl ? "employee-profile-photo employee-profile-photo-large has-photo" : "employee-profile-photo employee-profile-photo-large"}
            style={profilePhoto?.signedUrl ? { backgroundImage: `url("${profilePhoto.signedUrl}")` } : undefined}
          >
            {employee.first_name.charAt(0)}{employee.last_name.charAt(0)}
          </span>
          <div>
            <p className="section-help">JPEG, PNG, or WebP. Maximum 5 MB. Uploading another photo replaces the current one.</p>
            <EmployeeFileUpload action={uploadAction} profilePhoto />
            {profilePhoto && (
              <form action={deleteEmployeeFileAction.bind(null, employee.id, profilePhoto.id)}>
                <ConfirmSubmitButton className="text-button text-danger" confirmMessage="Permanently remove this employee photo?">
                  Remove photo
                </ConfirmSubmitButton>
              </form>
            )}
          </div>
        </div>
      </section>

      <section className="panel employee-documents-panel">
        <SectionHead eyebrow="Private HR files" title="Documents" meta={String(documents.length)} />
        <div className="notice notice-neutral employee-file-notice">
          These files contain sensitive personal information. Access is limited to active management accounts and every metadata change is audited.
        </div>
        <div className="employee-documents-layout">
          <div className="employee-document-list">
            {documents.length === 0 ? (
              <p className="section-empty">No residence permit, accommodation proof, bank document, or other HR file has been uploaded.</p>
            ) : documents.map((file) => (
              <article className="employee-document" key={file.id}>
                <div>
                  <span className="eyebrow">{EMPLOYEE_FILE_TYPE_LABELS[file.file_type]}</span>
                  <strong>{file.label || file.file_name}</strong>
                  <small>{file.file_name} · {Math.ceil(file.size_bytes / 1024)} KB · {new Date(file.created_at).toLocaleDateString("en-GB")}</small>
                </div>
                <div className="employee-document-actions">
                  {file.signedUrl ? <a className="button button-secondary" href={file.signedUrl} rel="noreferrer" target="_blank">View securely</a> : <span className="active-pill">Unavailable</span>}
                  <form action={deleteEmployeeFileAction.bind(null, employee.id, file.id)}>
                    <ConfirmSubmitButton className="text-button text-danger" confirmMessage={`Permanently remove ${file.file_name}?`}>
                      Remove
                    </ConfirmSubmitButton>
                  </form>
                </div>
              </article>
            ))}
          </div>
          <aside className="employee-document-upload">
            <h3>Upload document</h3>
            <p>PDF, JPEG, PNG, or WebP. Maximum 10 MB.</p>
            <EmployeeFileUpload action={uploadAction} />
          </aside>
        </div>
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
