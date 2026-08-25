"use client";

import { useActionState, useState } from "react";

import { createInventoryLocationAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_LOCATION_TYPES, INVENTORY_LOCATION_TYPE_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { Apartment, Employee, InventoryLocationType } from "@/types/database";

export function InventoryLocationForm({ apartments, employees }: { apartments: Pick<Apartment, "id" | "name">[]; employees: Pick<Employee, "id" | "first_name" | "last_name">[] }) {
  const [type, setType] = useState<InventoryLocationType>("other");
  const [state, action] = useActionState(createInventoryLocationAction, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return <form action={action} className="panel inventory-form" noValidate><div className="form-grid">
    <div className="field-group"><label htmlFor="location-name">Location name</label><input id="location-name" maxLength={120} name="name" required />{error("name") && <p className="field-error">{error("name")}</p>}</div>
    <div className="field-group"><label htmlFor="location-type">Location type</label><select id="location-type" name="location_type" onChange={(event) => setType(event.target.value as InventoryLocationType)} value={type}>{INVENTORY_LOCATION_TYPES.map((value) => <option key={value} value={value}>{INVENTORY_LOCATION_TYPE_LABELS[value]}</option>)}</select></div>
    {type === "apartment" && <div className="field-group"><label htmlFor="location-apartment">Apartment</label><select id="location-apartment" name="apartment_id"><option value="">Choose apartment</option>{apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.name}</option>)}</select>{error("apartment_id") && <p className="field-error">{error("apartment_id")}</p>}</div>}
    {type === "employee" && <div className="field-group"><label htmlFor="location-employee">Employee</label><select id="location-employee" name="employee_id"><option value="">Choose employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select>{error("employee_id") && <p className="field-error">{error("employee_id")}</p>}</div>}
    <div className="field-group field-wide"><label htmlFor="location-notes">Notes <span>Optional</span></label><textarea id="location-notes" maxLength={1000} name="notes" rows={3} /></div>
  </div>{state.message && <div className="notice notice-error" role="alert">{state.message}</div>}<div className="form-actions"><SubmitButton>Create location</SubmitButton></div></form>;
}
