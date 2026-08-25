import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setInventoryItemActiveAction } from "@/app/(protected)/inventory/actions";
import { InventoryAdjustmentForm } from "@/components/inventory-adjustment-form";
import { InventoryItemForm } from "@/components/inventory-item-form";
import { InventoryTransferForm } from "@/components/inventory-transfer-form";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { INVENTORY_CATEGORY_LABELS, INVENTORY_MOVEMENT_LABELS, INVENTORY_UNIT_LABELS } from "@/lib/domain/constants";
import { getInventoryItem } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Inventory item" };
export const dynamic = "force-dynamic";

type Query = { saved?: string | string[] };

export default async function InventoryItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const { item, movements, balances, locations } = await getInventoryItem(id);
  if (!item) notFound();
  const canManage = canManageOperations(user.role);
  const low = item.current_quantity <= item.reorder_level;
  const saved = typeof query.saved === "string" ? query.saved : undefined;

  return <div className="page-shell inventory-detail-shell">
    <header className="page-header"><div><Link className="back-link" href="/inventory">← Inventory</Link><h1>{item.name}</h1><p>{item.sku} · {INVENTORY_CATEGORY_LABELS[item.category]}</p></div><span className={`inventory-status inventory-status-large ${!item.is_active ? "is-inactive" : low ? "is-low" : "is-ok"}`}>{!item.is_active ? "Inactive" : item.current_quantity === 0 ? "Out of stock" : low ? "Low stock" : "In stock"}</span></header>
    {saved && <div className="notice notice-success" role="status">Inventory item {saved}.</div>}
    <section className="inventory-hero panel" aria-label="Current stock"><div><span>Total on hand</span><strong>{item.current_quantity}</strong><small>{INVENTORY_UNIT_LABELS[item.unit]}</small></div><div><span>Low-stock level</span><strong>{item.reorder_level}</strong><small>{INVENTORY_UNIT_LABELS[item.unit]}</small></div><div><span>Locations</span><strong>{balances.filter((balance) => balance.quantity > 0).length}</strong><small>with stock</small></div></section>

    <section className="panel"><div className="panel-header"><div><p className="eyebrow">Distribution</p><h2>Stock by location</h2></div><span>{item.current_quantity} total</span></div><div className="inventory-location-balances">{balances.length === 0 ? <p className="section-empty">No opening stock has been received yet.</p> : balances.map((balance) => <div key={balance.location_id}><span>{balance.location_name}</span><strong>{balance.quantity} {INVENTORY_UNIT_LABELS[item.unit].toLowerCase()}</strong></div>)}</div></section>

    {canManage && item.is_active && <div className="inventory-workflow-grid"><InventoryAdjustmentForm defaultLocationId={item.default_location_id} itemId={item.id} locations={locations} /><InventoryTransferForm itemId={item.id} locations={locations} /></div>}

    <section className="panel inventory-history"><div className="panel-header"><div><p className="eyebrow">Audit trail</p><h2>Movement history</h2></div><span>Last 100 movements</span></div>
      {movements.length === 0 ? <p className="inventory-history-empty">No stock movements recorded yet.</p> : <div className="inventory-movements">{movements.map((movement) => <article className="inventory-movement" key={movement.id}><span className={`movement-quantity ${movement.quantity_change > 0 ? "is-positive" : "is-negative"}`}>{movement.quantity_change > 0 ? "+" : ""}{movement.quantity_change}</span><div><strong>{INVENTORY_MOVEMENT_LABELS[movement.movement_type]}</strong><p>{movement.reason}</p><small>{locations.find((location) => location.id === movement.location_id)?.name ?? "Legacy location"} · {movement.actor_name} · {new Date(movement.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Vienna" })}</small></div><span className="movement-balance">Location balance {movement.balance_after}</span></article>)}</div>}
    </section>

    {canManage && <details className="panel inventory-settings"><summary>Item settings</summary><div className="inventory-settings-body"><InventoryItemForm item={item} locations={locations} /><form action={setInventoryItemActiveAction.bind(null, item.id, !item.is_active)}><ConfirmSubmitButton className={item.is_active ? "button button-danger" : "button button-secondary"} confirmMessage={item.is_active ? "Deactivate this item? Its history will remain available." : "Reactivate this inventory item?"} pendingLabel="Updating…">{item.is_active ? "Deactivate item" : "Reactivate item"}</ConfirmSubmitButton></form></div></details>}
  </div>;
}
