"use client";

import { useActionState } from "react";

import { transferInventoryStockAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { InventoryLocation } from "@/types/database";

export function InventoryTransferForm({ itemId, locations }: { itemId: string; locations: InventoryLocation[] }) {
  const [state, action] = useActionState(transferInventoryStockAction.bind(null, itemId), INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];
  return <form action={action} className="panel inventory-adjust-form" noValidate>
    <div className="panel-header"><div><p className="eyebrow">Location movement</p><h2>Transfer stock</h2></div><span>Total stock stays unchanged</span></div>
    <div className="inventory-adjust-fields">
      <div className="field-group"><label htmlFor="transfer-from">From</label><select id="transfer-from" name="from_location_id" required><option value="">Source location</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>{error("from_location_id") && <p className="field-error">{error("from_location_id")}</p>}</div>
      <div className="field-group"><label htmlFor="transfer-to">To</label><select id="transfer-to" name="to_location_id" required><option value="">Destination</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>{error("to_location_id") && <p className="field-error">{error("to_location_id")}</p>}</div>
      <div className="field-group"><label htmlFor="transfer-quantity">Quantity</label><input id="transfer-quantity" min={1} name="quantity" required type="number" />{error("quantity") && <p className="field-error">{error("quantity")}</p>}</div>
      <div className="field-group field-wide"><label htmlFor="transfer-reason">Reason</label><input id="transfer-reason" maxLength={500} name="reason" placeholder="e.g. Replenish apartment floor store" required />{error("reason") && <p className="field-error">{error("reason")}</p>}</div>
    </div>
    {state.message && <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>{state.message}</div>}
    <div className="form-actions"><SubmitButton pendingLabel="Transferring…">Transfer stock</SubmitButton></div>
  </form>;
}
