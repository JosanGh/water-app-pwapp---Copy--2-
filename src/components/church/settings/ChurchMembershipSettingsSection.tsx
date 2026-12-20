
import React, { useCallback, useEffect, useState } from "react";
import {
  getChurchMembershipSettings,
  saveChurchMembershipSettings,
  type ChurchMembershipSettingsInput,
} from "../services/churchMembershipSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const DEFAULT_SETTINGS: ChurchMembershipSettingsInput = {
  member_number_prefix: "MEM",
  next_member_number: 1,
  number_padding: 5,
  required_registration_fields: ["first_name", "last_name"],
};

const REGISTRATION_FIELDS = [
  { value: "first_name", label: "First name" },
  { value: "last_name", label: "Last name" },
  { value: "date_of_birth", label: "Date of birth" },
  { value: "gender", label: "Gender" },
  { value: "phone", label: "Phone number" },
  { value: "email", label: "Email address" },
  { value: "address", label: "Residential address" },
  { value: "marital_status", label: "Marital status" },
  { value: "occupation", label: "Occupation" },
  { value: "date_joined", label: "Date joined" },
];

export default function ChurchMembershipSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchMembershipSettingsInput>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async () => {
    if (!organizationId) {
      setError("No Church organization is selected.");
      setLoading(false);
      return;
    }

    try {
      setError("");

      const result =
        await getChurchMembershipSettings(organizationId);

      setSettings(
        result
          ? {
              member_number_prefix: result.member_number_prefix,
              next_member_number: Number(result.next_member_number),
              number_padding: result.number_padding,
              required_registration_fields:
                result.required_registration_fields ?? [],
            }
          : DEFAULT_SETTINGS,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load membership settings.",
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateField = <K extends keyof ChurchMembershipSettingsInput>(
    field: K,
    value: ChurchMembershipSettingsInput[K],
  ) => {
    setSettings((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const toggleRequiredField = (field: string) => {
    setSettings((current) => {
      const selected = current.required_registration_fields;

      return {
        ...current,
        required_registration_fields: selected.includes(field)
          ? selected.filter((item) => item !== field)
          : [...selected, field],
      };
    });
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId || saving) return;

    setSaving(true);
    setError("");

    try {
      await saveChurchMembershipSettings(organizationId, settings);

      showToast?.("Membership settings saved successfully.", "success");
      await loadSettings();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save membership settings.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const previewNumber = `${settings.member_number_prefix}${String(
    settings.next_member_number,
  ).padStart(settings.number_padding, "0")}`;

  if (loading) {
    return (
      <div className="p-6 text-sm text-gray-500">
        Loading membership settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
          Membership Settings
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Configure member numbering and registration requirements.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadSettings();
            }}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="mb-4 font-semibold text-gray-900 dark:text-white">
            Member numbering
          </h3>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <label
                htmlFor="member-number-prefix"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Number prefix
              </label>
              <input
                id="member-number-prefix"
                type="text"
                maxLength={20}
                required
                value={settings.member_number_prefix}
                onChange={(event) =>
                  updateField("member_number_prefix", event.target.value)
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="next-member-number"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Next member number
              </label>
              <input
                id="next-member-number"
                type="number"
                min={1}
                step={1}
                required
                value={settings.next_member_number}
                onChange={(event) =>
                  updateField(
                    "next_member_number",
                    Number(event.target.value),
                  )
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="member-number-padding"
                className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Number padding
              </label>
              <select
                id="member-number-padding"
                value={settings.number_padding}
                onChange={(event) =>
                  updateField("number_padding", Number(event.target.value))
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              >
                {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((number) => (
                  <option key={number} value={number}>
                    {number} digits
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Example next member number
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              {previewNumber}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="font-semibold text-gray-900 dark:text-white">
            Required registration information
          </h3>
          <p className="mb-4 mt-1 text-sm text-gray-500 dark:text-gray-400">
            Select the information that must be provided when registering a
            new church member.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {REGISTRATION_FIELDS.map((field) => (
              <label
                key={field.value}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-300"
              >
                <input
                  type="checkbox"
                  checked={settings.required_registration_fields.includes(
                    field.value,
                  )}
                  onChange={() => toggleRequiredField(field.value)}
                  disabled={saving}
                  className="h-4 w-4 rounded border-gray-300"
                />
                {field.label}
              </label>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!organizationId || saving}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Membership Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
