import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { INVENTORY_ASSET_CONDITION_LABELS, INVENTORY_ASSET_STATUS_LABELS, INVENTORY_CATEGORY_LABELS, INVENTORY_ITEM_KIND_LABELS, INVENTORY_LOCATION_TYPE_LABELS, INVENTORY_UNIT_LABELS } from "@/lib/domain/constants";
import { listInventoryAssets, listInventoryItems, listInventoryLocations } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Inventory" };
export const dynamic = "force-dynamic";

type Query = { q?: string | string[]; status?: string | string[]; view?: string | string[] };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [user, items, locations, assets, query] = await Promise.all([requireActiveUser(), listInventoryItems(), listInventoryLocations(), listInventoryAssets(), searchParams]);
  const canManage = canManageOperations(user.role);
  const search = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";
  const status = typeof query.status === "string" ? query.status : "active";
  const requestedView = typeof query.view === "string" ? query.view : "stock";
  const view = ["stock", "assets", "keys", "locations"].includes(requestedView) ? requestedView : "stock";
  const visibleItems = items.filter((item) => {
    if (status === "active" && !item.is_active) return false;
    if (status === "low" && (!item.is_active || item.current_quantity > item.reorder_level)) return false;
    return !search || [item.name, item.sku].some((value) => value.toLowerCase().includes(search));
  });
  const visibleAssets = assets.filter((asset) => asset.asset_type !== "key_access" && (!search || [asset.name, asset.asset_tag, asset.serial_number ?? ""].some((value) => value.toLowerCase().includes(search))));
  const visibleKeys = assets.filter((asset) => asset.asset_type === "key_access" && (!search || [asset.name, asset.asset_tag, asset.key_code ?? "", asset.access_scope ?? ""].some((value) => value.toLowerCase().includes(search))));
  const active = items.filter((item) => item.is_active);
  const low = active.filter((item) => item.current_quantity <= item.reorder_level);

  return <div className="page-shell module-shell inventory-shell">
    <header className="page-header"><div><h1>Inventory</h1><p>Stock, reusable supplies, assets, locations, and controlled access</p></div><div className="header-actions">{canManage && <Link className="button button-secondary" href="/inventory/locations/new">+ Location</Link>}{canManage && <Link className="button button-secondary" href="/inventory/assets/new">+ Asset</Link>}{canManage && <Link className="button button-primary" href="/inventory/new">+ Stock item</Link>}</div></header>

    <section className="ops-strip" aria-label="Inventory summary" tabIndex={0}>
      <span className="ops-stat"><strong>{active.length}</strong>Stock items</span><span className="ops-stat"><strong>{low.length}</strong>Low stock</span><span className="ops-stat"><strong>{assets.filter((asset) => asset.asset_type !== "key_access" && asset.is_active).length}</strong>Assets</span><span className="ops-stat"><strong>{assets.filter((asset) => asset.asset_type === "key_access" && asset.is_active).length}</strong>Controlled keys</span><span className="ops-stat"><strong>{locations.filter((location) => location.is_active).length}</strong>Locations</span>
    </section>

    <nav className="inventory-view-tabs" aria-label="Inventory views">
      {[["stock", "Stock"], ["assets", "Assets"], ["keys", "Keys & access"], ["locations", "Locations"]].map(([value, label]) => <Link aria-current={view === value ? "page" : undefined} className={view === value ? "is-active" : ""} href={`/inventory?view=${value}`} key={value}>{label}</Link>)}
      <Link href="/inventory/standards">Apartment standards</Link>
    </nav>

    {view !== "locations" && <form className="inventory-filters" method="get" role="search"><input name="view" type="hidden" value={view} /><div className="field-group"><label htmlFor="inventory-search">Search {view}</label><input defaultValue={search} id="inventory-search" name="q" placeholder="Name, ID, SKU, or location" /></div>{view === "stock" && <div className="field-group"><label htmlFor="inventory-status">Status</label><select defaultValue={status} id="inventory-status" name="status"><option value="active">Active</option><option value="low">Low stock</option>{canManage && <option value="all">All items</option>}</select></div>}<button className="button button-secondary" type="submit">Apply</button></form>}

    {view === "stock" && (visibleItems.length === 0 ? <EmptyState eyebrow="Stock" title="No stock items match this view" description="Create consumable or reusable pooled stock, or change the filters." /> : <section className="queue-panel inventory-queue" aria-label="Stock items"><div className="queue-caption"><strong>{visibleItems.length} stock items</strong><span>{low.length} need attention</span></div><div className="queue-head inventory-queue-row"><span>Item</span><span>Category</span><span>Type</span><span>On hand</span><span>Status</span></div>{visibleItems.map((item) => { const isLow = item.current_quantity <= item.reorder_level; return <Link className={`queue-row inventory-queue-row${item.is_active ? "" : " is-inactive"}`} href={`/inventory/${item.id}`} key={item.id}><span className="queue-primary"><strong>{item.name}</strong><small>{item.sku}</small></span><span className="queue-meta"><span className="queue-cell" data-label="Category">{INVENTORY_CATEGORY_LABELS[item.category]}</span><span className="queue-cell" data-label="Type">{INVENTORY_ITEM_KIND_LABELS[item.item_kind]}</span><span className="queue-cell inventory-balance" data-label="On hand"><strong>{item.current_quantity}</strong> {INVENTORY_UNIT_LABELS[item.unit].toLowerCase()}</span><span className="queue-cell" data-label="Status"><span className={`inventory-status ${!item.is_active ? "is-inactive" : isLow ? "is-low" : "is-ok"}`}>{!item.is_active ? "Inactive" : item.current_quantity === 0 ? "Out" : isLow ? "Low" : "In stock"}</span></span></span></Link>; })}</section>)}

    {view === "assets" && (visibleAssets.length === 0 ? <EmptyState eyebrow="Assets" title="No tracked assets yet" description="Register vacuums, appliances, furniture, and safety equipment individually." action={canManage ? <Link className="button button-primary" href="/inventory/assets/new">Register asset</Link> : undefined} /> : <section className="queue-panel"><div className="queue-caption"><strong>{visibleAssets.length} tracked assets</strong><span>Individual condition and assignment</span></div><div className="queue-head inventory-asset-row"><span>Asset</span><span>Type</span><span>Location / holder</span><span>Condition</span><span>Status</span></div>{visibleAssets.map((asset) => <Link className="queue-row inventory-asset-row" href={`/inventory/assets/${asset.id}`} key={asset.id}><span className="queue-primary"><strong>{asset.name}</strong><small>{asset.asset_tag}</small></span><span className="queue-meta"><span className="queue-cell" data-label="Type">{INVENTORY_CATEGORY_LABELS[asset.category]}</span><span className="queue-cell" data-label="Location">{asset.employee_name ?? asset.location_name ?? "Unassigned"}</span><span className="queue-cell" data-label="Condition">{INVENTORY_ASSET_CONDITION_LABELS[asset.condition]}</span><span className="queue-cell" data-label="Status"><span className={`inventory-status asset-status-${asset.status}`}>{INVENTORY_ASSET_STATUS_LABELS[asset.status]}</span></span></span></Link>)}</section>)}

    {view === "keys" && (!canManage ? <EmptyState eyebrow="Controlled access" title="Management access required" description="Key and access-item custody is visible only to active management." /> : visibleKeys.length === 0 ? <EmptyState eyebrow="Keys & access" title="No controlled access items" description="Register apartment keys, building keys, mailbox keys, cards, and fobs with unique IDs." action={<Link className="button button-primary" href="/inventory/assets/new?type=key_access">Register key or fob</Link>} /> : <section className="queue-panel"><div className="queue-caption"><strong>{visibleKeys.length} controlled items</strong><span>Custody must always be explicit</span></div><div className="queue-head inventory-asset-row"><span>Key / access item</span><span>Access scope</span><span>Holder / location</span><span>Condition</span><span>Status</span></div>{visibleKeys.map((asset) => <Link className="queue-row inventory-asset-row" href={`/inventory/assets/${asset.id}`} key={asset.id}><span className="queue-primary"><strong>{asset.name}</strong><small>{asset.asset_tag}{asset.key_code ? ` · ${asset.key_code}` : ""}</small></span><span className="queue-meta"><span className="queue-cell" data-label="Access scope">{asset.access_scope}</span><span className="queue-cell" data-label="Holder">{asset.employee_name ?? asset.location_name ?? "Unassigned"}</span><span className="queue-cell" data-label="Condition">{INVENTORY_ASSET_CONDITION_LABELS[asset.condition]}</span><span className="queue-cell" data-label="Status"><span className={`inventory-status asset-status-${asset.status}`}>{INVENTORY_ASSET_STATUS_LABELS[asset.status]}</span></span></span></Link>)}</section>)}

    {view === "locations" && <section className="inventory-location-grid">{locations.map((location) => <article className={`panel inventory-location-card${location.is_active ? "" : " is-inactive"}`} key={location.id}><div><p className="eyebrow">{INVENTORY_LOCATION_TYPE_LABELS[location.location_type]}</p><h2>{location.name}</h2></div><p>{location.notes || "Operational stock and asset location."}</p><span className={`inventory-status ${location.is_active ? "is-ok" : "is-inactive"}`}>{location.is_active ? "Active" : "Inactive"}</span></article>)}</section>}
  </div>;
}
