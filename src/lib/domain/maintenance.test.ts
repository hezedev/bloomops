import { describe, expect, it } from "vitest";
import { isOpenMaintenanceStatus, maintenanceNeedsRepairPhoto, prioritySupportsSeverity } from "@/lib/domain/maintenance";

describe("maintenance domain rules", () => {
  it("keeps critical severity distinct but prevents ordinary priority", () => {
    expect(prioritySupportsSeverity("critical", "normal")).toBe(false);
    expect(prioritySupportsSeverity("critical", "urgent")).toBe(true);
    expect(prioritySupportsSeverity("major", "normal")).toBe(true);
  });
  it("requires repaired evidence for critical or out-of-service work", () => {
    expect(maintenanceNeedsRepairPhoto("critical", "none")).toBe(true);
    expect(maintenanceNeedsRepairPhoto("minor", "out_of_service")).toBe(true);
    expect(maintenanceNeedsRepairPhoto("minor", "degraded")).toBe(false);
  });
  it("treats completed and cancelled issues as closed", () => {
    expect(isOpenMaintenanceStatus("review")).toBe(true);
    expect(isOpenMaintenanceStatus("completed")).toBe(false);
    expect(isOpenMaintenanceStatus("cancelled")).toBe(false);
  });
});
