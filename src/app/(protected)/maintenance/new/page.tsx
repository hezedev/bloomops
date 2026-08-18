import type { Metadata } from "next";
import Link from "next/link";
import { MaintenanceForm } from "@/components/maintenance-form";
import { requireActiveUser } from "@/lib/auth/dal";
import { canManageOperations } from "@/lib/domain/authorization";
import { listMaintenanceOptions } from "@/lib/data/maintenance";

export const metadata: Metadata = { title: "Report maintenance issue" };

export default async function NewMaintenancePage({ searchParams }: { searchParams: Promise<{ apartment?: string | string[]; source_housekeeping_job_id?: string | string[] }> }) {
  const [user, options, query] = await Promise.all([requireActiveUser(), listMaintenanceOptions(), searchParams]);
  const apartmentId = typeof query.apartment === "string" ? query.apartment : undefined;
  const sourceId = typeof query.source_housekeeping_job_id === "string" ? query.source_housekeeping_job_id : undefined;
  return <div className="page-shell page-narrow"><header className="page-header"><div><p className="eyebrow">Maintenance intake</p><h1>Report an issue</h1><p>Record the observed problem and location. Severity describes the fault; task priority controls scheduling.</p></div><Link className="button button-quiet" href="/maintenance">Back to queue</Link></header><MaintenanceForm {...options} canManage={canManageOperations(user.role)} apartmentId={apartmentId} sourceHousekeepingJobId={sourceId} /></div>;
}
