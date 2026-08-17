import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { updateApartmentAction } from "@/app/(protected)/apartments/actions";
import { ApartmentForm } from "@/components/apartment-form";
import { requireManager } from "@/lib/auth/dal";
import { getApartment } from "@/lib/data/apartments";

export const metadata: Metadata = { title: "Edit apartment" };

export default async function EditApartmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireManager();
  const { id } = await params;
  const apartment = await getApartment(id);
  if (!apartment) notFound();
  const action = updateApartmentAction.bind(null, apartment.id);

  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">Apartment record</p><h1>Edit {apartment.name}</h1><p>Changes are authorized on the server and recorded in the audit history.</p></div></header>
      <ApartmentForm action={action} apartment={apartment} />
    </div>
  );
}
