import type { Metadata } from "next";
import Link from "next/link";

import { ActivePill, StatusPill } from "@/components/status-pill";
import { EmptyState } from "@/components/empty-state";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { listApartments } from "@/lib/data/apartments";

export const metadata: Metadata = { title: "Apartments" };
export const dynamic = "force-dynamic";

export default async function ApartmentsPage() {
  const [user, apartments] = await Promise.all([requireActiveUser(), listApartments()]);
  const canManage = canManageOperations(user.role);

  return (
    <div className="page-shell">
      <header className="page-header">
        <div><p className="eyebrow">Property records</p><h1>Apartments</h1><p>{canManage ? "Manage apartment details and operational availability." : "View the current apartment directory and operational status."}</p></div>
        {canManage && <Link className="button button-primary" href="/apartments/new">+ Add apartment</Link>}
      </header>

      {apartments.length === 0 ? (
        <EmptyState eyebrow="Apartments" title="No apartment records yet" description="Add the first apartment to begin the operational directory." action={canManage ? <Link className="button button-primary" href="/apartments/new">Add apartment</Link> : undefined} />
      ) : (
        <section className="table-panel" aria-label="Apartment directory">
          <div className="table-summary"><strong>{apartments.length} apartments</strong><span>{apartments.filter((item) => item.is_active).length} active</span></div>
          <div className="data-table apartment-table">
            <div className="table-row table-head"><span>Apartment</span><span>Type</span><span>Floor</span><span>Status</span><span>Record</span><span /></div>
            {apartments.map((apartment) => (
              <Link className="table-row" href={`/apartments/${apartment.id}`} key={apartment.id}>
                <span className="primary-cell" data-label="Apartment"><strong>{apartment.name}</strong><small>Updated {new Date(apartment.updated_at).toLocaleDateString("en-GB")}</small></span>
                <span data-label="Type">{apartment.apartment_type}</span>
                <span data-label="Floor">{apartment.floor}</span>
                <span data-label="Status"><StatusPill status={apartment.status} /></span>
                <span data-label="Record"><ActivePill isActive={apartment.is_active} /></span>
                <span className="row-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
