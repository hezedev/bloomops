import type { Metadata } from "next";
import Link from "next/link";

import { InventoryLocationForm } from "@/components/inventory-location-form";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add inventory location" };

export default async function NewInventoryLocationPage() {
  await requireManager();
  const supabase = await createClient();
  const [{ data: apartments, error: apartmentError }, { data: employees, error: employeeError }] = await Promise.all([
    supabase.from("apartments").select("id, name").eq("is_active", true).order("name"),
    supabase.from("employees").select("id, first_name, last_name").eq("is_active", true).order("last_name"),
  ]);
  if (apartmentError || employeeError) throw new Error("Location options could not be loaded.");
  return <div className="page-shell narrow-shell"><header className="page-header"><div><Link className="back-link" href="/inventory?view=locations">← Locations</Link><h1>Add inventory location</h1><p>Create a warehouse, operational store, apartment, employee, laundry, repair, or retirement location.</p></div></header><InventoryLocationForm apartments={apartments} employees={employees} /></div>;
}
