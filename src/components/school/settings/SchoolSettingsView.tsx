import React, { useEffect, useMemo, useState } from "react";
import {
  canSelectSchoolCategory,
  DEFAULT_CURRENCIES,
  getAllowedStagesForCategory,
  SCHOOL_CATEGORY_LABELS,
  getGradingSchemeForStage,
} from "../engine";
import type {
  CurrencyCode,
  GradingScheme,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolSettings,
  SchoolStage,
} from "../types";
import { readSchoolImage } from "../imageTools";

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
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl || "");
  const [idCardAccentColor, setIdCardAccentColor] = useState(settings.idCardAccentColor || "#0e7490");
  const [motto, setMotto] = useState(settings.motto || "");
  const [headteacherName, setHeadteacherName] = useState(
    settings.headteacherName || "",
  );
  const [contactPhone, setContactPhone] = useState(
    settings.contactPhone || "",
  );
  const [address, setAddress] = useState(settings.address || "");
  const [timeZone, setTimeZone] = useState(settings.timeZone || "Africa/Accra");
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

  const [selectedGradingStage, setSelectedGradingStage] = useState<SchoolStage>(
    settings.gradingSchemes.find((scheme) => scheme.id === settings.activeGradingSchemeId)?.stage || "primary",
  );
  const activeScheme: GradingScheme = useMemo(
    () => getGradingSchemeForStage(settings.gradingSchemes, settings.activeGradingSchemeId, selectedGradingStage),
    [settings.gradingSchemes, settings.activeGradingSchemeId, selectedGradingStage],
  );
  const [gradeBands, setGradeBands] = useState(activeScheme.bands);
  useEffect(() => {
    setGradeBands(activeScheme.bands.map((band) => ({ ...band })));
    setSbaWeight(activeScheme.sbaWeightPercent);
    setExamWeight(activeScheme.examWeightPercent);
  }, [activeScheme.id, activeScheme.bands, activeScheme.sbaWeightPercent, activeScheme.examWeightPercent]);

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
              rateToGhs: code.toUpperCase() === "GHS" ? 1 : Number(parsed.toFixed(4)),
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
      rateToGhs: code === "GHS" ? 1 : Number(rate.toFixed(4)),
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

    const effectiveSbaWeight = activeScheme.mode === "proficiency" ? 100 : sbaWeight;
    const effectiveExamWeight = activeScheme.mode === "proficiency" ? 0 : examWeight;
    const orderedBands = [...gradeBands].sort((left, right) => left.minPercent - right.minPercent);
    const rangesValid = orderedBands.length > 0
      && orderedBands[0].minPercent === 0
      && orderedBands[orderedBands.length - 1].maxPercent === 100
      && orderedBands.every((band, index) => band.code.trim() && band.label.trim() && Number.isFinite(band.minPercent) && Number.isFinite(band.maxPercent) && band.minPercent <= band.maxPercent && (index === 0 || Math.abs(band.minPercent - (orderedBands[index - 1].maxPercent + 0.01)) < 0.011));
    if (!rangesValid) {
      setStatusMessage("Grade bands must have a label and code and cover 0–100 without gaps or overlaps.");
      return;
    }
    const totalWeight = effectiveSbaWeight + effectiveExamWeight;
    const normalizedSba =
      totalWeight > 0 ? Math.round((effectiveSbaWeight / totalWeight) * 100) : 30;
    const normalizedExam = 100 - normalizedSba;

    onSaveSettings(
      (prev) => {
        const updatedSchemes = prev.gradingSchemes.map((scheme) =>
          scheme.id === activeScheme.id
            ? {
                ...scheme,
                stage: selectedGradingStage,
                bands: gradeBands.map((band) => ({ ...band })),
                sbaWeightPercent: normalizedSba,
                examWeightPercent: normalizedExam,
              }
            : scheme,
        );

        return {
          ...prev,
          schoolName: schoolName.trim() || prev.schoolName,
          logoDataUrl: logoDataUrl || undefined,
          idCardAccentColor,
          motto: motto.trim(),
          headteacherName: headteacherName.trim(),
          contactPhone: contactPhone.trim(),
          address: address.trim(),
          timeZone,
          category: selectedCategory,
          defaultCurrency,
          currencies,
          activeGradingSchemeId: activeScheme.id,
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
        <div className="md:col-span-2">
          <label className="block text-xs font-medium mb-2">School crest or logo <span className="opacity-60">(max 500 KB after compression)</span></label>
          <div className="flex flex-wrap items-center gap-4">
            {logoDataUrl ? <img src={logoDataUrl} alt="School logo preview" className="h-20 w-20 rounded-xl border bg-white object-contain p-1" /> : <div className="flex h-20 w-20 items-center justify-center rounded-xl border bg-slate-50 text-xs opacity-60 dark:bg-slate-900">No logo</div>}
            <div><input type="file" accept="image/*" disabled={!canEdit} onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; try { setLogoDataUrl(await readSchoolImage(file)); setStatusMessage("School logo is ready. Save settings to apply it across the workspace."); } catch (error) { setStatusMessage(error instanceof Error ? error.message : "Could not load school logo."); } }} className="max-w-full text-xs" />{logoDataUrl && <button type="button" disabled={!canEdit} onClick={() => setLogoDataUrl("")} className="ml-3 text-xs underline">Remove logo</button>}<p className="mt-1 text-xs opacity-65">The logo appears in the School workspace header and student ID cards.</p></div>
          </div>
        </div>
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
        <div>
          <label className="block text-xs font-medium mb-1">Workspace time zone</label>
          <input
            type="text"
            required
            disabled={!canEdit}
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
            placeholder="Africa/Accra"
            list="school-time-zones"
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <datalist id="school-time-zones">
            <option value="Africa/Accra" />
            <option value="Africa/Lagos" />
            <option value="UTC" />
            <option value="Europe/London" />
            <option value="America/New_York" />
          </datalist>
          <p className="mt-1 text-[11px] opacity-65">Use a valid IANA time zone; scheduled messages use this setting.</p>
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
        <label className="text-xs font-medium">ID card accent color<input type="color" disabled={!canEdit} value={idCardAccentColor} onChange={(event) => setIdCardAccentColor(event.target.value)} className="mt-1 block h-10 w-20 cursor-pointer rounded border p-1 dark:border-slate-700" /><span className="mt-1 block font-normal opacity-65">Used on each student ID card.</span></label>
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
            Grading for each level
          </h3>
          <label className="mb-3 block text-xs font-medium">School level<select disabled={!canEdit} value={selectedGradingStage} onChange={(event) => setSelectedGradingStage(event.target.value as SchoolStage)} className="mt-1 w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"><option value="creche_kg">Creche / KG</option><option value="primary">Primary</option><option value="jhs">JHS</option><option value="shs">SHS</option></select></label>
          <p className="mb-2 text-xs opacity-65">Current scheme: {activeScheme.name}. Owners can change the grade labels and score ranges below.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs mb-1">SBA / Class %</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canEdit || activeScheme.mode === "proficiency"}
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
                disabled={!canEdit || activeScheme.mode === "proficiency"}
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
        <div><h3 className="text-sm font-semibold">Editable grade bands · {activeScheme.name}</h3><p className="mt-1 text-xs opacity-65">Change the code, label, score range, report remark, and pass status. Each band uses a 0–100 weighted score internally; KG reports show proficiency labels without percentages.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead><tr className="border-b dark:border-slate-800"><th className="p-2">Code</th><th className="p-2">Grade label</th><th className="p-2">Minimum</th><th className="p-2">Maximum</th><th className="p-2">Report remark</th><th className="p-2">Pass</th></tr></thead><tbody>{gradeBands.map((band, index) => <tr key={band.id} className="border-b last:border-0 dark:border-slate-800"><td className="p-2"><input disabled={!canEdit} value={band.code} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, code: event.target.value } : item))} className="w-16 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-900" /></td><td className="p-2"><input disabled={!canEdit} value={band.label} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, label: event.target.value } : item))} className="w-44 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-900" /></td><td className="p-2"><input type="number" min="0" max="100" step="0.01" disabled={!canEdit} value={band.minPercent} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, minPercent: Number(event.target.value) } : item))} className="w-20 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-900" /></td><td className="p-2"><input type="number" min="0" max="100" step="0.01" disabled={!canEdit} value={band.maxPercent} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, maxPercent: Number(event.target.value) } : item))} className="w-20 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-900" /></td><td className="p-2"><input disabled={!canEdit} value={band.remark} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, remark: event.target.value } : item))} className="w-56 rounded border px-2 py-1 dark:border-slate-700 dark:bg-slate-900" /></td><td className="p-2"><input type="checkbox" disabled={!canEdit} checked={band.isPass} onChange={(event) => setGradeBands((current) => current.map((item, row) => row === index ? { ...item, isPass: event.target.checked } : item))} /></td></tr>)}</tbody></table></div>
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
                        step="0.0001"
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
