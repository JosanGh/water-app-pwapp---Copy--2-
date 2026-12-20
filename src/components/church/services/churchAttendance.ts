
import { supabase } from "../../../lib/supabaseClient";
import { getChurchMembers, type ChurchMember } from "./churchMembers";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

export type ChurchAttendanceSessionType =
  | "sunday_service"
  | "midweek_service"
  | "special_service"
  | "prayer_meeting"
  | "ministry_meeting"
  | "conference"
  | "other";

export type ChurchAttendanceSessionStatus =
  | "draft"
  | "completed";

export type ChurchAttendanceStatus =
  | "present"
  | "late"
  | "absent"
  | "excused";

export interface ChurchAttendanceSession {
  id: string;
  organization_id: string;
  branch_id: string;
  ministry_id: string | null;
  session_date: string;
  session_type: ChurchAttendanceSessionType;
  title: string;
  description: string | null;
  status: ChurchAttendanceSessionStatus;
  notes: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChurchAttendanceRecord {
  id: string;
  organization_id: string;
  session_id: string;
  member_id: string;
  attendance_status: ChurchAttendanceStatus;
  notes: string | null;
  recorded_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChurchAttendanceSessionInput {
  branchId: string;
  ministryId?: string | null;
  sessionDate: string;
  sessionType: ChurchAttendanceSessionType;
  title: string;
  description?: string | null;
  notes?: string | null;
}

export interface ChurchAttendanceSessionUpdate {
  title?: string;
  sessionType?: ChurchAttendanceSessionType;
  description?: string | null;
  notes?: string | null;
  status?: "completed";
}

export interface ChurchAttendanceSessionFilters {
  branchId?: string;
  ministryId?: string;
  sessionType?: ChurchAttendanceSessionType;
  status?: ChurchAttendanceSessionStatus;
  startDate?: string;
  endDate?: string;
}

export interface ChurchAttendanceRecordInput {
  memberId: string;
  attendanceStatus: ChurchAttendanceStatus;
  notes?: string | null;
}

export interface ChurchAttendanceRecordUpdate {
  attendanceStatus?: ChurchAttendanceStatus;
  notes?: string | null;
}

// ------------------------------------------------------
// Shared helpers
// ------------------------------------------------------

function getClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Check your Supabase environment settings.",
    );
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
    throw new Error(
      `${label} cannot exceed ${maxLength} characters.`,
    );
  }
}

// ------------------------------------------------------
// Attendance sessions
// ------------------------------------------------------

/**
 * Retrieve attendance sessions belonging to an organization.
 */
