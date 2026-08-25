"use client";

import { useActionState, useState } from "react";

import { adjustInventoryStockAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_MOVEMENT_LABELS, INVENTORY_MOVEMENT_TYPES } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { InventoryLocation, InventoryMovementType } from "@/types/database";

export function InventoryAdjustmentForm({ itemId, locations, defaultLocationId }: { itemId: string; locations: InventoryLocation[]; defaultLocationId: string | null }) {
  const [type, setType] = useState<InventoryMovementType>("received");
  const [state, action] = useActionState(adjustInventoryStockAction.bind(null, itemId), INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return (
    <form action={action} className="panel inventory-adjust-form" noValidate>
      <div className="panel-header"><div><p className="eyebrow">Stock movement</p><h2>Adjust quantity</h2></div><span>Recorded in history</span></div>
      <div className="inventory-adjust-fields">
        <div className="field-group"><label htmlFor="movement-location">Location</label><select defaultValue={defaultLocationId ?? ""} id="movement-location" name="location_id" required><option value="">Choose location</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>{error("location_id") && <p className="field-error">{error("location_id")}</p>}</div>
        <div className="field-group">
          <label htmlFor="movement-type">Movement</label>
          <select id="movement-type" name="movement_type" onChange={(event) => setType(event.target.value as InventoryMovementType)} value={type}>
            {INVENTORY_MOVEMENT_TYPES.map((movement) => <option key={movement} value={movement}>{INVENTORY_MOVEMENT_LABELS[movement]}</option>)}
          </select>
        </div>
        {type === "correction" && <div className="field-group"><label htmlFor="correction-direction">Direction</label><select defaultValue="increase" id="correction-direction" name="correction_direction"><option value="increase">Increase</option><option value="decrease">Decrease</option></select></div>}
        <div className="field-group">
          <label htmlFor="movement-quantity">Quantity</label>
          <input id="movement-quantity" min={1} name="quantity" required type="number" />
          {error("quantity") && <p className="field-error">{error("quantity")}</p>}
        </div>
        <div className="field-group field-wide">
          <label htmlFor="movement-reason">Reason</label>
          <input id="movement-reason" maxLength={500} name="reason" placeholder="e.g. Weekly supplier delivery" required />
          {error("reason") && <p className="field-error">{error("reason")}</p>}
        </div>
      </div>
      {state.message && <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>{state.message}</div>}
      <div className="form-actions"><SubmitButton pendingLabel="Updating…">Update stock</SubmitButton></div>
    </form>
  );
}
