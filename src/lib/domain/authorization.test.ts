import { describe, expect, it } from "vitest";

import {
  canManageOperations,
  canManageProfiles,
  canViewStaff,
} from "@/lib/domain/authorization";

describe("role authorization", () => {
  it.each(["owner_admin", "manager"] as const)(
    "allows %s to manage Phase 1 operations",
    (role) => {
      expect(canManageOperations(role)).toBe(true);
      expect(canViewStaff(role)).toBe(true);
    },
  );

  it.each(["housekeeping", "maintenance"] as const)(
    "keeps %s read-only for apartments and out of staff administration",
    (role) => {
      expect(canManageOperations(role)).toBe(false);
      expect(canViewStaff(role)).toBe(false);
    },
  );

  it("reserves profile administration for owner/admin", () => {
    expect(canManageProfiles("owner_admin")).toBe(true);
    expect(canManageProfiles("manager")).toBe(false);
  });
});