export async function getChurchAttendanceSessions(
  organizationId: string,
  filters: ChurchAttendanceSessionFilters = {},
): Promise<ChurchAttendanceSession[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  let query = client
    .from("church_attendance_sessions")
    .select("*")
    .eq("organization_id", organizationId);

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.ministryId) {
    query = query.eq("ministry_id", filters.ministryId);
  }

  if (filters.sessionType) {
    query = query.eq("session_type", filters.sessionType);
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.startDate) {
    query = query.gte("session_date", filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte("session_date", filters.endDate);
  }

  const { data, error } = await query
    .order("session_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []) as ChurchAttendanceSession[];
}

/**
 * Create a draft attendance session.
 *
 * Database triggers assign created_by and updated_by.
 */
export async function createChurchAttendanceSession(
  organizationId: string,
  input: ChurchAttendanceSessionInput,
): Promise<ChurchAttendanceSession> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const branchId = requireValue(input.branchId, "Branch");
  const sessionDate = requireValue(
    input.sessionDate,
    "Session date",
  );
  const title = requireValue(input.title, "Session title");

  validateTextLength(title, "Session title", 200);
  validateTextLength(input.description, "Description", 4000);
  validateTextLength(input.notes, "Notes", 4000);

  const client = getClient();

  const { data, error } = await client
    .from("church_attendance_sessions")
    .insert({
      organization_id: organizationId,
      branch_id: branchId,
      ministry_id: cleanOptional(input.ministryId),
      session_date: sessionDate,
      session_type: input.sessionType,
      title,
      description: cleanOptional(input.description),
      notes: cleanOptional(input.notes),
      status: "draft",
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchAttendanceSession;
}

/**
 * Update a draft attendance session.
 *
 * Branch, ministry, session date and identity fields
 * cannot be changed because the database protects them.
 */
export async function updateChurchAttendanceSession(
  organizationId: string,
  sessionId: string,
  updates: ChurchAttendanceSessionUpdate,
): Promise<ChurchAttendanceSession> {
  if (!organizationId || !sessionId) {
    throw new Error("Organization and session are required.");
  }

  const payload: Record<string, unknown> = {};

  if (updates.title !== undefined) {
    payload.title = requireValue(
      updates.title,
      "Session title",
    );
    validateTextLength(payload.title as string, "Session title", 200);
  }

  if (updates.sessionType !== undefined) {
    payload.session_type = updates.sessionType;
  }

  if (updates.description !== undefined) {
    validateTextLength(updates.description, "Description", 4000);
    payload.description = cleanOptional(updates.description);
  }

  if (updates.notes !== undefined) {
    validateTextLength(updates.notes, "Notes", 4000);
    payload.notes = cleanOptional(updates.notes);
  }

  if (updates.status !== undefined) {
    payload.status = updates.status;
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("No attendance session changes were provided.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_attendance_sessions")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", sessionId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchAttendanceSession;
}

/**
 * Complete a draft attendance session.
 *
 * The database trigger prevents further changes
 * to the session and its attendance records.
 */
export async function completeChurchAttendanceSession(
  organizationId: string,
  sessionId: string,
): Promise<ChurchAttendanceSession> {
  return updateChurchAttendanceSession(
    organizationId,
    sessionId,
    { status: "completed" },
  );
}

// ------------------------------------------------------
// Eligible members
// ------------------------------------------------------

/**
 * Retrieve members eligible for attendance in a session.
 *
 * Members must belong to the session branch and must
 * have joined on or before the session date.
 *
 * The database trigger independently enforces these
 * conditions when attendance is saved.
 */
export async function getEligibleChurchAttendanceMembers(
  organizationId: string,
  branchId: string,
  sessionDate: string,
): Promise<ChurchMember[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const requiredBranchId = requireValue(branchId, "Branch");
  const requiredDate = requireValue(sessionDate, "Session date");

  const members = await getChurchMembers(organizationId);

  return members.filter(
    (member) =>
      member.branch_id === requiredBranchId &&
      member.joined_on <= requiredDate,
  );
}

// ------------------------------------------------------
// Attendance records
// ------------------------------------------------------

/**
 * Retrieve all attendance records for a session.
 */
export async function getChurchAttendanceRecords(
  organizationId: string,
  sessionId: string,
): Promise<ChurchAttendanceRecord[]> {
  if (!organizationId || !sessionId) {
    throw new Error("Organization and session are required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_attendance_records")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data || []) as ChurchAttendanceRecord[];
}

/**
 * Record attendance for one member.
 *
 * The database trigger assigns recorded_by and updated_by.
 * A member can only have one record per session.
 */
export async function createChurchAttendanceRecord(
  organizationId: string,
  sessionId: string,
  input: ChurchAttendanceRecordInput,
): Promise<ChurchAttendanceRecord> {
  if (!organizationId || !sessionId) {
    throw new Error("Organization and session are required.");
  }

  const memberId = requireValue(input.memberId, "Member");
  validateTextLength(input.notes, "Attendance notes", 2000);

  const client = getClient();

  const { data, error } = await client
    .from("church_attendance_records")
    .insert({
      organization_id: organizationId,
      session_id: sessionId,
      member_id: memberId,
      attendance_status: input.attendanceStatus,
      notes: cleanOptional(input.notes),
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchAttendanceRecord;
}

/**
 * Update an existing attendance record in a draft session.
 */
export async function updateChurchAttendanceRecord(
  organizationId: string,
  recordId: string,
  updates: ChurchAttendanceRecordUpdate,
): Promise<ChurchAttendanceRecord> {
  if (!organizationId || !recordId) {
    throw new Error("Organization and attendance record are required.");
  }

  const payload: Record<string, unknown> = {};

  if (updates.attendanceStatus !== undefined) {
    payload.attendance_status = updates.attendanceStatus;
  }

  if (updates.notes !== undefined) {
    validateTextLength(updates.notes, "Attendance notes", 2000);
    payload.notes = cleanOptional(updates.notes);
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("No attendance record changes were provided.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_attendance_records")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", recordId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchAttendanceRecord;
}

/**
 * Remove an attendance record from a draft session.
 *
 * The database trigger and RLS policy enforce that
 * completed sessions cannot have records deleted.
 */
export async function deleteChurchAttendanceRecord(
  organizationId: string,
  recordId: string,
): Promise<void> {
  if (!organizationId || !recordId) {
    throw new Error("Organization and attendance record are required.");
  }

  const client = getClient();

  const { error } = await client
    .from("church_attendance_records")
    .delete()
    .eq("organization_id", organizationId)
    .eq("id", recordId);

  if (error) throw error;
}
