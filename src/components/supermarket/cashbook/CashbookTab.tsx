import { memo, useMemo, useState, type FormEvent } from "react";
import { ArrowUpDown, Banknote, Trash2, Wallet } from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../../lib/helpers";
import { roundMoney } from "../engine";
import type { SupermarketSale } from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface DebtPaymentEntry {
  id: string;
  saleId?: string;
  receiptNo?: string;
  customerName?: string;
  date: string;
  amount: number;
  method: string;
  recordedBy?: string;
}

interface CashbookTabProps {
  sales: SupermarketSale[];
  debtPayments: DebtPaymentEntry[];
  expenses: Array<Record<string, unknown>>;
  bankDeposits: Array<Record<string, unknown>>;
  cashOnHand: number;
  momoSalesTotal: number;
  totalCreditOutstanding: number;
  totalExpenses: number;
  paidBySaleId: Map<string, number>;
  canManageInventory: boolean;
  isOwner: boolean;
  isMigrationLocked: boolean;
  staffName: string;
  onSelectReceipt: (sale: SupermarketSale) => void;
  onVoidSale: (sale: SupermarketSale) => void;
  onRecordDebtPayment: (entry: DebtPaymentEntry) => void;
  onRecordExpense: (entry: Record<string, unknown>) => void;
  onRecordDeposit: (entry: Record<string, unknown>) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

export const CashbookTab = memo(function CashbookTab({
  sales,
  paidBySaleId,
  cashOnHand,
  momoSalesTotal,
  totalCreditOutstanding,
  totalExpenses,
  canManageInventory,
  isOwner,
  isMigrationLocked,
  staffName,
  onSelectReceipt,
  onVoidSale,
  onRecordDebtPayment,
  onRecordExpense,
  onRecordDeposit,
  showToast,
}: CashbookTabProps) {
  const [sortDesc, setSortDesc] = useState(true);
  const [salesPage, setSalesPage] = useState(1);
  const salesPageSize = 12;
  const [confirmVoidId, setConfirmVoidId] = useState("");
  const [repaySaleId, setRepaySaleId] = useState("");
  const [repayAmount, setRepayAmount] = useState("");
  const [repayMethod, setRepayMethod] = useState("Cash");
  const [expCategory, setExpCategory] = useState("Utilities & Fuel");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [depBank, setDepBank] = useState("");
  const [depAmount, setDepAmount] = useState("");

  const sortedSales = useMemo(() => {
    const list = [...sales];
    list.sort((a, b) => {
      const tA = Date.parse(a.createdAt || `${a.date || "1970-01-01"}T00:00:00`) || 0;
      const tB = Date.parse(b.createdAt || `${b.date || "1970-01-01"}T00:00:00`) || 0;
      return sortDesc ? tB - tA : tA - tB;
    });
    return list;
  }, [sales, sortDesc]);
  const salesPageCount = Math.max(1, Math.ceil(sortedSales.length / salesPageSize));
  const visibleSales = sortedSales.slice((Math.min(salesPage, salesPageCount) - 1) * salesPageSize, Math.min(salesPage, salesPageCount) * salesPageSize);

  const openCreditSales = useMemo(() => {
    return sales
      .map((s) => {
        const due = Number(s.balanceDue) || 0;
        if (due <= 0) return null;
        const paid = paidBySaleId.get(s.id) || 0;
        const remaining = roundMoney(due - paid);
        return remaining > 0 ? { ...s, remaining } : null;
      })
      .filter((s): s is SupermarketSale & { remaining: number } => Boolean(s));
  }, [paidBySaleId, sales]);

  const handleDebtSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast?.("Workspace is locked pending legacy migration.", "warn");
      return;
    }
    const target = openCreditSales.find((s) => s.id === repaySaleId);
    const amount = roundMoney(Number(repayAmount));
    if (!target || amount <= 0 || amount > target.remaining) {
      showToast?.("Select a credit invoice and valid amount.", "warn");
      return;
    }

    onRecordDebtPayment({
      id: uid(),
      saleId: target.id,
      receiptNo: target.receiptNo,
      customerName: target.customerName,
      date: todayISO(),
      amount,
      method: repayMethod,
      recordedBy: staffName,
    });
    setRepaySaleId("");
    setRepayAmount("");
  };

