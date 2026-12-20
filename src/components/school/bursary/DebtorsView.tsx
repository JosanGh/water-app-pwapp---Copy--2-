import { useMemo, useState } from "react";
import {
  calculateStudentFeeSummary,
  convertFromGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyCode,
  FeePaymentRecord,
  FeeStructureItem,
  GuardianContact,
  SchoolClass,
  SchoolCurrencyRate,
  StudentRecord,
} from "../types";

export interface DebtorsViewProps {
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  students: readonly StudentRecord[];
  guardians: readonly GuardianContact[];
  feeStructures: readonly FeeStructureItem[];
  feePayments: readonly FeePaymentRecord[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  onCollectForStudent?: (studentId: string) => void;
}

export default function DebtorsView({
  terms,
  classes,
  students,
  guardians,
  feeStructures,
  feePayments,
  defaultCurrency = "GHS",
  currencies,
  onCollectForStudent,
}: DebtorsViewProps) {
  const defaultTermId =
    terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? "term-current";
  const [selectedTermId, setSelectedTermId] = useState(defaultTermId);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes],
  );
  const guardianMap = useMemo(
    () => new Map(guardians.map((g) => [g.id, g])),
    [guardians],
  );

  const debtorRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((stu) => stu.status === "active")
      .filter((stu) => classFilter === "all" || stu.classId === classFilter)
      .map((stu) => {
        const cls = classMap.get(stu.classId);
        const summary = calculateStudentFeeSummary(
          stu,
          cls,
          feeStructures,
          feePayments,
          selectedTermId,
        );
        const primaryGuardian = stu.guardianIds[0]
          ? guardianMap.get(stu.guardianIds[0])
          : undefined;
        return {
          student: stu,
          className: cls?.name ?? "Unassigned",
          guardianName: primaryGuardian?.fullName ?? "—",
          guardianPhone: primaryGuardian?.phone ?? "",
          ...summary,
        };
      })
      .filter((row) => row.balanceGhs > 0)
      .filter((row) => {
        if (!q) return true;
        return (
          row.student.fullName.toLowerCase().includes(q) ||
          row.student.admissionNumber.toLowerCase().includes(q) ||
          row.guardianName.toLowerCase().includes(q) ||
          row.guardianPhone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.balanceGhs - a.balanceGhs);
  }, [
    students,
    classFilter,
    searchQuery,
    classMap,
    guardianMap,
    feeStructures,
    feePayments,
    selectedTermId,
  ]);

  const totalOutstandingGhs = useMemo(
    () => roundMoney(debtorRows.reduce((sum, r) => sum + r.balanceGhs, 0)),
    [debtorRows],
  );

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Debtors & Fee Arrears</h2>
          <p className="text-xs opacity-75">
            {debtorRows.length} student(s) with unpaid balance • Total Due:{" "}
            <span className="font-semibold">
              {formatMoney(totalOutstandingGhs)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="debtors-term" className="text-xs opacity-75">
            Term:
          </label>
          <select
            id="debtors-term"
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 dark:border-slate-800">
        <input
          type="search"
          placeholder="Search student, admission ID, or guardian..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="min-w-[220px] flex-1 rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All Classes</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
              {cls.stream ? ` (${cls.stream})` : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Debtors Table */}
      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Student</th>
              <th className="p-3">Class</th>
              <th className="p-3">Guardian</th>
              <th className="p-3">Net Billed</th>
              <th className="p-3">Paid</th>
              <th className="p-3">Balance Due</th>
              {onCollectForStudent && <th className="p-3 text-right">POS</th>}
            </tr>
          </thead>
          <tbody>
            {debtorRows.map((row) => (
              <tr
                key={row.student.id}
                className="border-b last:border-b-0 dark:border-slate-800"
              >
                <td className="p-3">
                  <div className="font-medium">{row.student.fullName}</div>
                  <div className="text-xs opacity-70">
                    {row.student.admissionNumber}
                  </div>
                </td>
                <td className="p-3">{row.className}</td>
                <td className="p-3 text-xs">
                  <div className="font-medium">{row.guardianName}</div>
                  {row.guardianPhone && (
                    <div className="opacity-75">{row.guardianPhone}</div>
                  )}
                </td>
                <td className="p-3">{formatMoney(row.netBilledGhs)}</td>
                <td className="p-3">{formatMoney(row.paidGhs)}</td>
                <td className="p-3 font-bold">{formatMoney(row.balanceGhs)}</td>
                {onCollectForStudent && (
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => onCollectForStudent(row.student.id)}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Collect Fee
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {debtorRows.length === 0 && (
              <tr>
                <td
                  colSpan={onCollectForStudent ? 7 : 6}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No outstanding fee balances for the selected term and filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
