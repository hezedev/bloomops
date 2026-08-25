import Link from "next/link";

import { StatusPill } from "@/components/status-pill";
import { businessTime } from "@/lib/domain/attendance";
import { TASK_STATUS_LABELS } from "@/lib/domain/constants";
import type { ApartmentBoardEntry } from "@/lib/data/apartments";

/** "4" reads as "Floor 4"; a named level such as "Ground" stands on its own. */
export function floorLabel(floor: string): string {
  return /^\d+$/.test(floor.trim()) ? `Floor ${floor}` : floor;
}

/**
 * Compact operational tile. Secondary context is rendered only when it exists, so a
 * quiet apartment stays quiet and an apartment needing action stands out.
 */
export function ApartmentCard({ apartment }: { apartment: ApartmentBoardEntry }) {
  const { cleaning, maintenance } = apartment;
  const blocking = maintenance?.impact === "out_of_service";
  const critical = maintenance?.severity === "critical";

  return (
    <Link
      className={`apartment-card room-status-${apartment.status}${cleaning ? " has-cleaning" : ""}${maintenance ? " has-maintenance" : ""}${apartment.is_active ? "" : " is-inactive"}`}
      href={`/apartments/${apartment.id}`}
    >
      <span className="apartment-card-head">
        <span className="apartment-identity">
          <strong>{apartment.name}</strong>
          {!apartment.is_active && <span className="apartment-flag">Inactive</span>}
        </span>
        <StatusPill status={apartment.status} />
      </span>
      <span className="apartment-card-meta">
        {apartment.apartment_type}
        {apartment.floor ? ` · ${floorLabel(apartment.floor)}` : ""}
      </span>

      {(cleaning || maintenance) && (
        <span className="apartment-card-context">
          {cleaning && (
            <span className="apartment-context-row">
              <span className="context-key">Cleaning</span>
              <span className="context-value">
                {TASK_STATUS_LABELS[cleaning.status]}
                {cleaning.assigneeName ? ` · ${cleaning.assigneeName}` : ""}
                {cleaning.dueAt ? ` · ${cleaning.overdue ? "Overdue" : "Due"} ${businessTime(cleaning.dueAt)}` : ""}
              </span>
            </span>
          )}
          {maintenance && (
            <span className="apartment-context-row">
              <span className="context-key">Maintenance</span>
              <span className={`context-value${critical || blocking ? " is-alert" : ""}`}>
                {blocking ? "Out of service" : critical ? "Critical issue" : maintenance.title}
              </span>
            </span>
          )}
        </span>
      )}
    </Link>
  );
}