  const handleExpenseSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const amount = roundMoney(Number(expAmount));
    if (amount <= 0) {
      showToast?.("Enter a positive expense amount.", "warn");
      return;
    }
    onRecordExpense({
      id: uid(),
      date: todayISO(),
      category: expCategory.trim() || "General Expense",
      description: expDesc.trim() || expCategory,
      amount,
      recordedBy: staffName,
    });
    setExpDesc("");
    setExpAmount("");
  };

  const handleDepositSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const amount = roundMoney(Number(depAmount));
    if (amount <= 0 || !depBank.trim()) {
      showToast?.("Bank name and positive deposit amount required.", "warn");
      return;
    }
    onRecordDeposit({
      id: uid(),
      date: todayISO(),
      bankName: depBank.trim(),
      amount,
      recordedBy: staffName,
    });
    setDepBank("");
    setDepAmount("");
  };

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Cash on Hand</p>
          <p className="text-xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
            {fmtGHS(cashOnHand)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">MoMo Collections</p>
          <p className="text-xl font-extrabold text-[#1C8C9E] mt-1">
            {fmtGHS(momoSalesTotal)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Customer Credit Due</p>
          <p className="text-xl font-extrabold text-[#C4472F] mt-1">
            {fmtGHS(totalCreditOutstanding)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Store Expenses</p>
          <p className="text-xl font-extrabold text-amber-700 mt-1">
            {fmtGHS(totalExpenses)}
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <form
          onSubmit={handleDebtSubmit}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
        >
          <p className="font-bold text-sm flex items-center gap-1.5">
            <Wallet size={15} /> Credit Repayment
          </p>
          <select
            value={repaySaleId}
            onChange={(e) => setRepaySaleId(e.target.value)}
            className="inp"
            required
          >
            <option value="">Select Credit Sale...</option>
            {openCreditSales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.customerName} · {s.receiptNo} (Due {fmtGHS(s.remaining)})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={repayAmount}
              onChange={(e) => setRepayAmount(e.target.value)}
              placeholder="Amount GH₵"
              className="inp"
              required
            />
            <select
              value={repayMethod}
              onChange={(e) => setRepayMethod(e.target.value)}
              className="inp"
            >
              <option value="Cash">Cash</option>
              <option value="Mobile Money">Mobile Money</option>
            </select>
          </div>
          <button type="submit" disabled={isMigrationLocked} className="btn-primary w-full">
            Record Payment
          </button>
        </form>

        {canManageInventory && (
          <>
            <form
              onSubmit={handleExpenseSubmit}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
            >
              <p className="font-bold text-sm flex items-center gap-1.5">
                <Banknote size={15} /> Store Expense
              </p>
              <input
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                placeholder="Category"
                className="inp"
                required
              />
              <input
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Description"
                className="inp"
              />
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount GH₵"
                className="inp"
                required
              />
              <button type="submit" disabled={isMigrationLocked} className="btn-primary w-full">
                Save Expense
              </button>
            </form>

            <form
              onSubmit={handleDepositSubmit}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
            >
              <p className="font-bold text-sm">Record Bank Deposit</p>
              <input
                value={depBank}
                onChange={(e) => setDepBank(e.target.value)}
                placeholder="Bank Name & Ref"
                className="inp"
                required
              />
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                placeholder="Amount GH₵"
                className="inp"
                required
              />
              <button type="submit" disabled={isMigrationLocked} className="btn-success w-full">
                Save Deposit
              </button>
            </form>
          </>
        )}
      </div>

      <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] overflow-x-auto space-y-3">
        <div className="flex items-center justify-between">
          <p className="font-bold text-[#0B3B45] dark:text-gray-100">
            Sales Ledger ({sortedSales.length})
          </p>
          <button
            type="button"
            onClick={() => setSortDesc((p) => !p)}
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D]"
          >
            <ArrowUpDown size={13} />
            {sortDesc ? "Newest First" : "Oldest First"}
          </button>
        </div>

        <RecordListControls
          total={sortedSales.length}
          page={Math.min(salesPage, salesPageCount)}
          pageSize={salesPageSize}
          onPageChange={setSalesPage}
          newestFirst={sortDesc}
          onNewestFirstChange={setSortDesc}
        />

        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
              <th className="p-2">Date / Receipt</th>
              <th className="p-2">Items</th>
              <th className="p-2">Method</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2 text-right">Profit</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedSales.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-gray-400">
                  No sales recorded yet.
                </td>
              </tr>
            ) : (
              visibleSales.map((s) => (
                <tr key={s.id} className="border-t dark:border-[#24363D]">
                  <td className="p-2">
                    <p className="font-mono font-semibold">{s.receiptNo || s.id}</p>
                    <p className="text-[10px] text-gray-400">
                      {s.date} · {s.cashierName}
                    </p>
                  </td>
                  <td className="p-2">
                    {(s.items || []).map((i) => `${i.name} (${i.qty} ${i.unitLabel})`).join(", ") || "—"}
                  </td>
                  <td className="p-2">
                    {s.method}
                    {s.momoReference && (
                      <span className="block text-[10px] font-mono text-gray-400">
                        Ref: {s.momoReference}
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-right font-mono font-bold">
                    {fmtGHS(s.totalAmount)}
                  </td>
                  <td className="p-2 text-right font-mono text-[#2A6E4A]">
                    {fmtGHS(s.grossProfit)}
                  </td>
                  <td className="p-2 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => onSelectReceipt(s)}
                      className="text-[#1C8C9E] font-semibold hover:underline"
                    >
                      Receipt
                    </button>
                    {isOwner &&
                      (confirmVoidId === s.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onVoidSale(s);
                              setConfirmVoidId("");
                            }}
                            className="text-red-600 font-bold hover:underline"
                          >
                            Confirm Void
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmVoidId("")}
                            className="text-gray-500 hover:underline"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmVoidId(s.id)}
                          className="text-[#C4472F] font-semibold inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Trash2 size={12} /> Void
                        </button>
                      ))}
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
