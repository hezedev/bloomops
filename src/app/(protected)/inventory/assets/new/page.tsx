import type { Metadata } from "next";
import Link from "next/link";

import { InventoryAssetForm } from "@/components/inventory-asset-form";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { InventoryAssetType } from "@/types/database";

export const metadata: Metadata = { title: "Register asset" };

export default async function NewInventoryAssetPage({ searchParams }: { searchParams: Promise<{ type?: string | string[] }> }) {
  await requireManager();
  const supabase = await createClient();
  const [{ data: locations, error: locationError }, { data: employees, error: employeeError }, query] = await Promise.all([
    supabase.from("inventory_locations").select("*").eq("is_active", true).order("name"),
    supabase.from("employees").select("id, first_name, last_name").eq("is_active", true).order("last_name"),
    searchParams,
  ]);
  if (locationError || employeeError) throw new Error("Asset form options could not be loaded.");
  const initialType: InventoryAssetType = query.type === "key_access" ? "key_access" : "equipment";
  return <div className="page-shell narrow-shell"><header className="page-header"><div><Link className="back-link" href={initialType === "key_access" ? "/inventory?view=keys" : "/inventory?view=assets"}>← Inventory</Link><h1>{initialType === "key_access" ? "Register key or fob" : "Register asset"}</h1><p>Track one physical item with its own ID, condition, location, custody, and lifecycle history.</p></div></header><InventoryAssetForm employees={employees} initialType={initialType} locations={locations} /></div>;
}
