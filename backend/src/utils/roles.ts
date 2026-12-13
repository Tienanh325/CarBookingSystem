export const ROLES = {
  CUSTOMER: "CUSTOMER",
  OWNER: "OWNER",
  DRIVER: "DRIVER",
  ADMIN: "ADMIN"
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];
