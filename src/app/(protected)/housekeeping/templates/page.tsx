import type { Metadata } from "next";
import Link from "next/link";

import { setHousekeepingTemplateActiveAction } from "@/app/(protected)/housekeeping/actions";
import { HousekeepingTemplateForm } from "@/components/housekeeping-template-form";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { requireManager } from "@/lib/auth/dal";
import { CLEANING_TYPE_LABELS } from "@/lib/domain/constants";
import { listHousekeepingOptions } from "@/lib/data/housekeeping";

export const metadata: Metadata = { title: "Housekeeping templates" };

export default async function HousekeepingTemplatesPage() {
  await requireManager();
  const { templates } = await listHousekeepingOptions(true);
  return <div className="page-shell"><header className="page-header"><div><p className="eyebrow">Housekeeping standards</p><h1>Checklist templates</h1><p>Create reusable ordered checklists. Jobs keep their own snapshot when standards change.</p></div><Link className="button button-quiet" href="/housekeeping">Back to queue</Link></header><div className="template-management-grid"><HousekeepingTemplateForm /><section className="panel task-section"><div className="panel-header"><div><p className="eyebrow">Cleaning standards</p><h2>Available templates</h2></div><span>{templates.length}</span></div><div className="template-list">{templates.map((template) => <article key={template.id}><div><strong>{template.name}{!template.is_active && <span className="inactive-label">Inactive</span>}</strong><small>{CLEANING_TYPE_LABELS[template.cleaning_type]} · {template.items.filter((item) => item.is_required).length} required · {template.items.filter((item) => !item.is_required).length} optional</small><p>{template.description}</p></div><form action={setHousekeepingTemplateActiveAction.bind(null, template.id, !template.is_active)}><ConfirmSubmitButton className="text-button" confirmMessage={`${template.is_active ? "Deactivate" : "Reactivate"} this template? Existing jobs keep their snapshot.`}>{template.is_active ? "Deactivate" : "Reactivate"}</ConfirmSubmitButton></form></article>)}</div></section></div></div>;
}
