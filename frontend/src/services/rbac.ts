export type AdminSection =
  | "overview"
  | "rentals"
  | "fleet"
  | "vehicle-types"
  | "owners"
  | "drivers"
  | "kyc"
  | "documents"
  | "vehicles"
  | "tax-rules"
  | "surcharges"
  | "expenses"
  | "promotions"
  | "payments"
  | "withdrawals"
  | "refunds"
  | "reconciliation"
  | "reports"
  | "safety"
  | "support"
  | "users"
  | "access"
  | "audit";

export type AdminAction = "manageRentals" | "manageDrivers" | "manageUsers" | "manageSurchargeRules";

export const OPERATIONS_ROLES = ["ADMIN", "OPERATOR", "SUPPORT"] as const;

const sectionRoles: Record<AdminSection, readonly string[]> = {
  overview: ["ADMIN", "OPERATOR"],
  rentals: ["ADMIN", "OPERATOR", "SUPPORT"],
  fleet: ["ADMIN", "OPERATOR"],
  "vehicle-types": ["ADMIN"],
  owners: ["ADMIN", "OPERATOR"],
  drivers: ["ADMIN", "OPERATOR"],
  kyc: ["ADMIN", "OPERATOR", "SUPPORT"],
  documents: ["ADMIN", "OPERATOR"],
  vehicles: ["ADMIN", "OPERATOR"],
  "tax-rules": ["ADMIN"],
  surcharges: ["ADMIN", "OPERATOR"],
  expenses: ["ADMIN"],
  promotions: ["ADMIN"],
  payments: ["ADMIN"],
  withdrawals: ["ADMIN"],
  refunds: ["ADMIN"],
  reconciliation: ["ADMIN"],
  reports: ["ADMIN"],
  safety: ["ADMIN", "OPERATOR", "SUPPORT"],
  support: ["ADMIN", "SUPPORT"],
  users: ["ADMIN", "SUPPORT"],
  access: ["ADMIN"],
  audit: ["ADMIN", "SUPPORT"]
};

const actionRoles: Record<AdminAction, readonly string[]> = {
  manageRentals: ["ADMIN", "OPERATOR"],
  manageDrivers: ["ADMIN"],
  manageUsers: ["ADMIN"],
  manageSurchargeRules: ["ADMIN"]
};

const sectionPermissions: Record<AdminSection, string> = {
  overview: "dashboard.view",
  rentals: "rentals.view",
  fleet: "vehicles.view",
  "vehicle-types": "pricing.manage",
  owners: "owners.view",
  drivers: "drivers.view",
  kyc: "kyc.view",
  documents: "documents.view",
  vehicles: "vehicles.view",
  "tax-rules": "taxes.manage",
  surcharges: "pricing.manage",
  expenses: "expenses.manage",
  promotions: "pricing.manage",
  payments: "finance.view",
  withdrawals: "finance.view",
  refunds: "finance.view",
  reconciliation: "finance.view",
  reports: "finance.view",
  safety: "safety.manage",
  support: "support.manage",
  users: "users.view",
  access: "access.manage",
  audit: "audit.view"
};

const actionPermissions: Record<AdminAction, string> = {
  manageRentals: "rentals.manage",
  manageDrivers: "drivers.review",
  manageUsers: "users.manage",
  manageSurchargeRules: "pricing.manage"
};

export function hasAnyRole(roles: readonly string[], permitted: readonly string[]) {
  return permitted.some((role) => roles.includes(role));
}

export function hasPermission(permissions: readonly string[] | undefined, permission: string) {
  return permissions?.includes(permission) ?? false;
}

export function canAccessOperationsPortal(roles: readonly string[], permissions?: readonly string[]) {
  if (permissions !== undefined) {
    return Object.values(sectionPermissions).some((key) => permissions.includes(key));
  }
  return hasAnyRole(roles, OPERATIONS_ROLES);
}

export function canAccessAdminSection(
  roles: readonly string[],
  section: AdminSection,
  permissions?: readonly string[]
) {
  if (permissions !== undefined) return permissions.includes(sectionPermissions[section]);
  return hasAnyRole(roles, sectionRoles[section]);
}

export function canPerformAdminAction(
  roles: readonly string[],
  action: AdminAction,
  permissions?: readonly string[]
) {
  if (permissions !== undefined) return permissions.includes(actionPermissions[action]);
  return hasAnyRole(roles, actionRoles[action]);
}

export function canAccessPath(
  user: { roles: readonly string[]; permissions?: readonly string[] } | null | undefined,
  path: string
) {
  if (path === "/customer") {
    if (!user) return true;
    return user.roles.includes("CUSTOMER") || user.roles.includes("ADMIN");
  }
  if (!user) return false;
  if (path === "/owner") return user.roles.includes("OWNER") || user.roles.includes("ADMIN");
  if (path === "/driver") return user.roles.includes("DRIVER") || user.roles.includes("ADMIN");
  if (path === "/admin") return canAccessOperationsPortal(user.roles, user.permissions);
  if (path === "/profile") return true;
  return false;
}

export function landingPathForUser(
  user: { roles: readonly string[]; permissions?: readonly string[] } | null | undefined
) {
  if (!user) return "/customer";
  if (canAccessOperationsPortal(user.roles, user.permissions)) return "/admin";
  if (user.roles.includes("OWNER")) return "/owner";
  if (user.roles.includes("DRIVER")) return "/driver";
  return "/customer";
}
