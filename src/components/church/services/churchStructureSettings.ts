
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchStructureSettings {
  organization_id: string;
  branch_code_prefix: string;
  ministry_code_prefix: string;
  require_branch_pastor: boolean;
  require_ministry_leader: boolean;
  created_at?: string;
  updated_at?: string;
}

export type ChurchStructureSettingsInput = Pick<
  ChurchStructureSettings,
  | "branch_code_prefix"
  | "ministry_code_prefix"
  | "require_branch_pastor"
  | "require_ministry_leader"
>;

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchStructureSettings(
  organizationId: string,
): Promise<ChurchStructureSettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_structure_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchStructureSettings | null;
}

export async function saveChurchStructureSettings(
  organizationId: string,
  settings: ChurchStructureSettingsInput,
): Promise<ChurchStructureSettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const branchPrefix = settings.branch_code_prefix.trim();
  const ministryPrefix = settings.ministry_code_prefix.trim();

  if (!branchPrefix || branchPrefix.length > 20) {
    throw new Error("Branch code prefix must contain 1–20 characters.");
  }

  if (!ministryPrefix || ministryPrefix.length > 20) {
    throw new Error("Ministry code prefix must contain 1–20 characters.");
  }

  const client = getClient();

  const { data: authData, error: authError } =
    await client.auth.getUser();

  if (authError) throw authError;

  if (!authData.user) {
    throw new Error("Authentication is required.");
  }

  const payload = {
    organization_id: organizationId,
    branch_code_prefix: branchPrefix,
    ministry_code_prefix: ministryPrefix,
    require_branch_pastor: settings.require_branch_pastor,
    require_ministry_leader: settings.require_ministry_leader,
    created_by: authData.user.id,
    updated_by: authData.user.id,
  };

  const { data, error } = await client
    .from("church_structure_settings")
    .upsert(payload, {
      onConflict: "organization_id",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchStructureSettings;
}
