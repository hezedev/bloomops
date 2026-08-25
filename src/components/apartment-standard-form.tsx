"use client";

import { useActionState, useMemo, useState } from "react";

import { replaceApartmentInventoryStandardAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_AREAS, INVENTORY_AREA_LABELS, INVENTORY_RECORD_TYPE_LABELS, INVENTORY_UNIT_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { ApartmentInventoryStandard, InventoryCatalogItem } from "@/types/database";

export function ApartmentStandardForm({ catalog, standards, category, apartmentId }: {
  catalog: InventoryCatalogItem[];
  standards: ApartmentInventoryStandard[];
  category: string | null;
  apartmentId: string | null;
}) {
  const [search, setSearch] = useState("");
  const [state, action] = useActionState(replaceApartmentInventoryStandardAction.bind(null, category, apartmentId), INITIAL_FORM_STATE);
  const expected = useMemo(() => new Map(standards.map((line) => [line.catalog_item_id, line.expected_quantity])), [standards]);
  const normalizedSearch = search.trim().toLowerCase();

  return <form action={action} className="inventory-standard-form">
    <div className="inventory-standard-toolbar">
      <div className="field-group"><label htmlFor="standard-search">Find an item</label><input id="standard-search" onChange={(event) => setSearch(event.target.value)} placeholder="TV, towel, coffee machine…" type="search" value={search} /></div>
      <p>Enter the quantity that should be in the apartment. Leave it at 0 when an item does not belong in this setup.</p>
    </div>
    <div className="inventory-standard-areas">
      {INVENTORY_AREAS.map((area) => {
        const items = catalog.filter((item) => item.area === area && (!normalizedSearch || item.name.toLowerCase().includes(normalizedSearch)));
        if (items.length === 0) return null;
        const selected = items.filter((item) => (expected.get(item.id) ?? 0) > 0).length;
        return <details key={area} open={Boolean(normalizedSearch) || selected > 0}>
          <summary><span><strong>{INVENTORY_AREA_LABELS[area]}</strong><small>{selected > 0 ? `${selected} included` : `${items.length} available`}</small></span><span>⌄</span></summary>
          <div className="inventory-standard-lines">
            {items.map((item) => <label className="inventory-standard-line" key={item.id}>
              <input name="catalog_item_id" type="hidden" value={item.id} />
              <span><strong>{item.name}</strong><small>{INVENTORY_RECORD_TYPE_LABELS[item.record_type]} · {INVENTORY_UNIT_LABELS[item.unit]}</small></span>
              <span><small>Expected</small><input aria-label={`Expected ${item.name}`} defaultValue={expected.get(item.id) ?? 0} max={1000} min={0} name={`quantity_${item.id}`} type="number" /></span>
            </label>)}
          </div>
        </details>;
      })}
    </div>
    {state.message && <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>{state.message}</div>}
    <div className="inventory-standard-save"><span>Saving replaces the complete standard for this selection.</span><SubmitButton pendingLabel="Saving standard…">Save apartment standard</SubmitButton></div>
  </form>;
}
