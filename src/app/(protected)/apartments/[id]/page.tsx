import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { setApartmentActiveAction } from "@/app/(protected)/apartments/actions";
import { SavedBanner } from "@/components/saved-banner";
import { ActivePill, StatusPill } from "@/components/status-pill";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { getApartment } from "@/lib/data/apartments";

export const metadata: Metadata = { title: "Apartment details" };

export default async function ApartmentDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string | string[] }> }) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireActiveUser()]);
  const apartment = await getApartment(id);
  if (!apartment) notFound();
  const canManage = canManageOperations(user.role);
  const saved = typeof query.saved === "string" ? query.saved : undefined;
  const toggleAction = setApartmentActiveAction.bind(null, apartment.id, !apartment.is_active);

  return (
    <div className="page-shell page-narrow">
      <SavedBanner value={saved} />
      <header className="page-header detail-header">
        <div><p className="eyebrow">Apartment record</p><h1>{apartment.name}</h1><div className="header-pills"><StatusPill status={apartment.status} /><ActivePill isActive={apartment.is_active} /></div></div>
        {canManage && <div className="header-actions"><Link className="button button-secondary" href={`/apartments/${apartment.id}/edit`}>Edit record</Link></div>}
      </header>

      <section className="detail-grid panel">
        <div><span>Apartment type</span><strong>{apartment.apartment_type}</strong></div>
        <div><span>Floor</span><strong>{apartment.floor}</strong></div>
        <div><span>Created</span><strong>{new Date(apartment.created_at).toLocaleDateString("en-GB")}</strong></div>
        <div><span>Last updated</span><strong>{new Date(apartment.updated_at).toLocaleString("en-GB")}</strong></div>
        <div className="detail-wide"><span>Operational notes</span><p>{apartment.notes || "No notes have been added."}</p></div>
      </section>

      {canManage && (
        <section className="panel safeguard-panel">
          <div><p className="eyebrow">Record availability</p><h2>{apartment.is_active ? "Deactivate this apartment" : "Reactivate this apartment"}</h2><p>{apartment.is_active ? "The record remains in history but is clearly removed from active operations." : "The apartment will return to active operational lists."}</p></div>
          <form action={toggleAction}>
            <ConfirmSubmitButton confirmMessage={`Are you sure you want to ${apartment.is_active ? "deactivate" : "reactivate"} ${apartment.name}?`} className={apartment.is_active ? "button button-danger" : "button button-secondary"}>
              {apartment.is_active ? "Deactivate" : "Reactivate"}
            </ConfirmSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
