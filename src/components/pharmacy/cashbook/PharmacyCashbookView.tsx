import { memo, useMemo, useState, type FormEvent } from "react";
import { Ban, Landmark, Receipt, Wallet } from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../../lib/helpers";
import { restorePharmacyBatches, roundMoney } from "../engine";
import type {
  PharmacyBankDeposit,
  PharmacyDebtPayment,
  PharmacyDrug,
  PharmacyExpense,
  PharmacySaleRecord,
} from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface PharmacyCashbookViewProps {
  drugs: PharmacyDrug[];
  sales: PharmacySaleRecord[];
  debtPayments: PharmacyDebtPayment[];
  expenses: PharmacyExpense[];
  bankDeposits: PharmacyBankDeposit[];
  expenseCategories: string[];
  userRole: string;
  userName: string;
  isMigrationLocked: boolean;
  onVoidSale: (params: {
    saleId: string;
    nextDrugs: PharmacyDrug[];
    voidReason: string;
    voidedBy: string;
    voidedAt: string;
  }) => void;
  onRecordDebtPayment: (payment: PharmacyDebtPayment) => void;
  onRecordExpense: (expense: PharmacyExpense) => void;
  onRecordDeposit: (deposit: PharmacyBankDeposit) => void;
  onViewReceipt: (sale: PharmacySaleRecord) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

export const PharmacyCashbookView = memo(function PharmacyCashbookView({
  drugs,
  sales,
  debtPayments,
  expenses,
  bankDeposits,
  expenseCategories,
  userRole,
  userName,
  isMigrationLocked,
  onVoidSale,
  onRecordDebtPayment,
  onRecordExpense,
  onRecordDeposit,
  onViewReceipt,
  showToast,
}: PharmacyCashbookViewProps) {
  const canVoid = userRole === "owner" || userRole === "manager";
  const canManageCashbook = userRole === "owner" || userRole === "manager";
  const today = todayISO();

  const [expCategory, setExpCategory] = useState(
    expenseCategories[0] || "Drug Wholesale Restock",
  );
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expMethod, setExpMethod] = useState<"Cash" | "MoMo" | "Bank">("Cash");

  const [depBank, setDepBank] = useState("");
  const [depRef, setDepRef] = useState("");
  const [depAmount, setDepAmount] = useState("");

  const [debtCustomer, setDebtCustomer] = useState("");
  const [debtAmount, setDebtAmount] = useState("");
  const [debtMethod, setDebtMethod] = useState<"Cash" | "MoMo" | "Bank">(
    "Cash",
  );
  const [salesPage, setSalesPage] = useState(1);
  const [salesNewestFirst, setSalesNewestFirst] = useState(true);
  const salesPageSize = 12;
  const orderedSales = useMemo(() => [...sales].sort((a, b) => {
    const time = (sale: PharmacySaleRecord) => new Date(sale.createdAt || sale.date || 0).getTime() || 0;
    const difference = time(b) - time(a);
    return (salesNewestFirst ? difference : -difference) || String(a.receiptNo).localeCompare(String(b.receiptNo));
  }), [sales, salesNewestFirst]);
  const salesPageCount = Math.max(1, Math.ceil(orderedSales.length / salesPageSize));
  const visibleSales = orderedSales.slice((Math.min(salesPage, salesPageCount) - 1) * salesPageSize, Math.min(salesPage, salesPageCount) * salesPageSize);

  const summary = useMemo(() => {
    const activeSales = sales.filter((s) => !s.voided);
    const grossSales = activeSales.reduce(
      (sum, s) => sum + Number(s.totalAmount || 0),
      0,
    );
    const totalExpenses = expenses.reduce(
      (sum, e) => sum + Number(e.amount || 0),
      0,
    );
    const totalDeposits = bankDeposits.reduce(
      (sum, d) => sum + Number(d.amount || 0),
      0,
    );
    const totalRepayments = debtPayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0,
    );
    return { grossSales, totalExpenses, totalDeposits, totalRepayments };
  }, [sales, expenses, bankDeposits, debtPayments]);

  const handleVoid = (sale: PharmacySaleRecord) => {
    if (isMigrationLocked || !canVoid || sale.voided) return;
    const restoredDrugs = restorePharmacyBatches(drugs, sale.items || []);
    onVoidSale({
      saleId: sale.id,
      nextDrugs: restoredDrugs,
      voidReason: "Dispensing voided & batch stock restored",
      voidedBy: userName,
      voidedAt: new Date().toISOString(),
    });
    showToast(`Voided ${sale.receiptNo} and restored batch quantities.`);
  };

  const handleAddExpense = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const amt = roundMoney(Number(expAmount));
    if (!expDesc.trim() || amt <= 0) {
      showToast("Enter expense description and positive amount.", "warn");
      return;
    }
    onRecordExpense({
      id: uid(),
      date: today,
      createdAt: new Date().toISOString(),
      category: expCategory,
      description: expDesc.trim(),
      amount: amt,
      method: expMethod,
      recordedBy: userName,
    });
    setExpDesc("");
    setExpAmount("");
    showToast("Expense recorded.");
  };

  const handleAddDeposit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const amt = roundMoney(Number(depAmount));
    if (!depBank.trim() || amt <= 0) {
      showToast("Enter bank name and positive deposit amount.", "warn");
      return;
    }
    onRecordDeposit({
      id: uid(),
      date: today,
      createdAt: new Date().toISOString(),
      bankName: depBank.trim(),
      reference: depRef.trim() || undefined,
      amount: amt,
      recordedBy: userName,
    });
    setDepBank("");
    setDepRef("");
    setDepAmount("");
    showToast("Bank deposit recorded.");
  };

  const handleAddDebtPayment = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const amt = roundMoney(Number(debtAmount));
    if (!debtCustomer.trim() || amt <= 0) {
      showToast("Enter customer/patient name and payment amount.", "warn");
      return;
    }
    onRecordDebtPayment({
      id: uid(),
      date: today,
      createdAt: new Date().toISOString(),
      customerName: debtCustomer.trim(),
      amount: amt,
      method: debtMethod,
      recordedBy: userName,
    });
    setDebtCustomer("");
    setDebtAmount("");
    showToast("Credit repayment recorded.");
  };

  const inputCls =
    "w-full rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs text-[#102A20] dark:text-emerald-50";

  return (
    <div className="space-y-5">
      {/* Cashbook Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#567467] dark:text-emerald-300/70">
            Active Dispensed Sales
          </p>
          <p className="font-mono font-extrabold text-base text-[#1B6B4A] dark:text-emerald-300">
            {fmtGHS(summary.grossSales)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#567467] dark:text-emerald-300/70">
            Credit Collected
          </p>
          <p className="font-mono font-extrabold text-base text-teal-700 dark:text-teal-300">
            {fmtGHS(summary.totalRepayments)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#567467] dark:text-emerald-300/70">
            Expenses Logged
          </p>
          <p className="font-mono font-extrabold text-base text-rose-600 dark:text-rose-400">
            {fmtGHS(summary.totalExpenses)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#567467] dark:text-emerald-300/70">
            Bank Deposits
          </p>
          <p className="font-mono font-extrabold text-base text-[#102A20] dark:text-white">
            {fmtGHS(summary.totalDeposits)}
          </p>
        </div>
      </div>

      {/* Expense, Credit Payment & Bank Deposit Forms */}
      <div className="grid md:grid-cols-3 gap-4">
        {canManageCashbook && <form
          onSubmit={handleAddExpense}
          className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-2.5"
        >
          <h3 className="font-bold text-xs uppercase tracking-wide text-[#134E36] dark:text-emerald-300 flex items-center gap-1.5">
            <Wallet size={14} /> Record Expense
          </h3>
          <select
            value={expCategory}
            onChange={(e) => setExpCategory(e.target.value)}
            className={inputCls}
          >
            {expenseCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Description *"
            className={inputCls}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount (GH₵) *"
              className={inputCls}
              required
            />
            <select
              value={expMethod}
              onChange={(e) =>
                setExpMethod(e.target.value as "Cash" | "MoMo" | "Bank")
              }
              className={inputCls}
            >
              <option value="Cash">Cash</option>
              <option value="MoMo">MoMo</option>
              <option value="Bank">Bank</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={isMigrationLocked}
            className="w-full rounded-xl bg-[#1B6B4A] hover:bg-[#15573C] text-white text-xs font-bold py-2"
          >
            Save Expense
          </button>
        </form>}

        <form
          onSubmit={handleAddDebtPayment}
          className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-2.5"
        >
          <h3 className="font-bold text-xs uppercase tracking-wide text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
            <Receipt size={14} /> Record Credit Repayment
          </h3>
          <input
            value={debtCustomer}
            onChange={(e) => setDebtCustomer(e.target.value)}
            placeholder="Patient / Account Name *"
            className={inputCls}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={debtAmount}
              onChange={(e) => setDebtAmount(e.target.value)}
              placeholder="Paid (GH₵) *"
              className={inputCls}
              required
            />
            <select
              value={debtMethod}
              onChange={(e) =>
                setDebtMethod(e.target.value as "Cash" | "MoMo" | "Bank")
              }
              className={inputCls}
            >
              <option value="Cash">Cash</option>
              <option value="MoMo">MoMo</option>
              <option value="Bank">Bank</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={isMigrationLocked}
            className="w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold py-2"
          >
            Save Repayment
          </button>
        </form>

        {canManageCashbook && <form
          onSubmit={handleAddDeposit}
          className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-2.5"
        >
          <h3 className="font-bold text-xs uppercase tracking-wide text-[#102A20] dark:text-emerald-200 flex items-center gap-1.5">
            <Landmark size={14} /> Record Bank Deposit
          </h3>
          <input
            value={depBank}
            onChange={(e) => setDepBank(e.target.value)}
            placeholder="Bank Name *"
            className={inputCls}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={depAmount}
              onChange={(e) => setDepAmount(e.target.value)}
              placeholder="Amount (GH₵) *"
              className={inputCls}
              required
            />
            <input
              value={depRef}
              onChange={(e) => setDepRef(e.target.value)}
              placeholder="Slip / Ref #"
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={isMigrationLocked}
            className="w-full rounded-xl bg-[#134E36] hover:bg-[#0E3B28] text-white text-xs font-bold py-2"
          >
            Save Deposit
          </button>
        </form>}
      </div>

      {/* Recent Dispensing Receipts Table */}
      <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-3 overflow-x-auto">
        <h3 className="font-bold text-sm text-[#102A20] dark:text-white">
          Dispensing Log ({sales.length})
        </h3>
        <RecordListControls
          total={orderedSales.length}
          page={Math.min(salesPage, salesPageCount)}
          pageSize={salesPageSize}
          onPageChange={setSalesPage}
          newestFirst={salesNewestFirst}
          onNewestFirstChange={setSalesNewestFirst}
        />
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#EEF7F2] dark:bg-[#0B1713] text-left text-[#134E36] dark:text-emerald-200">
              <th className="p-2.5 rounded-l-lg">Receipt</th>
              <th className="p-2.5">Date</th>
              <th className="p-2.5">Patient / Customer</th>
              <th className="p-2.5">Method</th>
              <th className="p-2.5 text-right">Total</th>
              <th className="p-2.5 text-right rounded-r-lg">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-6 text-center text-[#567467] dark:text-emerald-300/70"
                >
                  No sales recorded yet.
                </td>
              </tr>
            ) : (
              visibleSales.map((sale) => (
                <tr
                  key={sale.id}
                  className={`border-t border-[#E6F1EC] dark:border-[#1D362C] ${
                    sale.voided ? "opacity-55 line-through" : ""
                  }`}
                >
                  <td className="p-2.5 font-mono font-bold">
                    {sale.receiptNo}
                  </td>
                  <td className="p-2.5 font-mono">{sale.date}</td>
                  <td className="p-2.5">
                    {sale.customerName ||
                      sale.prescription?.patientName ||
                      "Walk-in"}
                  </td>
                  <td className="p-2.5">{sale.method}</td>
                  <td className="p-2.5 text-right font-mono font-bold">
                    {fmtGHS(sale.totalAmount)}
                  </td>
                  <td className="p-2.5 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => onViewReceipt(sale)}
                      className="text-[#1B6B4A] dark:text-emerald-300 font-semibold hover:underline"
                    >
                      Receipt
                    </button>
                    {canVoid && !sale.voided && (
                      <button
                        type="button"
                        disabled={isMigrationLocked}
                        onClick={() => handleVoid(sale)}
                        className="text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-0.5 hover:underline"
                      >
                        <Ban size={12} /> Void
                      </button>
                    )}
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
