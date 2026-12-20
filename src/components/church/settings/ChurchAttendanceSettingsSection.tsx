
import { useCallback, useEffect, useState } from "react";
import {
  CHURCH_SERVICE_TYPES,
  DEFAULT_CHURCH_ATTENDANCE_SETTINGS,
  getChurchAttendanceSettings,
  saveChurchAttendanceSettings,
  type ChurchAttendanceSettingsInput,
} from "../services/churchAttendanceSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

export default function ChurchAttendanceSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchAttendanceSettingsInput>(
      DEFAULT_CHURCH_ATTENDANCE_SETTINGS,
    );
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
      const result = await getChurchAttendanceSettings(organizationId);

      setSettings(
        result
          ? {
              default_session_type: result.default_session_type,
              default_session_title: result.default_session_title,
              require_session_description:
                result.require_session_description,
              require_session_notes: result.require_session_notes,
            }
          : { ...DEFAULT_CHURCH_ATTENDANCE_SETTINGS },
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load attendance settings.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateSetting = <K extends keyof ChurchAttendanceSettingsInput>(
    key: K,
    value: ChurchAttendanceSettingsInput[K],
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
      const saved = await saveChurchAttendanceSettings(
        organizationId,
        settings,
      );

      setSettings({
        default_session_type: saved.default_session_type,
        default_session_title: saved.default_session_title,
        require_session_description:
          saved.require_session_description,
        require_session_notes: saved.require_session_notes,
      });

      setError("");
      showToast?.("Attendance settings saved successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save attendance settings.";

      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading attendance settings...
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
          Attendance & Services
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure default service details and attendance session
          requirements.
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
          Default Service
        </h3>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Default service type
            </label>
            <select
              value={settings.default_session_type}
              onChange={(event) =>
                updateSetting(
                  "default_session_type",
                  event.target.value as ChurchAttendanceSettingsInput["default_session_type"],
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            >
              {CHURCH_SERVICE_TYPES.map((service) => (
                <option key={service.value} value={service.value}>
                  {service.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Default session title
            </label>
            <input
              type="text"
              maxLength={200}
              value={settings.default_session_title}
              onChange={(event) =>
                updateSetting("default_session_title", event.target.value)
              }
              placeholder="Sunday Service"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Session Requirements
        </h3>

        <div className="mt-4 space-y-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_session_description}
              onChange={(event) =>
                updateSetting(
                  "require_session_description",
                  event.target.checked,
                )
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require session description
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require a description when creating an attendance session.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_session_notes}
              onChange={(event) =>
                updateSetting("require_session_notes", event.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require session notes
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require notes before an attendance session can be completed.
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
          {saving ? "Saving..." : "Save Attendance Settings"}
        </button>
      </div>
    </div>
  );
}
