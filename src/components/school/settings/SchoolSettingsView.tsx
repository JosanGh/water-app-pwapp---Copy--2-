import React, { useMemo, useState } from "react";
import {
  canSelectSchoolCategory,
  DEFAULT_CURRENCIES,
  getAllowedStagesForCategory,
  roundMoney,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  CurrencyCode,
  GradingScheme,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolSettings,
} from "../types";

export interface SchoolSettingsViewProps {
  settings: SchoolSettings;
  userRole: SchoolRole;
  onSaveSettings: (
    updater: (prev: SchoolSettings) => SchoolSettings,
    auditNote?: string,
  ) => void;
}

export default function SchoolSettingsView({
  settings,
  userRole,
  onSaveSettings,
}: SchoolSettingsViewProps) {
  const canEdit = userRole === "owner";

  const [schoolName, setSchoolName] = useState(settings.schoolName || "");
  const [motto, setMotto] = useState(settings.motto || "");
  const [headteacherName, setHeadteacherName] = useState(
    settings.headteacherName || "",
  );
  const [contactPhone, setContactPhone] = useState(
    settings.contactPhone || "",
  );
  const [address, setAddress] = useState(settings.address || "");
  const selectedCategory = settings.category;
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    settings.defaultCurrency || "GHS",
  );
  const [currencies, setCurrencies] = useState<SchoolCurrencyRate[]>(
    settings.currencies && settings.currencies.length > 0
      ? settings.currencies
      : [...DEFAULT_CURRENCIES],
  );
  const [newCurrencyCode, setNewCurrencyCode] = useState("");
  const [newCurrencyLabel, setNewCurrencyLabel] = useState("");
  const [newCurrencySymbol, setNewCurrencySymbol] = useState("");
  const [newCurrencyRate, setNewCurrencyRate] = useState("1");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeScheme: GradingScheme = useMemo(() => {
    return (
      settings.gradingSchemes.find(
        (g) => g.id === settings.activeGradingSchemeId,
      ) ?? settings.gradingSchemes[0]
    );
  }, [settings]);

  const [sbaWeight, setSbaWeight] = useState<number>(
    activeScheme?.sbaWeightPercent ?? 30,
  );
  const [examWeight, setExamWeight] = useState<number>(
    activeScheme?.examWeightPercent ?? 70,
  );

  const activeStages = useMemo(
    () => getAllowedStagesForCategory(selectedCategory),
    [selectedCategory],
  );

  const selectedCategoryCheck = useMemo(
    () =>
      canSelectSchoolCategory(
        selectedCategory,
        settings.allowedCategoriesByPlan,
      ),
    [selectedCategory, settings.allowedCategoriesByPlan],
  );

  const handleCurrencyRateChange = (code: string, rawRate: string) => {
    const parsed = Number(rawRate);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setCurrencies((prev) =>
      prev.map((c) =>
        c.code === code
          ? {
              ...c,
              rateToGhs: code.toUpperCase() === "GHS" ? 1 : roundMoney(parsed),
            }
          : c,
      ),
    );
  };

  const handleCurrencyToggle = (code: string) => {
    if (code.toUpperCase() === "GHS") return;
    setCurrencies((prev) =>
      prev.map((c) => (c.code === code ? { ...c, enabled: !c.enabled } : c)),
    );
  };

  const handleAddCurrency = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = newCurrencyCode.trim().toUpperCase();
    const rate = Number(newCurrencyRate);
    if (!code || !Number.isFinite(rate) || rate <= 0) return;

    const entry: SchoolCurrencyRate = {
      code,
      label: newCurrencyLabel.trim() || code,
      symbol: newCurrencySymbol.trim() || `${code} `,
      rateToGhs: code === "GHS" ? 1 : roundMoney(rate),
      enabled: true,
    };

    setCurrencies((prev) => {
      const filtered = prev.filter((c) => c.code.toUpperCase() !== code);
      return [...filtered, entry];
    });
    setNewCurrencyCode("");
    setNewCurrencyLabel("");
    setNewCurrencySymbol("");
    setNewCurrencyRate("1");
    setStatusMessage(`Added or updated currency ${code}.`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setStatusMessage("Only the School Owner can modify school settings.");
      return;
    }

    const categoryCheck = canSelectSchoolCategory(
      selectedCategory,
      settings.allowedCategoriesByPlan,
    );
    if (!categoryCheck.allowed) {
      setStatusMessage(
        categoryCheck.reason || "Selected category is locked by plan.",
      );
      return;
    }

    const totalWeight = sbaWeight + examWeight;
    const normalizedSba =
      totalWeight > 0 ? Math.round((sbaWeight / totalWeight) * 100) : 30;
    const normalizedExam = 100 - normalizedSba;

    onSaveSettings(
      (prev) => {
        const updatedSchemes = prev.gradingSchemes.map((scheme) =>
          scheme.id === activeScheme?.id
            ? {
                ...scheme,
                sbaWeightPercent: normalizedSba,
                examWeightPercent: normalizedExam,
              }
            : scheme,
        );

        return {
          ...prev,
          schoolName: schoolName.trim() || prev.schoolName,
          motto: motto.trim(),
          headteacherName: headteacherName.trim(),
          contactPhone: contactPhone.trim(),
          address: address.trim(),
          category: selectedCategory,
          defaultCurrency,
          currencies,
          gradingSchemes: updatedSchemes,
        };
      },
      `Updated school settings (${selectedCategory}, currency ${defaultCurrency})`,
    );

    setSbaWeight(normalizedSba);
    setExamWeight(normalizedExam);
    setStatusMessage("School settings saved.");
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">School Settings & Tier Rules</h2>
          <p className="text-xs opacity-75">
            Configure school identity, the registered school level, SBA/Exam split, and GHS + multi-currency rates.
          </p>
        </div>
        {!canEdit && (
          <span className="rounded bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
            Read-only for {userRole}
          </span>
        )}
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-2 dark:border-slate-800">
        <div>
          <label className="block text-xs font-medium mb-1">School Name</label>
          <input
            type="text"
            disabled={!canEdit}
            value={schoolName}
            onChange={(e) => setSchoolName(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Motto</label>
          <input
            type="text"
            disabled={!canEdit}
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">
            Headteacher / Principal
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={headteacherName}
            onChange={(e) => setHeadteacherName(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Contact Phone</label>
          <input
            type="text"
            disabled={!canEdit}
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium mb-1">Address / Location</label>
          <input
            type="text"
            disabled={!canEdit}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border p-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Registered School Level Category</h3>
            <p className="text-xs opacity-75">
              This workspace subscription covers only this category. Other
              categories need their own school workspace subscription.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-blue-600 bg-blue-50/70 p-4 dark:border-blue-500 dark:bg-blue-950/40">
          <div className="text-sm font-semibold">
            {SCHOOL_CATEGORY_LABELS[selectedCategory]}
          </div>
          <div className="mt-1 text-xs opacity-75">
            Enabled stages: {activeStages.join(", ")}
          </div>
        </div>

        {!selectedCategoryCheck.allowed && selectedCategoryCheck.reason && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {selectedCategoryCheck.reason}
          </p>
        )}
      </div>

      <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-2 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold mb-2">
            Assessment Weighting ({activeScheme?.name || "SBA & Exam"})
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">SBA / Class %</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEdit}
                value={sbaWeight}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setSbaWeight(val);
                  setExamWeight(100 - val);
                }}
                className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Exam %</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEdit}
                value={examWeight}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setExamWeight(val);
                  setSbaWeight(100 - val);
                }}
                className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold mb-2">
            Default Ledger Currency (GHS Default)
          </h3>
          <label className="block text-xs mb-1">Primary Display Currency</label>
          <select
            disabled={!canEdit}
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {currencies
              .filter((c) => c.enabled)
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.label} ({c.symbol})
                </option>
              ))}
          </select>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border p-4 dark:border-slate-800">
        <h3 className="text-sm font-semibold">
          Multi-Currency Exchange Rates (Rate to GHS)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b dark:border-slate-800">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Currency</th>
                <th className="py-2 pr-3">Symbol</th>
                <th className="py-2 pr-3">1 Unit = ? GHS</th>
                <th className="py-2">Active</th>
              </tr>
            </thead>
            <tbody>
              {currencies.map((curr) => {
                const isGhs = curr.code.toUpperCase() === "GHS";
                return (
                  <tr
                    key={curr.code}
                    className="border-b last:border-b-0 dark:border-slate-800"
                  >
                    <td className="py-2 pr-3 font-medium">{curr.code}</td>
                    <td className="py-2 pr-3">{curr.label}</td>
                    <td className="py-2 pr-3">{curr.symbol}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0.0001"
                        disabled={!canEdit || isGhs}
                        value={isGhs ? 1 : curr.rateToGhs}
                        onChange={(e) =>
                          handleCurrencyRateChange(curr.code, e.target.value)
                        }
                        className="w-28 rounded border px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </td>
                    <td className="py-2">
                      <input
                        type="checkbox"
                        disabled={!canEdit || isGhs}
                        checked={isGhs ? true : curr.enabled}
                        onChange={() => handleCurrencyToggle(curr.code)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-end gap-2 pt-2">
            <div>
              <label className="block text-xs mb-1">Code</label>
              <input
                type="text"
                placeholder="NGN"
                value={newCurrencyCode}
                onChange={(e) => setNewCurrencyCode(e.target.value)}
                className="w-24 rounded border px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Name</label>
              <input
                type="text"
                placeholder="Nigerian Naira"
                value={newCurrencyLabel}
                onChange={(e) => setNewCurrencyLabel(e.target.value)}
                className="w-40 rounded border px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Symbol</label>
              <input
                type="text"
                placeholder="₦"
                value={newCurrencySymbol}
                onChange={(e) => setNewCurrencySymbol(e.target.value)}
                className="w-20 rounded border px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Rate to GHS</label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={newCurrencyRate}
                onChange={(e) => setNewCurrencyRate(e.target.value)}
                className="w-28 rounded border px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={handleAddCurrency}
              className="rounded border px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Add / Update Currency
            </button>
          </div>
        )}
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Save School Settings
          </button>
        </div>
      )}
    </form>
  );
}
