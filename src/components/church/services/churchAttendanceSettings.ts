
import { supabase } from "../../../lib/supabaseClient";

export const CHURCH_SERVICE_TYPES = [
  { value: "sunday_service", label: "Sunday Service" },
  { value: "midweek_service", label: "Midweek Service" },
  { value: "special_service", label: "Special Service" },
  { value: "prayer_meeting", label: "Prayer Meeting" },
  { value: "ministry_meeting", label: "Ministry Meeting" },
  { value: "conference", label: "Conference" },
  { value: "other", label: "Other" },
] as const;

export type ChurchServiceType =
  (typeof CHURCH_SERVICE_TYPES)[number]["value"];

export interface ChurchAttendanceSettings {
  organization_id: string;
  default_session_type: ChurchServiceType;
  default_session_title: string;
  require_session_description: boolean;
  require_session_notes: boolean;
  created_at?: string;
  updated_at?: string;
}

export type ChurchAttendanceSettingsInput = Pick<
  ChurchAttendanceSettings,
  | "default_session_type"
  | "default_session_title"
  | "require_session_description"
  | "require_session_notes"
>;

export const DEFAULT_CHURCH_ATTENDANCE_SETTINGS: ChurchAttendanceSettingsInput = {
  default_session_type: "sunday_service",
  default_session_title: "Sunday Service",
  require_session_description: false,
  require_session_notes: false,
};

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchAttendanceSettings(
  organizationId: string,
): Promise<ChurchAttendanceSettings | null> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const { data, error } = await getClient()
    .from("church_attendance_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchAttendanceSettings | null;
}

export async function saveChurchAttendanceSettings(
  organizationId: string,
  settings: ChurchAttendanceSettingsInput,
): Promise<ChurchAttendanceSettings> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const validServiceType = CHURCH_SERVICE_TYPES.some(
    (item) => item.value === settings.default_session_type,
  );

  if (!validServiceType) {
    throw new Error("Select a valid default service type.");
  }

  const title = settings.default_session_title.trim();

  if (!title || title.length > 200) {
    throw new Error("Session title must contain 1–200 characters.");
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
    default_session_type: settings.default_session_type,
    default_session_title: title,
    require_session_description: settings.require_session_description,
    require_session_notes: settings.require_session_notes,
    created_by: authData.user.id,
    updated_by: authData.user.id,
  };

  const { data, error } = await client
    .from("church_attendance_settings")
    .upsert(payload, {
      onConflict: "organization_id",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchAttendanceSettings;
}
