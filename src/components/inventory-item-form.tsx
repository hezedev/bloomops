"use client";

import { useActionState } from "react";

import { createInventoryItemAction, updateInventoryItemAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_CATEGORIES, INVENTORY_CATEGORY_LABELS, INVENTORY_ITEM_KINDS, INVENTORY_ITEM_KIND_LABELS, INVENTORY_UNITS, INVENTORY_UNIT_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { InventoryItem, InventoryLocation } from "@/types/database";

export function InventoryItemForm({ item, locations }: { item?: InventoryItem; locations: InventoryLocation[] }) {
  const handler = item ? updateInventoryItemAction.bind(null, item.id) : createInventoryItemAction;
  const [state, action] = useActionState(handler, INITIAL_FORM_STATE);
  const error = (field: string) => state.fieldErrors?.[field]?.[0];

  return (
    <form action={action} className="panel inventory-form" noValidate>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="inventory-name">Item name</label>
          <input defaultValue={item?.name} id="inventory-name" maxLength={160} name="name" required />
          {error("name") && <p className="field-error">{error("name")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="inventory-sku">SKU</label>
          <input defaultValue={item?.sku} id="inventory-sku" maxLength={60} name="sku" placeholder="e.g. HK-CLEAN-01" required />
          {error("sku") && <p className="field-error">{error("sku")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="inventory-category">Category</label>
          <select defaultValue={item?.category ?? "cleaning_supplies"} id="inventory-category" name="category">
            {INVENTORY_CATEGORIES.map((category) => <option key={category} value={category}>{INVENTORY_CATEGORY_LABELS[category]}</option>)}
          </select>
        </div>
        <div className="field-group"><label htmlFor="inventory-kind">Stock type</label><select defaultValue={item?.item_kind ?? "consumable"} id="inventory-kind" name="item_kind">{INVENTORY_ITEM_KINDS.map((kind) => <option key={kind} value={kind}>{INVENTORY_ITEM_KIND_LABELS[kind]}</option>)}</select></div>
        <div className="field-group">
          <label htmlFor="inventory-unit">Counting unit</label>
          <select defaultValue={item?.unit ?? "each"} id="inventory-unit" name="unit">
            {INVENTORY_UNITS.map((unit) => <option key={unit} value={unit}>{INVENTORY_UNIT_LABELS[unit]}</option>)}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="inventory-location">Default location</label>
          <select defaultValue={item?.default_location_id ?? ""} id="inventory-location" name="default_location_id" required><option value="">Choose a location</option>{locations.filter((location) => location.is_active).map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>
          {error("default_location_id") && <p className="field-error">{error("default_location_id")}</p>}
        </div>
        <div className="field-group">
          <label htmlFor="inventory-reorder">Low-stock level</label>
          <input defaultValue={item?.reorder_level ?? 0} id="inventory-reorder" min={0} name="reorder_level" required type="number" />
          {error("reorder_level") && <p className="field-error">{error("reorder_level")}</p>}
        </div>
        <div className="field-group field-wide">
          <label htmlFor="inventory-notes">Notes <span>Optional</span></label>
          <textarea defaultValue={item?.notes ?? ""} id="inventory-notes" maxLength={2000} name="notes" rows={4} />
        </div>
      </div>
      {state.message && <div className="notice notice-error" role="alert">{state.message}</div>}
      <div className="form-actions"><SubmitButton pendingLabel="Saving…">{item ? "Save item" : "Create item"}</SubmitButton></div>
    </form>
  );
}
