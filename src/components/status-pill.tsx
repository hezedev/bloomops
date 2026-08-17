import { APARTMENT_STATUS_LABELS } from "@/lib/domain/constants";
import type { ApartmentStatus } from "@/types/database";

export function StatusPill({ status }: { status: ApartmentStatus }) {
  return (
    <span className={`status-pill status-${status}`}>
      <span aria-hidden="true" />
      {APARTMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function ActivePill({ isActive }: { isActive: boolean }) {
  return (
    <span className={`active-pill ${isActive ? "is-active" : "is-inactive"}`}>
      {isActive ? "Active" : "Inactive"}
    </span>
  );
}
