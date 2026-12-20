
import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_CHURCH_ACTIVITY_SETTINGS,
  getChurchActivitySettings,
  saveChurchActivitySettings,
  type ChurchActivitySettingsInput,
} from "../services/churchActivitySettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const ACTIVITY_CATEGORIES = [
  { value: "church_program", label: "Church Program" },
  { value: "worship", label: "Worship" },
  { value: "prayer", label: "Prayer" },
  { value: "evangelism", label: "Evangelism" },
  { value: "outreach", label: "Community Outreach" },
  { value: "youth", label: "Youth Program" },
  { value: "children", label: "Children's Program" },
  { value: "conference", label: "Conference" },
  { value: "fellowship", label: "Fellowship" },
  { value: "other", label: "Other" },
];

export default function ChurchActivitySettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchActivitySettingsInput>({
      ...DEFAULT_CHURCH_ACTIVITY_SETTINGS,
    });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async () => {
    if (!organizationId) {
      setError("A Church organization is required.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getChurchActivitySettings(organizationId);

      setSettings(
        result
          ? {
              default_activity_category:
                result.default_activity_category,
              require_activity_description:
                result.require_activity_description,
              require_activity_date: result.require_activity_date,
              require_testimony_consent:
                result.require_testimony_consent,
              allow_public_testimony_sharing:
                result.allow_public_testimony_sharing,
            }
          : { ...DEFAULT_CHURCH_ACTIVITY_SETTINGS },
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load activities and events settings.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateSetting = <K extends keyof ChurchActivitySettingsInput>(
    key: K,
    value: ChurchActivitySettingsInput[K],
  ) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSave = async () => {
    if (!organizationId) {
      showToast?.("A Church organization is required.", "error");
      return;
    }

    setSaving(true);

    try {
      const saved = await saveChurchActivitySettings(
        organizationId,
        settings,
      );

      setSettings({
        default_activity_category: saved.default_activity_category,
        require_activity_description:
          saved.require_activity_description,
        require_activity_date: saved.require_activity_date,
        require_testimony_consent: saved.require_testimony_consent,
        allow_public_testimony_sharing:
          saved.allow_public_testimony_sharing,
      });

      setError("");
      showToast?.("Activities and events settings saved successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save activities and events settings.";

      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading activities and events settings...
        </p>
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/30">
        <p className="text-sm text-red-700 dark:text-red-300">
          {error || "A Church organization is required."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Activities & Events Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure activity defaults, event documentation and testimony
          sharing safeguards.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="ml-3 font-medium underline"
          >
            Retry
          </button>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Activity Defaults
        </h3>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Default activity category
            </label>
            <select
              value={settings.default_activity_category}
              onChange={(event) =>
                updateSetting(
                  "default_activity_category",
                  event.target.value,
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            >
              {ACTIVITY_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_activity_description}
              onChange={(event) =>
                updateSetting(
                  "require_activity_description",
                  event.target.checked,
                )
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require activity description
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require a description when recording an activity or event.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_activity_date}
              onChange={(event) =>
                updateSetting(
                  "require_activity_date",
                  event.target.checked,
                )
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require activity date
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require a date for every recorded activity or event.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Testimony & Sharing
        </h3>

        <div className="mt-4 space-y-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_testimony_consent}
              onChange={(event) =>
                updateSetting(
                  "require_testimony_consent",
                  event.target.checked,
                )
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require consent before recording a testimony for sharing
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Keep consent as a safeguard when a testimony is intended
                for sharing.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.allow_public_testimony_sharing}
              onChange={(event) =>
                updateSetting(
                  "allow_public_testimony_sharing",
                  event.target.checked,
                )
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Allow public testimony sharing
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Permit authorized users to publish testimonies only when
                the person's recorded consent allows it.
              </span>
            </span>
          </label>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Activities & Events Settings"}
        </button>
      </div>
    </div>
  );
}
