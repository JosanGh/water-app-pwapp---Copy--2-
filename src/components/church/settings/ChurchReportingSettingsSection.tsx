
import React, { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_CHURCH_REPORTING_SETTINGS,
  getChurchReportingSettings,
  saveChurchReportingSettings,
  type ChurchReportingSettingsInput,
} from "../services/churchReportingSettings";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const ChurchReportingSettingsSection: React.FC<Props> = ({
  organizationId,
  showToast,
}) => {
  const [settings, setSettings] = useState<ChurchReportingSettingsInput>({
    ...DEFAULT_CHURCH_REPORTING_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async () => {
    if (!organizationId) {
      setError("Church organization could not be identified.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getChurchReportingSettings(organizationId);

      setSettings({
        ...DEFAULT_CHURCH_REPORTING_SETTINGS,
        ...(result ?? {}),
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to load reporting settings.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateSetting = <K extends keyof ChurchReportingSettingsInput>(
    key: K,
    value: ChurchReportingSettingsInput[K]
  ) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSave = async () => {
    if (!organizationId) {
      showToast?.("Church organization could not be identified.", "error");
      return;
    }

    setSaving(true);

    try {
      const saved = await saveChurchReportingSettings(
        organizationId,
        settings
      );

      setSettings({
        default_report_period: saved.default_report_period,
        default_report_scope: saved.default_report_scope,
        paper_size: saved.paper_size,
        page_orientation: saved.page_orientation,
        show_church_logo: saved.show_church_logo,
        show_report_header: saved.show_report_header,
        show_report_footer: saved.show_report_footer,
        show_prepared_by: saved.show_prepared_by,
        show_approved_by: saved.show_approved_by,
        report_footer_text: saved.report_footer_text,
      });

      showToast?.("Reporting and printing settings saved.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to save reporting settings.";

      showToast?.(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-4">Loading reporting settings...</div>;
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-lg border p-4">
        <p className="text-red-600">{error}</p>
        <button
          type="button"
          onClick={() => void loadSettings()}
          className="rounded-md bg-blue-600 px-4 py-2 text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const checkboxOptions: {
    key: keyof ChurchReportingSettingsInput;
    label: string;
    description: string;
  }[] = [
    {
      key: "show_church_logo",
      label: "Display church logo",
      description: "Include the church logo on printed reports.",
    },
    {
      key: "show_report_header",
      label: "Display report header",
      description: "Show the report title and church information.",
    },
    {
      key: "show_report_footer",
      label: "Display report footer",
      description: "Include the configured footer on reports.",
    },
    {
      key: "show_prepared_by",
      label: "Prepared-by signature",
      description: "Include a line for the report preparer's signature.",
    },
    {
      key: "show_approved_by",
      label: "Approved-by signature",
      description: "Include a line for the approving officer's signature.",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">
          Reporting & Printing Settings
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Configure default report periods, reporting scope and printed
          report appearance.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">
            Default report period
          </label>
          <select
            value={settings.default_report_period}
            onChange={(e) =>
              updateSetting(
                "default_report_period",
                e.target.value as ChurchReportingSettingsInput["default_report_period"]
              )
            }
            className="w-full rounded-md border p-2"
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="half_yearly">Half-yearly</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Default report scope
          </label>
          <select
            value={settings.default_report_scope}
            onChange={(e) =>
              updateSetting(
                "default_report_scope",
                e.target.value as ChurchReportingSettingsInput["default_report_scope"]
              )
            }
            className="w-full rounded-md border p-2"
          >
            <option value="whole_church">Whole church</option>
            <option value="branch">Branch</option>
            <option value="ministry">Ministry</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Paper size
          </label>
          <select
            value={settings.paper_size}
            onChange={(e) =>
              updateSetting(
                "paper_size",
                e.target.value as ChurchReportingSettingsInput["paper_size"]
              )
            }
            className="w-full rounded-md border p-2"
          >
            <option value="A4">A4</option>
            <option value="A3">A3</option>
            <option value="Letter">Letter</option>
            <option value="Legal">Legal</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Page orientation
          </label>
          <select
            value={settings.page_orientation}
            onChange={(e) =>
              updateSetting(
                "page_orientation",
                e.target.value as ChurchReportingSettingsInput["page_orientation"]
              )
            }
            className="w-full rounded-md border p-2"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="font-semibold">Report appearance</h3>

        {checkboxOptions.map((option) => (
          <label
            key={option.key}
            className="flex cursor-pointer items-start gap-3"
          >
            <input
              type="checkbox"
              checked={Boolean(settings[option.key])}
              onChange={(e) =>
                updateSetting(
                  option.key,
                  e.target.checked as never
                )
              }
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-medium">
                {option.label}
              </span>
              <span className="block text-sm text-gray-500">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          Report footer text
        </label>
        <textarea
          value={settings.report_footer_text ?? ""}
          onChange={(e) =>
            updateSetting(
              "report_footer_text",
              e.target.value || null
            )
          }
          maxLength={1000}
          rows={3}
          placeholder="Optional message displayed at the bottom of reports"
          className="w-full rounded-md border p-3"
        />
        <p className="mt-1 text-xs text-gray-500">
          Maximum 1,000 characters.
        </p>
      </div>

      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={saving}
        className="rounded-md bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Reporting Settings"}
      </button>
    </div>
  );
};

export default ChurchReportingSettingsSection;
