
import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import {
  loadChurchProfile,
  saveChurchProfile,
  type ChurchProfile,
} from "../services/churchSettings";

type Props = {
  organizationId?: string;
  organizationName?: string;
  onProfileUpdated?: (profile: ChurchProfile) => void;
  showToast?: (message: string, type?: string) => void;
};

const FIELDS: {
  key: keyof Pick<
    ChurchProfile,
    | "address"
    | "city"
    | "region"
    | "postal_code"
    | "country"
    | "phone"
    | "email"
    | "website"
  >;
  label: string;
  type?: string;
}[] = [
  { key: "address", label: "Street address" },
  { key: "city", label: "City" },
  { key: "region", label: "Region" },
  { key: "postal_code", label: "Postal code" },
  { key: "country", label: "Country" },
  { key: "phone", label: "Phone number", type: "tel" },
  { key: "email", label: "Email address", type: "email" },
  { key: "website", label: "Website", type: "url" },
];

export default function ChurchProfileSection({
  organizationId,
  onProfileUpdated,
  showToast,
}: Props) {
  const [profile, setProfile] = useState<ChurchProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [logoUploading, setLogoUploading] = useState(false);
  const [logoPreview, setLogoPreview] = useState("");

  const loadProfile = useCallback(async () => {
    if (!organizationId) {
      setProfile(null);
      setError("No Church organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await loadChurchProfile(organizationId);
      setProfile(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load Church profile.";

      setProfile(null);
      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (logoPreview.startsWith("blob:")) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  const updateField = (
    field: keyof ChurchProfile,
    value: string,
  ) => {
    setProfile((current) =>
      current
        ? {
            ...current,
            [field]: value,
          }
        : current,
    );
  };

  const handleLogoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];

    if (!file || !organizationId) return;

    const allowedTypes = ["image/png", "image/jpeg"];

    if (!allowedTypes.includes(file.type)) {
      showToast?.("Only PNG and JPG/JPEG images are allowed.", "error");
      event.target.value = "";
      return;
    }

    if (file.size > 1048576) {
      showToast?.("Church logo must not exceed 1 MB.", "error");
      event.target.value = "";
      return;
    }

    if (!navigator.onLine) {
      showToast?.("Connect to the internet before uploading a logo.", "error");
      event.target.value = "";
      return;
    }

    if (!supabase) {
      showToast?.("Church logo uploads are unavailable.", "error");
      event.target.value = "";
      return;
    }

    const extension = file.type === "image/png" ? "png" : "jpg";
    const filePath = `${organizationId}/logo.${extension}`;

    setLogoUploading(true);
    setError("");

    try {
      const { error: uploadError } = await supabase.storage
        .from("church-logos")
        .upload(filePath, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("church-logos")
        .getPublicUrl(filePath);
      const logoUrl = new URL(data.publicUrl);
      logoUrl.searchParams.set("v", Date.now().toString());

      setProfile((current) =>
        current
          ? {
              ...current,
              logo_url: logoUrl.toString(),
            }
          : current,
      );

      setLogoPreview(URL.createObjectURL(file));

      showToast?.(
        "Logo uploaded. Save Church Profile to apply it.",
        "success",
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to upload church logo.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLogoUploading(false);
      event.target.value = "";
    }
  };

  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !profile || saving) return;

    if (!profile.name.trim()) {
      showToast?.("Church name is required.", "error");
      return;
    }

    if (profile.name.trim().length > 200) {
      showToast?.("Church name cannot exceed 200 characters.", "error");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const savedProfile = await saveChurchProfile(
        organizationId,
        {
          name: profile.name.trim(),
          logo_url: profile.logo_url,
          address: profile.address,
          city: profile.city,
          region: profile.region,
          postal_code: profile.postal_code,
          country: profile.country,
          phone: profile.phone,
          email: profile.email,
          website: profile.website,
        },
      );

      setProfile(savedProfile);
      setLogoPreview("");
      onProfileUpdated?.(savedProfile);

      showToast?.("Church profile saved successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save Church profile.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-gray-500">
        Loading Church profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || "Church profile could not be loaded."}
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          Church Profile
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Manage your church's identity and contact information.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="mb-4 font-semibold text-gray-900">
            Church identity
          </h3>

          <div className="space-y-2">
            <label
              htmlFor="church-profile-name"
              className="block text-sm font-medium text-gray-700"
            >
              Church name *
            </label>
            <input
              id="church-profile-name"
              type="text"
              maxLength={200}
              required
              value={profile.name}
              onChange={(event) =>
                updateField("name", event.target.value)
              }
              disabled={saving}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
            />
          </div>

          <div className="mt-4 space-y-3">
            <label
              htmlFor="church-profile-logo"
              className="block text-sm font-medium text-gray-700"
            >
              Church logo
            </label>

            {(logoPreview || profile.logo_url) && (
              <div className="flex items-center gap-4">
                <img
                  src={logoPreview || profile.logo_url || ""}
                  alt="Church logo preview"
                  className="h-24 w-24 rounded-lg border border-gray-200 bg-white object-contain p-2"
                />
                <p className="text-xs text-gray-500">
                  Current church logo
                </p>
              </div>
            )}

            <input
              id="church-profile-logo"
              type="file"
              accept="image/png,image/jpeg,.png,.jpg,.jpeg"
              onChange={handleLogoUpload}
              disabled={saving || logoUploading}
              className="block w-full text-sm text-gray-600 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:font-medium file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
            />

            <p className="text-xs text-gray-500">
              PNG or JPG/JPEG only. Maximum file size: 1 MB.
            </p>

            {logoUploading && (
              <p className="text-sm text-blue-600">
                Uploading church logo...
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="mb-4 font-semibold text-gray-900">
            Contact and location
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className="space-y-2">
                <label
                  htmlFor={`church-profile-${field.key}`}
                  className="block text-sm font-medium text-gray-700"
                >
                  {field.label}
                </label>
                <input
                  id={`church-profile-${field.key}`}
                  type={field.type ?? "text"}
                  value={profile[field.key] ?? ""}
                  onChange={(event) =>
                    updateField(field.key, event.target.value)
                  }
                  disabled={saving}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                />
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || logoUploading}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Church Profile"}
          </button>
        </div>
      </form>
    </div>
  );
}
