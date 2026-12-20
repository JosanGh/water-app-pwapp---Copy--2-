
import { supabase } from "../../../lib/supabaseClient";

export type SoulFollowUpStatus =
  | "new"
  | "contacted"
  | "follow_up"
  | "ready_for_membership"
  | "converted"
  | "not_interested";

export type SoulFollowUpMethod =
  | "phone"
  | "visit"
  | "text"
  | "email"
  | "church_service"
  | "other";

export interface ChurchSoul {
  id: string;
  organization_id: string;
  branch_id: string;
  ministry_id: string | null;
  first_name: string;
  other_names: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  won_on: string;
  source: string | null;
  recorded_by: string;
  assigned_to: string | null;
  follow_up_status: SoulFollowUpStatus;
  next_follow_up_on: string | null;
  converted_member_id: string | null;
  converted_on: string | null;
  notes: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChurchSoulInput {
  branch_id: string;
  ministry_id?: string | null;
  first_name: string;
  other_names?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  won_on: string;
  source?: string | null;
  assigned_to?: string | null;
  follow_up_status?: SoulFollowUpStatus;
  next_follow_up_on?: string | null;
  notes?: string | null;
}

export interface ChurchSoulFollowUp {
  id: string;
  organization_id: string;
  soul_id: string;
  followed_up_on: string;
  follow_up_method: SoulFollowUpMethod;
  outcome: string;
  notes: string | null;
  next_follow_up_on: string | null;
  followed_up_by: string;
  created_at: string;
  soul?: {
    id: string;
    first_name: string;
    other_names: string | null;
    last_name: string | null;
    branch_id: string;
    follow_up_status: SoulFollowUpStatus;
  };
}

export interface ChurchSoulFollowUpInput {
  soul_id: string;
  followed_up_on: string;
  follow_up_method: SoulFollowUpMethod;
  outcome: string;
  notes?: string | null;
  next_follow_up_on?: string | null;
}

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

async function getAuthenticatedUserId(): Promise<string> {
  const client = getClient();

  const { data, error } = await client.auth.getUser();

  if (error) {
    throw error;
  }

  if (!data.user?.id) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  return data.user.id;
}

function cleanOptional(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

// ---------------------------------------------------------
// SOULS WON
// ---------------------------------------------------------

export async function getChurchSoulsWon(
  organizationId: string,
): Promise<ChurchSoul[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_souls_won")
    .select("*")
    .eq("organization_id", organizationId)
    .order("won_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data || []) as ChurchSoul[];
}

export async function createChurchSoul(
  organizationId: string,
  input: ChurchSoulInput,
): Promise<ChurchSoul> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  if (!input.branch_id) {
    throw new Error("Please select a branch.");
  }

  if (!input.first_name.trim()) {
    throw new Error("First name is required.");
  }

  const userId = await getAuthenticatedUserId();
  const client = getClient();

  const payload = {
    organization_id: organizationId,
    branch_id: input.branch_id,
    ministry_id: input.ministry_id || null,
    first_name: input.first_name.trim(),
    other_names: cleanOptional(input.other_names),
    last_name: cleanOptional(input.last_name),
    phone: cleanOptional(input.phone),
    email: cleanOptional(input.email),
    address: cleanOptional(input.address),
    won_on: input.won_on,
    source: cleanOptional(input.source),
    recorded_by: userId,
    created_by: userId,
    updated_by: userId,
    assigned_to: input.assigned_to || null,
    follow_up_status: input.follow_up_status || "new",
    next_follow_up_on: input.next_follow_up_on || null,
    notes: cleanOptional(input.notes),
  };

  const { data, error } = await client
    .from("church_souls_won")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data as ChurchSoul;
}

export async function updateChurchSoul(
  organizationId: string,
  soulId: string,
  input: Partial<ChurchSoulInput>,
): Promise<ChurchSoul> {
  if (!organizationId || !soulId) {
    throw new Error("Organization and soul IDs are required.");
  }

  const userId = await getAuthenticatedUserId();
  const client = getClient();

  const payload: Record<string, unknown> = {
    updated_by: userId,
  };

  if (input.branch_id !== undefined) payload.branch_id = input.branch_id;
  if (input.ministry_id !== undefined) payload.ministry_id = input.ministry_id || null;
  if (input.first_name !== undefined) payload.first_name = input.first_name.trim();
  if (input.other_names !== undefined) payload.other_names = cleanOptional(input.other_names);
  if (input.last_name !== undefined) payload.last_name = cleanOptional(input.last_name);
  if (input.phone !== undefined) payload.phone = cleanOptional(input.phone);
  if (input.email !== undefined) payload.email = cleanOptional(input.email);
  if (input.address !== undefined) payload.address = cleanOptional(input.address);
  if (input.won_on !== undefined) payload.won_on = input.won_on;
  if (input.source !== undefined) payload.source = cleanOptional(input.source);
  if (input.assigned_to !== undefined) payload.assigned_to = input.assigned_to || null;
  if (input.follow_up_status !== undefined) payload.follow_up_status = input.follow_up_status;
  if (input.next_follow_up_on !== undefined) payload.next_follow_up_on = input.next_follow_up_on || null;
  if (input.notes !== undefined) payload.notes = cleanOptional(input.notes);

  const { data, error } = await client
    .from("church_souls_won")
    .update(payload)
    .eq("organization_id", organizationId)
    .eq("id", soulId)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data as ChurchSoul;
}

// ---------------------------------------------------------
// FOLLOW-UP HISTORY
// ---------------------------------------------------------

export async function getChurchSoulFollowUps(
  organizationId: string,
): Promise<ChurchSoulFollowUp[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_soul_followups")
    .select(`
      *,
      soul:church_souls_won!inner (
        id,
        first_name,
        other_names,
        last_name,
        branch_id,
        follow_up_status
      )
    `)
    .eq("organization_id", organizationId)
    .order("followed_up_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data || []) as ChurchSoulFollowUp[];
}

export async function createChurchSoulFollowUp(
  organizationId: string,
  input: ChurchSoulFollowUpInput,
): Promise<ChurchSoulFollowUp> {
  if (!organizationId || !input.soul_id) {
    throw new Error("Organization and soul are required.");
  }

  if (!input.outcome.trim()) {
    throw new Error("Please enter the follow-up outcome.");
  }

  const userId = await getAuthenticatedUserId();
  const client = getClient();

  const payload = {
    organization_id: organizationId,
    soul_id: input.soul_id,
    followed_up_on: input.followed_up_on,
    follow_up_method: input.follow_up_method,
    outcome: input.outcome.trim(),
    notes: cleanOptional(input.notes),
    next_follow_up_on: input.next_follow_up_on || null,
    followed_up_by: userId,
  };

  const { data, error } = await client
    .from("church_soul_followups")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data as ChurchSoulFollowUp;
}


/* =========================================================
   BACKSLIDERS AND WON BACK
========================================================= */

export type ChurchBacksliderStatus =
  | "new"
  | "contacted"
  | "follow_up"
  | "restored"
  | "not_interested";

export type ChurchBacksliderFollowUpMethod =
  | "phone"
  | "visit"
  | "text"
  | "email"
  | "church_service"
  | "other";

export interface ChurchBacksliderMember {
  id: string;
  organization_id: string;
  branch_id: string;
  member_number: string;
  first_name: string;
  other_names: string | null;
  last_name: string;
  phone: string | null;
  membership_status: "active" | "inactive" | "deceased";
}

export interface ChurchBackslider {
  id: string;
  organization_id: string;
  branch_id: string;
  member_id: string;
  backslid_on: string;
  status: ChurchBacksliderStatus;
  reason: string | null;
  notes: string | null;
  recorded_by: string;
  restored_on: string | null;
  restored_by: string | null;
  restoration_notes: string | null;
  created_at: string;
  updated_at: string;
  member?: ChurchBacksliderMember;
}

export interface ChurchBacksliderInput {
  branch_id: string;
  member_id: string;
  backslid_on: string;
  reason?: string | null;
  notes?: string | null;
}

export interface ChurchBacksliderFollowUp {
  id: string;
  organization_id: string;
  backslider_id: string;
  followed_up_on: string;
  follow_up_method: ChurchBacksliderFollowUpMethod;
  outcome: string;
  notes: string | null;
  followed_up_by: string;
  created_at: string;
}

export interface ChurchBacksliderFollowUpInput {
  backslider_id: string;
  followed_up_on: string;
  follow_up_method: ChurchBacksliderFollowUpMethod;
  outcome: string;
  notes?: string | null;
}

/* ---------------------------------------------------------
   ACTIVE MEMBERS AVAILABLE FOR BACKSLIDER REGISTRATION
--------------------------------------------------------- */

export async function getChurchBacksliderMembers(
  organizationId: string,
): Promise<ChurchBacksliderMember[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_members")
    .select(`
      id,
      organization_id,
      branch_id,
      member_number,
      first_name,
      other_names,
      last_name,
      phone,
      membership_status
    `)
    .eq("organization_id", organizationId)
    .eq("membership_status", "active")
    .order("first_name", { ascending: true });

  if (error) {
    throw error;
  }

  return (data || []) as ChurchBacksliderMember[];
}

/* ---------------------------------------------------------
   GET BACKSLIDING EPISODES
--------------------------------------------------------- */

export async function getChurchBacksliders(
  organizationId: string,
): Promise<ChurchBackslider[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client
    .from("church_backsliders")
    .select(`
      *,
      member:church_members!church_backsliders_member_fk (
        id,
        organization_id,
        branch_id,
        member_number,
        first_name,
        other_names,
        last_name,
        phone,
        membership_status
      )
    `)
    .eq("organization_id", organizationId)
    .order("backslid_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data || []) as ChurchBackslider[];
}

/* ---------------------------------------------------------
   REGISTER BACKSLIDER
--------------------------------------------------------- */

export async function createChurchBackslider(
  organizationId: string,
  input: ChurchBacksliderInput,
): Promise<ChurchBackslider> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  if (!input.branch_id) {
    throw new Error("Please select a branch.");
  }

  if (!input.member_id) {
    throw new Error("Please select a Church member.");
  }

  if (!input.backslid_on) {
    throw new Error("Backsliding date is required.");
  }

  const userId = await getAuthenticatedUserId();
  const client = getClient();

  const payload = {
    organization_id: organizationId,
    branch_id: input.branch_id,
    member_id: input.member_id,
    backslid_on: input.backslid_on,
    reason: cleanOptional(input.reason),
    notes: cleanOptional(input.notes),
    recorded_by: userId,
  };

  const { data, error } = await client
    .from("church_backsliders")
    .insert(payload)
    .select(`
      *,
      member:church_members!church_backsliders_member_fk (
        id,
        organization_id,
        branch_id,
        member_number,
        first_name,
        other_names,
        last_name,
        phone,
        membership_status
      )
    `)
    .single();

  if (error) {
    throw error;
  }

  return data as ChurchBackslider;
}

/* ---------------------------------------------------------
   UPDATE BACKSLIDER STATUS THROUGH SECURE RPC
--------------------------------------------------------- */

export async function updateChurchBacksliderStatus(
  organizationId: string,
  backsliderId: string,
  status: Exclude<
    ChurchBacksliderStatus,
    "restored"
  >,
): Promise<void> {
  if (!organizationId || !backsliderId) {
    throw new Error("Organization and backslider IDs are required.");
  }

  await getAuthenticatedUserId();

  const client = getClient();

  const { error } = await client.rpc(
    "update_church_backslider_status",
    {
      p_organization_id: organizationId,
      p_backslider_id: backsliderId,
      p_status: status,
    },
  );

  if (error) {
    throw error;
  }
}

/* ---------------------------------------------------------
   GET BACKSLIDER FOLLOW-UP HISTORY
--------------------------------------------------------- */

export async function getChurchBacksliderFollowUps(
  organizationId: string,
  backsliderId?: string,
): Promise<ChurchBacksliderFollowUp[]> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  let query = client
    .from("church_backslider_followups")
    .select("*")
    .eq("organization_id", organizationId)
    .order("followed_up_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (backsliderId) {
    query = query.eq("backslider_id", backsliderId);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return (data || []) as ChurchBacksliderFollowUp[];
}

/* ---------------------------------------------------------
   RECORD BACKSLIDER FOLLOW-UP
--------------------------------------------------------- */

export async function createChurchBacksliderFollowUp(
  organizationId: string,
  input: ChurchBacksliderFollowUpInput,
): Promise<ChurchBacksliderFollowUp> {
  if (!organizationId || !input.backslider_id) {
    throw new Error("Organization and backslider are required.");
  }

  if (!input.outcome.trim()) {
    throw new Error("Please enter the follow-up outcome.");
  }

  const userId = await getAuthenticatedUserId();
  const client = getClient();

  const payload = {
    organization_id: organizationId,
    backslider_id: input.backslider_id,
    followed_up_on: input.followed_up_on,
    follow_up_method: input.follow_up_method,
    outcome: input.outcome.trim(),
    notes: cleanOptional(input.notes),
    followed_up_by: userId,
  };

  const { data, error } = await client
    .from("church_backslider_followups")
    .insert(payload)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data as ChurchBacksliderFollowUp;
}

/* ---------------------------------------------------------
   RESTORE BACKSLIDER
--------------------------------------------------------- */

export async function restoreChurchBackslider(
  organizationId: string,
  backsliderId: string,
  restoredOn: string,
  restorationNotes?: string | null,
): Promise<void> {
  if (!organizationId || !backsliderId) {
    throw new Error("Organization and backslider IDs are required.");
  }

  if (!restoredOn) {
    throw new Error("Please enter the restoration date.");
  }

  await getAuthenticatedUserId();

  const client = getClient();

  const { error } = await client.rpc(
    "restore_church_backslider",
    {
      p_organization_id: organizationId,
      p_backslider_id: backsliderId,
      p_restored_on: restoredOn,
      p_restoration_notes: cleanOptional(restorationNotes),
    },
  );

  if (error) {
    throw error;
  }
}

/* ---------------------------------------------------------
   WON BACK RECORDS
--------------------------------------------------------- */

export async function getChurchWonBack(
  organizationId: string,
): Promise<ChurchBackslider[]> {
  const records = await getChurchBacksliders(organizationId);

  return records.filter(
    (record) => record.status === "restored",
  );
}
