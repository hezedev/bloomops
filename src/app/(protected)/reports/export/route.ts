import { getCurrentUser } from "@/lib/auth/dal";
import { getOperationsReport } from "@/lib/data/dashboard";
import { formatDuration } from "@/lib/domain/attendance";
import { canManageOperations } from "@/lib/domain/authorization";
import { resolveReportPeriod, toCsv } from "@/lib/domain/dashboard";
import { businessDate } from "@/lib/domain/attendance";
import {
  MAINTENANCE_CATEGORY_LABELS,
  MAINTENANCE_SEVERITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/domain/constants";
import type { TaskStatus } from "@/types/database";

const REPORTS = ["tasks", "housekeeping", "maintenance", "attendance"] as const;
type ReportName = (typeof REPORTS)[number];

/**
 * CSV export for management reports. Authorization is repeated here rather than
 * inherited from the page, because a route handler is directly addressable.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.isActive || !canManageOperations(user.role)) {
    return new Response("Not authorized", { status: 403 });
  }

  const url = new URL(request.url);
  const requested = url.searchParams.get("report") ?? "";
  if (!REPORTS.includes(requested as ReportName)) {
    return new Response("Unknown report", { status: 400 });
  }
  const name = requested as ReportName;

  const period = resolveReportPeriod(
    url.searchParams.get("preset") ?? undefined,
    url.searchParams.get("from") ?? undefined,
    url.searchParams.get("to") ?? undefined,
    businessDate(new Date().toISOString()),
  );
  if (period.error) {
    return new Response(period.error, { status: 400 });
  }

  const report = await getOperationsReport(period);
  let body: string;

  if (name === "tasks") {
    body = toCsv(
      ["Metric", "Value"],
      [
        ["Period start", report.period.start],
        ["Period end", report.period.end],
        ["Tasks created", report.tasks.created],
        ["Tasks completed", report.tasks.completed],
        ["Overdue open now", report.tasks.overdueOpen],
        ...(Object.entries(report.tasks.byStatus) as Array<[TaskStatus, number]>).map(
          ([status, value]) => [`Status: ${TASK_STATUS_LABELS[status]}`, value] as [string, number],
        ),
        ...report.tasks.byType.map(
          (row) => [`Type ${row.type} created/completed`, `${row.created}/${row.completed}`] as [string, string],
        ),
      ],
    );
  } else if (name === "housekeeping") {
    body = toCsv(
      ["Metric", "Value"],
      [
        ["Period start", report.period.start],
        ["Period end", report.period.end],
        ["Jobs created", report.housekeeping.created],
        ["Jobs completed", report.housekeeping.completed],
        ["Awaiting inspection now", report.housekeeping.awaitingInspection],
        ["In rework now", report.housekeeping.rejected],
        [
          "Average cleaning time",
          report.housekeeping.averageCleaningMinutes === null
            ? "No data"
            : formatDuration(report.housekeeping.averageCleaningMinutes),
        ],
        [
          "Average inspection time",
          report.housekeeping.averageInspectionMinutes === null
            ? "No data"
            : formatDuration(report.housekeeping.averageInspectionMinutes),
        ],
      ],
    );
  } else if (name === "maintenance") {
    body = toCsv(
      ["Metric", "Value"],
      [
        ["Period start", report.period.start],
        ["Period end", report.period.end],
        ["Issues reported", report.maintenance.reported],
        ["Issues closed", report.maintenance.closed],
        ["Blocking now", report.maintenance.blockingNow],
        [
          "Average resolution",
          report.maintenance.averageResolutionMinutes === null
            ? "No data"
            : formatDuration(report.maintenance.averageResolutionMinutes),
        ],
        ...report.maintenance.bySeverity.map(
          (row) => [`Severity: ${MAINTENANCE_SEVERITY_LABELS[row.severity]}`, row.count] as [string, number],
        ),
        ...report.maintenance.byCategory.map(
          (row) => [`Category: ${MAINTENANCE_CATEGORY_LABELS[row.category]}`, row.count] as [string, number],
        ),
      ],
    );
  } else {
    // Employee-level attendance is management-only, which the guard above enforces.
    body = toCsv(
      ["Employee", "Department", "Scheduled minutes", "Worked minutes", "Break minutes", "Overtime vs schedule minutes"],
      report.attendance.rows.map((row) => [
        row.name,
        row.department,
        row.scheduledMinutes,
        row.workedMinutes,
        row.breakMinutes,
        row.overtimeMinutes,
      ]),
    );
  }

  const filename = `bloom-ops-${name}-${report.period.start}-to-${report.period.end}.csv`;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
