"use client";

import Link from "next/link";
import { useActionState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { APARTMENT_CATEGORIES, APARTMENT_STATUSES, APARTMENT_STATUS_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE, type FormState } from "@/lib/domain/validation";
import type { Apartment } from "@/types/database";

type ApartmentAction = (state: FormState, formData: FormData) => Promise<FormState>;

export function ApartmentForm({ action, apartment }: { action: ApartmentAction; apartment?: Apartment }) {
  const [state, formAction] = useActionState(action, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  const existingCategory = APARTMENT_CATEGORIES.find((category) => category === apartment?.apartment_type);

  return (
    <form className="record-form panel" action={formAction} noValidate>
      <div className="form-grid">
        <div className="field-group field-wide">
          <label htmlFor="name">Apartment number or name</label>
          <input id="name" name="name" defaultValue={apartment?.name} placeholder="A-101" required />
          {error("name") && <p className="field-error">{error("name")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="apartment_type">Apartment category</label>
          <select id="apartment_type" name="apartment_type" defaultValue={existingCategory ?? ""} required>
            <option disabled value="">Choose category</option>
            {APARTMENT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          {apartment && !existingCategory && <p className="field-help">Current value “{apartment.apartment_type}” is not a Bloom category. Choose the correct category before saving.</p>}
          {error("apartment_type") && <p className="field-error">{error("apartment_type")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="floor">Floor</label>
          <input id="floor" name="floor" defaultValue={apartment?.floor} placeholder="1" required />
          {error("floor") && <p className="field-error">{error("floor")}</p>}
        </div>
        <div className="field-group field-wide">
          <label htmlFor="status">Operational status</label>
          <select id="status" name="status" defaultValue={apartment?.status ?? "vacant"}>
            {APARTMENT_STATUSES.map((status) => <option key={status} value={status}>{APARTMENT_STATUS_LABELS[status]}</option>)}
          </select>
          {error("status") && <p className="field-error">{error("status")}</p>}
        </div>
        <div className="field-group field-wide">
          <label htmlFor="notes">Notes <span>Optional</span></label>
          <textarea id="notes" name="notes" rows={5} defaultValue={apartment?.notes ?? ""} placeholder="Operational notes visible to permitted staff" />
          {error("notes") && <p className="field-error">{error("notes")}</p>}
        </div>
      </div>
      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="form-actions">
        <Link className="button button-quiet" href={apartment ? `/apartments/${apartment.id}` : "/apartments"}>Cancel</Link>
        <SubmitButton>{apartment ? "Save changes" : "Create apartment"}</SubmitButton>
      </div>
    </form>
  );
}
