import React, { useMemo, useState } from "react";
import {
  convertFromGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  CurrencyCode,
  PayrollRunEntry,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolStaffCategory,
  StaffMember,
} from "../types";

export interface PayrollViewProps {
  staff: readonly StaffMember[];
  payrollEntries: readonly PayrollRunEntry[];
  defaultCurrency?: CurrencyCode;
  currencies: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  showStaffForm?: boolean;
  onAddStaffMember: (member: StaffMember) => void;
  onGeneratePayrollRun: (
    periodLabel: string,
    entries: PayrollRunEntry[],
  ) => void;
  onMarkPayrollPaid: (entryId: string) => void;
}

export default function PayrollView({
  staff,
  payrollEntries,
  defaultCurrency = "GHS",
  currencies,
  userRole,
  showStaffForm = true,
  onAddStaffMember,
  onGeneratePayrollRun,
  onMarkPayrollPaid,
}: PayrollViewProps) {
  const canManage = ["owner", "manager"].includes(userRole);

  const currentPeriod = useMemo(
    () => new Date().toISOString().slice(0, 7), // YYYY-MM
    [],
  );
  const [periodLabel, setPeriodLabel] = useState(currentPeriod);

  // Add staff form
  const [fullName, setFullName] = useState("");
  const [staffCode, setStaffCode] = useState("");
  const [staffCategory, setStaffCategory] = useState<SchoolStaffCategory>("teacher");
  const [jobTitle, setJobTitle] = useState("Class Teacher");
  const [phone, setPhone] = useState("");
  const [baseSalaryGhs, setBaseSalaryGhs] = useState("1500");
  const [allowancesGhs, setAllowancesGhs] = useState("200");
  const [deductionsGhs, setDeductionsGhs] = useState("100");
  const [notice, setNotice] = useState<string | null>(null);

  const activeStaff = useMemo(
    () => staff.filter((member) => member.active),
    [staff],
  );

  const periodEntries = useMemo(
    () => payrollEntries.filter((entry) => entry.periodLabel === periodLabel),
    [payrollEntries, periodLabel],
  );

  const totalPeriodNetGhs = useMemo(
    () => roundMoney(periodEntries.reduce((sum, e) => sum + e.netPayGhs, 0)),
    [periodEntries],
  );

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      setNotice("Only School Owners or Managers can add staff records.");
      return;
    }
    const trimmedName = fullName.trim();
    if (!trimmedName) return;

    const base = Math.max(0, Number(baseSalaryGhs) || 0);
    const allow = Math.max(0, Number(allowancesGhs) || 0);
    const ded = Math.max(0, Number(deductionsGhs) || 0);

    const member: StaffMember = {
      id: `stf-${Date.now()}`,
      staffCode:
        staffCode.trim() || `STF-${String(staff.length + 1).padStart(3, "0")}`,
      fullName: trimmedName,
      staffCategory,
      jobTitle: jobTitle.trim() || "Staff",
      phone: phone.trim(),
      baseSalaryGhs: roundMoney(base),
      allowancesGhs: roundMoney(allow),
      deductionsGhs: roundMoney(ded),
      active: true,
    };

    onAddStaffMember(member);
    setFullName("");
    setStaffCode("");
    setPhone("");
    setNotice(`Added staff member ${member.fullName} (${member.staffCode}).`);
  };

  const handleGenerateRun = () => {
    if (!canManage || activeStaff.length === 0) return;

    const existingForPeriod = new Set(
      periodEntries.map((entry) => entry.staffId),
    );
    const generated: PayrollRunEntry[] = [];

    for (const member of activeStaff) {
      if (existingForPeriod.has(member.id)) continue;
      const gross = roundMoney(member.baseSalaryGhs + member.allowancesGhs);
      const ded = roundMoney(member.deductionsGhs);
      const net = roundMoney(Math.max(0, gross - ded));

      generated.push({
        id: `payrun-${periodLabel}-${member.id}-${Date.now()}`,
        staffId: member.id,
        periodLabel,
        grossGhs: gross,
        deductionsGhs: ded,
        netPayGhs: net,
        status: "draft",
      });
    }

    if (generated.length === 0) {
      setNotice(`Payroll entries for ${periodLabel} are already generated.`);
      return;
    }

    onGeneratePayrollRun(periodLabel, generated);
    setNotice(
      `Generated ${generated.length} payroll entry/entries for ${periodLabel} in GHS.`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Payroll runs (GHS)</h2>
          <p className="text-xs opacity-75">
            Period: {periodLabel} • Total Net Payroll:{" "}
            <span className="font-semibold">{formatMoney(totalPeriodNetGhs)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="payroll-period" className="text-xs opacity-75">
            Pay Period:
          </label>
          <input
            id="payroll-period"
            type="month"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          {canManage && activeStaff.length > 0 && (
            <button
              type="button"
              onClick={handleGenerateRun}
              className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Run Payroll ({periodLabel})
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {canManage && periodEntries.length === 0 && (
        <section className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4 dark:border-cyan-950 dark:bg-cyan-950/20">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Active staff ready for this run</h3>
              <p className="mt-1 text-xs opacity-75">{activeStaff.length ? `${activeStaff.length} active staff record(s) will be included when you generate ${periodLabel}.` : "No active staff records found. Add or reactivate staff in Staff Directory."}</p>
            </div>
            {activeStaff.length > 0 && <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold dark:bg-slate-900">{activeStaff.length} ready</span>}
          </div>
          {activeStaff.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{activeStaff.map((member) => { const gross = roundMoney(member.baseSalaryGhs + member.allowancesGhs); const deductions = roundMoney(member.deductionsGhs); return <article key={member.id} className="rounded-xl border border-cyan-100 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900"><div className="font-semibold">{member.fullName}</div><div className="mt-0.5 text-xs opacity-65">{member.staffCode} · {member.jobTitle || member.staffCategory || member.role}</div><div className="mt-2 flex justify-between gap-2 text-xs"><span>Gross {formatMoney(gross)}</span><span>Net <b>{formatMoney(Math.max(0, gross - deductions))}</b></span></div></article>; })}</div>}
        </section>
      )}

      {/* Add Staff Form */}
      {canManage && showStaffForm && (
        <form
          onSubmit={handleAddStaff}
          className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">
              Staff Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Akosua Serwaa"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Staff category</label>
            <select
              value={staffCategory}
              onChange={(e) => setStaffCategory(e.target.value as SchoolStaffCategory)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="teacher">Teacher</option>
              <option value="manager">Manager / Head</option>
              <option value="cashier">Cashier / Bursar</option>
              <option value="support_staff">Support Staff</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Job Title</label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Base Salary (GHS)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={baseSalaryGhs}
              onChange={(e) => setBaseSalaryGhs(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Allowances (GHS)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={allowancesGhs}
              onChange={(e) => setAllowancesGhs(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Deductions (GHS)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={deductionsGhs}
              onChange={(e) => setDeductionsGhs(e.target.value)}
              className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Add Staff
            </button>
          </div>
        </form>
      )}

      {/* Payroll Run Table for Selected Period */}
      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Staff Member</th>
              <th className="p-3">Role / Title</th>
              <th className="p-3">Gross</th>
              <th className="p-3">Deductions</th>
              <th className="p-3">Net Pay</th>
              <th className="p-3">Status</th>
              {canManage && <th className="p-3 text-right">Disburse</th>}
            </tr>
          </thead>
          <tbody>
            {periodEntries.map((entry) => {
              const member = staff.find((s) => s.id === entry.staffId);
              return (
                <tr
                  key={entry.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-3">
                    <div className="font-medium">
                      {member?.fullName ?? entry.staffId}
                    </div>
                    {member?.staffCode && (
                      <div className="text-xs opacity-70">
                        {member.staffCode}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-xs">
                    {member?.jobTitle ?? member?.role ?? "—"}
                  </td>
                  <td className="p-3">{formatMoney(entry.grossGhs)}</td>
                  <td className="p-3">{formatMoney(entry.deductionsGhs)}</td>
                  <td className="p-3 font-bold">
                    {formatMoney(entry.netPayGhs)}
                  </td>
                  <td className="p-3 text-xs capitalize">{entry.status}</td>
                  {canManage && (
                    <td className="p-3 text-right">
                      {entry.status !== "paid" ? (
                        <button
                          type="button"
                          onClick={() => onMarkPayrollPaid(entry.id)}
                          className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <span className="text-xs opacity-60">
                          {entry.paidDate || "Paid"}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {periodEntries.length === 0 && (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No payroll entries generated for {periodLabel} yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
