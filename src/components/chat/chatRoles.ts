export type TargetType = "all" | "role" | "user";

const TOP_ROLES = new Set(["owner", "admin", "pastor", "manager", "super_admin"]);

export function canSpecifyRecipient(role: string): boolean {
  return TOP_ROLES.has(role.trim().toLowerCase());
}

export function getRecipientRoles(
  members: Array<{ role: string }>,
  extraRoles: string[] = []
): string[] {
  const roles = new Set<string>();
  for (const m of members) {
    if (m.role) roles.add(m.role);
  }
  for (const r of extraRoles) {
    if (r) roles.add(r);
  }
  return Array.from(roles).sort((a, b) => a.localeCompare(b));
}