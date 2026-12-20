import React, { useMemo, useState } from "react";
import {
  calculateStudentFeeSummary,
  convertFromGhs,
  convertToGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyCode,
  FeePaymentRecord,
  FeeStructureItem,
  PaymentMethod,
  SchoolClass,
  SchoolCurrencyRate,
  SchoolRole,
  StudentRecord,
} from "../types";

export interface FeePosViewProps {
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  students: readonly StudentRecord[];
  feeStructures: readonly FeeStructureItem[];
  feePayments: readonly FeePaymentRecord[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  receivedByLabel?: string;
  onRecordPayment: (payment: FeePaymentRecord) => void;
  onVoidPayment?: (paymentId: string, reason: string) => void;
}

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "Mobile Money",
  "Cash",
  "Bank Transfer",
  "Cheque",
];

export default function FeePosView({
  terms,
  classes,
  students,
  feeStructures,
  feePayments,
  defaultCurrency = "GHS",
  currencies,
  userRole,
  receivedByLabel = "bursar",
  onRecordPayment,
  onVoidPayment,
}: FeePosViewProps) {
  const canCollect = ["owner", "manager", "cashier"].includes(userRole);
  const canVoid = ["owner", "manager"].includes(userRole);

  const defaultTermId =
    terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? "term-current";
  const [selectedTermId, setSelectedTermId] = useState(defaultTermId);
  const [selectedStudentId, setSelectedStudentId] = useState(
    students[0]?.id ?? "",
  );
  const [amountInput, setAmountInput] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("Mobile Money");
  const [reference, setReference] = useState("");
  const [receiptBanner, setReceiptBanner] = useState<FeePaymentRecord | null>(
    null,
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === "active"),
    [students],
  );

  const selectedStudent = useMemo(
    () =>
      activeStudents.find((s) => s.id === selectedStudentId) ??
      activeStudents[0] ??
      null,
    [activeStudents, selectedStudentId],
  );

  const studentClass = useMemo(
    () =>
      selectedStudent
        ? classes.find((c) => c.id === selectedStudent.classId)
        : undefined,
    [selectedStudent, classes],
  );

  const feeSummary = useMemo(() => {
    if (!selectedStudent) return null;
    return calculateStudentFeeSummary(
      selectedStudent,
      studentClass,
      feeStructures,
      feePayments,
      selectedTermId,
    );
  }, [selectedStudent, studentClass, feeStructures, feePayments, selectedTermId]);

  const activeCurrencyMeta = useMemo(() => {
    const found = currencies.find(
      (c) => c.code.toUpperCase() === currency.toUpperCase(),
    );
    return (
      found ?? {
        code: currency,
        label: currency,
        symbol: `${currency} `,
        rateToGhs: 1,
        enabled: true,
      }
    );
  }, [currencies, currency]);

  const ghsEquivalentPreview = useMemo(() => {
    const val = Number(amountInput);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return convertToGhs(val, currency, currencies);
  }, [amountInput, currency, currencies]);

  const studentReceipts = useMemo(() => {
    if (!selectedStudent) return [];
    return feePayments.filter(
      (p) => p.studentId === selectedStudent.id && p.termId === selectedTermId,
    );
  }, [feePayments, selectedStudent, selectedTermId]);

  const formatDefaultMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const handleFillBalance = () => {
    if (!feeSummary) return;
    const balanceInSelectedCurrency = convertFromGhs(
      feeSummary.balanceGhs,
      currency,
      currencies,
    );
    setAmountInput(balanceInSelectedCurrency.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (!canCollect) {
      setErrorBanner("Your role does not allow recording fee payments.");
      return;
    }
    if (!selectedStudent) {
      setErrorBanner("Select a student before recording a payment.");
      return;
    }

    const numericAmount = Number(amountInput);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorBanner("Enter a valid positive payment amount.");
      return;
    }

    const rateToGhs =
      currency.toUpperCase() === "GHS"
        ? 1
        : activeCurrencyMeta.rateToGhs > 0
          ? activeCurrencyMeta.rateToGhs
          : 1;

    const amountGhs = convertToGhs(numericAmount, currency, currencies);

    const payment: FeePaymentRecord = {
      id: `pay-${Date.now()}`,
      receiptNumber: `RCP-${Date.now().toString().slice(-6)}`,
      studentId: selectedStudent.id,
      termId: selectedTermId,
      date: new Date().toISOString().slice(0, 10),
      amountPaid: roundMoney(numericAmount),
      currency,
      rateToGhs,
      amountGhs,
      paymentMethod,
      reference: reference.trim() || undefined,
      receivedBy: receivedByLabel,
    };

    onRecordPayment(payment);
    setReceiptBanner(payment);
    setAmountInput("");
    setReference("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Bursary & Fee POS</h2>
          <p className="text-xs opacity-75">
            Default Ledger Currency: {defaultCurrency} • Multi-currency payments
            normalized to GHS
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="pos-term" className="text-xs opacity-75">
            Term:
          </label>
          <select
            id="pos-term"
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.academicYear} — {t.termName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {errorBanner}
        </div>
      )}

      {receiptBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div>
            <span className="font-semibold">
              Receipt {receiptBanner.receiptNumber}
            </span>{" "}
            — Paid{" "}
            {formatCurrencyAmount(
              receiptBanner.amountPaid,
              receiptBanner.currency,
              currencies,
            )}{" "}
            ({formatCurrencyAmount(receiptBanner.amountGhs, "GHS", currencies)})
            via {receiptBanner.paymentMethod}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded border border-emerald-600 px-2.5 py-1 text-xs font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            Print Receipt
          </button>
        </div>
      )}

      {/* Student Selector & Account Summary */}
      <div className="rounded-lg border p-4 space-y-4 dark:border-slate-800">
        <div>
          <label className="block text-xs font-medium mb-1">
            Select Active Student
          </label>
          <select
            value={selectedStudent?.id ?? ""}
            onChange={(e) => {
              setSelectedStudentId(e.target.value);
              setReceiptBanner(null);
            }}
            className="w-full max-w-lg rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {activeStudents.map((stu) => {
              const cls = classes.find((c) => c.id === stu.classId);
              return (
                <option key={stu.id} value={stu.id}>
                  {stu.fullName} ({stu.admissionNumber}) — {cls?.name ?? "Unassigned"}
                </option>
              );
            })}
          </select>
        </div>

        {feeSummary && selectedStudent && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded border p-3 dark:border-slate-800">
              <div className="text-[11px] uppercase opacity-65">Gross Billed</div>
              <div className="mt-1 text-base font-semibold">
                {formatDefaultMoney(feeSummary.billedGhs)}
              </div>
            </div>
            <div className="rounded border p-3 dark:border-slate-800">
              <div className="text-[11px] uppercase opacity-65">
                Scholarship ({selectedStudent.scholarshipPercent ?? 0}%)
              </div>
              <div className="mt-1 text-base font-semibold">
                -{formatDefaultMoney(feeSummary.discountGhs)}
              </div>
            </div>
            <div className="rounded border p-3 dark:border-slate-800">
              <div className="text-[11px] uppercase opacity-65">Net Due</div>
              <div className="mt-1 text-base font-semibold">
                {formatDefaultMoney(feeSummary.netBilledGhs)}
              </div>
            </div>
            <div className="rounded border p-3 dark:border-slate-800">
              <div className="text-[11px] uppercase opacity-65">Paid to Date</div>
              <div className="mt-1 text-base font-semibold">
                {formatDefaultMoney(feeSummary.paidGhs)}
              </div>
            </div>
            <div className="rounded border p-3 dark:border-slate-800">
              <div className="text-[11px] uppercase opacity-65">
                Outstanding Balance
              </div>
              <div className="mt-1 text-base font-bold">
                {formatDefaultMoney(feeSummary.balanceGhs)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Payment Form */}
      {canCollect && selectedStudent && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border p-4 dark:border-slate-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Record Fee Payment</h3>
            {feeSummary && feeSummary.balanceGhs > 0 && (
              <button
                type="button"
                onClick={handleFillBalance}
                className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Fill Full Balance ({formatDefaultMoney(feeSummary.balanceGhs)})
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {currencies
                  .filter((c) => c.enabled)
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) — Rate: {c.rateToGhs} GHS
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Amount ({currency}) *
              </label>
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
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                MoMo / Bank Ref
              </label>
              <input
                type="text"
                placeholder="Optional reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs opacity-75">
              GHS Ledger Value:{" "}
              <span className="font-semibold">
                {formatCurrencyAmount(ghsEquivalentPreview, "GHS", currencies)}
              </span>
            </div>
            <button
              type="submit"
              className="rounded bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Issue Fee Receipt
            </button>
          </div>
        </form>
      )}

      {/* Receipts for Selected Student & Term */}
      {selectedStudent && (
        <div className="rounded-lg border p-4 space-y-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold">
            Receipts for {selectedStudent.fullName}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b dark:border-slate-800">
                  <th className="py-2 pr-3">Receipt #</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">GHS Value</th>
                  <th className="py-2 pr-3">Status</th>
                  {canVoid && onVoidPayment && (
                    <th className="py-2 text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {studentReceipts.map((rec) => (
                  <tr
                    key={rec.id}
                    className={`border-b last:border-b-0 dark:border-slate-800 ${
                      rec.voided ? "line-through opacity-55" : ""
                    }`}
                  >
                    <td className="py-2 pr-3 font-mono text-xs">
                      {rec.receiptNumber}
                    </td>
                    <td className="py-2 pr-3 text-xs">{rec.date}</td>
                    <td className="py-2 pr-3 text-xs">{rec.paymentMethod}</td>
                    <td className="py-2 pr-3 font-medium">
                      {formatCurrencyAmount(
                        rec.amountPaid,
                        rec.currency,
                        currencies,
                      )}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {formatCurrencyAmount(rec.amountGhs, "GHS", currencies)}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {rec.voided ? "Voided" : "Valid"}
                    </td>
                    {canVoid && onVoidPayment && (
                      <td className="py-2 text-right">
                        {!rec.voided && (
                          <button
                            type="button"
                            onClick={() =>
                              onVoidPayment(rec.id, "Voided at bursary desk")
                            }
                            className="rounded border px-2 py-0.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            Void
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {studentReceipts.length === 0 && (
                  <tr>
                    <td
                      colSpan={canVoid && onVoidPayment ? 7 : 6}
                      className="py-4 text-center text-sm opacity-70"
                    >
                      No receipts recorded for this student in the selected term.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
