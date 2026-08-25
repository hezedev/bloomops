import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { InventoryAssetTransitionForm } from "@/components/inventory-asset-transition-form";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { INVENTORY_ASSET_CONDITION_LABELS, INVENTORY_ASSET_EVENT_LABELS, INVENTORY_ASSET_STATUS_LABELS, INVENTORY_ASSET_TYPE_LABELS, INVENTORY_CATEGORY_LABELS } from "@/lib/domain/constants";
import { getInventoryAsset } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Asset record" };
export const dynamic = "force-dynamic";

export default async function InventoryAssetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string | string[] }> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const { asset, events, locations, employees } = await getInventoryAsset(id);
  if (!asset) notFound();
  const canManage = canManageOperations(user.role);
  const isKey = asset.asset_type === "key_access";
  const names = new Map(employees.map((employee) => [employee.id, `${employee.first_name} ${employee.last_name}`]));
  const locationNames = new Map(locations.map((location) => [location.id, location.name]));
  const saved = typeof query.saved === "string" ? query.saved : undefined;

  return <div className="page-shell detail-shell page-narrow inventory-asset-detail"><header className="page-header"><div><Link className="back-link" href={`/inventory?view=${isKey ? "keys" : "assets"}`}>← {isKey ? "Keys & access" : "Assets"}</Link><p className="eyebrow">{INVENTORY_ASSET_TYPE_LABELS[asset.asset_type]} · {asset.asset_tag}</p><h1>{asset.name}</h1><p>{INVENTORY_CATEGORY_LABELS[asset.category]}</p></div><span className={`inventory-status inventory-status-large asset-status-${asset.status}`}>{INVENTORY_ASSET_STATUS_LABELS[asset.status]}</span></header>
    {saved && <div className="notice notice-success" role="status">Asset {saved}.</div>}
    <section className="panel"><div className="panel-header"><div><p className="eyebrow">Current record</p><h2>Identity and custody</h2></div><span>{INVENTORY_ASSET_CONDITION_LABELS[asset.condition]} condition</span></div><dl className="fact-grid">
      <div><dt>Asset ID</dt><dd>{asset.asset_tag}</dd></div><div><dt>Serial number</dt><dd>{asset.serial_number || "Not recorded"}</dd></div><div><dt>Status</dt><dd>{INVENTORY_ASSET_STATUS_LABELS[asset.status]}</dd></div><div><dt>Condition</dt><dd>{INVENTORY_ASSET_CONDITION_LABELS[asset.condition]}</dd></div><div><dt>Location</dt><dd>{asset.location_name || "Unassigned"}</dd></div><div><dt>Holder</dt><dd>{asset.employee_name || "No employee"}</dd></div>{isKey && <><div><dt>Key / fob code</dt><dd>{asset.key_code || "Not recorded"}</dd></div><div className="fact-wide"><dt>Access scope</dt><dd>{asset.access_scope}</dd></div></>}<div><dt>Purchase date</dt><dd>{asset.purchase_date ? new Date(`${asset.purchase_date}T00:00:00`).toLocaleDateString("en-GB") : "Not recorded"}</dd></div><div><dt>Warranty</dt><dd>{asset.warranty_expires_on ? new Date(`${asset.warranty_expires_on}T00:00:00`).toLocaleDateString("en-GB") : "Not recorded"}</dd></div><div className="fact-block"><span className="fact-key">Notes</span><p>{asset.notes || "No notes."}</p></div>
    </dl></section>
    {canManage && <InventoryAssetTransitionForm asset={asset} employees={employees} locations={locations} />}
    <section className="panel inventory-history"><div className="panel-header"><div><p className="eyebrow">Immutable history</p><h2>{isKey ? "Custody history" : "Asset lifecycle"}</h2></div><span>{events.length} events</span></div>{events.length === 0 ? <p className="section-empty">No events recorded.</p> : <div className="inventory-movements">{events.map((event) => <article className="inventory-movement" key={event.id}><span className="movement-event-dot" aria-hidden="true" /><div><strong>{INVENTORY_ASSET_EVENT_LABELS[event.event_type]}</strong><p>{event.notes}</p><small>{event.to_employee_id ? names.get(event.to_employee_id) : event.to_location_id ? locationNames.get(event.to_location_id) : "No active assignment"} · {new Date(event.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Vienna" })}</small></div>{event.condition && <span className="movement-balance">{INVENTORY_ASSET_CONDITION_LABELS[event.condition]}</span>}</article>)}</div>}</section>
  </div>;
}
