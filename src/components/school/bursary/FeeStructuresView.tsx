import { useMemo, useState, type FormEvent } from "react";
import {
  convertFromGhs,
  convertToGhs,
  formatCurrencyAmount,
  getAllowedStagesForCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  AcademicTerm,
  BoardingStatus,
  CurrencyCode,
  FeeStructureItem,
  SchoolCategoryId,
  SchoolClass,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolStage,
} from "../types";

const STAGE_LABELS: Record<SchoolStage, string> = {
  creche_kg: "Creche / KG", primary: "Primary", jhs: "JHS", shs: "SHS",
};

export interface FeeStructuresViewProps {
  schoolCategory: SchoolCategoryId;
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  feeStructures: readonly FeeStructureItem[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  onSaveFeeItem: (item: FeeStructureItem) => void;
  onDeleteFeeItem: (itemId: string) => void;
}

export default function FeeStructuresView({
  schoolCategory, terms, classes, feeStructures, defaultCurrency = "GHS", currencies,
  userRole, onSaveFeeItem, onDeleteFeeItem,
}: FeeStructuresViewProps) {
  const canEdit = ["owner", "manager"].includes(userRole);
  const allowedStages = getAllowedStagesForCategory(schoolCategory);
  const defaultTerm = terms.find((term) => term.isCurrent) ?? terms[0];
  const [editingId, setEditingId] = useState("");
  const [name, setName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [inputCurrency, setInputCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [selectedStages, setSelectedStages] = useState<SchoolStage[]>(allowedStages);
  const [selectedTermId, setSelectedTermId] = useState(defaultTerm?.id || "");
  const [repeatAllTerms, setRepeatAllTerms] = useState(false);
  const [chargeByClass, setChargeByClass] = useState(false);
  const [classAmounts, setClassAmounts] = useState<Record<string, string>>({});
  const [boardingStatus, setBoardingStatus] = useState<BoardingStatus | "all">("all");
  const [mandatory, setMandatory] = useState(true);
  const [feedback, setFeedback] = useState("");

  const selectedTerm = terms.find((term) => term.id === selectedTermId);
  const sameYearTerms = useMemo(
    () => selectedTerm ? [...terms].filter((term) => term.academicYear === selectedTerm.academicYear).sort((a, b) => a.startDate.localeCompare(b.startDate)) : [],
    [terms, selectedTerm],
  );
  const applicableClasses = useMemo(
    () => classes.filter((cls) => cls.active && selectedStages.includes(cls.stage)),
    [classes, selectedStages],
  );
  const formatGhs = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const reset = () => {
    setEditingId(""); setName(""); setAmountInput(""); setSelectedStages(allowedStages);
    setSelectedTermId(defaultTerm?.id || ""); setRepeatAllTerms(false); setChargeByClass(false);
    setClassAmounts({}); setBoardingStatus("all"); setMandatory(true);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit) return setFeedback("Only owners and managers can modify fee structures.");
    if (!name.trim() || selectedStages.length === 0) return setFeedback("Enter a fee name and choose at least one school stage.");
    const termIds = repeatAllTerms ? sameYearTerms.map((term) => term.id) : selectedTermId ? [selectedTermId] : [];
    if (termIds.length === 0) return setFeedback("Create an academic term before assigning a fee.");
    if (repeatAllTerms && sameYearTerms.length !== 3) return setFeedback("Set up all three terms for this academic year first, then apply the fee to all three.");

    let amountGhs = 0;
    let classAmountsGhs: Record<string, number> | undefined;
    if (chargeByClass) {
      classAmountsGhs = {};
      for (const cls of applicableClasses) {
        const value = Number(classAmounts[cls.id]);
        if (!Number.isFinite(value) || value <= 0) return setFeedback(`Enter a positive amount for ${cls.name}.`);
        classAmountsGhs[cls.id] = convertToGhs(value, inputCurrency, currencies);
      }
      if (Object.keys(classAmountsGhs).length === 0) return setFeedback("Add active classes for the selected stages before using per-class pricing.");
      amountGhs = Math.min(...Object.values(classAmountsGhs));
    } else {
      const value = Number(amountInput);
      if (!Number.isFinite(value) || value <= 0) return setFeedback("Enter a positive fee amount.");
      amountGhs = convertToGhs(value, inputCurrency, currencies);
    }

    onSaveFeeItem({
      id: editingId || `fee-${Date.now()}`, name: name.trim(), amountGhs,
      stages: selectedStages, termIds, ...(classAmountsGhs ? { classAmountsGhs } : {}),
      boardingStatus, mandatory,
    });
    setFeedback(`${name.trim()} saved for ${termIds.length} term${termIds.length === 1 ? "" : "s"}.`);
    reset();
  };

  const edit = (item: FeeStructureItem) => {
    setEditingId(item.id); setName(item.name); setSelectedStages(item.stages);
    setBoardingStatus(item.boardingStatus || "all"); setMandatory(item.mandatory);
    setSelectedTermId(item.termIds?.[0] || defaultTerm?.id || "");
    const years = new Set((item.termIds || []).map((id) => terms.find((term) => term.id === id)?.academicYear).filter(Boolean));
    setRepeatAllTerms(Boolean(item.termIds?.length === 3 && years.size === 1));
    if (item.classAmountsGhs) {
      setChargeByClass(true);
      setClassAmounts(Object.fromEntries(Object.entries(item.classAmountsGhs).map(([id, amount]) => [id, String(convertFromGhs(amount, inputCurrency, currencies))])));
    } else {
      setChargeByClass(false); setAmountInput(String(convertFromGhs(item.amountGhs, inputCurrency, currencies)));
    }
    setFeedback("");
  };

  return <section className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">Bursary setup</p><h2 className="mt-1 text-2xl font-semibold">Fee structures by term</h2><p className="mt-1 max-w-2xl text-sm opacity-70">Set fees for selected school stages and terms. Use class pricing when each class has a different rate.</p></div><div className="rounded-xl border bg-white px-4 py-3 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900"><b>{feeStructures.length}</b><span className="ml-2 opacity-65">fee items</span></div></header>
    <div className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">School category</p><p className="mt-1 font-semibold">{SCHOOL_CATEGORY_LABELS[schoolCategory]}</p></article><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">Academic terms</p><p className="mt-1 font-semibold">{terms.length} configured</p></article><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">Ledger currency</p><p className="mt-1 font-semibold">GHS · displayed in {defaultCurrency}</p></article></div>
    {feedback && <p role="status" className="rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm text-cyan-950 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100">{feedback}</p>}
    {canEdit && <form onSubmit={save} className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between"><div><h3 className="font-semibold">{editingId ? "Edit fee item" : "Create a fee item"}</h3><p className="mt-1 text-xs opacity-65">Amounts are stored in GHS for consistent billing.</p></div>{editingId && <button type="button" onClick={reset} className="text-xs underline">Cancel edit</button>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs font-medium lg:col-span-2">Fee name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Tuition, PTA levy, ICT, feeding" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label><label className="text-xs font-medium">Charge currency<select value={inputCurrency} onChange={(e) => setInputCurrency(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{currencies.filter((currency) => currency.enabled).map((currency) => <option key={currency.code} value={currency.code}>{currency.code} · {currency.label}</option>)}</select></label><label className="flex items-end gap-2 rounded-lg border px-3 py-2 text-xs dark:border-slate-700"><input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} /><span><b>Mandatory fee</b><span className="block opacity-65">Included in balances and debtors</span></span></label></div>
      <fieldset><legend className="mb-2 text-xs font-semibold">Applies to school stages</legend><div className="flex flex-wrap gap-2">{allowedStages.map((stage) => <label key={stage} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm dark:border-slate-700"><input type="checkbox" checked={selectedStages.includes(stage)} onChange={(e) => setSelectedStages((prev) => e.target.checked ? [...prev, stage] : prev.filter((value) => value !== stage))} />{STAGE_LABELS[stage]}</label>)}</div></fieldset>
      <div className="grid gap-4 lg:grid-cols-2"><fieldset className="rounded-xl border p-4 dark:border-slate-700"><legend className="px-1 text-xs font-semibold">Terms to bill</legend>{terms.length === 0 ? <p className="text-sm text-amber-700">Add academic terms before creating fee structures.</p> : <><label className="block text-xs font-medium">Academic year / term<select value={selectedTermId} onChange={(e) => { setSelectedTermId(e.target.value); setRepeatAllTerms(false); }} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950">{terms.map((term) => <option key={term.id} value={term.id}>{term.academicYear} · {term.termName}</option>)}</select></label><label className="mt-3 flex items-start gap-2 rounded-lg bg-cyan-50 p-3 text-sm dark:bg-cyan-950/30"><input type="checkbox" checked={repeatAllTerms} onChange={(e) => setRepeatAllTerms(e.target.checked)} className="mt-0.5" /><span><b>Same fee in all three terms</b><span className="mt-0.5 block text-xs opacity-70">Applies this fee amount to every term in the selected academic year ({sameYearTerms.length} currently configured).</span></span></label>{repeatAllTerms && sameYearTerms.length !== 3 && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Configure exactly three terms for this year first. Use the Academic Terms page.</p>}</>}</fieldset><fieldset className="rounded-xl border p-4 dark:border-slate-700"><legend className="px-1 text-xs font-semibold">Class pricing</legend><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={chargeByClass} onChange={(e) => setChargeByClass(e.target.checked)} className="mt-0.5" /><span><b>Charge a different amount by class</b><span className="mt-0.5 block text-xs opacity-70">Choose an amount for each active class in the selected stages.</span></span></label>{chargeByClass ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{applicableClasses.map((cls) => <label key={cls.id} className="text-xs font-medium">{cls.name}{cls.stream ? ` · ${cls.stream}` : ""}<div className="mt-1 flex items-center gap-2"><span className="text-xs opacity-60">{inputCurrency}</span><input type="number" min="0.01" step="0.01" value={classAmounts[cls.id] || ""} onChange={(e) => setClassAmounts((prev) => ({ ...prev, [cls.id]: e.target.value }))} className="w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950" /></div></label>)}{applicableClasses.length === 0 && <p className="text-xs opacity-65">Add active classes for the selected stages first.</p>}</div> : <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Amount<input type="number" min="0.01" step="0.01" required value={amountInput} onChange={(e) => setAmountInput(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950" /></label><label className="text-xs font-medium">Boarding scope<select value={boardingStatus} onChange={(e) => setBoardingStatus(e.target.value as BoardingStatus | "all")} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-950"><option value="all">All students</option><option value="day">Day students</option><option value="boarding">Boarding students</option></select></label></div>}</fieldset></div>
      <button className="rounded-lg bg-cyan-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700">{editingId ? "Save fee structure" : "Add fee structure"}</button>
    </form>}
    <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide opacity-65 dark:border-slate-800"><th className="p-3">Fee item</th><th className="p-3">Term(s)</th><th className="p-3">Stages / classes</th><th className="p-3">Boarding</th><th className="p-3">Billing</th><th className="p-3">Amount</th>{canEdit && <th className="p-3 text-right">Actions</th>}</tr></thead><tbody>{feeStructures.map((item) => { const itemTerms = item.termIds?.length ? item.termIds.map((id) => terms.find((term) => term.id === id)).filter(Boolean) : []; const classPricing = item.classAmountsGhs ? Object.entries(item.classAmountsGhs).map(([id, amount]) => `${classes.find((cls) => cls.id === id)?.name || id}: ${formatGhs(amount)}`).join(" · ") : "All classes"; return <tr key={item.id} className="border-b last:border-0 dark:border-slate-800"><td className="p-3 font-semibold">{item.name}</td><td className="p-3 text-xs">{item.termIds?.length ? itemTerms.map((term) => term?.termName).join(", ") : "All terms"}{itemTerms.length > 0 && <span className="block opacity-60">{itemTerms[0]?.academicYear}</span>}</td><td className="p-3 text-xs"><div>{item.stages.map((stage) => STAGE_LABELS[stage]).join(", ")}</div><div className="mt-1 opacity-65">{classPricing}</div></td><td className="p-3 text-xs">{item.boardingStatus || "all"}</td><td className="p-3 text-xs">{item.mandatory ? "Mandatory" : "Optional"}</td><td className="p-3 text-xs font-semibold">{item.classAmountsGhs ? "Per class" : formatGhs(item.amountGhs)}</td>{canEdit && <td className="space-x-2 p-3 text-right"><button type="button" onClick={() => edit(item)} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700">Edit</button><button type="button" onClick={() => onDeleteFeeItem(item.id)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs text-rose-700 dark:border-rose-900 dark:text-rose-300">Delete</button></td>}</tr>; })}{feeStructures.length === 0 && <tr><td colSpan={canEdit ? 7 : 6} className="p-10 text-center opacity-65">No fee items yet. Create a term and then configure fees by stage or class.</td></tr>}</tbody></table></div>
  </section>;
}
