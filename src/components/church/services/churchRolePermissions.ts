
import { supabase } from "../../../lib/supabaseClient";

export type ChurchManagedRole =
  | "branch_pastor"
  | "ministry_leader"
  | "church_secretary"
  | "financial_officer"
  | "member";

export type ChurchPermissionScope =
  | "organization"
  | "assigned_branch"
  | "assigned_ministry"
  | "assigned_scope";

export interface ChurchRolePermission {
  id: string;
  organization_id: string;
  church_role: ChurchManagedRole;
  permission_key: string;
  is_allowed: boolean;
  access_scope: ChurchPermissionScope;
  created_at?: string;
  updated_at?: string;
}

export interface ChurchRolePermissionInput {
  church_role: ChurchManagedRole;
  permission_key: string;
  is_allowed: boolean;
  access_scope: ChurchPermissionScope;
}

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchRolePermissions(
  organizationId: string
): Promise<ChurchRolePermission[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const { data, error } = await getClient()
    .from("church_role_permissions")
    .select("*")
    .eq("organization_id", organizationId)
    .order("church_role")
    .order("permission_key");

  if (error) throw error;

  return (data ?? []) as ChurchRolePermission[];
}

export async function saveChurchRolePermissions(
  organizationId: string,
  permissions: ChurchRolePermissionInput[]
): Promise<ChurchRolePermission[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError) throw authError;

  if (!user) {
    throw new Error("You must be signed in to save role permissions.");
  }

  const seen = new Set<string>();

  for (const permission of permissions) {
    const key = `${permission.church_role}:${permission.permission_key}`;

    if (seen.has(key)) {
      throw new Error(`Duplicate permission: ${permission.permission_key}`);
    }

    seen.add(key);

    if (
      !permission.permission_key.trim() ||
      permission.permission_key.length > 100
    ) {
      throw new Error("Permission keys must contain 1–100 characters.");
    }
  }

  const rows = permissions.map((permission) => ({
    organization_id: organizationId,
    church_role: permission.church_role,
    permission_key: permission.permission_key.trim(),
    is_allowed: permission.is_allowed,
    access_scope: permission.access_scope,
    created_by: user.id,
    updated_by: user.id,
  }));

  if (rows.length > 0) {
    const { error } = await client
      .from("church_role_permissions")
      .upsert(rows, {
        onConflict: "organization_id,church_role,permission_key",
      });

    if (error) throw error;
  }

  return getChurchRolePermissions(organizationId);
}
