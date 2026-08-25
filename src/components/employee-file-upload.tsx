"use client";

import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { EMPLOYEE_FILE_TYPES, EMPLOYEE_FILE_TYPE_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE, type FormState } from "@/lib/domain/validation";

type EmployeeFileAction = (state: FormState, formData: FormData) => Promise<FormState>;

export function EmployeeFileUpload({
  action,
  profilePhoto = false,
}: {
  action: EmployeeFileAction;
  profilePhoto?: boolean;
}) {
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);

  return (
    <form className={profilePhoto ? "employee-photo-form" : "employee-document-form"} action={formAction}>
      {profilePhoto ? (
        <input name="file_type" type="hidden" value="profile_photo" />
      ) : (
        <div className="field-group">
          <label htmlFor="employee-file-type">Document type</label>
          <select id="employee-file-type" name="file_type" defaultValue="residence_permit">
            {EMPLOYEE_FILE_TYPES.map((type) => (
              <option key={type} value={type}>{EMPLOYEE_FILE_TYPE_LABELS[type]}</option>
            ))}
          </select>
        </div>
      )}

      {!profilePhoto && (
        <div className="field-group">
          <label htmlFor="employee-file-label">Label <span>Required only for Other</span></label>
          <input id="employee-file-label" name="label" maxLength={120} placeholder="Example: Updated permit" />
        </div>
      )}

      <div className="field-group">
        <label htmlFor={profilePhoto ? "employee-profile-photo" : "employee-document"}>
          {profilePhoto ? "Photo" : "File"}
        </label>
        <input
          accept={profilePhoto ? "image/jpeg,image/png,image/webp" : "application/pdf,image/jpeg,image/png,image/webp"}
          id={profilePhoto ? "employee-profile-photo" : "employee-document"}
          name="employee_file"
          required
          type="file"
        />
      </div>

      {state.message && (
        <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>
          {state.message}
        </div>
      )}
      <SubmitButton>{profilePhoto ? "Upload photo" : "Upload document"}</SubmitButton>
    </form>
  );
}
