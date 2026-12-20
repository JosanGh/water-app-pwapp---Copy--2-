
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchMember {
  id: string;
  organization_id: string;
  branch_id: string;
  member_number: string;
  first_name: string;
  other_names: string | null;
  last_name: string;
  gender: string | null;
  date_of_birth: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  occupation: string | null;
  joined_on: string;
  membership_status: "active" | "inactive" | "deceased";
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChurchBranch {
  id: string;
  organization_id?: string;
  name: string;
  code: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface ChurchMemberTransferResult {
  id: string;
  pending: boolean;
}

export type ChurchMemberInput = Pick<
  ChurchMember,
  | "branch_id"
  | "member_number"
  | "first_name"
  | "other_names"
  | "last_name"
  | "gender"
  | "date_of_birth"
  | "phone"
  | "email"
  | "address"
  | "occupation"
  | "joined_on"
  | "membership_status"
  | "notes"
>;

function getClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Check your Supabase environment settings.",
    );
  }

  return supabase;
}

export async function getChurchMembers(
  organizationId: string,
): Promise<ChurchMember[]> {
  const client = getClient();

  const { data, error } = await client
    .from("church_members")
    .select("*")
    .eq("organization_id", organizationId)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  if (error) throw error;

  return (data || []) as ChurchMember[];
}

export async function getChurchBranches(
  organizationId: string,
): Promise<ChurchBranch[]> {
  const client = getClient();

  const { data, error } = await client.rpc(
    "get_church_branches",
    {
      p_organization_id: organizationId,
      p_include_inactive: false,
    },
  );

  if (error) {
    throw new Error(
      `Unable to load Church branches: ${error.message}`,
    );
  }

  return (data ?? []) as ChurchBranch[];
}

export async function createChurchMember(
  organizationId: string,
  input: ChurchMemberInput,
): Promise<ChurchMember> {
  const client = getClient();

  const { data, error } = await client
    .from("church_members")
    .insert({
      organization_id: organizationId,
      ...input,
    })
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchMember;
}

export async function updateChurchMember(
  organizationId: string,
  memberId: string,
  input: ChurchMemberInput,
): Promise<ChurchMember> {
  const client = getClient();

  // Never change organization_id, branch_id, auth_user_id,
  // created_by, or other protected identity fields here.
  const {
    branch_id: _branchId,
    ...editableFields
  } = input;

  const { data, error } = await client
    .from("church_members")
    .update(editableFields)
    .eq("id", memberId)
    .eq("organization_id", organizationId)
    .select("*")
    .single();

  if (error) throw error;

  return data as ChurchMember;
}

export async function transferChurchMember(
  organizationId: string,
  memberId: string,
  destinationBranchId: string,
  transferredOn: string,
  requestId: string,
  reason?: string,
): Promise<ChurchMemberTransferResult> {
  const client = getClient();

  const { data, error } = await client.rpc("transfer_church_member", {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_to_branch_id: destinationBranchId,
    p_transferred_on: transferredOn,
    p_reason: reason || null,
    p_request_id: requestId,
  });

  if (error) throw error;

  if (
    !data ||
    typeof data !== "object" ||
    typeof data.id !== "string" ||
    typeof data.pending !== "boolean"
  ) {
    throw new Error("The member transfer response was invalid.");
  }

  return { id: data.id, pending: data.pending };
}
