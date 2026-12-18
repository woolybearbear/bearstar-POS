import type { Staff, User } from "../../drizzle/schema";

export type StaffRole = Staff["role"];

const POS_OWNER_EMAIL = "bearstarlab@gmail.com";

export function isPosOwnerUser(user: Pick<User, "email" | "role"> | null | undefined) {
  return user?.role === "admin" || user?.email?.trim().toLowerCase() === POS_OWNER_EMAIL;
}

export type PosPermission =
  | "dashboard.read"
  | "settings.read"
  | "settings.write"
  | "staff.read"
  | "staff.write"
  | "categories.read"
  | "catalog.read"
  | "catalog.write"
  | "inventory.read"
  | "inventory.write"
  | "customers.lookup"
  | "customers.read"
  | "customers.create"
  | "customers.write"
  | "customers.points"
  | "suppliers.read"
  | "suppliers.write"
  | "purchases.read"
  | "purchases.write"
  | "preorders.read"
  | "preorders.write"
  | "shifts.current"
  | "shifts.list"
  | "shifts.open"
  | "shifts.close"
  | "sales.checkout"
  | "sales.list"
  | "sales.read"
  | "sales.return"
  | "sales.void"
  | "sales.deleteTest"
  | "reports.read"
  | "expenses.read"
  | "expenses.write";

const ownerPermissions: ReadonlySet<PosPermission> = new Set([
  "dashboard.read",
  "settings.read",
  "settings.write",
  "staff.read",
  "staff.write",
  "categories.read",
  "catalog.read",
  "catalog.write",
  "inventory.read",
  "inventory.write",
  "customers.lookup",
  "customers.read",
  "customers.create",
  "customers.write",
  "customers.points",
  "suppliers.read",
  "suppliers.write",
  "purchases.read",
  "purchases.write",
  "preorders.read",
  "preorders.write",
  "shifts.current",
  "shifts.list",
  "shifts.open",
  "shifts.close",
  "sales.checkout",
  "sales.list",
  "sales.read",
  "sales.return",
  "sales.void",
  "sales.deleteTest",
  "reports.read",
  "expenses.read",
  "expenses.write",
]);

const managerPermissions: ReadonlySet<PosPermission> = new Set([
  "dashboard.read",
  "settings.read",
  "categories.read",
  "catalog.read",
  "catalog.write",
  "inventory.read",
  "inventory.write",
  "customers.lookup",
  "customers.read",
  "customers.create",
  "customers.write",
  "customers.points",
  "suppliers.read",
  "suppliers.write",
  "purchases.read",
  "purchases.write",
  "preorders.read",
  "preorders.write",
  "shifts.current",
  "shifts.list",
  "shifts.open",
  "shifts.close",
  "sales.checkout",
  "sales.list",
  "sales.read",
  "sales.return",
  "sales.void",
  "sales.deleteTest",
  "reports.read",
  "expenses.read",
  "expenses.write",
]);

const cashierPermissions: ReadonlySet<PosPermission> = new Set([
  "settings.read",
  "categories.read",
  "catalog.read",
  "customers.lookup",
  "customers.create",
  "shifts.current",
  "shifts.open",
  "shifts.close",
  "sales.checkout",
]);

const rolePermissions: Record<StaffRole, ReadonlySet<PosPermission>> = {
  owner: ownerPermissions,
  manager: managerPermissions,
  cashier: cashierPermissions,
};

export function hasPermission(role: StaffRole, permission: PosPermission) {
  return rolePermissions[role].has(permission);
}

export function canAccessPath(role: StaffRole, path: string) {
  if (role === "owner") return true;
  if (path === "/pos") return true;
  if (path === "/shifts") return true;
  if (role === "manager") return path !== "/settings";
  return false;
}

export const staffRoleLabels: Record<StaffRole, string> = {
  owner: "店長",
  manager: "值班主管",
  cashier: "收銀店員",
};
