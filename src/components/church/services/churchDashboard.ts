
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchDashboardCounts {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  totalMinistries: number;
  soulsWon: number;
}

function getClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Check your environment settings.",
    );
  }

  return supabase;
}

export async function getChurchDashboardCounts(
  organizationId: string,
): Promise<ChurchDashboardCounts> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const client = getClient();

  const [
    totalMembersResult,
    activeMembersResult,
    inactiveMembersResult,
    ministriesResult,
    soulsWonResult,
  ] = await Promise.all([
    client
      .from("church_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId),

    client
      .from("church_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("membership_status", "active"),

    client
      .from("church_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("membership_status", "inactive"),

    client.rpc("get_church_ministries", {
      p_organization_id: organizationId,
      p_include_inactive: false,
    }),

    client
      .from("church_souls_won")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId),
  ]);

  if (totalMembersResult.error) throw totalMembersResult.error;
  if (activeMembersResult.error) throw activeMembersResult.error;
  if (inactiveMembersResult.error) throw inactiveMembersResult.error;
  if (ministriesResult.error) throw ministriesResult.error;
  if (soulsWonResult.error) throw soulsWonResult.error;

  return {
    totalMembers: totalMembersResult.count ?? 0,
    activeMembers: activeMembersResult.count ?? 0,
    inactiveMembers: inactiveMembersResult.count ?? 0,
    totalMinistries: ministriesResult.data?.length ?? 0,
    soulsWon: soulsWonResult.count ?? 0,
  };
}
