"use client";

import { useActionState, useState } from "react";

import { createInventoryAssetAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_ASSET_CONDITIONS, INVENTORY_ASSET_CONDITION_LABELS, INVENTORY_ASSET_TYPES, INVENTORY_ASSET_TYPE_LABELS, INVENTORY_CATEGORIES, INVENTORY_CATEGORY_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Employee, InventoryAssetType, InventoryLocation } from "@/types/database";

export function InventoryAssetForm({ locations, employees, initialType = "equipment" }: { locations: InventoryLocation[]; employees: Pick<Employee, "id" | "first_name" | "last_name">[]; initialType?: InventoryAssetType }) {
  const [type, setType] = useState<InventoryAssetType>(initialType);
  const [state, action] = useActionState(createInventoryAssetAction, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return <form action={action} className="panel inventory-form" noValidate><div className="form-grid">
    <div className="field-group"><label htmlFor="asset-tag">Asset ID</label><input id="asset-tag" maxLength={60} name="asset_tag" placeholder="e.g. VAC-001" required />{error("asset_tag") && <p className="field-error">{error("asset_tag")}</p>}</div>
    <div className="field-group"><label htmlFor="asset-name">Asset name</label><input id="asset-name" maxLength={160} name="name" required />{error("name") && <p className="field-error">{error("name")}</p>}</div>
    <div className="field-group"><label htmlFor="asset-type">Asset type</label><select id="asset-type" name="asset_type" onChange={(event) => setType(event.target.value as InventoryAssetType)} value={type}>{INVENTORY_ASSET_TYPES.map((value) => <option key={value} value={value}>{INVENTORY_ASSET_TYPE_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-category">Category</label><select defaultValue={type === "key_access" ? "keys_access" : "housekeeping_equipment"} id="asset-category" name="category">{INVENTORY_CATEGORIES.map((value) => <option key={value} value={value}>{INVENTORY_CATEGORY_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-serial">Serial number <span>Optional</span></label><input id="asset-serial" maxLength={120} name="serial_number" /></div>
    {type === "key_access" && <><div className="field-group"><label htmlFor="asset-key-code">Key / fob code <span>Optional</span></label><input id="asset-key-code" maxLength={120} name="key_code" /></div><div className="field-group field-wide"><label htmlFor="asset-access-scope">Access scope</label><input id="asset-access-scope" maxLength={240} name="access_scope" placeholder="e.g. Building entrance and Apartment A-101" required />{error("access_scope") && <p className="field-error">{error("access_scope")}</p>}</div></>}
    <div className="field-group"><label htmlFor="asset-condition">Condition</label><select defaultValue="good" id="asset-condition" name="condition">{INVENTORY_ASSET_CONDITIONS.map((value) => <option key={value} value={value}>{INVENTORY_ASSET_CONDITION_LABELS[value]}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-location">Current location <span>Optional</span></label><select id="asset-location" name="current_location_id"><option value="">Unassigned</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-employee">Assigned employee <span>Optional</span></label><select id="asset-employee" name="assigned_employee_id"><option value="">No employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></div>
    <div className="field-group"><label htmlFor="asset-purchase-date">Purchase date <span>Optional</span></label><input id="asset-purchase-date" name="purchase_date" type="date" /></div>
    <div className="field-group"><label htmlFor="asset-price">Purchase price <span>Optional</span></label><input id="asset-price" min={0} name="purchase_price" step="0.01" type="number" /></div>
    <div className="field-group"><label htmlFor="asset-warranty">Warranty expires <span>Optional</span></label><input id="asset-warranty" name="warranty_expires_on" type="date" /></div>
    <div className="field-group field-wide"><label htmlFor="asset-notes">Notes <span>Optional</span></label><textarea id="asset-notes" maxLength={2000} name="notes" rows={4} /></div>
  </div>{state.message && <div className="notice notice-error" role="alert">{state.message}</div>}<div className="form-actions"><SubmitButton>Register {type === "key_access" ? "key or fob" : "asset"}</SubmitButton></div></form>;
}
