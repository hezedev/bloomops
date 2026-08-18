import Link from "next/link";
import { notFound, redirect } from "next/navigation";

const AREAS: Record<string, { title: string; phase: string; description: string }> = {
  tasks: { title: "Tasks", phase: "Phase 2", description: "Assignment, checklists, review, and task history will live here." },
  housekeeping: { title: "Housekeeping", phase: "Phase 3", description: "Cleaning queues, inspection, and apartment readiness are planned here." },
  maintenance: { title: "Maintenance", phase: "Phase 4", description: "Issue reporting, repair work, and verification are planned here." },
  attendance: { title: "Attendance", phase: "Phase 5", description: "Clock events, timesheets, and approval are planned here." },
  settings: { title: "Settings", phase: "Future foundation work", description: "Workspace configuration will be introduced only when its scope is defined." },
};

export default async function PlannedAreaPage({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  if (area === "tasks") redirect("/tasks");
  if (area === "housekeeping") redirect("/housekeeping");
  if (area === "maintenance") redirect("/maintenance");
  if (area === "attendance") redirect("/attendance");
  const item = AREAS[area];
  if (!item) notFound();

  return (
    <div className="page-shell">
      <div className="state-card inline-state planned-card">
        <span className="state-code">{item.phase}</span>
        <h1>{item.title} is planned, not simulated</h1>
        <p>{item.description}</p>
        <p>This placeholder keeps the product structure visible without starting later-phase functionality early.</p>
        <Link className="button button-primary" href="/overview">Back to overview</Link>
      </div>
    </div>
  );
}
