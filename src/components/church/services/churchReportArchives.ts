
import { supabase } from "../../../lib/supabaseClient";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

export type ChurchReportType =
  | "statistical"
  | "comprehensive"
  | "custom";

export interface ChurchReportArchive {
  id: string;
  organization_id: string;
  branch_id: string | null;
  ministry_id: string | null;
  report_type: ChurchReportType;
  title: string;
  reporting_start_date: string;
  reporting_end_date: string;
  report_content: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChurchReportArchiveInput {
  branchId?: string | null;
  ministryId?: string | null;
  reportType: ChurchReportType;
  title: string;
  reportingStartDate: string;
  reportingEndDate: string;
  reportContent: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface ChurchReportArchiveUpdate {
  title?: string;
  reportContent?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface ChurchReportArchiveFilters {
  branchId?: string;
  ministryId?: string;
  reportType?: ChurchReportType;
  startDate?: string;
  endDate?: string;
}

// ------------------------------------------------------
// Shared helpers
// ------------------------------------------------------

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

function requireValue(
  value: string | null | undefined,
  label: string,
): string {
  const trimmed = value?.trim();

  if (!trimmed) {
    throw new Error(`${label} is required.`);
  }

  return trimmed;
}

function validateReportType(value: ChurchReportType) {
  const allowed: ChurchReportType[] = [
    "statistical",
    "comprehensive",
    "custom",
  ];

  if (!allowed.includes(value)) {
    throw new Error("Invalid report type.");
  }
}

function validateReportContent(
  content: Record<string, unknown>,
) {
  if (
    !content ||
    typeof content !== "object" ||
    Array.isArray(content)
  ) {
    throw new Error("Valid report content is required.");
  }
}

// ------------------------------------------------------
// Create archive
// ------------------------------------------------------

/**
 * Save a generated report as an archive snapshot.
 *
 * created_by and updated_by are assigned by the
 * database defaults or triggers. RLS verifies the user.
 */
export async function createChurchReportArchive(
  organizationId: string,
  input: ChurchReportArchiveInput,
): Promise<ChurchReportArchive> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const title = requireValue(input.title, "Report title");
  const startDate = requireValue(
    input.reportingStartDate,
    "Reporting start date",
  );
  const endDate = requireValue(
    input.reportingEndDate,
    "Reporting end date",
  );

  if (endDate < startDate) {
    throw new Error(
      "Reporting end date cannot be earlier than start date.",
    );
  }

  validateReportType(input.reportType);
  validateReportContent(input.reportContent);

  if (
    input.ministryId &&
    !input.branchId
  ) {
    throw new Error(
      "A branch is required when archiving a ministry report.",
    );
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_report_archives")
    .insert({
      organization_id: organizationId,
      branch_id: input.branchId || null,
      ministry_id: input.ministryId || null,
      report_type: input.reportType,
      title,
      reporting_start_date: startDate,
      reporting_end_date: endDate,
      report_content: input.reportContent,
      metadata: input.metadata || {},
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchReportArchive;
}

// ------------------------------------------------------
// Retrieve archives
// ------------------------------------------------------

/**
 * Retrieve archived reports belonging to an organization.
 *
 * RLS determines which reports the current user can see.
 */
export async function getChurchReportArchives(
  organizationId: string,
  filters: ChurchReportArchiveFilters = {},
): Promise<ChurchReportArchive[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  let query = client
    .from("church_report_archives")
    .select("*")
    .eq("organization_id", organizationId);

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.ministryId) {
    query = query.eq("ministry_id", filters.ministryId);
  }

  if (filters.reportType) {
    query = query.eq("report_type", filters.reportType);
  }

  if (filters.startDate) {
    query = query.gte(
      "reporting_start_date",
      filters.startDate,
    );
  }

  if (filters.endDate) {
    query = query.lte(
      "reporting_end_date",
      filters.endDate,
    );
  }

  const { data, error } = await query
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []) as ChurchReportArchive[];
}

// ------------------------------------------------------
// Retrieve one archive
// ------------------------------------------------------

/**
 * Retrieve one archived report by ID.
 *
 * RLS still applies, so unauthorized users cannot
 * retrieve reports outside their permitted scope.
 */
export async function getChurchReportArchiveById(
  organizationId: string,
  archiveId: string,
): Promise<ChurchReportArchive> {
  if (!organizationId || !archiveId) {
    throw new Error(
      "Organization and archive IDs are required.",
    );
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_report_archives")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", archiveId)
    .single();

  if (error) throw error;

  return data as ChurchReportArchive;
}

// ------------------------------------------------------
// Update archive
// ------------------------------------------------------

/**
 * Update the title, report snapshot or metadata.
 *
 * The original reporting period, report type and scope
 * cannot be changed after the archive is created.
 */
export async function updateChurchReportArchive(
  organizationId: string,
  archiveId: string,
  updates: ChurchReportArchiveUpdate,
): Promise<ChurchReportArchive> {
  if (!organizationId || !archiveId) {
    throw new Error(
      "Organization and archive IDs are required.",
    );
  }

  const payload: Record<string, unknown> = {};

  if (updates.title !== undefined) {
    payload.title = requireValue(
      updates.title,
      "Report title",
    );
  }

  if (updates.reportContent !== undefined) {
    validateReportContent(updates.reportContent);
    payload.report_content = updates.reportContent;
  }

  if (updates.metadata !== undefined) {
    if (
      !updates.metadata ||
      typeof updates.metadata !== "object" ||
      Array.isArray(updates.metadata)
    ) {
      throw new Error("Invalid report metadata.");
    }

    payload.metadata = updates.metadata;
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("No report archive changes were provided.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_report_archives")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", archiveId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchReportArchive;
}
