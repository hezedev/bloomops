import type { Metadata } from "next";
import Link from "next/link";

import { setHousekeepingTemplateActiveAction } from "@/app/(protected)/housekeeping/actions";
import { HousekeepingTemplateForm } from "@/components/housekeeping-template-form";
import { ConfirmSubmitButton } from "@/components/submit-button";
import { SectionHead } from "@/components/workflow-ui";
import { requireManager } from "@/lib/auth/dal";
import { CLEANING_TYPE_LABELS } from "@/lib/domain/constants";
import { listHousekeepingOptions } from "@/lib/data/housekeeping";

export const metadata: Metadata = { title: "Housekeeping templates" };

export default async function HousekeepingTemplatesPage() {
  await requireManager();
  const { templates } = await listHousekeepingOptions(true);

  return (
    <div className="page-shell module-shell">
      <header className="page-header">
        <div>
          <h1>Checklist templates</h1>
          <p>Reusable cleaning standards. Each job keeps its own snapshot when a standard changes.</p>
        </div>
        <Link className="button button-quiet" href="/housekeeping">
          Back to queue
        </Link>
      </header>

      <div className="template-layout">
        <section className="queue-panel" aria-label="Checklist templates">
          <div className="queue-caption">
            <strong>
              {templates.length} {templates.length === 1 ? "template" : "templates"}
            </strong>
            <span>{templates.filter((template) => template.is_active).length} active</span>
          </div>
          <div className="queue-head template-row">
            <span>Template</span>
            <span>Cleaning type</span>
            <span>Checklist items</span>
            <span>State</span>
            <span />
          </div>
          {templates.map((template) => (
            <div className="queue-row template-row" key={template.id}>
              <span className="queue-primary">
                <strong>{template.name}</strong>
                <small>{template.description}</small>
              </span>
              <span className="queue-cell">{CLEANING_TYPE_LABELS[template.cleaning_type]}</span>
              <span className="queue-cell">
                {template.items.filter((item) => item.is_required).length} required ·{" "}
                {template.items.filter((item) => !item.is_required).length} optional
              </span>
              <span className="queue-cell">
                <span className={`active-pill ${template.is_active ? "is-active" : "is-inactive"}`}>
                  {template.is_active ? "Active" : "Inactive"}
                </span>
              </span>
              <span className="queue-cell">
                <form action={setHousekeepingTemplateActiveAction.bind(null, template.id, !template.is_active)}>
                  <ConfirmSubmitButton
                    className="text-button"
                    confirmMessage={`${template.is_active ? "Deactivate" : "Reactivate"} this template? Existing jobs keep their snapshot.`}
                  >
                    {template.is_active ? "Deactivate" : "Reactivate"}
                  </ConfirmSubmitButton>
                </form>
              </span>
            </div>
          ))}
        </section>

        <section className="panel">
          <SectionHead eyebrow="New standard" title="Create template" />
          <HousekeepingTemplateForm />
        </section>
      </div>
    </div>
  );
}
