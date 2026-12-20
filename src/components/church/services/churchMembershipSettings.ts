
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchMembershipSettings {
  organization_id: string;
  member_number_prefix: string;
  next_member_number: number;
  number_padding: number;
  required_registration_fields: string[];
  created_at?: string;
  updated_at?: string;
}

export type ChurchMembershipSettingsInput = Pick<
  ChurchMembershipSettings,
  | "member_number_prefix"
  | "next_member_number"
  | "number_padding"
  | "required_registration_fields"
>;

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchMembershipSettings(
  organizationId: string,
): Promise<ChurchMembershipSettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_membership_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchMembershipSettings | null;
}

export async function saveChurchMembershipSettings(
  organizationId: string,
  settings: ChurchMembershipSettingsInput,
): Promise<ChurchMembershipSettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const prefix = settings.member_number_prefix.trim();

  if (!prefix || prefix.length > 20) {
    throw new Error("Member number prefix must contain 1–20 characters.");
  }

  if (
    !Number.isSafeInteger(settings.next_member_number) ||
    settings.next_member_number < 1
  ) {
    throw new Error("Next member number must be a positive whole number.");
  }

  if (
    !Number.isInteger(settings.number_padding) ||
    settings.number_padding < 1 ||
    settings.number_padding > 12
  ) {
    throw new Error("Number padding must be between 1 and 12.");
  }

  if (!Array.isArray(settings.required_registration_fields)) {
    throw new Error("Required registration fields must be a list.");
  }

  const client = getClient();

  const { data: userResult, error: userError } =
    await client.auth.getUser();

  if (userError) throw userError;

  if (!userResult.user) {
    throw new Error("Authentication is required.");
  }

  const { data, error } = await client
    .from("church_membership_settings")
    .upsert(
      {
        organization_id: organizationId,
        member_number_prefix: prefix,
        next_member_number: settings.next_member_number,
        number_padding: settings.number_padding,
        required_registration_fields:
          settings.required_registration_fields,
        created_by: userResult.user.id,
        updated_by: userResult.user.id,
      },
      { onConflict: "organization_id" },
    )
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchMembershipSettings;
}
