import type { ApartmentStatus, TaskStatus } from "@/types/database";

export const ACTIVE_HOUSEKEEPING_STATUSES: readonly TaskStatus[] = [
  "todo", "in_progress", "review", "rejected",
];

export function apartmentStatusForHousekeepingTransition(
  nextStatus: TaskStatus,
  previousApartmentStatus: ApartmentStatus,
  previousTaskStatus: TaskStatus,
): ApartmentStatus | null {
  if (nextStatus === "in_progress") return "cleaning";
  if (nextStatus === "review") return "inspection";
  if (nextStatus === "completed") return "ready";
  if (nextStatus === "rejected") return "cleaning_required";
  if (nextStatus === "cancelled") {
    return previousTaskStatus === "todo" ? previousApartmentStatus : "cleaning_required";
  }
  return null;
}

export function housekeepingProgress(status: TaskStatus): number {
  if (status === "todo" || status === "rejected") return 25;
  if (status === "in_progress") return 50;
  if (status === "review") return 75;
  return 100;
}
