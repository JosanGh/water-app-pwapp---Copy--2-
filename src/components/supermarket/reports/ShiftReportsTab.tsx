import { memo, useMemo, useState, type FormEvent } from "react";
import { Printer, Lock } from "lucide-react";
import { fmtGHS, todayISO } from "../../../lib/helpers.js";
import {
  analyzeInventory,
  computeShiftReconciliation,
  roundMoney,
} from "../engine";
import type {
  SupermarketProduct,
  SupermarketSale,
  SupermarketShift,
} from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface ShiftReportsTabProps {
  products: SupermarketProduct[];
  sales: SupermarketSale[];
  debtPayments: Array<{ date: string; amount: number; method: string }>;
  expenses: Array<{ date: string; amount: number }>;
  bankDeposits: Array<{ date: string; amount: number }>;
  shifts: SupermarketShift[];
  activeShift: SupermarketShift | null;
  todayRevenue: number;
  todayProfit: number;
  onCloseShift: (closedShift: SupermarketShift) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

export const ShiftReportsTab = memo(function ShiftReportsTab({
  products,
  sales,
  debtPayments,
  expenses,
  bankDeposits,
  shifts,
  activeShift,
  todayRevenue,
  todayProfit,
  onCloseShift,
  showToast,
}: ShiftReportsTabProps) {
  const [countedCash, setCountedCash] = useState("");
  const [countedMomo, setCountedMomo] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [shiftPage, setShiftPage] = useState(1);
  const [shiftsNewestFirst, setShiftsNewestFirst] = useState(true);
  const shiftPageSize = 12;
  const today = todayISO();

  const orderedShifts = useMemo(() => [...shifts].sort((a, b) => {
    const timestamp = (shift: SupermarketShift) => Date.parse(shift.closedAt || shift.openedAt || shift.date || "") || 0;
    const difference = timestamp(b) - timestamp(a);
    return (shiftsNewestFirst ? difference : -difference) || String(a.id).localeCompare(String(b.id));
  }), [shifts, shiftsNewestFirst]);
  const shiftPageCount = Math.max(1, Math.ceil(orderedShifts.length / shiftPageSize));
  const visibleShifts = orderedShifts.slice((Math.min(shiftPage, shiftPageCount) - 1) * shiftPageSize, Math.min(shiftPage, shiftPageCount) * shiftPageSize);

  const invAnalysis = useMemo(
    () => analyzeInventory(products, today, 14),
    [products, today],
  );

  const handleBlindClose = (e: FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;

    const shiftSales = sales.filter(
      (s) => s.shiftId === activeShift.id || (!s.shiftId && s.date === activeShift.date),
    );
    const cashSales = shiftSales.reduce((sum, s) => sum + (Number(s.cashAmount) || 0), 0);
    const momoSales = shiftSales.reduce((sum, s) => sum + (Number(s.momoAmount) || 0), 0);

    const shiftDebts = debtPayments.filter((p) => p.date === activeShift.date);
    const cashDebtRepayments = shiftDebts
      .filter((p) => String(p.method || "").toLowerCase() === "cash")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const momoDebtRepayments = shiftDebts
      .filter((p) => String(p.method || "").toLowerCase() !== "cash")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const cashExpenses = expenses
      .filter((ex) => ex.date === activeShift.date)
      .reduce((sum, ex) => sum + (Number(ex.amount) || 0), 0);
    const deposits = bankDeposits
      .filter((d) => d.date === activeShift.date)
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

    const cashCount = Math.max(0, roundMoney(Number(countedCash)));
    const momoCount = Math.max(0, roundMoney(Number(countedMomo)));

    const reconciliation = computeShiftReconciliation({
      openingFloat: activeShift.openingFloat,
      cashSales,
      momoSales,
      cashDebtRepayments,
      momoDebtRepayments,
      cashExpenses,
      bankDeposits: deposits,
      countedCash: cashCount,
      countedMomo: momoCount,
    });

    onCloseShift({
      ...activeShift,
      status: "closed",
      closedAt: new Date().toISOString(),
      expectedCash: reconciliation.expectedCash,
      countedCash: cashCount,
      expectedMomo: reconciliation.expectedMomo,
      countedMomo: momoCount,
      cashVariance: reconciliation.cashVariance,
      momoVariance: reconciliation.momoVariance,
      notes: closeNotes.trim() || undefined,
    });

    setCountedCash("");
    setCountedMomo("");
    setCloseNotes("");
    showToast?.("Shift closed and variance logged.");
  };

  return (
    <div id="printable-area" className="space-y-4">
      <div className="flex items-center justify-between no-print">
        <p className="font-bold text-[#0B3B45] dark:text-gray-100">
          Retail Valuation &amp; Blind Shift Z-Report
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="btn-primary py-1.5 px-3 text-xs bg-[#1C8C9E]"
        >
          <Printer size={14} /> Print Z-Report
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Today&apos;s Sales</p>
          <p className="text-2xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
            {fmtGHS(todayRevenue)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Today&apos;s Gross Profit</p>
          <p className="text-2xl font-extrabold text-[#2A6E4A] mt-1">
            {fmtGHS(todayProfit)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Stock Cost Value</p>
          <p className="text-2xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
            {fmtGHS(invAnalysis.costValuation)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Retail Stock Value</p>
          <p className="text-2xl font-extrabold text-[#1C8C9E] mt-1">
            {fmtGHS(invAnalysis.retailValuation)}
          </p>
        </div>
      </div>

      {activeShift && (
        <form
          onSubmit={handleBlindClose}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 no-print"
        >
          <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
            <Lock size={15} /> Blind End-of-Shift Cash &amp; MoMo Count ({activeShift.cashierName})
          </p>
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
            Count physical drawer cash and MoMo wallet receipts first. Expected system totals are revealed after submission and logged for the owner.
          </p>
          <div className="grid sm:grid-cols-3 gap-2">
            <input
              type="number"
              min="0"
              step="0.01"
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              placeholder="Counted Drawer Cash (GH₵)"
              className="inp"
              required
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={countedMomo}
              onChange={(e) => setCountedMomo(e.target.value)}
              placeholder="Counted MoMo Total (GH₵)"
              className="inp"
              required
            />
            <input
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="Shift Notes (Optional)"
              className="inp"
            />
          </div>
          <button type="submit" className="btn-primary">
            Submit Count &amp; Close Shift
          </button>
        </form>
      )}

      <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] overflow-x-auto space-y-2">
        <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100">
          Closed Shift Z-Report History ({shifts.length})
        </p>
        <RecordListControls
          total={orderedShifts.length}
          page={Math.min(shiftPage, shiftPageCount)}
          pageSize={shiftPageSize}
          onPageChange={setShiftPage}
          newestFirst={shiftsNewestFirst}
          onNewestFirstChange={setShiftsNewestFirst}
        />
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
              <th className="p-2">Date / Cashier</th>
              <th className="p-2 text-right">Float</th>
              <th className="p-2 text-right">Expected Cash</th>
              <th className="p-2 text-right">Counted Cash</th>
              <th className="p-2 text-right">Cash Variance</th>
              <th className="p-2 text-right">MoMo Variance</th>
            </tr>
          </thead>
          <tbody>
            {shifts.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-gray-400">
                  No shifts recorded yet.
                </td>
              </tr>
            ) : (
              visibleShifts.map((sh) => (
                <tr key={sh.id} className="border-t dark:border-[#24363D]">
                  <td className="p-2">
                    <span className="font-semibold">{sh.cashierName}</span>
                    <span className="block text-[10px] font-mono text-gray-400">
                      {sh.date} · {sh.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="p-2 text-right font-mono">{fmtGHS(sh.openingFloat)}</td>
                  <td className="p-2 text-right font-mono">
                    {sh.status === "closed" ? fmtGHS(sh.expectedCash) : "—"}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {sh.status === "closed" ? fmtGHS(sh.countedCash) : "—"}
                  </td>
                  <td
                    className={`p-2 text-right font-mono font-bold ${
                      (sh.cashVariance || 0) < 0
                        ? "text-[#C4472F]"
                        : "text-[#2A6E4A]"
                    }`}
                  >
                    {sh.status === "closed" ? fmtGHS(sh.cashVariance) : "Open"}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {sh.status === "closed" ? fmtGHS(sh.momoVariance) : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
