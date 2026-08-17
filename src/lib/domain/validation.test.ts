import { describe, expect, it } from "vitest";

import {
  apartmentSchema,
  employeeSchema,
  loginSchema,
} from "@/lib/domain/validation";

describe("apartment validation", () => {
  it("accepts every Phase 1 apartment status", () => {
    for (const status of [
      "vacant",
      "occupied",
      "cleaning_required",
      "cleaning",
      "inspection",
      "ready",
      "maintenance",
    ] as const) {
      expect(
        apartmentSchema.safeParse({
          name: "A-101",
          apartment_type: "Studio",
          floor: "1",
          status,
          notes: "",
        }).success,
      ).toBe(true);
    }
  });

  it("rejects missing identity fields and unknown statuses", () => {
    expect(
      apartmentSchema.safeParse({
        name: "",
        apartment_type: "",
        floor: "",
        status: "blocked",
        notes: "",
      }).success,
    ).toBe(false);
  });
});

describe("employee validation", () => {
  it("normalizes optional blank fields to null", () => {
    const result = employeeSchema.parse({
      first_name: " Ada ",
      last_name: " Lovelace ",
      email: "",
      phone: "",
      department: "operations",
      job_title: "Coordinator",
      start_date: "",
      notes: "",
    });

    expect(result).toMatchObject({
      first_name: "Ada",
      last_name: "Lovelace",
      email: null,
      phone: null,
      start_date: null,
      notes: null,
    });
  });

  it("rejects invalid email addresses and departments", () => {
    expect(
      employeeSchema.safeParse({
        first_name: "Ada",
        last_name: "Lovelace",
        email: "not-an-email",
        phone: "",
        department: "sales",
        job_title: "Coordinator",
        start_date: "",
        notes: "",
      }).success,
    ).toBe(false);
  });
});

describe("login validation", () => {
  it("requires an email address and a non-empty password", () => {
    expect(loginSchema.safeParse({ email: "staff@example.test", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
  });
});
