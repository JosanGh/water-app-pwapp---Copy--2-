
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchGeneralSettings {
  organization_id: string;
  timezone: string;
  date_format: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  week_starts_on: number;
  language_code: string;
  created_at?: string;
  updated_at?: string;
}

export type ChurchGeneralSettingsInput = Pick<
  ChurchGeneralSettings,
  "timezone" | "date_format" | "week_starts_on" | "language_code"
>;

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchGeneralSettings(
  organizationId: string,
): Promise<ChurchGeneralSettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_general_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchGeneralSettings | null;
}

export async function saveChurchGeneralSettings(
  organizationId: string,
  settings: ChurchGeneralSettingsInput,
): Promise<ChurchGeneralSettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  if (!settings.timezone.trim()) {
    throw new Error("Timezone is required.");
  }

  if (!settings.language_code.trim()) {
    throw new Error("Language is required.");
  }

  const client = getClient();

  const { data: userResult, error: userError } =
    await client.auth.getUser();

  if (userError) throw userError;

  if (!userResult.user) {
    throw new Error("Authentication is required.");
  }

  const { data, error } = await client
    .from("church_general_settings")
    .upsert(
      {
        organization_id: organizationId,
        timezone: settings.timezone.trim(),
        date_format: settings.date_format,
        week_starts_on: settings.week_starts_on,
        language_code: settings.language_code.trim(),
        created_by: userResult.user.id,
        updated_by: userResult.user.id,
      },
      {
        onConflict: "organization_id",
      },
    )
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchGeneralSettings;
}
