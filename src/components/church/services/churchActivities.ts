
import { supabase } from "../../../lib/supabaseClient";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

export type ChurchActivityType =
  | "church_service"
  | "evangelism"
  | "outreach"
  | "conference"
  | "convention"
  | "prayer_meeting"
  | "visitation"
  | "community_service"
  | "welfare"
  | "youth_programme"
  | "children_programme"
  | "leadership_training"
  | "fundraising"
  | "special_event"
  | "other";

export type ChurchActivityStatus =
  | "planned"
  | "completed"
  | "cancelled";

export interface ChurchActivity {
  id: string;
  organization_id: string;
  branch_id: string;
  ministry_id: string | null;
  title: string;
  activity_type: ChurchActivityType;
  activity_date: string;
  end_date: string | null;
  location: string | null;
  status: ChurchActivityStatus;
  description: string | null;
  objectives: string | null;
  activities_carried_out: string | null;
  outcomes: string | null;
  challenges: string | null;
  recommendations: string | null;
  additional_notes: string | null;
  reported_by: string | null;
  report_submitted_at: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export type UpcomingChurchActivity = Pick<
  ChurchActivity,
  "id" | "branch_id" | "title" | "activity_type" | "activity_date" | "end_date" | "location" | "status"
>;

export interface UpcomingChurchActivitiesResult {
  activities: UpcomingChurchActivity[];
  totalCount: number;
}

export interface ChurchActivityInput {
  branchId: string;
  ministryId?: string | null;
  title: string;
  activityType: ChurchActivityType;
  activityDate: string;
  endDate?: string | null;
  location?: string | null;
  description?: string | null;
  objectives?: string | null;
  activitiesCarriedOut?: string | null;
  outcomes?: string | null;
  challenges?: string | null;
  recommendations?: string | null;
  additionalNotes?: string | null;
}

export interface ChurchActivityUpdate {
  title?: string;
  activityType?: ChurchActivityType;
  activityDate?: string;
  endDate?: string | null;
  location?: string | null;
  description?: string | null;
  objectives?: string | null;
  activitiesCarriedOut?: string | null;
  outcomes?: string | null;
  challenges?: string | null;
  recommendations?: string | null;
  additionalNotes?: string | null;
  status?: "cancelled";
}

export interface ChurchActivityFilters {
  branchId?: string;
  ministryId?: string;
  activityType?: ChurchActivityType;
  status?: ChurchActivityStatus;
  startDate?: string;
  endDate?: string;
}

export interface ChurchTestimony {
  id: string;
  organization_id: string;
  branch_id: string;
  ministry_id: string | null;
  activity_id: string | null;
  testimony_title: string;
  person_name: string | null;
  testimony_date: string;
  testimony: string;
  consent_to_share: boolean;
  notes: string | null;
  recorded_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChurchTestimonyInput {
  branchId: string;
  ministryId?: string | null;
  activityId?: string | null;
  testimonyTitle: string;
  personName?: string | null;
  testimonyDate?: string;
  testimony: string;
  consentToShare?: boolean;
  notes?: string | null;
}

export interface ChurchTestimonyUpdate {
  testimonyTitle?: string;
  personName?: string | null;
  testimonyDate?: string;
  testimony?: string;
  consentToShare?: boolean;
  notes?: string | null;
}

export interface ChurchTestimonyFilters {
  branchId?: string;
  ministryId?: string;
  activityId?: string;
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

function requireValue(value: string | null | undefined, label: string) {
  const trimmed = value?.trim();

  if (!trimmed) {
    throw new Error(`${label} is required.`);
  }

  return trimmed;
}

function cleanOptional(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function validateTextLength(
  value: string | null | undefined,
  label: string,
  maxLength: number,
) {
  if (value != null && value.length > maxLength) {
    throw new Error(`${label} cannot exceed ${maxLength} characters.`);
  }
}

// ------------------------------------------------------
// Activities
// ------------------------------------------------------

/**
 * Retrieve activities belonging to an organization.
 * Optional filters can narrow the results by branch,
 * ministry, activity type, status or date range.
 */
export async function getChurchActivities(
  organizationId: string,
  filters: ChurchActivityFilters = {},
): Promise<ChurchActivity[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  let query = client
    .from("church_activities")
    .select("*")
    .eq("organization_id", organizationId);

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.ministryId) {
    query = query.eq("ministry_id", filters.ministryId);
  }

  if (filters.activityType) {
    query = query.eq("activity_type", filters.activityType);
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.startDate) {
    query = query.gte("activity_date", filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte("activity_date", filters.endDate);
  }

  const { data, error } = await query
    .order("activity_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []) as ChurchActivity[];
}

export async function getUpcomingChurchActivities(
  organizationId: string,
  limit = 5,
): Promise<UpcomingChurchActivitiesResult> {
  if (!organizationId) throw new Error("Organization ID is required.");
  const client = getClient();
  const startDate = new Date().toISOString().slice(0, 10);
  const end = new Date();
  end.setUTCDate(end.getUTCDate() + 30);
  const endDate = end.toISOString().slice(0, 10);
  const { data, count, error } = await client
    .from("church_activities")
    .select("id,branch_id,title,activity_type,activity_date,end_date,location,status", { count: "exact" })
    .eq("organization_id", organizationId)
    .eq("status", "planned")
    .gte("activity_date", startDate)
    .lte("activity_date", endDate)
    .order("activity_date", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(10, Math.trunc(limit) || 5)));
  if (error) throw error;
  return { activities: (data || []) as UpcomingChurchActivity[], totalCount: count ?? 0 };
}

/**
 * Create a planned church activity.
 *
 * created_by and updated_by are assigned by the
 * database trigger. They must not be supplied here.
 */
export async function createChurchActivity(
  organizationId: string,
  input: ChurchActivityInput,
): Promise<ChurchActivity> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const title = requireValue(input.title, "Activity title");
  const branchId = requireValue(input.branchId, "Branch");
  const activityDate = requireValue(
    input.activityDate,
    "Activity date",
  );

  validateTextLength(title, "Activity title", 200);
  validateTextLength(input.location, "Location", 300);
  validateTextLength(input.description, "Description", 4000);
  validateTextLength(input.objectives, "Objectives", 4000);
  validateTextLength(
    input.activitiesCarriedOut,
    "Activities carried out",
    8000,
  );
  validateTextLength(input.outcomes, "Outcomes", 8000);
  validateTextLength(input.challenges, "Challenges", 4000);
  validateTextLength(input.recommendations, "Recommendations", 4000);
  validateTextLength(input.additionalNotes, "Additional notes", 4000);

  const client = getClient();

  const { data, error } = await client
    .from("church_activities")
    .insert({
      organization_id: organizationId,
      branch_id: branchId,
      ministry_id: cleanOptional(input.ministryId),
      title,
      activity_type: input.activityType,
      activity_date: activityDate,
      end_date: cleanOptional(input.endDate),
      location: cleanOptional(input.location),
      description: cleanOptional(input.description),
      objectives: cleanOptional(input.objectives),
      activities_carried_out: cleanOptional(
        input.activitiesCarriedOut,
      ),
      outcomes: cleanOptional(input.outcomes),
      challenges: cleanOptional(input.challenges),
      recommendations: cleanOptional(input.recommendations),
      additional_notes: cleanOptional(input.additionalNotes),
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchActivity;
}

/**
 * Update an activity that has not been completed.
 *
 * The database trigger prevents editing completed
 * activities and prevents reopening cancelled ones.
 */
export async function updateChurchActivity(
  organizationId: string,
  activityId: string,
  updates: ChurchActivityUpdate,
): Promise<ChurchActivity> {
  if (!organizationId || !activityId) {
    throw new Error("Organization and activity are required.");
  }

  const payload: Record<string, unknown> = {};

  if (updates.title !== undefined) {
    payload.title = requireValue(updates.title, "Activity title");
    validateTextLength(payload.title as string, "Activity title", 200);
  }

  if (updates.activityType !== undefined) {
    payload.activity_type = updates.activityType;
  }

  if (updates.activityDate !== undefined) {
    payload.activity_date = requireValue(
      updates.activityDate,
      "Activity date",
    );
  }

  if (updates.endDate !== undefined) {
    payload.end_date = cleanOptional(updates.endDate);
  }

  if (updates.location !== undefined) {
    validateTextLength(updates.location, "Location", 300);
    payload.location = cleanOptional(updates.location);
  }

  if (updates.description !== undefined) {
    validateTextLength(updates.description, "Description", 4000);
    payload.description = cleanOptional(updates.description);
  }

  if (updates.objectives !== undefined) {
    validateTextLength(updates.objectives, "Objectives", 4000);
    payload.objectives = cleanOptional(updates.objectives);
  }

  if (updates.activitiesCarriedOut !== undefined) {
    validateTextLength(
      updates.activitiesCarriedOut,
      "Activities carried out",
      8000,
    );
    payload.activities_carried_out = cleanOptional(
      updates.activitiesCarriedOut,
    );
  }

  if (updates.outcomes !== undefined) {
    validateTextLength(updates.outcomes, "Outcomes", 8000);
    payload.outcomes = cleanOptional(updates.outcomes);
  }

  if (updates.challenges !== undefined) {
    validateTextLength(updates.challenges, "Challenges", 4000);
    payload.challenges = cleanOptional(updates.challenges);
  }

  if (updates.recommendations !== undefined) {
    validateTextLength(
      updates.recommendations,
      "Recommendations",
      4000,
    );
    payload.recommendations = cleanOptional(updates.recommendations);
  }

  if (updates.additionalNotes !== undefined) {
    validateTextLength(
      updates.additionalNotes,
      "Additional notes",
      4000,
    );
    payload.additional_notes = cleanOptional(updates.additionalNotes);
  }

  if (updates.status !== undefined) {
    payload.status = updates.status;
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("No activity changes were provided.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_activities")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", activityId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchActivity;
}

/**
 * Complete an activity and submit its activity report.
 *
 * The database trigger assigns reported_by and
 * report_submitted_at automatically.
 */
export async function completeChurchActivity(
  organizationId: string,
  activityId: string,
  activitiesCarriedOut: string,
  report?: {
    outcomes?: string | null;
    challenges?: string | null;
    recommendations?: string | null;
    additionalNotes?: string | null;
  },
): Promise<ChurchActivity> {
  if (!organizationId || !activityId) {
    throw new Error("Organization and activity are required.");
  }

  const carriedOut = requireValue(
    activitiesCarriedOut,
    "Activities carried out",
  );

  validateTextLength(carriedOut, "Activities carried out", 8000);

  if (report) {
    validateTextLength(report.outcomes, "Outcomes", 8000);
    validateTextLength(report.challenges, "Challenges", 4000);
    validateTextLength(
      report.recommendations,
      "Recommendations",
      4000,
    );
    validateTextLength(
      report.additionalNotes,
      "Additional notes",
      4000,
    );
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_activities")
    .update({
      status: "completed",
      activities_carried_out: carriedOut,
      ...(report?.outcomes !== undefined && {
        outcomes: cleanOptional(report.outcomes),
      }),
      ...(report?.challenges !== undefined && {
        challenges: cleanOptional(report.challenges),
      }),
      ...(report?.recommendations !== undefined && {
        recommendations: cleanOptional(report.recommendations),
      }),
      ...(report?.additionalNotes !== undefined && {
        additional_notes: cleanOptional(report.additionalNotes),
      }),
    })
    .eq("organization_id", organizationId)
    .eq("id", activityId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchActivity;
}

// ------------------------------------------------------
// Testimonies
// ------------------------------------------------------

/**
 * Retrieve testimonies belonging to an organization.
 */
export async function getChurchTestimonies(
  organizationId: string,
  filters: ChurchTestimonyFilters = {},
): Promise<ChurchTestimony[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  let query = client
    .from("church_testimonies")
    .select("*")
    .eq("organization_id", organizationId);

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.ministryId) {
    query = query.eq("ministry_id", filters.ministryId);
  }

  if (filters.activityId) {
    query = query.eq("activity_id", filters.activityId);
  }

  if (filters.startDate) {
    query = query.gte("testimony_date", filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte("testimony_date", filters.endDate);
  }

  const { data, error } = await query
    .order("testimony_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []) as ChurchTestimony[];
}

/**
 * Record a testimony.
 *
 * recorded_by and updated_by are assigned by the
 * database trigger.
 */
export async function createChurchTestimony(
  organizationId: string,
  input: ChurchTestimonyInput,
): Promise<ChurchTestimony> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const branchId = requireValue(input.branchId, "Branch");
  const title = requireValue(
    input.testimonyTitle,
    "Testimony title",
  );
  const testimony = requireValue(input.testimony, "Testimony");

  validateTextLength(title, "Testimony title", 200);
  validateTextLength(input.personName, "Person name", 200);
  validateTextLength(testimony, "Testimony", 10000);
  validateTextLength(input.notes, "Notes", 4000);

  const client = getClient();

  const { data, error } = await client
    .from("church_testimonies")
    .insert({
      organization_id: organizationId,
      branch_id: branchId,
      ministry_id: cleanOptional(input.ministryId),
      activity_id: cleanOptional(input.activityId),
      testimony_title: title,
      person_name: cleanOptional(input.personName),
      ...(input.testimonyDate && {
        testimony_date: input.testimonyDate,
      }),
      testimony,
      consent_to_share: input.consentToShare ?? false,
      notes: cleanOptional(input.notes),
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchTestimony;
}

/**
 * Update testimony content.
 *
 * The original activity, branch, ministry and recorder
 * cannot be changed after creation.
 */
export async function updateChurchTestimony(
  organizationId: string,
  testimonyId: string,
  updates: ChurchTestimonyUpdate,
): Promise<ChurchTestimony> {
  if (!organizationId || !testimonyId) {
    throw new Error("Organization and testimony are required.");
  }

  const payload: Record<string, unknown> = {};

  if (updates.testimonyTitle !== undefined) {
    payload.testimony_title = requireValue(
      updates.testimonyTitle,
      "Testimony title",
    );
    validateTextLength(
      payload.testimony_title as string,
      "Testimony title",
      200,
    );
  }

  if (updates.personName !== undefined) {
    validateTextLength(updates.personName, "Person name", 200);
    payload.person_name = cleanOptional(updates.personName);
  }

  if (updates.testimonyDate !== undefined) {
    payload.testimony_date = requireValue(
      updates.testimonyDate,
      "Testimony date",
    );
  }

  if (updates.testimony !== undefined) {
    payload.testimony = requireValue(
      updates.testimony,
      "Testimony",
    );
    validateTextLength(
      payload.testimony as string,
      "Testimony",
      10000,
    );
  }

  if (updates.consentToShare !== undefined) {
    payload.consent_to_share = updates.consentToShare;
  }

  if (updates.notes !== undefined) {
    validateTextLength(updates.notes, "Notes", 4000);
    payload.notes = cleanOptional(updates.notes);
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("No testimony changes were provided.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_testimonies")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", testimonyId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchTestimony;
}
