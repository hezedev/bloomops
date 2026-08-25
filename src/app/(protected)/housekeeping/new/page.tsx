import type { Metadata } from "next";
import Link from "next/link";

import { HousekeepingForm } from "@/components/housekeeping-form";
import { requireManager } from "@/lib/auth/dal";
import { listHousekeepingOptions } from "@/lib/data/housekeeping";

export const metadata: Metadata = { title: "Create cleaning job" };

export default async function NewHousekeepingPage({ searchParams }: { searchParams: Promise<{ apartment?: string | string[] }> }) {
  const query = await searchParams;
  await requireManager();
  const options = await listHousekeepingOptions();
  return <div className="page-shell narrow-page"><header className="page-header"><div><p className="eyebrow">Housekeeping</p><h1>Create cleaning job</h1><p>Choose an eligible apartment, cleaning type, snapshot checklist, and cleaner.</p></div><Link className="button button-quiet" href="/housekeeping">Back to queue</Link></header><HousekeepingForm {...options} initialApartmentId={typeof query.apartment === "string" ? query.apartment : undefined} /></div>;
}
