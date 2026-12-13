export function isStaffRole(role?: string | null): boolean {
  if (!role) return false;
  const r = role.toLowerCase();
  return r === "staff";
}

export const STAFF_DEFAULT_ROUTE = "/";

export function getPostLoginPath(role?: string | null): string {
  return isStaffRole(role) ? STAFF_DEFAULT_ROUTE : "/";
}
