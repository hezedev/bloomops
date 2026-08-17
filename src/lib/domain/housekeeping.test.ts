import { describe, expect, it } from "vitest";

import { apartmentStatusForHousekeepingTransition, housekeepingProgress } from "./housekeeping";

describe("housekeeping workflow", () => {
  it("synchronizes active workflow states", () => {
    expect(apartmentStatusForHousekeepingTransition("in_progress", "occupied", "todo")).toBe("cleaning");
    expect(apartmentStatusForHousekeepingTransition("review", "occupied", "in_progress")).toBe("inspection");
    expect(apartmentStatusForHousekeepingTransition("completed", "occupied", "review")).toBe("ready");
    expect(apartmentStatusForHousekeepingTransition("rejected", "occupied", "review")).toBe("cleaning_required");
  });

  it("restores a not-started cancellation and keeps started work dirty", () => {
    expect(apartmentStatusForHousekeepingTransition("cancelled", "vacant", "todo")).toBe("vacant");
    expect(apartmentStatusForHousekeepingTransition("cancelled", "occupied", "in_progress")).toBe("cleaning_required");
  });

  it("reports deterministic progress", () => {
    expect(housekeepingProgress("todo")).toBe(25);
    expect(housekeepingProgress("in_progress")).toBe(50);
    expect(housekeepingProgress("review")).toBe(75);
    expect(housekeepingProgress("completed")).toBe(100);
  });
});
