import { useMemo, useState, type FormEvent } from "react";
import {
  FileText,
  Printer,
  CheckCircle2,
  Ban,
  Search,
  ArrowUpDown,
  Wallet,
  CreditCard,
  Receipt,
  Building2,
  X,
} from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import type {
  ElectricalBankDeposit,
  ElectricalDebtPayment,
  ElectricalExpense,
  ElectricalPaymentMethod,
  ElectricalProduct,
  ElectricalQuote,
  ElectricalSaleRecord,
} from "../types";
import {
  calculateElectricalCartTotals,
  computeWarrantyExpiryISO,
  deductElectricalStock,
  restoreElectricalStock,
  roundMoney,
  roundQty,
  validateElectricalStock,
  createElectricalDocumentNumber,
  getElectricalCreditSaleBalances,
} from "../engine";

type CashbookSubTab = "quotes" | "sales" | "cashbook";

interface Props {
  products: ElectricalProduct[];
  quotes: ElectricalQuote[];
  sales: ElectricalSaleRecord[];
  debtPayments: ElectricalDebtPayment[];
  expenses: ElectricalExpense[];
  bankDeposits: ElectricalBankDeposit[];
  expenseCategories: string[];
  taxRatePercent: number;
  businessDetails?: {
    name?: string;
    phone?: string;
    address?: string;
    tin?: string;
  };
  userRole: string;
  userName: string;
  branchId?: string;
  isMigrationLocked: boolean;
  activeView?: CashbookSubTab;
  onViewChange?: (view: CashbookSubTab) => void;
  onSaveQuotes: (
    nextQuotes: ElectricalQuote[],
    auditAction: string,
    detail: string,
  ) => boolean | void | Promise<boolean | void>;
  onConvertQuoteToSale: (params: {
    nextQuotes: ElectricalQuote[];
    nextProducts: ElectricalProduct[];
    sale: ElectricalSaleRecord;
  }) => boolean | void | Promise<boolean | void>;
  onVoidSale: (params: {
    saleId: string;
    nextProducts: ElectricalProduct[];
    voidReason: string;
    voidedBy: string;
    voidedAt: string;
  }) => void;
  onRecordDebtPayment: (payment: ElectricalDebtPayment) => void;
  onRecordExpense: (expense: ElectricalExpense) => void;
  onRecordDeposit: (deposit: ElectricalBankDeposit) => void;
  onViewReceipt: (sale: ElectricalSaleRecord) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

export function ElectricalQuotesCashbookTab({
  products,
  quotes,
  sales,
  debtPayments,
  expenses,
  bankDeposits,
  expenseCategories,
  taxRatePercent,
  businessDetails,
  userRole,
  userName,
  branchId = "main",
  isMigrationLocked,
  activeView,
  onViewChange,
  onSaveQuotes,
  onConvertQuoteToSale,
  onVoidSale,
  onRecordDebtPayment,
  onRecordExpense,
  onRecordDeposit,
  onViewReceipt,
  showToast,
}: Props) {
  const isOwner = userRole === "owner";
  const canManageQuotes = userRole === "owner" || userRole === "manager";

  const [internalSubTab, setInternalSubTab] = useState<CashbookSubTab>("quotes");
  const subTab = activeView || internalSubTab;
  const selectSubTab = (view: CashbookSubTab) => {
    setInternalSubTab(view);
    onViewChange?.(view);
  };

  // Quotes state
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<
    "open" | "converted" | "voided" | "all"
  >("open");
  const [quoteQuery, setQuoteQuery] = useState("");
  const [convertingQuoteId, setConvertingQuoteId] = useState<string | null>(null);
  const [convertMethod, setConvertMethod] = useState<ElectricalPaymentMethod>("Cash");
  const [convertCashAmt, setConvertCashAmt] = useState("");
  const [convertMomoReference, setConvertMomoReference] = useState("");
  const [quoteActionBusy, setQuoteActionBusy] = useState(false);
  const [voidingQuoteId, setVoidingQuoteId] = useState<string | null>(null);
  const [previewQuote, setPreviewQuote] = useState<ElectricalQuote | null>(null);

  // Sales ledger state
  const [salesQuery, setSalesQuery] = useState("");
  const [salesSortAsc, setSalesSortAsc] = useState(false);
  const [salesFilter, setSalesFilter] = useState<"active" | "voided" | "all">("active");
  const [voidingSaleId, setVoidingSaleId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  // Cashbook forms
  const [debtSaleId, setDebtSaleId] = useState("");
  const [debtAmount, setDebtAmount] = useState("");
  const [debtMethod, setDebtMethod] = useState<"cash" | "momo" | "bank">("cash");
  const [debtNote, setDebtNote] = useState("");

  const [expCategory, setExpCategory] = useState(expenseCategories[0] || "Miscellaneous");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");

  const [depBank, setDepBank] = useState("");
  const [depRef, setDepRef] = useState("");
  const [depAmount, setDepAmount] = useState("");

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const activeSales = useMemo(() => sales.filter((s) => !s.voided), [sales]);

  const cashMetrics = useMemo(() => {
    const cashSales = activeSales.reduce((sum, s) => {
      if (typeof s.cashAmount === "number") return sum + s.cashAmount;
      return s.paymentMethod === "Cash" ? sum + Number(s.totalAmount || 0) : sum;
    }, 0);
    const cashDebt = debtPayments
      .filter((p) => p.method === "cash")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalDeposits = bankDeposits.reduce((sum, d) => sum + Number(d.amount || 0), 0);

    return {
      cashSales,
      cashDebt,
      totalExpenses,
      totalDeposits,
      cashInDrawer: cashSales + cashDebt - totalExpenses - totalDeposits,
    };
  }, [activeSales, debtPayments, expenses, bankDeposits]);

  const creditSaleBalances = useMemo(
    () => getElectricalCreditSaleBalances(sales, debtPayments),
    [sales, debtPayments],
  );
  const outstandingCredits = useMemo(
    () => creditSaleBalances.filter((sale) => sale.balance > 0),
    [creditSaleBalances],
  );
  const selectedCreditBalance = outstandingCredits.find((sale) => sale.saleId === debtSaleId);

  const totalOutstandingCredit = useMemo(
    () => outstandingCredits.reduce((sum, c) => sum + c.balance, 0),
    [outstandingCredits],
  );

  const filteredQuotes = useMemo(() => {
    const q = quoteQuery.trim().toLowerCase();
    return [...quotes]
      .filter((quote) => {
        if (quoteStatusFilter !== "all" && quote.status !== quoteStatusFilter) return false;
        if (!q) return true;
        return (
          quote.quoteNumber.toLowerCase().includes(q) ||
          quote.customerName.toLowerCase().includes(q) ||
          (quote.projectRef || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Date.parse(b.ts || b.date) - Date.parse(a.ts || a.date));
  }, [quotes, quoteStatusFilter, quoteQuery]);

  const filteredSales = useMemo(() => {
    const q = salesQuery.trim().toLowerCase();
    const list = sales.filter((s) => {
      if (salesFilter === "active" && s.voided) return false;
      if (salesFilter === "voided" && !s.voided) return false;
      if (!q) return true;
      const serialHit = (s.items || []).some((it) =>
        (it.serialNumber || "").toLowerCase().includes(q),
      );
      return (
        (s.receiptNo || "").toLowerCase().includes(q) ||
        (s.customerName || "").toLowerCase().includes(q) ||
        (s.electricianName || "").toLowerCase().includes(q) ||
        (s.projectRef || "").toLowerCase().includes(q) ||
        serialHit
      );
    });

    return list.sort((a, b) => {
      const ta = Date.parse(a.ts || a.date || "") || 0;
      const tb = Date.parse(b.ts || b.date || "") || 0;
      return salesSortAsc ? ta - tb : tb - ta;
    });
  }, [sales, salesQuery, salesFilter, salesSortAsc]);

  const handleConfirmConvertQuote = async (quote: ElectricalQuote) => {
    if (quoteActionBusy) return;
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    if (quote.status !== "open") {
      showToast("Only open quotes can be converted to a sale.", "warn");
      return;
    }

    const stockCheck = validateElectricalStock(quote.items, productsById);
    if (!stockCheck.ok) {
      showToast(
        stockCheck.message || "Insufficient stock to convert this quote.",
        "warn",
      );
      return;
    }

    const quoteTaxRate = Number(quote.taxRatePercent ?? taxRatePercent);
    const totals = calculateElectricalCartTotals(quote.items, {
      discount: Number(quote.discount) || 0,
      taxRatePercent: quoteTaxRate,
    });
    let cashAmount = 0;
    let momoAmount = 0;
    let creditAmount = 0;

    if (convertMethod === "Cash") cashAmount = totals.totalAmount;
    else if (convertMethod === "Mobile Money") {
      if (!convertMomoReference.trim()) {
        showToast("Enter the MoMo transaction reference for reconciliation.", "warn");
        return;
      }
      momoAmount = totals.totalAmount;
    } else if (convertMethod === "Credit") creditAmount = totals.totalAmount;
    else if (convertMethod === "Split") {
      const parsedCash = Number(convertCashAmt);
      if (!Number.isFinite(parsedCash) || parsedCash <= 0 || parsedCash >= totals.totalAmount) {
        showToast("Enter a valid split cash amount less than the quote total.", "warn");
        return;
      }
      cashAmount = Number(parsedCash.toFixed(2));
      momoAmount = Number((totals.totalAmount - cashAmount).toFixed(2));
      if (!convertMomoReference.trim()) {
        showToast("Enter the MoMo transaction reference for the split payment.", "warn");
        return;
      }
    }

    const nowISO = new Date().toISOString();
    const saleDate = todayISO();
    const stampedItems = quote.items.map((item) => {
      const baseUnitsSold = roundQty(item.qty * Math.max(1, item.multiplier));
      const lineTotal = roundMoney(item.unitPrice * item.qty);
      const costOfGoods = roundMoney(baseUnitsSold * item.costPerBaseUnit);
      return {
        ...item,
        baseUnitsSold,
        lineTotal,
        costOfGoods,
        warrantyUntil: computeWarrantyExpiryISO(saleDate, item.warrantyMonths),
      };
    });

    const saleId = uid();
    const sale: ElectricalSaleRecord = {
      id: saleId,
      receiptNo: createElectricalDocumentNumber("EL"),
      date: saleDate,
      createdAt: nowISO,
      ts: nowISO,
      quoteId: quote.id,
      items: stampedItems,
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxAmount: totals.taxAmount,
      taxRatePercent: quoteTaxRate,
      totalAmount: totals.totalAmount,
      costOfGoods: totals.costOfGoods,
      grossProfit: totals.grossProfit,
      method: convertMethod,
      paymentMethod: convertMethod,
      cashAmount,
      momoAmount,
      momoReference:
        convertMethod === "Split" || convertMethod === "Mobile Money"
          ? convertMomoReference.trim() || undefined
          : undefined,
      creditAmount,
      balanceDue: creditAmount,
      customerName: quote.customerName,
      customerPhone: quote.customerPhone,
      projectRef: quote.projectRef,
      cashierName: userName,
      soldBy: userName,
      branchId: quote.branchId || branchId,
    };

    const nextProducts = deductElectricalStock(products, stampedItems);
    const nextQuotes = quotes.map((q) =>
      q.id === quote.id ? { ...q, status: "converted" as const, convertedSaleId: saleId } : q,
    );

    setQuoteActionBusy(true);
    try {
      const saved = await onConvertQuoteToSale({ nextQuotes, nextProducts, sale });
      if (saved === false) return;
      setConvertingQuoteId(null);
      setConvertCashAmt("");
      setConvertMomoReference("");
      onViewReceipt(sale);
      showToast(`Quote ${quote.quoteNumber} converted to Sale ${sale.receiptNo}.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not convert quote to sale.",
        "warn",
      );
    } finally {
      setQuoteActionBusy(false);
    }
  };

  const handleConfirmVoidQuote = async (quote: ElectricalQuote) => {
    if (quoteActionBusy) return;
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const nextQuotes = quotes.map((q) =>
      q.id === quote.id ? { ...q, status: "voided" as const } : q,
    );
    setQuoteActionBusy(true);
    try {
      const saved = await onSaveQuotes(
        nextQuotes,
        "Voided Electrical Quote",
        `${quote.quoteNumber} · ${quote.customerName}`,
      );
      if (saved === false) return;
      setVoidingQuoteId(null);
      showToast(`Quote ${quote.quoteNumber} marked void.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not void this quote.",
        "warn",
      );
    } finally {
      setQuoteActionBusy(false);
    }
  };

  const handleConfirmVoidSale = (sale: ElectricalSaleRecord) => {
    if (!isOwner) {
      showToast("Only the Business Owner can void completed sales.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const hasRepayment = debtPayments.some((payment) =>
      payment.saleId
        ? payment.saleId === sale.id
        : payment.customerName.trim().toLocaleLowerCase() ===
          (sale.customerName || sale.contractorName || "").trim().toLocaleLowerCase(),
    );
    if (hasRepayment) {
      showToast(
        "This credit sale has repayments recorded. Reverse or reconcile those repayments before voiding the sale.",
        "warn",
      );
      return;
    }
    const cleanReason = voidReason.trim();
    if (cleanReason.length < 3) {
      showToast("Enter a short reason before voiding this sale.", "warn");
      return;
    }

    const restoredProducts = restoreElectricalStock(products, sale.items || []);
    onVoidSale({
      saleId: sale.id,
      nextProducts: restoredProducts,
      voidReason: cleanReason,
      voidedBy: userName,
      voidedAt: new Date().toISOString(),
    });
    setVoidingSaleId(null);
    setVoidReason("");
    showToast(`Receipt ${sale.receiptNo} voided and stock restored.`);
  };

  const handleDebtSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const selectedBalance = outstandingCredits.find((sale) => sale.saleId === debtSaleId);
    const amount = Number(debtAmount);
    if (!selectedBalance) {
      showToast("Select an outstanding credit sale.", "warn");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid positive repayment amount.", "warn");
      return;
    }
    if (amount > selectedBalance.balance) {
      showToast(
        `Repayment cannot exceed the remaining balance of ${fmtGHS(selectedBalance.balance)}.`,
        "warn",
      );
      return;
    }

    onRecordDebtPayment({
      id: uid(),
      date: todayISO(),
      ts: new Date().toISOString(),
      customerName: selectedBalance.customerName,
      amount: Number(amount.toFixed(2)),
      method: debtMethod,
      note: debtNote.trim() || undefined,
      receivedBy: userName,
      saleId: selectedBalance.saleId,
      receiptNo: selectedBalance.receiptNo,
      branchId,
    });
    setDebtSaleId("");
    setDebtAmount("");
    setDebtNote("");
    showToast("Credit repayment recorded.");
  };

  const handleExpenseSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const desc = expDesc.trim();
    const amount = Number(expAmount);
    if (!desc) {
      showToast("Enter an expense description.", "warn");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid positive expense amount.", "warn");
      return;
    }

    onRecordExpense({
      id: uid(),
      date: todayISO(),
      ts: new Date().toISOString(),
      category: expCategory || "Miscellaneous",
      description: desc,
      amount: Number(amount.toFixed(2)),
      recordedBy: userName,
      branchId,
    });
    setExpDesc("");
    setExpAmount("");
    showToast("Expense recorded.");
  };

  const handleDepositSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const bank = depBank.trim();
    const amount = Number(depAmount);
    if (!bank) {
      showToast("Enter the bank or MoMo settlement account name.", "warn");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid positive deposit amount.", "warn");
      return;
    }

    onRecordDeposit({
      id: uid(),
      date: todayISO(),
      ts: new Date().toISOString(),
      bankName: bank,
      slipRef: depRef.trim() || `DEP-${Date.now().toString().slice(-5)}`,
      amount: Number(amount.toFixed(2)),
      depositedBy: userName,
      branchId,
    });
    setDepBank("");
    setDepRef("");
    setDepAmount("");
    showToast("Bank deposit recorded.");
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectSubTab("quotes")}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition ${
              subTab === "quotes"
                ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                : "bg-white dark:bg-[#132025] text-[#0B3B45] dark:text-[#EAF3F1] border-[#DDE3DA] dark:border-[#24363D]"
            }`}
          >
            Proforma Quotes ({quotes.filter((q) => q.status === "open").length} open)
          </button>
          <button
            type="button"
            onClick={() => selectSubTab("sales")}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition ${
              subTab === "sales"
                ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                : "bg-white dark:bg-[#132025] text-[#0B3B45] dark:text-[#EAF3F1] border-[#DDE3DA] dark:border-[#24363D]"
            }`}
          >
            Sales & Void Ledger ({activeSales.length})
          </button>
          <button
            type="button"
            onClick={() => selectSubTab("cashbook")}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition ${
              subTab === "cashbook"
                ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                : "bg-white dark:bg-[#132025] text-[#0B3B45] dark:text-[#EAF3F1] border-[#DDE3DA] dark:border-[#24363D]"
            }`}
          >
            Credit & Cashbook
          </button>
        </div>

        <div className="text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE]">
          Cash in Drawer:{" "}
          <span className="font-mono text-sm font-extrabold text-[#0B3B45] dark:text-[#EAF3F1]">
            {fmtGHS(cashMetrics.cashInDrawer)}
          </span>
        </div>
      </div>

      {/* PROFORMA QUOTES */}
      {subTab === "quotes" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] flex flex-wrap gap-3 items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B68]" />
              <input
                type="text"
                value={quoteQuery}
                onChange={(e) => setQuoteQuery(e.target.value)}
                placeholder="Search quote #, contractor, or site project..."
                className="inp pl-9 w-full"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["open", "converted", "voided", "all"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setQuoteStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                    quoteStatusFilter === status
                      ? "bg-[#1C8C9E] text-white border-[#1C8C9E]"
                      : "bg-[#F7F8F5] dark:bg-[#0B1417] text-[#5B6B68] dark:text-[#9BB0AE] border-[#DDE3DA] dark:border-[#24363D]"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredQuotes.length === 0 ? (
            <div className="bg-white dark:bg-[#132025] p-8 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] text-center text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
              No matching proforma quotes. Save quotes from the Counter POS tab when quoting electricians or contractors.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuotes.map((quote) => {
                const isConverting = convertingQuoteId === quote.id;
                const isVoiding = voidingQuoteId === quote.id;
                return (
                  <div
                    key={quote.id}
                    className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-extrabold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                            {quote.quoteNumber}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              quote.status === "open"
                                ? "bg-amber-100 text-amber-800"
                                : quote.status === "converted"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-gray-200 text-gray-700"
                            }`}
                          >
                            {quote.status}
                          </span>
                          <span className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                            Issued {quote.date} · Valid until {quote.validUntil}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#16211F] dark:text-gray-100 mt-1">
                          {quote.customerName}
                          {quote.customerPhone ? ` · ${quote.customerPhone}` : ""}
                          {quote.projectRef ? ` · Project: ${quote.projectRef}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono font-extrabold text-lg text-[#0B3B45] dark:text-[#EAF3F1]">
                          {fmtGHS(quote.totalAmount)}
                        </p>
                        <p className="text-[11px] text-[#5B6B68] dark:text-[#9BB0AE]">
                          {quote.items.length} line item(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {quote.items.map((item, idx) => (
                        <span
                          key={`${item.productId}-${idx}`}
                          className="px-2 py-1 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D]"
                        >
                          {item.name} ({fmt(item.qty, 2)} {item.unitLabel})
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPreviewQuote(quote)}
                        className="px-3 py-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Printer size={13} /> Print Proforma
                      </button>

                      {quote.status === "open" && (
                        <>
                          <button
                            type="button"
                            disabled={isMigrationLocked || quoteActionBusy}
                            onClick={() => {
                              setConvertingQuoteId(isConverting ? null : quote.id);
                              setVoidingQuoteId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#2A6E4A] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <CheckCircle2 size={13} /> Convert to Sale
                          </button>

                          {canManageQuotes && !isVoiding && (
                            <button
                              type="button"
                              disabled={isMigrationLocked || quoteActionBusy}
                              onClick={() => {
                                setVoidingQuoteId(quote.id);
                                setConvertingQuoteId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-red-200 text-[#C4472F] text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                            >
                              <Ban size={13} /> Void Quote
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {isConverting && (
                      <div className="p-3 rounded-xl bg-[#F2F4EF] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] flex flex-wrap items-end gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#5B6B68] mb-1">
                            Payment Method
                          </label>
                          <select
                            value={convertMethod}
                            onChange={(e) => setConvertMethod(e.target.value as ElectricalPaymentMethod)}
                            disabled={isMigrationLocked || quoteActionBusy}
                            className="inp"
                          >
                            <option value="Cash">Cash</option>
                            <option value="Mobile Money">Mobile Money (MoMo)</option>
                            <option value="Split">Split (Cash + MoMo)</option>
                            <option value="Credit">Contractor Credit</option>
                          </select>
                        </div>

                        {(convertMethod === "Split" || convertMethod === "Mobile Money") && (
                          <div className="flex flex-wrap gap-2">
                            {convertMethod === "Split" && (
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5B6B68] mb-1">
                                  Cash Portion (GH₵)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={convertCashAmt}
                                  onChange={(e) => setConvertCashAmt(e.target.value)}
                                  disabled={isMigrationLocked || quoteActionBusy}
                                  className="inp w-36"
                                  placeholder="0.00"
                                />
                              </div>
                            )}
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5B6B68] mb-1">
                                MoMo reference
                              </label>
                              <input
                                value={convertMomoReference}
                                onChange={(e) => setConvertMomoReference(e.target.value)}
                                disabled={isMigrationLocked || quoteActionBusy}
                                className="inp w-40"
                                placeholder="Transaction ID"
                              />
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={isMigrationLocked || quoteActionBusy}
                          onClick={() => void handleConfirmConvertQuote(quote)}
                          className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
                        >
                          {quoteActionBusy ? "Saving..." : "Confirm & Issue Receipt"}
                        </button>
                        <button
                          type="button"
                          disabled={quoteActionBusy}
                          onClick={() => setConvertingQuoteId(null)}
                          className="px-3 py-2 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {isVoiding && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#C4472F]">
                          Mark {quote.quoteNumber} as void?
                        </span>
                        <button
                          type="button"
                          disabled={isMigrationLocked || quoteActionBusy}
                          onClick={() => void handleConfirmVoidQuote(quote)}
                          className="px-3 py-1.5 rounded-lg bg-[#C4472F] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {quoteActionBusy ? "Saving..." : "Confirm Void"}
                        </button>
                        <button
                          type="button"
                          disabled={quoteActionBusy}
                          onClick={() => setVoidingQuoteId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#DDE3DA] text-xs font-semibold bg-white dark:bg-[#132025] disabled:opacity-50"
                        >
                          Keep Open
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SALES & VOID LEDGER */}
      {subTab === "sales" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] flex flex-wrap gap-3 items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6B68]" />
              <input
                type="text"
                value={salesQuery}
                onChange={(e) => setSalesQuery(e.target.value)}
                placeholder="Search receipt #, customer, electrician, serial #, project..."
                className="inp pl-9 w-full"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["active", "voided", "all"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSalesFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                    salesFilter === status
                      ? "bg-[#1C8C9E] text-white border-[#1C8C9E]"
                      : "bg-[#F7F8F5] dark:bg-[#0B1417] text-[#5B6B68] border-[#DDE3DA] dark:border-[#24363D]"
                  }`}
                >
                  {status}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSalesSortAsc((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold flex items-center gap-1"
              >
                <ArrowUpDown size={13} />
                {salesSortAsc ? "Oldest first" : "Newest first"}
              </button>
            </div>
          </div>

          {filteredSales.length === 0 ? (
            <div className="bg-white dark:bg-[#132025] p-8 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] text-center text-sm text-[#5B6B68]">
              No matching electrical sales found.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSales.map((sale) => (
                <div
                  key={sale.id}
                  className={`bg-white dark:bg-[#132025] p-4 rounded-2xl border ${
                    sale.voided
                      ? "border-red-200 dark:border-red-900/60 opacity-80"
                      : "border-[#DDE3DA] dark:border-[#24363D]"
                  } space-y-2`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-extrabold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                          {sale.receiptNo}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-[#EAF3F1] dark:bg-[#0B1417] text-[#0B3B45] dark:text-[#EAF3F1] font-semibold">
                          {sale.paymentMethod}
                        </span>
                        {sale.voided && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-red-100 text-red-700">
                            VOIDED
                          </span>
                        )}
                        <span className="text-xs text-[#5B6B68]">{sale.date}</span>
                      </div>
                      <p className="text-sm font-semibold mt-1">
                        {sale.customerName || "Walk-in Customer"}
                        {sale.electricianName ? ` · Electrician: ${sale.electricianName}` : ""}
                        {sale.projectRef ? ` · Project: ${sale.projectRef}` : ""}
                      </p>
                      {sale.voided && sale.voidReason && (
                        <p className="text-xs text-[#C4472F] mt-1">
                          Void reason: {sale.voidReason} ({sale.voidedBy || "Owner"})
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="font-mono font-extrabold text-base text-[#0B3B45] dark:text-[#EAF3F1]">
                        {fmtGHS(sale.totalAmount)}
                      </p>
                      <p className="text-[11px] text-[#5B6B68]">
                        Profit: {fmtGHS(sale.grossProfit)} · Cashier: {sale.soldBy}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onViewReceipt(sale)}
                      className="px-3 py-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold flex items-center gap-1"
                    >
                      <FileText size={13} /> View / Reprint
                    </button>

                    {isOwner && !sale.voided && (
                      <button
                        type="button"
                        disabled={isMigrationLocked}
                        onClick={() => {
                          setVoidingSaleId(voidingSaleId === sale.id ? null : sale.id);
                          setVoidReason("");
                        }}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-[#C4472F] text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                      >
                        <Ban size={13} /> Void & Restore Stock
                      </button>
                    )}
                  </div>

                  {voidingSaleId === sale.id && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 flex flex-wrap gap-2 items-center">
                      <input
                        type="text"
                        value={voidReason}
                        onChange={(e) => setVoidReason(e.target.value)}
                        disabled={isMigrationLocked}
                        placeholder="Reason for voiding (required)..."
                        className="inp flex-1 min-w-[200px]"
                      />
                      <button
                        type="button"
                        disabled={isMigrationLocked}
                        onClick={() => handleConfirmVoidSale(sale)}
                        className="px-3 py-2 rounded-lg bg-[#C4472F] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Confirm Void
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoidingSaleId(null)}
                        className="px-3 py-2 rounded-lg border border-[#DDE3DA] bg-white dark:bg-[#132025] text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREDIT & CASHBOOK */}
      {subTab === "cashbook" && (
        <div className="space-y-5">
          {/* Summary cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] font-semibold">Cash Sales + Debt Cash</p>
              <p className="font-mono font-extrabold text-lg text-[#0B3B45] dark:text-[#EAF3F1] mt-1">
                {fmtGHS(cashMetrics.cashSales + cashMetrics.cashDebt)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] font-semibold">Shop Expenses</p>
              <p className="font-mono font-extrabold text-lg text-[#C4472F] mt-1">
                {fmtGHS(cashMetrics.totalExpenses)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] font-semibold">Bank Deposits</p>
              <p className="font-mono font-extrabold text-lg text-[#1C8C9E] mt-1">
                {fmtGHS(cashMetrics.totalDeposits)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] font-semibold">Outstanding Credit</p>
              <p className="font-mono font-extrabold text-lg text-amber-600 mt-1">
                {fmtGHS(totalOutstandingCredit)}
              </p>
            </div>
          </div>

          {/* Open customer credit balances */}
          {outstandingCredits.length > 0 && (
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
              <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                Contractor & Customer Credit Balances
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {outstandingCredits.map((c) => (
                  <div
                    key={c.saleId}
                    className="p-3 rounded-xl bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-xs truncate">{c.customerName}</p>
                      <p className="text-[10px] text-slate-500">Receipt {c.receiptNo}</p>
                      <p className="font-mono font-extrabold text-sm text-[#C4472F]">
                        {fmtGHS(c.balance)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isMigrationLocked}
                      onClick={() => {
                        setDebtSaleId(c.saleId);
                        setDebtAmount(String(c.balance));
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0B3B45] text-white text-[11px] font-semibold shrink-0 disabled:opacity-50"
                    >
                      Settle
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3 Entry Forms */}
          <div className="grid lg:grid-cols-3 gap-4">
            <form
              onSubmit={handleDebtSubmit}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
                <CreditCard size={16} className="text-[#2A6E4A]" />
                <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                  Record Credit Repayment
                </p>
              </div>
              <select
                value={debtSaleId}
                onChange={(e) => {
                  const saleId = e.target.value;
                  setDebtSaleId(saleId);
                  const match = outstandingCredits.find((sale) => sale.saleId === saleId);
                  if (match) setDebtAmount(String(match.balance));
                }}
                disabled={isMigrationLocked}
                className="inp w-full"
                required
              >
                <option value="">Select credit receipt</option>
                {outstandingCredits.map((sale) => (
                  <option key={sale.saleId} value={sale.saleId}>
                    {sale.receiptNo} · {sale.customerName} · {fmtGHS(sale.balance)} due
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedCreditBalance?.balance}
                  value={debtAmount}
                  onChange={(e) => setDebtAmount(e.target.value)}
                  disabled={isMigrationLocked}
                  placeholder="Amount (GH₵)"
                  className="inp"
                  required
                />
                <select
                  value={debtMethod}
                  onChange={(e) => setDebtMethod(e.target.value as "cash" | "momo" | "bank")}
                  disabled={isMigrationLocked}
                  className="inp"
                >
                  <option value="cash">Cash</option>
                  <option value="momo">MoMo</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              <input
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Note / Receipt ref (optional)"
                className="inp w-full"
              />
              <button
                type="submit"
                disabled={!selectedCreditBalance || isMigrationLocked}
                className="btn-success w-full py-2 text-xs disabled:opacity-50"
              >
                Save Repayment
              </button>
            </form>

            <form
              onSubmit={handleExpenseSubmit}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
                <Receipt size={16} className="text-[#C4472F]" />
                <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                  Record Shop Expense
                </p>
              </div>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                disabled={isMigrationLocked}
                className="inp w-full"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Description (e.g., ECG Prepaid, Dispatch Rider)"
                className="inp w-full"
                required
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Amount (GH₵)"
                className="inp w-full"
                required
              />
              <button
                type="submit"
                disabled={isMigrationLocked}
                className="btn-primary w-full py-2 text-xs disabled:opacity-50"
              >
                Save Expense
              </button>
            </form>

            <form
              onSubmit={handleDepositSubmit}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
            >
              <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
                <Building2 size={16} className="text-[#1C8C9E]" />
                <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
                  Record Bank / MoMo Deposit
                </p>
              </div>
              <input
                type="text"
                value={depBank}
                onChange={(e) => setDepBank(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Bank / Merchant Account (e.g., GCB, Ecobank)"
                className="inp w-full"
                required
              />
              <input
                type="text"
                value={depRef}
                onChange={(e) => setDepRef(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Deposit Slip / Transaction Ref"
                className="inp w-full"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                disabled={isMigrationLocked}
                placeholder="Amount (GH₵)"
                className="inp w-full"
                required
              />
              <button
                type="submit"
                disabled={isMigrationLocked}
                className="btn-primary w-full py-2 text-xs disabled:opacity-50"
              >
                Save Bank Deposit
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PROFORMA PRINT MODAL */}
      {previewQuote && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white text-[#16211F] rounded-2xl w-full max-w-lg p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Wallet size={18} className="text-[#0B3B45]" />
                <p className="font-bold text-[#0B3B45]">Proforma Quote Preview</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQuote(null)}
                aria-label="Close proforma preview"
                className="p-1 text-gray-500 hover:text-gray-800"
              >
                <X size={18} />
              </button>
            </div>

            <div id="printable-receipt" className="text-xs space-y-3 font-mono">
              <div className="text-center border-b border-dashed pb-2">
                <p className="font-extrabold text-sm uppercase">
                  {businessDetails?.name || "Electrical Supply Shop"}
                </p>
                {businessDetails?.address && <p>{businessDetails.address}</p>}
                {businessDetails?.phone && <p>Tel: {businessDetails.phone}</p>}
                {businessDetails?.tin && <p>GRA TIN: {businessDetails.tin}</p>}
                <p className="font-bold mt-1">PROFORMA INVOICE / QUOTE</p>
              </div>

              <div className="flex justify-between">
                <span>Quote #: {previewQuote.quoteNumber}</span>
                <span>Date: {previewQuote.date}</span>
              </div>
              <div>
                <p>Client: {previewQuote.customerName}</p>
                {previewQuote.projectRef && <p>Project: {previewQuote.projectRef}</p>}
                <p>Valid Until: {previewQuote.validUntil}</p>
              </div>

              <table className="w-full border-t border-b border-dashed py-1">
                <thead>
                  <tr className="text-left border-b border-dashed">
                    <th className="py-1">Item / Spec</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {previewQuote.items.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="py-1 pr-2">
                        {item.name}
                        {item.spec ? ` (${item.spec})` : ""}
                      </td>
                      <td className="py-1 text-right">
                        {fmt(item.qty, 2)} {item.unitLabel}
                      </td>
                      <td className="py-1 text-right">
                        {fmtGHS(roundMoney(item.unitPrice * item.qty))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="space-y-1 text-right">
                <p>Subtotal: {fmtGHS(previewQuote.subtotal)}</p>
                {(previewQuote.taxAmount ?? 0) > 0 && (
                  <p>Tax: {fmtGHS(previewQuote.taxAmount ?? 0)}</p>
                )}
                <p className="font-extrabold text-sm">
                  Estimated Total: {fmtGHS(previewQuote.totalAmount)}
                </p>
              </div>

              <p className="text-center text-[10px] pt-2 border-t border-dashed">
                Prices valid until {previewQuote.validUntil}. Subject to live stock availability at payment.
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPreviewQuote(null)}
                className="flex-1 py-2 rounded-lg border border-[#DDE3DA] text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary flex-1 py-2 text-xs flex items-center justify-center gap-1.5"
              >
                <Printer size={14} /> Print Proforma
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
