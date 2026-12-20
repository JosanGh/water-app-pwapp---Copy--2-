
import { supabase } from "../../../lib/supabaseClient";
import type { ChurchRole } from "../types";

export interface OrganizationUser {
  id: string;
  userId: string;
  name: string;
  organizationRole: string;
}

export interface ChurchRoleAssignment {
  id: string;
  organization_id: string;
  user_id: string;
  role: ChurchRole;
  scope_type: "organization" | "branch" | "ministry";
  scope_id: string | null;
  assigned_by: string | null;
  created_at: string;
}

export interface ChurchRoleBranch {
  id: string;
  name: string;
  status: string;
}

export interface ChurchRoleMinistry {
  id: string;
  name: string;
  description?: string | null;
  status: string;
}

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

/**
 * Load authenticated application users belonging to this organization.
 * These are organization_memberships records, not church_members records.
 */
export async function getOrganizationUsers(
  organizationId: string,
): Promise<OrganizationUser[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("organization_memberships")
    .select("user_id, full_name, role")
    .eq("organization_id", organizationId)
    .order("full_name", { ascending: true });

  if (error) throw error;

  return (data || []).map((member) => ({
    id: member.user_id,
    userId: member.user_id,
    name: member.full_name || "Unnamed user",
    organizationRole: member.role || "member",
  }));
}

/**
 * Load active Church branches for assignment scope selection.
 */
export async function getChurchRoleBranches(
  organizationId: string,
): Promise<ChurchRoleBranch[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc("get_church_branches", {
    p_organization_id: organizationId,
    p_include_inactive: false,
  });

  if (error) throw error;

  return (data || []) as ChurchRoleBranch[];
}

/**
 * Load active Church ministries for assignment scope selection.
 */
export async function getChurchRoleMinistries(
  organizationId: string,
): Promise<ChurchRoleMinistry[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc("get_church_ministries", {
    p_organization_id: organizationId,
    p_include_inactive: false,
  });

  if (error) throw error;

  return (data || []) as ChurchRoleMinistry[];
}

/**
 * Assign a Church role to an organization user.
 *
 * The userId must come from organization_memberships.user_id.
 */
export async function assignChurchRole(params: {
  organizationId: string;
  userId: string;
  role: ChurchRole;
  scopeType: "organization" | "branch" | "ministry";
  scopeId?: string | null;
}): Promise<string | null> {
  const {
    organizationId,
    userId,
    role,
    scopeType,
    scopeId = null,
  } = params;

  if (!organizationId || !userId) {
    throw new Error("Organization and user are required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc("assign_church_role", {
    p_organization_id: organizationId,
    p_user_id: userId,
    p_role: role,
    p_scope_type: scopeType,
    p_scope_id: scopeId,
  });

  if (error) throw error;

  return data ? String(data) : null;
}

/**
 * Remove an existing Church role assignment.
 */
export async function removeChurchRole(
  assignmentId: string,
): Promise<void> {
  if (!assignmentId) {
    throw new Error("Role assignment ID is required.");
  }

  const client = getClient();

  const { error } = await client.rpc("remove_church_role", {
    p_assignment_id: assignmentId,
  });

  if (error) throw error;
}


export async function getChurchRoleAssignments(
  organizationId: string,
): Promise<ChurchRoleAssignment[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc(
    "get_church_role_assignments",
    {
      p_organization_id: organizationId,
    },
  );

  if (error) throw error;

  return (data || []) as ChurchRoleAssignment[];
}


export async function getMyChurchRoleAssignments(
  organizationId: string,
): Promise<ChurchRoleAssignment[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc(
    "get_my_church_role_assignments",
    {
      p_organization_id: organizationId,
    },
  );

  if (error) {
    throw new Error(
      `Unable to load your Church roles: ${error.message}`,
    );
  }

  return (data || []) as ChurchRoleAssignment[];
}
