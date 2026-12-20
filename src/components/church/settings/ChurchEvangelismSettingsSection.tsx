
import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_CHURCH_EVANGELISM_SETTINGS,
  getChurchEvangelismSettings,
  saveChurchEvangelismSettings,
  type ChurchEvangelismSettingsInput,
} from "../services/churchEvangelismSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

export default function ChurchEvangelismSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchEvangelismSettingsInput>({
      ...DEFAULT_CHURCH_EVANGELISM_SETTINGS,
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
      const result = await getChurchEvangelismSettings(organizationId);

      setSettings(
        result
          ? {
              default_follow_up_days: result.default_follow_up_days,
              follow_up_reminder_days: result.follow_up_reminder_days,
              require_follow_up_assignee:
                result.require_follow_up_assignee,
              allow_follow_up_reassignment:
                result.allow_follow_up_reassignment,
            }
          : { ...DEFAULT_CHURCH_EVANGELISM_SETTINGS },
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load evangelism settings.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!organizationId) {
      showToast?.("A Church organization is required.", "error");
      return;
    }

    setSaving(true);

    try {
      const saved = await saveChurchEvangelismSettings(
        organizationId,
        settings,
      );

      setSettings({
        default_follow_up_days: saved.default_follow_up_days,
        follow_up_reminder_days: saved.follow_up_reminder_days,
        require_follow_up_assignee: saved.require_follow_up_assignee,
        allow_follow_up_reassignment:
          saved.allow_follow_up_reassignment,
      });

      setError("");
      showToast?.("Evangelism settings saved successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save evangelism settings.";

      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading evangelism settings...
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
          Evangelism & Follow-up Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure follow-up schedules, reminders and assignment rules
          for Souls Won and backsliders.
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
          Follow-up Schedule
        </h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Default follow-up interval (days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              step={1}
              value={settings.default_follow_up_days}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  default_follow_up_days:
                    Number(event.target.value),
                }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Suggested time before the first follow-up.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Reminder interval (days)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              step={1}
              value={settings.follow_up_reminder_days}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  follow_up_reminder_days:
                    Number(event.target.value),
                }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Suggested interval between follow-up reminders.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Assignment Rules
        </h3>

        <div className="mt-4 space-y-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_follow_up_assignee}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  require_follow_up_assignee: event.target.checked,
                }))
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require a follow-up assignee
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require every new follow-up record to have an assigned
                person.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.allow_follow_up_reassignment}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  allow_follow_up_reassignment: event.target.checked,
                }))
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Allow follow-up reassignment
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Allow authorized users to transfer follow-up responsibility
                to another eligible person.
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
          {saving ? "Saving..." : "Save Evangelism Settings"}
        </button>
      </div>
    </div>
  );
}
