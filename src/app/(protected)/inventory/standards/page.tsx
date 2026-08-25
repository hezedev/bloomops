import type { Metadata } from "next";
import Link from "next/link";

import { ApartmentStandardForm } from "@/components/apartment-standard-form";
import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { APARTMENT_CATEGORIES } from "@/lib/domain/constants";
import { listApartments } from "@/lib/data/apartments";
import { listApartmentInventoryStandards, listInventoryCatalogItems } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Apartment inventory standards" };
export const dynamic = "force-dynamic";

export default async function InventoryStandardsPage({ searchParams }: { searchParams: Promise<{ category?: string | string[]; apartment?: string | string[] }> }) {
  const [user, catalog, allStandards, apartments, query] = await Promise.all([
    requireActiveUser(), listInventoryCatalogItems(), listApartmentInventoryStandards(), listApartments(), searchParams,
  ]);
  const canManage = canManageOperations(user.role);
  const requestedApartmentId = typeof query.apartment === "string" ? query.apartment : null;
  const selectedApartment = apartments.find((apartment) => apartment.id === requestedApartmentId) ?? null;
  const requestedCategory = typeof query.category === "string" && APARTMENT_CATEGORIES.includes(query.category as never) ? query.category : APARTMENT_CATEGORIES[0];
  const category = selectedApartment ? null : requestedCategory;
  const ownStandards = selectedApartment ? allStandards.filter((line) => line.apartment_id === selectedApartment.id) : [];
  const inheritedStandards = selectedApartment && ownStandards.length === 0 ? allStandards.filter((line) => line.apartment_category === selectedApartment.apartment_type) : [];
  const standards = selectedApartment ? (ownStandards.length > 0 ? ownStandards : inheritedStandards) : allStandards.filter((line) => line.apartment_category === category);
  const title = selectedApartment ? selectedApartment.name : `${category} apartments`;

  return <div className="page-shell inventory-standards-shell">
    <header className="page-header"><div><p className="eyebrow">Expected apartment contents</p><h1>Apartment standards</h1><p>Define what belongs in each Bloom apartment, then verify it during turnover.</p></div><Link className="button button-quiet" href="/inventory">Back to inventory</Link></header>

    <section className="inventory-standard-intro">
      <div><strong>1</strong><span><b>Choose a setup</b><small>Start with a Bloom apartment category</small></span></div>
      <div><strong>2</strong><span><b>Set expected quantities</b><small>Only include items that belong there</small></span></div>
      <div><strong>3</strong><span><b>Check during turnover</b><small>Record present, missing, or damaged</small></span></div>
    </section>

    <nav className="inventory-standard-scope" aria-label="Apartment inventory setup">
      <div><span>Apartment types</span>{APARTMENT_CATEGORIES.map((value) => <Link aria-current={category === value ? "page" : undefined} className={category === value ? "is-active" : ""} href={`/inventory/standards?category=${encodeURIComponent(value)}`} key={value}>{value}<small>{allStandards.filter((line) => line.apartment_category === value).length} items</small></Link>)}</div>
      <div><span>Apartment overrides</span>{apartments.filter((apartment) => apartment.is_active).map((apartment) => <Link aria-current={selectedApartment?.id === apartment.id ? "page" : undefined} className={selectedApartment?.id === apartment.id ? "is-active" : ""} href={`/inventory/standards?apartment=${apartment.id}`} key={apartment.id}>{apartment.name}<small>{allStandards.some((line) => line.apartment_id === apartment.id) ? "Custom" : apartment.apartment_type}</small></Link>)}</div>
    </nav>

    <section className="panel inventory-standard-editor">
      <div className="panel-header"><div><p className="eyebrow">{selectedApartment ? "Apartment setup" : "Category template"}</p><h2>{title}</h2></div><span className="inventory-standard-count">{standards.length} expected items</span></div>
      {selectedApartment && ownStandards.length === 0 && inheritedStandards.length > 0 && <div className="notice notice-info">This apartment currently follows the {selectedApartment.apartment_type} standard. Saving here creates a complete apartment-specific override.</div>}
      {!canManage ? (standards.length === 0 ? <EmptyState eyebrow="No standard" title="This setup has not been defined" description="A manager can add expected apartment contents here." /> : <div className="inventory-standard-readonly">{standards.map((line) => { const item = catalog.find((entry) => entry.id === line.catalog_item_id); return item ? <div key={line.id}><span>{item.name}</span><strong>{line.expected_quantity}</strong></div> : null; })}</div>) : <ApartmentStandardForm apartmentId={selectedApartment?.id ?? null} catalog={catalog} category={category} standards={standards} />}
    </section>
  </div>;
}
