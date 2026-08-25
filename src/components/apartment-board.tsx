"use client";

import { useMemo, useState } from "react";

import { ApartmentCard, floorLabel } from "@/components/apartment-card";
import { APARTMENT_STATUS_LABELS } from "@/lib/domain/constants";
import type { ApartmentBoardEntry } from "@/lib/data/apartments";
import type { ApartmentStatus } from "@/types/database";

type Filter = "all" | ApartmentStatus;

/** Filters shown as a compact segmented control, in operational reading order. */
const FILTERS: Filter[] = [
  "all",
  "ready",
  "occupied",
  "vacant",
  "cleaning_required",
  "cleaning",
  "inspection",
  "maintenance",
];

function floorRank(floor: string): [number, string] {
  const numeric = Number.parseInt(floor, 10);
  return [Number.isNaN(numeric) ? Number.MAX_SAFE_INTEGER : numeric, floor];
}

export function ApartmentBoard({ apartments }: { apartments: ApartmentBoardEntry[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const totals = new Map<Filter, number>([["all", apartments.length]]);
    for (const apartment of apartments) {
      totals.set(apartment.status, (totals.get(apartment.status) ?? 0) + 1);
    }
    return totals;
  }, [apartments]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return apartments.filter((apartment) => {
      if (filter !== "all" && apartment.status !== filter) return false;
      if (!needle) return true;
      return (
        apartment.name.toLowerCase().includes(needle) ||
        apartment.apartment_type.toLowerCase().includes(needle) ||
        apartment.floor.toLowerCase().includes(needle)
      );
    });
  }, [apartments, filter, query]);

  const floors = useMemo(() => {
    const grouped = new Map<string, ApartmentBoardEntry[]>();
    for (const apartment of visible) {
      grouped.set(apartment.floor, [...(grouped.get(apartment.floor) ?? []), apartment]);
    }
    return [...grouped.entries()].sort((left, right) => {
      const [leftRank, leftText] = floorRank(left[0]);
      const [rightRank, rightText] = floorRank(right[0]);
      return leftRank - rightRank || leftText.localeCompare(rightText);
    });
  }, [visible]);

  return (
    <>
      <div className="board-controls">
        <div className="board-search">
          <label className="visually-hidden" htmlFor="apartment-search">
            Search apartments
          </label>
          <input
            autoComplete="off"
            id="apartment-search"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search apartment, type, or floor"
            type="search"
            value={query}
          />
        </div>
        <div className="segmented" role="group" aria-label="Filter by operational status">
          {FILTERS.map((value) => {
            const total = counts.get(value) ?? 0;
            const active = filter === value;
            return (
              <button
                aria-pressed={active}
                className={`segment segment-${value}${active ? " is-active" : ""}`}
                disabled={value !== "all" && total === 0}
                key={value}
                onClick={() => setFilter(value)}
                type="button"
              >
                {value === "all" ? "All" : APARTMENT_STATUS_LABELS[value]}
                <span className="segment-count">{total}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="board-empty">
          <h2>No apartments match</h2>
          <p>Adjust the search text or choose a different operational status.</p>
          <button
            className="button button-secondary"
            onClick={() => {
              setFilter("all");
              setQuery("");
            }}
            type="button"
          >
            Clear filters
          </button>
        </div>
      ) : (
        floors.map(([floor, entries]) => (
          <section aria-label={floorLabel(floor)} className="floor-group" key={floor}>
            <div className="floor-heading">
              <h2>{floorLabel(floor)}</h2>
              <span>{entries.length}</span>
            </div>
            <div className="apartment-grid">
              {entries.map((apartment) => (
                <ApartmentCard apartment={apartment} key={apartment.id} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}
