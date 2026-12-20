
import { supabase } from "../../../lib/supabaseClient";

export type ChurchReportPeriod =
  | "weekly"
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly";

export type ChurchReportScope =
  | "whole_church"
  | "branch"
  | "ministry";

export type ChurchPaperSize = "A4" | "A3" | "Letter" | "Legal";

export type ChurchPageOrientation = "portrait" | "landscape";

export interface ChurchReportingSettings {
  organization_id: string;
  default_report_period: ChurchReportPeriod;
  default_report_scope: ChurchReportScope;
  paper_size: ChurchPaperSize;
  page_orientation: ChurchPageOrientation;
  show_church_logo: boolean;
  show_report_header: boolean;
  show_report_footer: boolean;
  show_prepared_by: boolean;
  show_approved_by: boolean;
  report_footer_text: string | null;
  created_at?: string;
  updated_at?: string;
}

export type ChurchReportingSettingsInput = Omit<
  ChurchReportingSettings,
  "organization_id" | "created_at" | "updated_at"
>;

export const DEFAULT_CHURCH_REPORTING_SETTINGS: ChurchReportingSettingsInput = {
  default_report_period: "monthly",
  default_report_scope: "whole_church",
  paper_size: "A4",
  page_orientation: "portrait",
  show_church_logo: true,
  show_report_header: true,
  show_report_footer: true,
  show_prepared_by: true,
  show_approved_by: true,
  report_footer_text: null,
};

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

export async function getChurchReportingSettings(
  organizationId: string
): Promise<ChurchReportingSettings | null> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const { data, error } = await getClient()
    .from("church_reporting_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;

  return data as ChurchReportingSettings | null;
}

export async function saveChurchReportingSettings(
  organizationId: string,
  input: ChurchReportingSettingsInput
): Promise<ChurchReportingSettings> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  if (
    input.report_footer_text &&
    input.report_footer_text.length > 1000
  ) {
    throw new Error("Report footer text cannot exceed 1000 characters.");
  }

  const client = getClient();

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError) throw authError;

  if (!user) {
    throw new Error("You must be signed in to save reporting settings.");
  }

  const { error } = await client
    .from("church_reporting_settings")
    .upsert(
      {
        organization_id: organizationId,
        ...input,
        created_by: user.id,
        updated_by: user.id,
      },
      { onConflict: "organization_id" }
    );

  if (error) throw error;

  const saved = await getChurchReportingSettings(organizationId);

  if (!saved) {
    throw new Error("Reporting settings could not be loaded after saving.");
  }

  return saved;
}
