import React, { useMemo, useState } from "react";
import {
  convertFromGhs,
  convertToGhs,
  formatCurrencyAmount,
  getAllowedStagesForCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  BoardingStatus,
  CurrencyCode,
  FeeStructureItem,
  SchoolCategoryId,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolStage,
} from "../types";

export interface FeeStructuresViewProps {
  schoolCategory: SchoolCategoryId;
  feeStructures: readonly FeeStructureItem[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  onAddFeeItem: (item: FeeStructureItem) => void;
  onDeleteFeeItem: (itemId: string) => void;
}

const STAGE_LABELS: Record<SchoolStage, string> = {
  creche_kg: "Creche / KG",
  primary: "Primary",
  jhs: "JHS",
  shs: "SHS",
};

export default function FeeStructuresView({
  schoolCategory,
  feeStructures,
  defaultCurrency = "GHS",
  currencies,
  userRole,
  onAddFeeItem,
  onDeleteFeeItem,
}: FeeStructuresViewProps) {
  const canEdit = ["owner", "manager"].includes(userRole);

  const allowedStages = useMemo(
    () => getAllowedStagesForCategory(schoolCategory),
    [schoolCategory],
  );

  const [name, setName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [inputCurrency, setInputCurrency] = useState<CurrencyCode>("GHS");
  const [selectedStages, setSelectedStages] = useState<SchoolStage[]>([
    ...allowedStages,
  ]);
  const [boardingStatus, setBoardingStatus] = useState<BoardingStatus | "all">(
    "all",
  );
  const [mandatory, setMandatory] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeStages = useMemo(() => {
    const filtered = selectedStages.filter((st) => allowedStages.includes(st));
    return filtered.length > 0 ? filtered : [...allowedStages];
  }, [selectedStages, allowedStages]);

  const toggleStage = (stage: SchoolStage) => {
    setSelectedStages((prev) => {
      const exists = prev.includes(stage);
      if (exists) {
        const next = prev.filter((s) => s !== stage);
        return next.length > 0 ? next : prev;
      }
      return [...prev, stage];
    });
  };

  const formatGhs = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setFeedback("Only School Owners or Managers can modify fee structures.");
      return;
    }

    const trimmedName = name.trim();
    const numericAmount = Number(amountInput);
    if (!trimmedName || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback("Enter a valid fee name and positive amount.");
      return;
    }

    const amountGhs = convertToGhs(numericAmount, inputCurrency, currencies);
    const item: FeeStructureItem = {
      id: `fee-${Date.now()}`,
      name: trimmedName,
      amountGhs,
      stages: activeStages,
      boardingStatus,
      mandatory,
    };

    onAddFeeItem(item);
    setName("");
    setAmountInput("");
    setFeedback(
      `Added fee item "${item.name}" (${formatCurrencyAmount(amountGhs, "GHS", currencies)}).`,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Fee Structures</h2>
        <p className="text-xs opacity-75">
          Tier: {SCHOOL_CATEGORY_LABELS[schoolCategory]} • Stored in GHS ledger
          units • Displayed in {defaultCurrency}
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {canEdit && (
        <form
          onSubmit={handleCreateItem}
          className="space-y-4 rounded-lg border p-4 dark:border-slate-800"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium mb-1">
                Fee Item Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Tuition, PTA Levy, ICT Lab, Feeding"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Amount *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Input Currency
              </label>
              <select
                value={inputCurrency}
                onChange={(e) => setInputCurrency(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {currencies
                  .filter((c) => c.enabled)
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium">Stages:</span>
              {allowedStages.map((st) => {
                const checked = activeStages.includes(st);
                return (
                  <label
                    key={st}
                    className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs dark:border-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStage(st)}
                    />
                    {STAGE_LABELS[st]}
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5 text-xs">
                <span>Boarding:</span>
                <select
                  value={boardingStatus}
                  onChange={(e) =>
                    setBoardingStatus(e.target.value as BoardingStatus | "all")
                  }
                  className="rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="all">All (Day & Boarding)</option>
                  <option value="day">Day Only</option>
                  <option value="boarding">Boarding Only</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={mandatory}
                  onChange={(e) => setMandatory(e.target.checked)}
                />
                Mandatory Billing
              </label>

              <button
                type="submit"
                className="rounded bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Add Fee Item
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Fee Item</th>
              <th className="p-3">Stages</th>
              <th className="p-3">Boarding</th>
              <th className="p-3">Billing</th>
              <th className="p-3">Amount ({defaultCurrency})</th>
              {canEdit && <th className="p-3 text-right">Remove</th>}
            </tr>
          </thead>
          <tbody>
            {feeStructures.map((item) => (
              <tr
                key={item.id}
                className="border-b last:border-b-0 dark:border-slate-800"
              >
                <td className="p-3 font-medium">{item.name}</td>
                <td className="p-3 text-xs">
                  {item.stages.map((s) => STAGE_LABELS[s] ?? s).join(", ")}
                </td>
                <td className="p-3 text-xs capitalize">
                  {item.boardingStatus ?? "all"}
                </td>
                <td className="p-3 text-xs">
                  {item.mandatory ? "Mandatory" : "Optional"}
                </td>
                <td className="p-3 font-semibold">
                  {formatGhs(item.amountGhs)}
                </td>
                {canEdit && (
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteFeeItem(item.id)}
                      className="rounded border px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {feeStructures.length === 0 && (
              <tr>
                <td
                  colSpan={canEdit ? 6 : 5}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No fee items configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
