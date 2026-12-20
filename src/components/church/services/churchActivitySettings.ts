
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchActivitySettings {
  organization_id: string;
  default_activity_category: string;
  require_activity_description: boolean;
  require_activity_date: boolean;
  require_testimony_consent: boolean;
  allow_public_testimony_sharing: boolean;
  created_at?: string;
  updated_at?: string;
}

export type ChurchActivitySettingsInput = Pick<
  ChurchActivitySettings,
  | "default_activity_category"
  | "require_activity_description"
  | "require_activity_date"
  | "require_testimony_consent"
  | "allow_public_testimony_sharing"
>;

export const DEFAULT_CHURCH_ACTIVITY_SETTINGS: ChurchActivitySettingsInput = {
  default_activity_category: "church_program",
  require_activity_description: false,
  require_activity_date: true,
  require_testimony_consent: true,
  allow_public_testimony_sharing: false,
};

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchActivitySettings(
  organizationId: string,
): Promise<ChurchActivitySettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_activity_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchActivitySettings | null;
}

export async function saveChurchActivitySettings(
  organizationId: string,
  settings: ChurchActivitySettingsInput,
): Promise<ChurchActivitySettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const category = settings.default_activity_category.trim();

  if (!category || category.length > 100) {
    throw new Error("Activity category must contain 1–100 characters.");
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
    ...settings,
    default_activity_category: category,
    created_by: authData.user.id,
    updated_by: authData.user.id,
  };

  const { data, error } = await client
    .from("church_activity_settings")
    .upsert(payload, {
      onConflict: "organization_id",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchActivitySettings;
}
