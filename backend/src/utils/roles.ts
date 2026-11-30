export const ROLES = {
  CUSTOMER: "CUSTOMER",
  OWNER: "OWNER",
  DRIVER: "DRIVER",
  ADMIN: "ADMIN",
  OPERATOR: "OPERATOR",
  SUPPORT: "SUPPORT"
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];
