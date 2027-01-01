import { useMemo, useState } from "react";
import { ArrowLeftRight, BarChart3, PackageCheck } from "lucide-react";

export interface BranchOption {
  id: string;
  name: string;
}

export interface TransferStockLine {
  id: string;
  productId: string;
  name: string;
  unit: string;
  stockByBranch: Record<string, number>;
  batchNumber?: string;
  expiryDate?: string;
}

export interface BranchStockTransfer {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  fromBranchId: string;
  toBranchId: string;
  fromBranchName: string;
  toBranchName: string;
  batchNumber?: string;
  reference?: string;
  notes?: string;
  createdAt: string;
  createdByName: string;
}

export function BranchTransferDesk({
  branches,
  items,
  transfers,
  locked,
  onTransfer,
}: {
  branches: BranchOption[];
  items: TransferStockLine[];
  transfers: BranchStockTransfer[];
  locked: boolean;
  onTransfer: (input: {
    itemId: string;
    fromBranchId: string;
    toBranchId: string;
    quantity: number;
    reference?: string;
    notes?: string;
  }) => void;
}) {
  const otherBranches = branches.filter((branch) => branch.id !== "main");
  const [fromBranchId, setFromBranchId] = useState("main");
  const [toBranchId, setToBranchId] = useState(otherBranches[0]?.id || "");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const effectiveFrom = branches.some((branch) => branch.id === fromBranchId) ? fromBranchId : "main";
  const effectiveTo = branches.some((branch) => branch.id === toBranchId) && toBranchId !== effectiveFrom
    ? toBranchId
    : branches.find((branch) => branch.id !== effectiveFrom)?.id || "";
  const availableItems = useMemo(
    () => items.filter((item) => Number(item.stockByBranch[effectiveFrom] || 0) > 0),
    [effectiveFrom, items],
  );
  const selectedItem = availableItems.find((item) => item.id === itemId) || availableItems[0];
  const quantityNumber = Number(quantity);
  const valid = Boolean(selectedItem && effectiveTo && effectiveTo !== effectiveFrom &&
    Number.isFinite(quantityNumber) && quantityNumber > 0 &&
    quantityNumber <= Number(selectedItem.stockByBranch[effectiveFrom] || 0));
  const orderedTransfers = [...transfers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || !selectedItem) return;
    onTransfer({
      itemId: selectedItem.id,
      fromBranchId: effectiveFrom,
      toBranchId: effectiveTo,
      quantity: quantityNumber,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setQuantity("");
    setReference("");
    setNotes("");
  };

  return (
    <section className="space-y-5 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-indigo-900 dark:bg-slate-900">
      <header className="flex items-start gap-3">
        <span className="rounded-xl bg-indigo-50 p-3 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"><ArrowLeftRight size={20} /></span>
        <div><h2 className="text-lg font-bold">Main Branch Control Desk</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Send stock from Main to a sub-branch, or receive a return from a sub-branch into Main. Only workspace owners can post these transfers.</p></div>
      </header>
      {otherBranches.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800">Register an active sub-branch before transferring stock.</p> : (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-semibold">From branch<select value={effectiveFrom} onChange={(event) => { setFromBranchId(event.target.value); setItemId(""); }} className="inp mt-1"><option value="main">Main</option>{otherBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
          <label className="text-xs font-semibold">To branch<select value={effectiveTo} onChange={(event) => setToBranchId(event.target.value)} className="inp mt-1">{branches.filter((branch) => branch.id !== effectiveFrom).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
          <label className="text-xs font-semibold">Product / batch<select required value={selectedItem?.id || ""} onChange={(event) => setItemId(event.target.value)} className="inp mt-1"><option value="">Select stock</option>{availableItems.map((item) => <option key={item.id} value={item.id}>{item.name}{item.batchNumber ? ` · Batch ${item.batchNumber}` : ""} · {Number(item.stockByBranch[effectiveFrom] || 0)} {item.unit}</option>)}</select></label>
          <label className="text-xs font-semibold">Quantity<input type="number" min="0.001" step="0.001" required value={quantity} onChange={(event) => setQuantity(event.target.value)} className="inp mt-1" placeholder={selectedItem ? `Available: ${selectedItem.stockByBranch[effectiveFrom]} ${selectedItem.unit}` : "Quantity"} /></label>
          <label className="text-xs font-semibold">Reference<input value={reference} onChange={(event) => setReference(event.target.value)} className="inp mt-1" placeholder="Optional transfer reference" /></label>
          <label className="text-xs font-semibold">Notes<input value={notes} onChange={(event) => setNotes(event.target.value)} className="inp mt-1" placeholder="Optional notes" /></label>
          <div className="flex items-center gap-2 text-xs text-slate-500 lg:col-span-2"><PackageCheck size={15} /> Source stock decreases and destination stock increases in one saved workspace update.</div>
          <button type="submit" disabled={locked || !valid} className="rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{locked ? "Sync unavailable" : "Post stock transfer"}</button>
        </form>
      )}
      <div><h3 className="mb-2 font-bold">Cross-branch transfer history</h3><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-2">Date</th><th className="p-2">Movement</th><th className="p-2">Item</th><th className="p-2 text-right">Quantity</th><th className="p-2">Reference / user</th></tr></thead><tbody>{orderedTransfers.length ? orderedTransfers.slice(0, 50).map((transfer) => <tr key={transfer.id} className="border-b last:border-0"><td className="p-2">{new Date(transfer.createdAt).toLocaleString()}</td><td className="p-2">{transfer.fromBranchName} → {transfer.toBranchName}</td><td className="p-2">{transfer.productName}{transfer.batchNumber ? ` · ${transfer.batchNumber}` : ""}</td><td className="p-2 text-right font-mono">{transfer.quantity} {transfer.unit}</td><td className="p-2">{transfer.reference || transfer.createdByName}</td></tr>) : <tr><td colSpan={5} className="p-4 text-center text-slate-500">No branch transfers recorded.</td></tr>}</tbody></table></div></div>
    </section>
  );
}

export function BranchReportView({
  branchName,
  branchId,
  items,
  sales,
  expenses,
  transfers,
}: {
  branchName: string;
  branchId: string;
  items: Array<{ name: string; stockQty: number; costPrice?: number; reorderLevel?: number }>;
  sales: Array<{ totalAmount?: number; grossProfit?: number; voided?: boolean; date?: string; createdAt?: string }>;
  expenses: Array<{ amount?: number; date?: string; createdAt?: string; category?: string }>;
  transfers: BranchStockTransfer[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(`${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today);
  const inRange = (value?: string) => {
    const date = String(value || "").slice(0, 10);
    return date >= fromDate && date <= toDate;
  };
  const reportSales = sales.filter((sale) => !sale.voided && inRange(sale.date || sale.createdAt));
  const reportExpenses = expenses.filter((expense) => inRange(expense.date || expense.createdAt));
  const reportTransfers = transfers.filter((transfer) =>
    (transfer.fromBranchId === branchId || transfer.toBranchId === branchId) && inRange(transfer.createdAt),
  );
  const revenue = reportSales.reduce((sum, sale) => sum + (Number(sale.totalAmount) || 0), 0);
  const profit = reportSales.reduce((sum, sale) => sum + (Number(sale.grossProfit) || 0), 0);
  const expenseTotal = reportExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
  const stockUnits = items.reduce((sum, item) => sum + (Number(item.stockQty) || 0), 0);
  const stockValue = items.reduce((sum, item) => sum + (Number(item.stockQty) || 0) * (Number(item.costPrice) || 0), 0);
  const lowStock = items.filter((item) => Number(item.stockQty) <= (Number(item.reorderLevel) || 0)).length;
  const inbound = reportTransfers.filter((transfer) => transfer.toBranchId === branchId).length;
  const outbound = reportTransfers.filter((transfer) => transfer.fromBranchId === branchId).length;
  const money = (amount: number) => `GH₵${amount.toFixed(2)}`;
  const downloadReport = () => {
    const rows: Array<Array<string | number>> = [
      ["Type", "Date", "Detail", "Amount / Quantity", "Reference"],
      ...reportSales.map((sale) => ["Sale", String(sale.date || sale.createdAt || ""), "Branch sale", Number(sale.totalAmount) || 0, ""]),
      ...reportExpenses.map((expense) => ["Expense", String(expense.date || expense.createdAt || ""), String(expense.category || "Branch expense"), Number(expense.amount) || 0, ""]),
      ...reportTransfers.map((transfer) => ["Stock transfer", transfer.createdAt, `${transfer.fromBranchName} to ${transfer.toBranchName}: ${transfer.productName}${transfer.batchNumber ? ` (${transfer.batchNumber})` : ""} ${transfer.unit}`, transfer.quantity, transfer.reference || ""]),
    ];
    const csvCell = (value: string | number) => {
      let text = String(value);
      if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = `${branchName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-branch-report-${fromDate}-to-${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(href);
  };

  return <section className="space-y-4 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm dark:border-teal-900 dark:bg-slate-900">
    <header className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="rounded-xl bg-teal-50 p-3 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><BarChart3 size={20} /></span><div><h2 className="text-lg font-bold">{branchName} Branch Report</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Sales, expenses and transfer activity for the selected period; inventory values show the current branch position.</p></div></div><div className="flex gap-2"><button type="button" onClick={downloadReport} className="rounded-lg border border-teal-700 px-3 py-2 text-xs font-bold text-teal-800 dark:text-teal-200">Download CSV</button><button type="button" onClick={() => window.print()} className="rounded-lg border border-teal-700 px-3 py-2 text-xs font-bold text-teal-800 dark:text-teal-200">Print report</button></div></header>
    <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><label className="text-xs font-semibold">From<input type="date" value={fromDate} max={toDate} onChange={(event) => setFromDate(event.target.value)} className="inp mt-1 block" /></label><label className="text-xs font-semibold">To<input type="date" value={toDate} min={fromDate} onChange={(event) => setToDate(event.target.value)} className="inp mt-1 block" /></label><span className="pb-2 text-xs text-slate-500">{fromDate} through {toDate}</span></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
      ["Sales", String(reportSales.length)], ["Revenue", money(revenue)], ["Gross profit", money(profit)], ["Expenses", money(expenseTotal)],
      ["Stock units", stockUnits.toLocaleString()], ["Stock cost value", money(stockValue)], ["Low stock items", String(lowStock)], ["Transfer records in / out", `${inbound} / ${outbound}`],
    ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-mono text-lg font-bold">{value}</p></div>)}</div>
    <div className="overflow-x-auto"><h3 className="mb-2 font-bold">Branch transfer activity</h3><table className="w-full min-w-[560px] text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-2">Date</th><th className="p-2">Direction</th><th className="p-2">Item</th><th className="p-2 text-right">Quantity</th><th className="p-2">Reference</th></tr></thead><tbody>{reportTransfers.length ? [...reportTransfers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30).map((transfer) => <tr key={transfer.id} className="border-b last:border-0"><td className="p-2">{new Date(transfer.createdAt).toLocaleString()}</td><td className="p-2">{transfer.fromBranchId === branchId ? `Out to ${transfer.toBranchName}` : `In from ${transfer.fromBranchName}`}</td><td className="p-2">{transfer.productName}{transfer.batchNumber ? ` · ${transfer.batchNumber}` : ""}</td><td className="p-2 text-right font-mono">{transfer.quantity} {transfer.unit}</td><td className="p-2">{transfer.reference || "—"}</td></tr>) : <tr><td colSpan={5} className="p-4 text-center text-slate-500">No branch transfers recorded in this period.</td></tr>}</tbody></table></div>
  </section>;
}
