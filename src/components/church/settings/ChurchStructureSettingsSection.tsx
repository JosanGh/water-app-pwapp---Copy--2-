
import { useCallback, useEffect, useState } from "react";
import {
  getChurchStructureSettings,
  saveChurchStructureSettings,
  type ChurchStructureSettingsInput,
} from "../services/churchStructureSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const DEFAULT_SETTINGS: ChurchStructureSettingsInput = {
  branch_code_prefix: "BR",
  ministry_code_prefix: "MIN",
  require_branch_pastor: false,
  require_ministry_leader: false,
};

export default function ChurchStructureSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [settings, setSettings] =
    useState<ChurchStructureSettingsInput>(DEFAULT_SETTINGS);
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
      const result = await getChurchStructureSettings(organizationId);

      setSettings(
        result
          ? {
              branch_code_prefix: result.branch_code_prefix,
              ministry_code_prefix: result.ministry_code_prefix,
              require_branch_pastor: result.require_branch_pastor,
              require_ministry_leader: result.require_ministry_leader,
            }
          : DEFAULT_SETTINGS,
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load structure settings.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateSetting = <K extends keyof ChurchStructureSettingsInput>(
    key: K,
    value: ChurchStructureSettingsInput[K],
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
      const saved = await saveChurchStructureSettings(
        organizationId,
        settings,
      );

      setSettings({
        branch_code_prefix: saved.branch_code_prefix,
        ministry_code_prefix: saved.ministry_code_prefix,
        require_branch_pastor: saved.require_branch_pastor,
        require_ministry_leader: saved.require_ministry_leader,
      });

      showToast?.("Branch and ministry settings saved successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save structure settings.";

      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading branch and ministry settings...
        </p>
      </div>
    );
  }

  if (error && !organizationId) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/30">
        <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Branch & Ministry Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure default codes and leadership requirements for your
          church structure.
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
          Branch Configuration
        </h3>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch code prefix
            </label>
            <input
              type="text"
              maxLength={20}
              value={settings.branch_code_prefix}
              onChange={(event) =>
                updateSetting("branch_code_prefix", event.target.value)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              placeholder="BR"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Example: BR-001, BR-002.
            </p>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_branch_pastor}
              onChange={(event) =>
                updateSetting("require_branch_pastor", event.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require a branch pastor
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require a branch pastor when creating a new branch.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Ministry Configuration
        </h3>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Ministry code prefix
            </label>
            <input
              type="text"
              maxLength={20}
              value={settings.ministry_code_prefix}
              onChange={(event) =>
                updateSetting("ministry_code_prefix", event.target.value)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              placeholder="MIN"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Example: MIN-001, MIN-002.
            </p>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.require_ministry_leader}
              onChange={(event) =>
                updateSetting("require_ministry_leader", event.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-slate-300"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Require a ministry leader
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Require a ministry leader when creating a new ministry.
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
          {saving ? "Saving..." : "Save Structure Settings"}
        </button>
      </div>
    </div>
  );
}
