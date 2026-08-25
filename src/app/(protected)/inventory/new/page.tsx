import type { Metadata } from "next";
import Link from "next/link";

import { InventoryItemForm } from "@/components/inventory-item-form";
import { requireManager } from "@/lib/auth/dal";
import { listInventoryLocations } from "@/lib/data/inventory";

export const metadata: Metadata = { title: "Add inventory item" };

export default async function NewInventoryItemPage() {
  await requireManager();
  const locations = await listInventoryLocations();
  return <div className="page-shell narrow-shell"><header className="page-header"><div><Link className="back-link" href="/inventory">← Inventory</Link><h1>Add stock item</h1><p>Create consumable or reusable pooled stock. Add its opening quantity from the item page.</p></div></header><InventoryItemForm locations={locations} /></div>;
}
