import React, { useMemo, useState } from "react";
import {
  convertFromGhs,
  convertToGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  CurrencyCode,
  PaymentMethod,
  SchoolCurrencyRate,
  SchoolExpenseRecord,
  SchoolRole,
} from "../types";

export interface SchoolExpensesViewProps {
  expenses: readonly SchoolExpenseRecord[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  recordedByLabel?: string;
  onAddExpense: (expense: SchoolExpenseRecord) => void;
  onDeleteExpense?: (expenseId: string) => void;
}

const EXPENSE_CATEGORIES: readonly SchoolExpenseRecord["category"][] = [
  "Salaries & Allowances",
  "Utilities & Internet",
  "Teaching & Lab Supplies",
  "Repairs & Maintenance",
  "Feeding & Kitchen",
  "Transport & Fuel",
  "Other",
];

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "Cash",
  "Mobile Money",
  "Bank Transfer",
  "Cheque",
];

export default function SchoolExpensesView({
  expenses,
  defaultCurrency = "GHS",
  currencies,
  userRole,
  recordedByLabel = "bursar",
  onAddExpense,
  onDeleteExpense,
}: SchoolExpensesViewProps) {
  const canRecord = ["owner", "manager", "cashier"].includes(userRole);
  const canDelete = ["owner", "manager"].includes(userRole);

  const [category, setCategory] =
    useState<SchoolExpenseRecord["category"]>("Utilities & Internet");
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredExpenses = useMemo(() => {
    if (categoryFilter === "all") return expenses;
    return expenses.filter((exp) => exp.category === categoryFilter);
  }, [expenses, categoryFilter]);

  const totalGhs = useMemo(
    () => roundMoney(filteredExpenses.reduce((sum, e) => sum + e.amountGhs, 0)),
    [filteredExpenses],
  );

  const formatGhs = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) {
      setFeedback("Your role does not allow recording school expenses.");
      return;
    }

    const trimmedDesc = description.trim();
    const numericAmount = Number(amountInput);
    if (!trimmedDesc || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback("Enter an expense description and a positive amount.");
      return;
    }

    const rateToGhs =
      currency.toUpperCase() === "GHS"
        ? 1
        : currencies.find(
            (c) => c.code.toUpperCase() === currency.toUpperCase(),
          )?.rateToGhs ?? 1;

    const amountGhs = convertToGhs(numericAmount, currency, currencies);

    const record: SchoolExpenseRecord = {
      id: `exp-${Date.now()}`,
      voucherNumber: `VCH-${Date.now().toString().slice(-6)}`,
      date: expenseDate,
      category,
      description: trimmedDesc,
      amount: roundMoney(numericAmount),
      currency,
      rateToGhs: rateToGhs > 0 ? rateToGhs : 1,
      amountGhs,
      paymentMethod,
      recordedBy: recordedByLabel,
    };

    onAddExpense(record);
    setDescription("");
    setAmountInput("");
    setFeedback(`Recorded expense voucher ${record.voucherNumber}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">School Expenses & Cashbook</h2>
          <p className="text-xs opacity-75">
            {filteredExpenses.length} voucher(s) • Total Outflow:{" "}
            <span className="font-semibold">{formatGhs(totalGhs)}</span>
          </p>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All Categories</option>
          {EXPENSE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {canRecord && (
        <form
          onSubmit={handleSubmit}
          className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as SchoolExpenseRecord["category"])
              }
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">
              Description *
            </label>
            <input
              type="text"
              required
              placeholder="e.g., ECG prepaid units, stationery, generator fuel"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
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
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {currencies
                .filter((c) => c.enabled)
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Date</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod)
              }
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4 flex items-end justify-end">
            <button
              type="submit"
              className="rounded bg-blue-600 px-5 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Record Expense Voucher
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Voucher</th>
              <th className="p-3">Date</th>
              <th className="p-3">Category</th>
              <th className="p-3">Description</th>
              <th className="p-3">Amount</th>
              <th className="p-3">GHS Value</th>
              {canDelete && onDeleteExpense && (
                <th className="p-3 text-right">Remove</th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map((exp) => (
              <tr
                key={exp.id}
                className="border-b last:border-b-0 dark:border-slate-800"
              >
                <td className="p-3 font-mono text-xs">{exp.voucherNumber}</td>
                <td className="p-3 text-xs">{exp.date}</td>
                <td className="p-3 text-xs">{exp.category}</td>
                <td className="p-3">{exp.description}</td>
                <td className="p-3 font-medium">
                  {formatCurrencyAmount(exp.amount, exp.currency, currencies)}
                </td>
                <td className="p-3 text-xs">
                  {formatCurrencyAmount(exp.amountGhs, "GHS", currencies)}
                </td>
                {canDelete && onDeleteExpense && (
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      className="rounded border px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {filteredExpenses.length === 0 && (
              <tr>
                <td
                  colSpan={canDelete && onDeleteExpense ? 7 : 6}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No expenses recorded for this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
