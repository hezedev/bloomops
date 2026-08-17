import type { Metadata } from "next";

import { createApartmentAction } from "@/app/(protected)/apartments/actions";
import { ApartmentForm } from "@/components/apartment-form";
import { requireManager } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Add apartment" };

export default async function NewApartmentPage() {
  await requireManager();
  return (
    <div className="page-shell page-narrow">
      <header className="page-header"><div><p className="eyebrow">New record</p><h1>Add an apartment</h1><p>Create the core operational record. Reservations are intentionally out of scope.</p></div></header>
      <ApartmentForm action={createApartmentAction} />
    </div>
  );
}
