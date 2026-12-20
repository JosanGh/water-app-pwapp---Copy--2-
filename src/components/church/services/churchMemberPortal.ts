
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchMemberPortalProfile {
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
}

function getClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Check your environment settings.",
    );
  }

  return supabase;
}

/**
 * Assigns the church owner to a branch and creates
 * the owner's automatic church member record.
 *
 * For one active branch, branchId can be omitted.
 * For multiple active branches, branchId is required.
 */
export async function assignChurchOwnerBranch(
  organizationId: string,
  branchId?: string | null,
): Promise<ChurchMemberPortalProfile> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc(
    "assign_church_owner_branch",
    {
      p_organization_id: organizationId,
      p_branch_id: branchId || null,
    },
  );

  if (error) {
    throw new Error(
      `Unable to assign owner branch: ${error.message}`,
    );
  }

  return data as ChurchMemberPortalProfile;
}

/**
 * Retrieves only the signed-in user's own
 * church member profile.
 */
export async function getMyChurchMemberProfile(
  organizationId: string,
): Promise<ChurchMemberPortalProfile> {
  if (!organizationId) {
    throw new Error("Organization ID is required.");
  }

  const client = getClient();

  const { data, error } = await client.rpc(
    "get_my_church_member_profile",
    {
      p_organization_id: organizationId,
    },
  );

  if (error) {
    throw new Error(
      `Unable to load your Church member profile: ${error.message}`,
    );
  }

  return data as ChurchMemberPortalProfile;
}
