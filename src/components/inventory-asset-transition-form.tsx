"use client";

import { useActionState } from "react";

import { transitionInventoryAssetAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_ASSET_CONDITIONS, INVENTORY_ASSET_CONDITION_LABELS, INVENTORY_ASSET_STATUSES, INVENTORY_ASSET_STATUS_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Employee, InventoryAsset, InventoryLocation } from "@/types/database";

export function InventoryAssetTransitionForm({ asset, locations, employees }: { asset: InventoryAsset; locations: InventoryLocation[]; employees: Pick<Employee, "id" | "first_name" | "last_name">[] }) {
  const [state, action] = useActionState(transitionInventoryAssetAction.bind(null, asset.id), INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return <form action={action} className="panel inventory-form" noValidate><div className="panel-header"><div><p className="eyebrow">Custody & lifecycle</p><h2>Update asset</h2></div><span>Every change is recorded</span></div><div className="form-grid">
    <div className="field-group"><label htmlFor="asset-next-status">Status</label><select defaultValue={asset.status} id="asset-next-status" name="status">{INVENTORY_ASSET_STATUSES.map((value) => <option key={value} value={value}>{INVENTORY_ASSET_STATUS_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-next-condition">Condition</label><select defaultValue={asset.condition} id="asset-next-condition" name="condition">{INVENTORY_ASSET_CONDITIONS.map((value) => <option key={value} value={value}>{INVENTORY_ASSET_CONDITION_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-next-location">Location <span>Optional</span></label><select defaultValue={asset.current_location_id ?? ""} id="asset-next-location" name="location_id"><option value="">No location</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-next-employee">Holder <span>Optional</span></label><select defaultValue={asset.assigned_employee_id ?? ""} id="asset-next-employee" name="employee_id"><option value="">No employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></div>
    <div className="field-group field-wide"><label htmlFor="asset-transition-note">Movement / condition note</label><input id="asset-transition-note" maxLength={1000} name="note" placeholder="e.g. Issued to Gertraud for on-call access" required />{error("note") && <p className="field-error">{error("note")}</p>}</div>
  </div>{state.message && <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>{state.message}</div>}<div className="form-actions"><SubmitButton pendingLabel="Recording…">Record update</SubmitButton></div></form>;
}
