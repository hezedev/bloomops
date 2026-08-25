import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ApartmentInventoryCheckForm } from "@/components/apartment-inventory-check-form";
import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { INVENTORY_AREA_LABELS } from "@/lib/domain/constants";
import { getApartmentInventoryWorkspace } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Apartment inventory check" };
export const dynamic = "force-dynamic";

export default async function ApartmentInventoryPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireActiveUser()]);
  const workspace = await getApartmentInventoryWorkspace(id);
  if (!workspace.apartment) notFound();
  const canCheck = ["owner_admin", "manager", "housekeeping"].includes(user.role);
  const exceptions = workspace.latestItems.filter((item) => item.missing_quantity > 0 || item.damaged_quantity > 0 || item.needs_replacement_quantity > 0);
  const expectedUnits = workspace.standard.reduce((sum, line) => sum + line.expected_quantity, 0);

  return <div className="page-shell apartment-inventory-shell">
    <header className="page-header detail-header"><div><p className="eyebrow">Turnover inventory</p><h1>{workspace.apartment.name}</h1><p>{workspace.apartment.apartment_type} · Floor {workspace.apartment.floor}</p></div><div className="header-actions"><Link className="button button-quiet" href={`/apartments/${id}`}>Apartment record</Link>{user.role === "owner_admin" || user.role === "manager" ? <Link className="button button-secondary" href={`/inventory/standards?apartment=${id}`}>Edit setup</Link> : null}</div></header>

    <section className="ops-strip" aria-label="Apartment inventory summary">
      <span className="ops-stat"><strong>{workspace.standard.length}</strong>Expected items</span><span className="ops-stat"><strong>{expectedUnits}</strong>Total units</span><span className="ops-stat"><strong>{exceptions.length}</strong>Latest exceptions</span><span className="ops-stat"><strong>{workspace.standardSource === "apartment" ? "Custom" : workspace.standardSource === "category" ? workspace.apartment.apartment_type : "None"}</strong>Setup source</span>
    </section>

    {workspace.latestCheck && <section className={`panel apartment-inventory-latest${exceptions.length > 0 ? " has-issues" : ""}`}><div><p className="eyebrow">Latest check</p><h2>{exceptions.length === 0 ? "Everything accounted for" : `${exceptions.length} items need attention`}</h2><p>{new Date(workspace.latestCheck.checked_at).toLocaleString("en-GB")} · {workspace.latestCheck.checker_name}</p></div>{exceptions.length > 0 && <div className="apartment-inventory-exceptions">{exceptions.map((item) => <span key={item.id}><strong>{item.item_name}</strong><small>{[item.missing_quantity && `${item.missing_quantity} missing`, item.damaged_quantity && `${item.damaged_quantity} damaged`, item.needs_replacement_quantity && `${item.needs_replacement_quantity} replace`].filter(Boolean).join(" · ")}</small></span>)}</div>}</section>}

    {workspace.standard.length === 0 ? <EmptyState eyebrow="Setup required" title="No apartment inventory standard yet" description="A manager must define the expected contents before housekeeping can complete a turnover check." action={(user.role === "owner_admin" || user.role === "manager") ? <Link className="button button-primary" href={`/inventory/standards?apartment=${id}`}>Define apartment setup</Link> : undefined} /> : canCheck ? <section className="panel apartment-inventory-check"><div className="panel-header"><div><p className="eyebrow">New physical check</p><h2>What is in the apartment now?</h2></div><span>{[...new Set(workspace.standard.map((line) => INVENTORY_AREA_LABELS[line.item.area]))].length} areas</span></div><ApartmentInventoryCheckForm apartmentId={id} standard={workspace.standard} /></section> : <section className="panel inventory-standard-editor"><div className="panel-header"><div><p className="eyebrow">Expected setup</p><h2>Apartment contents</h2></div></div><div className="inventory-standard-readonly">{workspace.standard.map((line) => <div key={line.id}><span>{line.item.name}</span><strong>{line.expected_quantity}</strong></div>)}</div></section>}
  </div>;
}
