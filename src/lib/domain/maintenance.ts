import type { MaintenanceImpact, MaintenanceSeverity, TaskPriority, TaskStatus } from "@/types/database";

export function prioritySupportsSeverity(severity: MaintenanceSeverity, priority: TaskPriority) {
  return severity !== "critical" || priority === "high" || priority === "urgent";
}

export function maintenanceNeedsRepairPhoto(severity: MaintenanceSeverity, impact: MaintenanceImpact) {
  return severity === "critical" || impact === "out_of_service";
}

export function isOpenMaintenanceStatus(status: TaskStatus) {
  return status !== "completed" && status !== "cancelled";
}
