// core-erp/frontend/src/modules/chat/loadWorkspaceChatContext.ts
import type { OrgMember } from "./WorkspaceChatWidget";

export interface WorkspaceContext {
  organizationId: string;
  organizationName: string;
  enabledProducts: string[];
  members: OrgMember[];
  extraRoles: string[];
}

export async function loadWorkspaceChatContext(
  supabase: any,
  organizationId: string
): Promise<WorkspaceContext | null> {
  const [
    { data: org, error: orgError },
    { data: products, error: productError },
    { data: memberships, error: membershipError },
    { data: churchRoles, error: churchRoleError },
  ] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, name")
      .eq("id", organizationId)
      .single(),
    supabase
      .from("organization_products")
      .select("product_id")
      .eq("organization_id", organizationId),
    supabase
      .from("organization_memberships")
      .select("user_id, full_name, role")
      .eq("organization_id", organizationId),
    supabase.rpc("get_workspace_chat_roles", {
      p_organization_id: organizationId,
    }),
  ]);

  const queryError =
    orgError || productError || membershipError || churchRoleError;
  if (queryError) throw queryError;
  if (!org) return null;

  return {
    organizationId: org.id,
    organizationName: org.name,
    enabledProducts: (products ?? []).map((p: { product_id: string }) => p.product_id),
    members: (memberships ?? []) as OrgMember[],
    extraRoles: Array.from(
      new Set((churchRoles ?? []).map((r: { role: string }) => r.role).filter(Boolean))
    ),
  };
}