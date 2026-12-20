
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchEvangelismSettings {
  organization_id: string;
  default_follow_up_days: number;
  follow_up_reminder_days: number;
  require_follow_up_assignee: boolean;
  allow_follow_up_reassignment: boolean;
  created_at?: string;
  updated_at?: string;
}

export type ChurchEvangelismSettingsInput = Pick<
  ChurchEvangelismSettings,
  | "default_follow_up_days"
  | "follow_up_reminder_days"
  | "require_follow_up_assignee"
  | "allow_follow_up_reassignment"
>;

export const DEFAULT_CHURCH_EVANGELISM_SETTINGS: ChurchEvangelismSettingsInput = {
  default_follow_up_days: 3,
  follow_up_reminder_days: 7,
  require_follow_up_assignee: false,
  allow_follow_up_reassignment: true,
};

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchEvangelismSettings(
  organizationId: string,
): Promise<ChurchEvangelismSettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_evangelism_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchEvangelismSettings | null;
}

export async function saveChurchEvangelismSettings(
  organizationId: string,
  settings: ChurchEvangelismSettingsInput,
): Promise<ChurchEvangelismSettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  if (
    !Number.isInteger(settings.default_follow_up_days) ||
    settings.default_follow_up_days < 1 ||
    settings.default_follow_up_days > 365
  ) {
    throw new Error("Default follow-up days must be between 1 and 365.");
  }

  if (
    !Number.isInteger(settings.follow_up_reminder_days) ||
    settings.follow_up_reminder_days < 1 ||
    settings.follow_up_reminder_days > 365
  ) {
    throw new Error("Reminder days must be between 1 and 365.");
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
    created_by: authData.user.id,
    updated_by: authData.user.id,
  };

  const { data, error } = await client
    .from("church_evangelism_settings")
    .upsert(payload, {
      onConflict: "organization_id",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchEvangelismSettings;
}
