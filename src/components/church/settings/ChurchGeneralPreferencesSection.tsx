
import React, { useCallback, useEffect, useState } from "react";
import {
  getChurchGeneralSettings,
  saveChurchGeneralSettings,
  type ChurchGeneralSettingsInput,
} from "../services/churchGeneralSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const DEFAULT_SETTINGS: ChurchGeneralSettingsInput = {
  timezone: "UTC",
  date_format: "DD/MM/YYYY",
  week_starts_on: 1,
  language_code: "en",
};

const TIMEZONES = [
  "UTC",
  "Africa/Accra",
  "Africa/Lagos",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Kolkata",
];

export default function ChurchGeneralPreferencesSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchGeneralSettingsInput>(DEFAULT_SETTINGS);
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

      const result = await getChurchGeneralSettings(organizationId);

      setSettings(
        result
          ? {
              timezone: result.timezone,
              date_format: result.date_format,
              week_starts_on: result.week_starts_on,
              language_code: result.language_code,
            }
          : DEFAULT_SETTINGS,
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load general preferences.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateField = <K extends keyof ChurchGeneralSettingsInput>(
    field: K,
    value: ChurchGeneralSettingsInput[K],
  ) => {
    setSettings((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId || saving) return;

    setSaving(true);
    setError("");

    try {
      await saveChurchGeneralSettings(organizationId, settings);

      showToast?.("General preferences saved successfully.", "success");
      await loadSettings();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save general preferences.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-gray-500">
        Loading general preferences...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          General Preferences
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Configure the Church's regional and general display preferences.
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
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="mb-4 font-semibold text-gray-900">
            Regional preferences
          </h3>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="church-timezone"
                className="block text-sm font-medium text-gray-700"
              >
                Timezone
              </label>

              <select
                id="church-timezone"
                value={settings.timezone}
                onChange={(event) =>
                  updateField("timezone", event.target.value)
                }
                required
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
              >
                {!TIMEZONES.includes(settings.timezone) && (
                  <option value={settings.timezone}>
                    {settings.timezone}
                  </option>
                )}

                {TIMEZONES.map((timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="church-date-format"
                className="block text-sm font-medium text-gray-700"
              >
                Date format
              </label>

              <select
                id="church-date-format"
                value={settings.date_format}
                onChange={(event) =>
                  updateField(
                    "date_format",
                    event.target.value as ChurchGeneralSettingsInput["date_format"],
                  )
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="church-week-start"
                className="block text-sm font-medium text-gray-700"
              >
                First day of the week
              </label>

              <select
                id="church-week-start"
                value={settings.week_starts_on}
                onChange={(event) =>
                  updateField("week_starts_on", Number(event.target.value))
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
              >
                <option value={0}>Sunday</option>
                <option value={1}>Monday</option>
                <option value={6}>Saturday</option>
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="church-language"
                className="block text-sm font-medium text-gray-700"
              >
                Preferred language
              </label>

              <select
                id="church-language"
                value={settings.language_code}
                onChange={(event) =>
                  updateField("language_code", event.target.value)
                }
                disabled={saving}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
              >
                <option value="en">English</option>
                <option value="fr">French</option>
                <option value="ak">Akan (Twi)</option>
              </select>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!organizationId || saving}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save General Preferences"}
          </button>
        </div>
      </form>
    </div>
  );
}
