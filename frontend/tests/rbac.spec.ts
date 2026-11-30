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

const expectedSections: Record<string, AdminSection[]> = {
  ADMIN: sections,
  OPERATOR: [
    "overview",
    "rentals",
    "fleet",
    "owners",
    "drivers",
    "kyc",
    "documents",
    "vehicles",
    "surcharges",
    "safety"
  ],
  SUPPORT: ["rentals", "kyc", "safety", "support", "users", "audit"]
};

for (const [role, expected] of Object.entries(expectedSections)) {
  test(`${role} sees only sections backed by its API permissions`, () => {
    expect(canAccessOperationsPortal([role])).toBe(true);
    expect(sections.filter((section) => canAccessAdminSection([role], section))).toEqual(expected);
  });
}

test("customer, owner, and driver roles do not unlock the operations portal", () => {
  expect(canAccessOperationsPortal(["CUSTOMER"])).toBe(false);
  expect(canAccessOperationsPortal(["OWNER"])).toBe(false);
  expect(canAccessOperationsPortal(["DRIVER"])).toBe(false);
});

test("privileged controls match backend mutation permissions", () => {
  expect(canPerformAdminAction(["ADMIN"], "manageRentals")).toBe(true);
  expect(canPerformAdminAction(["OPERATOR"], "manageRentals")).toBe(true);
  expect(canPerformAdminAction(["SUPPORT"], "manageRentals")).toBe(false);

  for (const action of ["manageDrivers", "manageUsers", "manageSurchargeRules"] as const) {
    expect(canPerformAdminAction(["ADMIN"], action)).toBe(true);
    expect(canPerformAdminAction(["OPERATOR", "SUPPORT"], action)).toBe(false);
  }
});
