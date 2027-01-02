
import { supabase } from "../../../lib/supabaseClient";

export interface ChurchProfile {
  organization_id: string;
  name: string;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  created_at?: string;
  updated_at?: string;
}

export type ChurchProfileInput = Omit<
  ChurchProfile,
  "organization_id" | "created_at" | "updated_at"
>;

function getClient() {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  return supabase;
}

function normalizeProfile(
  organizationId: string,
  organizationName: string,
  profile?: Partial<ChurchProfile> | null,
): ChurchProfile {
  return {
    organization_id: organizationId,
    // church_profile is the editable source of truth. The organization name is
    // only a fallback for older organizations without a profile row.
    name: profile?.name?.trim() || organizationName,
    logo_url: profile?.logo_url ?? null,
    address: profile?.address ?? null,
    city: profile?.city ?? null,
    region: profile?.region ?? null,
    postal_code: profile?.postal_code ?? null,
    country: profile?.country ?? null,
    phone: profile?.phone ?? null,
    email: profile?.email ?? null,
    website: profile?.website ?? null,
    created_at: profile?.created_at,
    updated_at: profile?.updated_at,
  };
}

export async function loadChurchProfile(
  organizationId: string,
): Promise<ChurchProfile> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const client = getClient();

  const [organizationResult, profileResult] = await Promise.all([
    client
      .from("organizations")
      .select("id, name")
      .eq("id", organizationId)
      .single(),

    client
      .from("church_profile")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  if (organizationResult.error) throw organizationResult.error;
  if (profileResult.error) throw profileResult.error;

  return normalizeProfile(
    organizationId,
    organizationResult.data.name,
    profileResult.data,
  );
}

export async function saveChurchProfile(
  organizationId: string,
  profile: ChurchProfileInput,
): Promise<ChurchProfile> {
  if (!organizationId) {
    throw new Error("A Church organization is required.");
  }

  const name = profile.name.trim();

  if (!name) {
    throw new Error("Church name is required.");
  }

  if (name.length > 200) {
    throw new Error("Church name cannot exceed 200 characters.");
  }

  const client = getClient();

  const { data: userResult, error: userError } =
    await client.auth.getUser();

  if (userError) throw userError;

  if (!userResult.user) {
    throw new Error("Authentication is required.");
  }

  const { error: saveError } = await client.rpc("save_church_profile", {
    p_organization_id: organizationId,
    p_name: name,
    p_logo_url: profile.logo_url,
    p_address: profile.address,
    p_city: profile.city,
    p_region: profile.region,
    p_postal_code: profile.postal_code,
    p_country: profile.country,
    p_phone: profile.phone,
    p_email: profile.email,
    p_website: profile.website,
  });

  if (saveError) throw saveError;

  // Read the saved values back from Supabase.
  return loadChurchProfile(organizationId);
}
