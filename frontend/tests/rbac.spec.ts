import { expect, test } from "@playwright/test";
import {
  canAccessAdminSection,
  canAccessOperationsPortal,
  canPerformAdminAction,
  type AdminSection
} from "../src/services/rbac";

const sections: AdminSection[] = [
  "overview",
  "rentals",
  "fleet",
  "vehicle-types",
  "owners",
  "drivers",
  "kyc",
  "documents",
  "vehicles",
  "tax-rules",
  "surcharges",
  "expenses",
  "fuel-supplies",
  "promotions",
  "payments",
  "withdrawals",
  "refunds",
  "reconciliation",
  "reports",
  "safety",
  "support",
  "users",
  "access",
  "audit"
];

test("ADMIN sees all operations sections backed by its API permissions", () => {
  expect(canAccessOperationsPortal(["ADMIN"])).toBe(true);
  expect(sections.filter((section) => canAccessAdminSection(["ADMIN"], section))).toEqual(sections);
});

test("customer, owner, and driver roles do not unlock the operations portal", () => {
  expect(canAccessOperationsPortal(["CUSTOMER"])).toBe(false);
  expect(canAccessOperationsPortal(["OWNER"])).toBe(false);
  expect(canAccessOperationsPortal(["DRIVER"])).toBe(false);
});

test("privileged controls match backend mutation permissions", () => {
  for (const action of ["manageRentals", "manageDrivers", "manageUsers", "manageSurchargeRules"] as const) {
    expect(canPerformAdminAction(["ADMIN"], action)).toBe(true);
    expect(canPerformAdminAction(["CUSTOMER"], action)).toBe(false);
    expect(canPerformAdminAction(["OWNER"], action)).toBe(false);
    expect(canPerformAdminAction(["DRIVER"], action)).toBe(false);
  }
});
