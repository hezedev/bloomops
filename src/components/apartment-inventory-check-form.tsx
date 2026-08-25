"use client";

import { useActionState, useState } from "react";

import { recordApartmentInventoryCheckAction } from "@/app/(protected)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { INVENTORY_AREA_LABELS, INVENTORY_UNIT_LABELS } from "@/lib/domain/constants";
import { INITIAL_FORM_STATE } from "@/lib/domain/validation";
import type { ApartmentStandardLine } from "@/lib/data/inventory";
import type { InventoryArea } from "@/types/database";

type Count = { present: number; damaged: number; replacement: number; notes: string };

export function ApartmentInventoryCheckForm({ apartmentId, standard }: { apartmentId: string; standard: ApartmentStandardLine[] }) {
  const initial = Object.fromEntries(standard.map((line) => [line.catalog_item_id, { present: line.expected_quantity, damaged: 0, replacement: 0, notes: "" }]));
  const [counts, setCounts] = useState<Record<string, Count>>(initial);
  const [state, action] = useActionState(recordApartmentInventoryCheckAction.bind(null, apartmentId), INITIAL_FORM_STATE);
  const areas = [...new Set(standard.map((line) => line.item.area))] as InventoryArea[];
  const change = (id: string, field: keyof Count, value: string) => setCounts((current) => ({ ...current, [id]: { ...current[id], [field]: field === "notes" ? value : Math.max(0, Number(value) || 0) } }));

  return <form action={action} className="apartment-count-form">
    <div className="apartment-count-guide"><span className="inventory-status is-ok">Present</span><span className="inventory-status is-low">Missing / attention</span><p>Count what is physically present. Missing is calculated against the expected setup.</p></div>
    {areas.map((area) => <section className="apartment-count-area" key={area}>
      <div className="apartment-count-area-heading"><h3>{INVENTORY_AREA_LABELS[area]}</h3><span>{standard.filter((line) => line.item.area === area).length} items</span></div>
      <div className="apartment-count-lines">
        {standard.filter((line) => line.item.area === area).map((line) => {
          const count = counts[line.catalog_item_id];
          const missing = Math.max(0, line.expected_quantity - count.present);
          const hasIssue = missing > 0 || count.damaged > 0 || count.replacement > 0;
          return <div className={`apartment-count-line${hasIssue ? " has-issue" : ""}`} key={line.id}>
            <input name="catalog_item_id" type="hidden" value={line.catalog_item_id} />
            <input name={`missing_${line.catalog_item_id}`} type="hidden" value={missing} />
            <div className="apartment-count-name"><strong>{line.item.name}</strong><small>Expected {line.expected_quantity} {INVENTORY_UNIT_LABELS[line.item.unit].toLowerCase()}</small></div>
            <label><span>Present</span><input max={line.expected_quantity} min={0} name={`present_${line.catalog_item_id}`} onChange={(event) => change(line.catalog_item_id, "present", event.target.value)} type="number" value={count.present} /></label>
            <span className={`apartment-count-missing${missing > 0 ? " is-missing" : ""}`}><small>Missing</small><strong>{missing}</strong></span>
            <label><span>Damaged</span><input max={count.present} min={0} name={`damaged_${line.catalog_item_id}`} onChange={(event) => change(line.catalog_item_id, "damaged", event.target.value)} type="number" value={count.damaged} /></label>
            <label><span>Replace</span><input max={count.present} min={0} name={`replacement_${line.catalog_item_id}`} onChange={(event) => change(line.catalog_item_id, "replacement", event.target.value)} type="number" value={count.replacement} /></label>
            <label className="apartment-count-note"><span>Note</span><input maxLength={500} name={`notes_${line.catalog_item_id}`} onChange={(event) => change(line.catalog_item_id, "notes", event.target.value)} placeholder={hasIssue ? "What happened?" : "Optional"} value={count.notes} /></label>
          </div>;
        })}
      </div>
    </section>)}
    <div className="field-group"><label htmlFor="inventory-check-notes">Overall notes</label><textarea id="inventory-check-notes" maxLength={2000} name="check_notes" placeholder="Optional handover note for the supervisor" rows={3} /></div>
    {state.message && <div className={state.success ? "notice notice-success" : "notice notice-error"} role={state.success ? "status" : "alert"}>{state.message}</div>}
    <div className="inventory-standard-save"><span>This creates a dated record and does not overwrite earlier checks.</span><SubmitButton pendingLabel="Recording check…">Complete inventory check</SubmitButton></div>
  </form>;
}
