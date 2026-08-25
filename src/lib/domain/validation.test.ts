import { describe, expect, it } from "vitest";

import {
  apartmentSchema,
  employeeSchema,
  loginSchema,
  personalTodoSchema,
  inventoryAdjustmentSchema,
  inventoryAssetSchema,
  inventoryItemSchema,
  inventoryTransferSchema,
} from "@/lib/domain/validation";

describe("apartment validation", () => {
  it("accepts only Bloom's published apartment categories", () => {
    for (const apartment_type of ["Studio", "Premium", "Superior"] as const) {
      expect(apartmentSchema.safeParse({ name: "A-101", apartment_type, floor: "1", status: "ready", notes: "" }).success).toBe(true);
    }
    expect(apartmentSchema.safeParse({ name: "A-101", apartment_type: "Penthouse", floor: "1", status: "ready", notes: "" }).success).toBe(false);
  });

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

describe("inventory validation", () => {
  it("normalizes a valid catalog item", () => {
    expect(inventoryItemSchema.parse({
      name: "  Bathroom cleaner  ", sku: "HK-001", category: "cleaning_supplies", item_kind: "consumable",
      unit: "bottle", default_location_id: "a1000000-0000-4000-8000-000000000002", reorder_level: "8", notes: "",
    })).toEqual({
      name: "Bathroom cleaner", sku: "HK-001", category: "cleaning_supplies", item_kind: "consumable",
      unit: "bottle", default_location_id: "a1000000-0000-4000-8000-000000000002", reorder_level: 8, notes: null,
    });
  });

  it("rejects unsafe SKUs, negative reorder levels, and zero adjustments", () => {
    const item = { name: "Cleaner", category: "cleaning_supplies", item_kind: "consumable", unit: "bottle", default_location_id: "a1000000-0000-4000-8000-000000000002", reorder_level: 0, notes: "" };
    expect(inventoryItemSchema.safeParse({ ...item, sku: "bad sku" }).success).toBe(false);
    expect(inventoryItemSchema.safeParse({ ...item, sku: "HK-1", reorder_level: -1 }).success).toBe(false);
    expect(inventoryAdjustmentSchema.safeParse({ movement_type: "received", quantity: 0, reason: "Delivery", location_id: "a1000000-0000-4000-8000-000000000002" }).success).toBe(false);
  });

  it("separates transfers and controlled assets from consumable adjustments", () => {
    expect(inventoryTransferSchema.safeParse({ from_location_id: "a1000000-0000-4000-8000-000000000001", to_location_id: "a1000000-0000-4000-8000-000000000002", quantity: 12, reason: "Weekly floor replenishment" }).success).toBe(true);
    expect(inventoryTransferSchema.safeParse({ from_location_id: "a1000000-0000-4000-8000-000000000001", to_location_id: "a1000000-0000-4000-8000-000000000001", quantity: 12, reason: "Same place" }).success).toBe(false);
    expect(inventoryAssetSchema.safeParse({ asset_tag: "KEY-A101-01", name: "Apartment A-101 spare key", asset_type: "key_access", category: "keys_access", serial_number: "", key_code: "A101-S1", access_scope: "Apartment A-101", condition: "good", current_location_id: "", assigned_employee_id: "", purchase_date: "", purchase_price: "", warranty_expires_on: "", notes: "" }).success).toBe(true);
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
      date_of_birth: "",
      nationality: "",
      sex: "",
      notes: "",
    });

    expect(result).toMatchObject({
      first_name: "Ada",
      last_name: "Lovelace",
      email: null,
      phone: null,
      start_date: null,
      date_of_birth: null,
      nationality: null,
      sex: null,
      notes: null,
    });
  });

  it("accepts protected identity details and rejects future birth dates", () => {
    const valid = {
      first_name: "Gertraud",
      last_name: "Huber",
      email: "",
      phone: "",
      department: "management",
      job_title: "Manager",
      start_date: "",
      date_of_birth: "1984-06-12",
      nationality: "Austrian",
      sex: "female",
      notes: "",
    };

    expect(employeeSchema.parse(valid)).toMatchObject({
      date_of_birth: "1984-06-12",
      nationality: "Austrian",
      sex: "female",
    });
    expect(employeeSchema.safeParse({ ...valid, date_of_birth: "2999-01-01" }).success).toBe(false);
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
  it("accepts an email or username and requires a non-empty password", () => {
    expect(loginSchema.safeParse({ identifier: "staff@example.test", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: "Gertraud", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: "", password: "" }).success).toBe(false);
  });
});

describe("personal todo validation", () => {
  it("accepts company and personal items and normalizes optional blanks", () => {
    for (const scope of ["company", "personal"] as const) {
      expect(personalTodoSchema.parse({ title: "  Follow up  ", notes: "", scope, due_on: "" })).toEqual({
        title: "Follow up",
        notes: null,
        scope,
        due_on: null,
      });
    }
  });

  it("rejects missing, oversized, unknown-scope, and malformed-date values", () => {
    expect(personalTodoSchema.safeParse({ title: "", notes: "", scope: "company", due_on: "" }).success).toBe(false);
    expect(personalTodoSchema.safeParse({ title: "x".repeat(201), notes: "", scope: "company", due_on: "" }).success).toBe(false);
    expect(personalTodoSchema.safeParse({ title: "Item", notes: "", scope: "shared", due_on: "" }).success).toBe(false);
    expect(personalTodoSchema.safeParse({ title: "Item", notes: "", scope: "personal", due_on: "24/08/2026" }).success).toBe(false);
  });
});
