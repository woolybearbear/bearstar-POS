import { describe, expect, it } from "vitest";
import { canAccessPath, hasPermission, isPosOwnerUser } from "./permissions";

describe("POS role permissions", () => {
  it("grants full POS owner identity to the designated authenticated email", () => {
    expect(isPosOwnerUser({ role: "user", email: "bearstarlab@gmail.com" })).toBe(true);
    expect(isPosOwnerUser({ role: "user", email: "  BEARSTARLAB@GMAIL.COM " })).toBe(true);
    expect(isPosOwnerUser({ role: "user", email: "another@example.com" })).toBe(false);
    expect(isPosOwnerUser({ role: "admin", email: "another@example.com" })).toBe(true);
    expect(isPosOwnerUser(null)).toBe(false);
  });

  it("lets cashiers check out but denies sensitive store operations", () => {
    expect(hasPermission("cashier", "sales.checkout")).toBe(true);
    expect(hasPermission("cashier", "inventory.write")).toBe(false);
    expect(hasPermission("cashier", "reports.read")).toBe(false);
    expect(hasPermission("cashier", "expenses.read")).toBe(false);
    expect(hasPermission("cashier", "expenses.write")).toBe(false);
    expect(hasPermission("cashier", "sales.return")).toBe(false);
    expect(hasPermission("cashier", "sales.deleteTest")).toBe(false);
  });

  it("lets managers handle daily operations without managing accounts or store settings", () => {
    expect(hasPermission("manager", "catalog.write")).toBe(true);
    expect(hasPermission("manager", "sales.return")).toBe(true);
    expect(hasPermission("manager", "reports.read")).toBe(true);
    expect(hasPermission("manager", "expenses.read")).toBe(true);
    expect(hasPermission("manager", "expenses.write")).toBe(true);
    expect(hasPermission("manager", "staff.write")).toBe(false);
    expect(hasPermission("manager", "settings.write")).toBe(false);
  });

  it("limits navigation paths and retains owner access", () => {
    expect(canAccessPath("cashier", "/pos")).toBe(true);
    expect(canAccessPath("cashier", "/reports")).toBe(false);
    expect(canAccessPath("cashier", "/expenses")).toBe(false);
    expect(canAccessPath("manager", "/inventory")).toBe(true);
    expect(canAccessPath("manager", "/expenses")).toBe(true);
    expect(canAccessPath("manager", "/settings")).toBe(false);
    expect(canAccessPath("owner", "/settings")).toBe(true);
  });
});
