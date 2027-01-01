import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import {
  convertFromGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyConfig,
  LogisticsCatalogItem,
  LogisticsCategory,
  LogisticsFulfillmentStatus,
  SchoolClass,
  SchoolRole,
  StudentLogisticsCharge,
  StudentRecord,
} from "../types";

export interface StudentLogisticsViewProps {
  terms: AcademicTerm[];
  classes: SchoolClass[];
  students: StudentRecord[];
  catalog: LogisticsCatalogItem[];
  charges: StudentLogisticsCharge[];
  defaultCurrency: string;
  currencies: CurrencyConfig[];
  userRole: SchoolRole;
  actorLabel?: string;
  onSaveCatalogItem: (item: LogisticsCatalogItem) => void;
  onDeleteCatalogItem: (itemId: string) => void;
  onAddCharges: (newCharges: StudentLogisticsCharge[]) => void;
  onRecordChargePayment: (chargeId: string, amountGhs: number) => void;
  onMarkChargeIssued: (chargeId: string, issuedBy: string) => void;
  onDeleteCharge: (chargeId: string) => void;
}

const CATEGORY_LABELS: Record<LogisticsCategory, string> = {
  uniform: "Uniforms & Attire",
  books: "Textbooks",
  stationery: "Stationery",
  transport: "Transport / Bus",
  boarding: "Boarding Kit",
  lab_kit: "Lab & Practical Kit",
  id_card: "ID Card",
  other: "Other",
};

const STATUS_BADGE_STYLES: Record<LogisticsFulfillmentStatus, string> = {
  pending_payment:
    "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  billed:
    "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300",
  issued:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  returned:
    "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const STATUS_LABELS: Record<LogisticsFulfillmentStatus, string> = {
  pending_payment: "Pending Payment",
  billed: "Paid / Ready",
  issued: "Issued",
  returned: "Returned",
};

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function StudentLogisticsView({
  terms,
  classes,
  students,
  catalog,
  charges,
  defaultCurrency,
  currencies,
  userRole,
  actorLabel = userRole,
  onSaveCatalogItem,
  onDeleteCatalogItem,
  onAddCharges,
  onRecordChargePayment,
  onMarkChargeIssued,
  onDeleteCharge,
}: StudentLogisticsViewProps) {
  const activeTerm = useMemo(
    () => terms.find((t) => t.isCurrent) ?? terms[0] ?? null,
    [terms],
  );

  const canManageCatalog = userRole === "owner" || userRole === "manager";
  const canBillAndCollect =
    userRole === "owner" || userRole === "manager" || userRole === "cashier";

  const [activeTab, setActiveTab] = useState<"charges" | "bill" | "catalog">(
    "charges",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [termFilter, setTermFilter] = useState<string>(activeTerm?.id ?? "all");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Payment inline modal state
  const [payingChargeId, setPayingChargeId] = useState<string | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>("");

  // Billing form state
  const [billMode, setBillMode] = useState<"single" | "class">("single");
  const [billTermId, setBillTermId] = useState<string>(activeTerm?.id ?? "");
  const [billItemId, setBillItemId] = useState<string>(catalog[0]?.id ?? "");
  const [billStudentId, setBillStudentId] = useState<string>(
    students[0]?.id ?? "",
  );
  const [billClassId, setBillClassId] = useState<string>(classes[0]?.id ?? "");
  const [billQuantity, setBillQuantity] = useState<number>(1);
  const [billNote, setBillNote] = useState<string>("");

  // Catalog form state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] =
    useState<LogisticsCategory>("uniform");
  const [itemPriceGhs, setItemPriceGhs] = useState<string>("");
  const [itemStock, setItemStock] = useState<string>("0");
  const [itemReorder, setItemReorder] = useState<string>("5");
  const [itemActive, setItemActive] = useState(true);

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const showMessage = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  // --- Computed Maps & KPIs ---
  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );
  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes],
  );
  const catalogMap = useMemo(
    () => new Map(catalog.map((i) => [i.id, i])),
    [catalog],
  );

  const filteredCharges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return charges.filter((ch) => {
      if (termFilter !== "all" && ch.termId !== termFilter) return false;
      if (statusFilter !== "all" && ch.status !== statusFilter) return false;
      if (!q) return true;
      const stu = studentMap.get(ch.studentId);
      const cls = classMap.get(ch.classId);
      return (
        ch.itemNameSnapshot.toLowerCase().includes(q) ||
        (stu?.fullName ?? "").toLowerCase().includes(q) ||
        (stu?.admissionNumber ?? "").toLowerCase().includes(q) ||
        (cls?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [charges, termFilter, statusFilter, searchQuery, studentMap, classMap]);

  const kpis = useMemo(() => {
    const scoped =
      termFilter === "all"
        ? charges
        : charges.filter((c) => c.termId === termFilter);
    const totalBilledGhs = roundMoney(
      scoped.reduce((sum, c) => sum + c.totalGhs, 0),
    );
    const totalCollectedGhs = roundMoney(
      scoped.reduce((sum, c) => sum + c.amountPaidGhs, 0),
    );
    const pendingBalanceGhs = roundMoney(
      Math.max(0, totalBilledGhs - totalCollectedGhs),
    );
    const pendingHandovers = scoped.filter(
      (c) => c.status !== "issued" && c.status !== "returned",
    ).length;
    const lowStockCount = catalog.filter(
      (i) =>
        i.active &&
        typeof i.reorderLevel === "number" &&
        i.stockQuantity <= i.reorderLevel,
    ).length;
    return {
      totalBilledGhs,
      totalCollectedGhs,
      pendingBalanceGhs,
      pendingHandovers,
      lowStockCount,
    };
  }, [charges, termFilter, catalog]);

  // --- Handlers ---
  const handleSaveCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      showMessage("error", "Please enter an item name.");
      return;
    }
    const price = Number(itemPriceGhs);
    if (!Number.isFinite(price) || price < 0) {
      showMessage("error", "Enter a valid unit price.");
      return;
    }
    const stock = Math.max(0, Math.floor(Number(itemStock) || 0));
    const reorder = Math.max(0, Math.floor(Number(itemReorder) || 0));

    onSaveCatalogItem({
      id: editingItemId ?? generateId("log-item"),
      name: itemName.trim(),
      category: itemCategory,
      unitPriceGhs: roundMoney(price),
      stockQuantity: stock,
      reorderLevel: reorder,
      active: itemActive,
    });

    setEditingItemId(null);
    setItemName("");
    setItemPriceGhs("");
    setItemStock("0");
    setItemReorder("5");
    setItemActive(true);
    showMessage(
      "success",
      editingItemId ? "Logistics item updated." : "Logistics item added.",
    );
  };

  const startEditCatalogItem = (item: LogisticsCatalogItem) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemPriceGhs(String(item.unitPriceGhs));
    setItemStock(String(item.stockQuantity));
    setItemReorder(String(item.reorderLevel ?? 5));
    setItemActive(item.active);
  };

  const handleBillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = catalogMap.get(billItemId);
    if (!item) {
      showMessage("error", "Please select a logistics item.");
      return;
    }
    const targetTermId = billTermId || activeTerm?.id;
    if (!targetTermId) {
      showMessage("error", "Configure an academic term before billing.");
      return;
    }
    const qty = Math.max(1, Math.floor(Number(billQuantity) || 1));
    const nowIso = new Date().toISOString();

    if (billMode === "single") {
      const student = studentMap.get(billStudentId);
      if (!student) {
        showMessage("error", "Select a student to bill.");
        return;
      }
      const total = roundMoney(item.unitPriceGhs * qty);
      onAddCharges([
        {
          id: generateId("log-chg"),
          termId: targetTermId,
          studentId: student.id,
          classId: student.classId,
          itemId: item.id,
          itemNameSnapshot: item.name,
          quantity: qty,
          unitPriceGhs: item.unitPriceGhs,
          totalGhs: total,
          amountPaidGhs: 0,
          status: total === 0 ? "billed" : "pending_payment",
          createdAt: nowIso,
          note: billNote.trim() || undefined,
        },
      ]);
      setBillNote("");
      setActiveTab("charges");
      showMessage("success", `Billed ${qty}x ${item.name} to ${student.fullName}.`);
      return;
    }

    const classStudents = students.filter(
      (s) => s.classId === billClassId && s.status === "active",
    );
    if (classStudents.length === 0) {
      showMessage("error", "No active students found in the selected class.");
      return;
    }
    const total = roundMoney(item.unitPriceGhs * qty);
    const bulkCharges: StudentLogisticsCharge[] = classStudents.map((stu) => ({
      id: generateId("log-chg"),
      termId: targetTermId,
      studentId: stu.id,
      classId: stu.classId,
      itemId: item.id,
      itemNameSnapshot: item.name,
      quantity: qty,
      unitPriceGhs: item.unitPriceGhs,
      totalGhs: total,
      amountPaidGhs: 0,
      status: total === 0 ? "billed" : "pending_payment",
      createdAt: nowIso,
      note: billNote.trim() || undefined,
    }));
    onAddCharges(bulkCharges);
    setBillNote("");
    setActiveTab("charges");
    showMessage(
      "success",
      `Bulk-billed ${qty}x ${item.name} to ${bulkCharges.length} active student(s).`,
    );
  };

  const handleConfirmPayment = (charge: StudentLogisticsCharge) => {
    const amount = Number(paymentAmountInput);
    const balance = roundMoney(charge.totalGhs - charge.amountPaidGhs);
    if (!Number.isFinite(amount) || amount <= 0) {
      showMessage("error", "Enter a payment amount greater than zero.");
      return;
    }
    if (amount > balance + 0.001) {
      showMessage(
        "error",
        `Amount exceeds remaining balance (${formatMoney(balance)}).`,
      );
      return;
    }
    onRecordChargePayment(charge.id, roundMoney(amount));
    setPayingChargeId(null);
    setPaymentAmountInput("");
    showMessage("success", "Payment recorded for logistics charge.");
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B3B45] via-[#0E515E] to-[#136978] p-5 text-white shadow-md sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-cyan-300/15 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-white/15 p-2.5 text-cyan-100 ring-1 ring-white/25">
              <Package size={22} aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200">
                Bursary & Supplies
              </p>
              <h2 className="mt-0.5 text-xl font-extrabold sm:text-2xl">
                Student Logistics & Billing
              </h2>
              <p className="mt-1 text-xs text-cyan-100/85">
                Bill uniforms, textbooks, stationery, and kits to learners, then
                track payment and physical handover.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "charges", label: "Student Charges" },
                { id: "bill", label: "Bill / Bulk Assign" },
                { id: "catalog", label: "Item Catalog" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === tab.id
                    ? "bg-white text-[#0B3B45] shadow-sm"
                    : "border border-white/25 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 size={16} />
          ) : (
            <AlertTriangle size={16} />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl border border-cyan-200/80 bg-white p-4 shadow-sm dark:border-cyan-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-cyan-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Logistics Billed</span>
            <Package size={16} className="text-cyan-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {formatMoney(kpis.totalBilledGhs)}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Collected</span>
            <Wallet size={16} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
            {formatMoney(kpis.totalCollectedGhs)}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 bg-white p-4 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-amber-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Outstanding Balance</span>
            <AlertTriangle size={16} className="text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-700 dark:text-amber-300">
            {formatMoney(kpis.pendingBalanceGhs)}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-violet-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-violet-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Pending Handovers</span>
            <PackageCheck size={16} className="text-violet-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-violet-700 dark:text-violet-300">
              {kpis.pendingHandovers}
            </span>
            {kpis.lowStockCount > 0 && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {kpis.lowStockCount} low stock
              </span>
            )}
          </div>
        </div>
      </div>

      {/* TAB: Student Charges */}
      {activeTab === "charges" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student, admission #, class, or item..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Terms</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.academicYear} · {t.termName}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Statuses</option>
                <option value="pending_payment">Pending Payment</option>
                <option value="billed">Paid / Ready</option>
                <option value="issued">Issued</option>
                <option value="returned">Returned</option>
              </select>
            </div>
          </div>

          {filteredCharges.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No logistics charges match the current filter. Use{" "}
              <button
                type="button"
                onClick={() => setActiveTab("bill")}
                className="font-semibold text-cyan-700 underline dark:text-cyan-400"
              >
                Bill / Bulk Assign
              </button>{" "}
              to add student logistics charges.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Student</th>
                    <th className="py-2.5 pr-3">Item</th>
                    <th className="py-2.5 pr-3 text-right">Qty</th>
                    <th className="py-2.5 pr-3 text-right">Total</th>
                    <th className="py-2.5 pr-3 text-right">Paid</th>
                    <th className="py-2.5 pr-3 text-right">Balance</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCharges.map((ch) => {
                    const stu = studentMap.get(ch.studentId);
                    const cls = classMap.get(ch.classId);
                    const balance = roundMoney(
                      Math.max(0, ch.totalGhs - ch.amountPaidGhs),
                    );
                    const isPaying = payingChargeId === ch.id;

                    return (
                      <tr
                        key={ch.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {stu?.fullName ?? ch.studentId}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {cls?.name ?? "Unassigned"}
                            {stu?.admissionNumber
                              ? ` · ${stu.admissionNumber}`
                              : ""}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {ch.itemNameSnapshot}
                          </div>
                          {ch.note && (
                            <div className="text-xs text-slate-500">
                              {ch.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-right font-medium">
                          {ch.quantity}
                        </td>
                        <td className="py-3 pr-3 text-right font-semibold">
                          {formatMoney(ch.totalGhs)}
                        </td>
                        <td className="py-3 pr-3 text-right text-emerald-700 dark:text-emerald-300">
                          {formatMoney(ch.amountPaidGhs)}
                        </td>
                        <td className="py-3 pr-3 text-right font-semibold text-amber-700 dark:text-amber-300">
                          {formatMoney(balance)}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE_STYLES[ch.status]}`}
                          >
                            {STATUS_LABELS[ch.status]}
                          </span>
                          {ch.issuedAt && (
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              {ch.issuedAt.slice(0, 10)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {isPaying ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={paymentAmountInput}
                                onChange={(e) =>
                                  setPaymentAmountInput(e.target.value)
                                }
                                placeholder={String(balance)}
                                className="w-24 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmPayment(ch)}
                                className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingChargeId(null);
                                  setPaymentAmountInput("");
                                }}
                                className="rounded border px-2 py-1 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canBillAndCollect && balance > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingChargeId(ch.id);
                                    setPaymentAmountInput(String(balance));
                                  }}
                                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                                >
                                  Pay
                                </button>
                              )}
                              {canBillAndCollect &&
                                ch.status !== "issued" &&
                                ch.status !== "returned" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onMarkChargeIssued(ch.id, actorLabel);
                                      showMessage(
                                        "success",
                                        `${ch.itemNameSnapshot} marked as issued.`,
                                      );
                                    }}
                                    className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100 dark:bg-violet-950/60 dark:text-violet-300"
                                  >
                                    Issue
                                  </button>
                                )}
                              {canManageCatalog && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteCharge(ch.id)}
                                  title="Delete charge"
                                  className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB: Bill / Bulk Assign */}
      {activeTab === "bill" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {!canBillAndCollect ? (
            <p className="text-sm text-slate-500">
              Your role does not have permission to bill logistics items.
            </p>
          ) : (
            <form onSubmit={handleBillSubmit} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Assign Logistics Charge
                  </h3>
                  <p className="text-xs text-slate-500">
                    Bill a single learner or bulk-bill an entire active class.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 p-1 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setBillMode("single")}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      billMode === "single"
                        ? "bg-[#0B3B45] text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Single Student
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillMode("class")}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                      billMode === "class"
                        ? "bg-[#0B3B45] text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Users size={13} /> Entire Class
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Academic Term</span>
                  <select
                    value={billTermId || activeTerm?.id || ""}
                    onChange={(e) => setBillTermId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {terms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.academicYear} · {t.termName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Logistics Item</span>
                  <select
                    value={billItemId}
                    onChange={(e) => setBillItemId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {catalog.length === 0 && (
                      <option value="">No items in catalog</option>
                    )}
                    {catalog
                      .filter((i) => i.active)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {formatMoney(item.unitPriceGhs)} (Stock:{" "}
                          {item.stockQuantity})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Quantity</span>
                  <input
                    type="number"
                    min={1}
                    value={billQuantity}
                    onChange={(e) =>
                      setBillQuantity(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>

                {billMode === "single" ? (
                  <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Student</span>
                    <select
                      value={billStudentId}
                      onChange={(e) => setBillStudentId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.admissionNumber})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Target Class (Active Students)</span>
                    <select
                      value={billClassId}
                      onChange={(e) => setBillClassId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {classes.map((c) => {
                        const count = students.filter(
                          (s) => s.classId === c.id && s.status === "active",
                        ).length;
                        return (
                          <option key={c.id} value={c.id}>
                            {c.name} ({count} active)
                          </option>
                        );
                      })}
                    </select>
                  </label>
                )}

                <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <span>Optional Note</span>
                  <input
                    type="text"
                    value={billNote}
                    onChange={(e) => setBillNote(e.target.value)}
                    placeholder="e.g., Size L, replacement copy, Term 1 bundle"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B45] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#12505c]"
                >
                  <Plus size={16} />
                  {billMode === "single"
                    ? "Bill Student"
                    : "Bulk-Bill Selected Class"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* TAB: Item Catalog */}
      {activeTab === "catalog" && (
        <div className="grid gap-5 lg:grid-cols-3">
          {canManageCatalog && (
            <form
              onSubmit={handleSaveCatalog}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingItemId ? "Edit Catalog Item" : "Add Logistics Item"}
              </h3>

              <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Item Name</span>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., PE Uniform (Size M)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Category</span>
                <select
                  value={itemCategory}
                  onChange={(e) =>
                    setItemCategory(e.target.value as LogisticsCategory)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Unit Price (GHS)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={itemPriceGhs}
                    onChange={(e) => setItemPriceGhs(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>

                <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Stock Qty</span>
                  <input
                    type="number"
                    min="0"
                    value={itemStock}
                    onChange={(e) => setItemStock(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Reorder Level</span>
                  <input
                    type="number"
                    min="0"
                    value={itemReorder}
                    onChange={(e) => setItemReorder(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>

                <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={itemActive}
                    onChange={(e) => setItemActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Active item</span>
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#0B3B45] px-4 py-2 text-sm font-bold text-white hover:bg-[#12505c]"
                >
                  {editingItemId ? "Update Item" : "Add to Catalog"}
                </button>
                {editingItemId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItemId(null);
                      setItemName("");
                      setItemPriceGhs("");
                    }}
                    className="rounded-lg border px-3 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          <div
            className={`space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
              canManageCatalog ? "lg:col-span-2" : "lg:col-span-3"
            }`}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Catalog Items ({catalog.length})
            </h3>

            {catalog.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
                No logistics items yet. Add uniforms, textbooks, or stationery
                to begin billing.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {catalog.map((item) => {
                  const isLowStock =
                    item.active &&
                    typeof item.reorderLevel === "number" &&
                    item.stockQuantity <= item.reorderLevel;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300">
                            {CATEGORY_LABELS[item.category]}
                          </span>
                          {isLowStock && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Low Stock
                            </span>
                          )}
                        </div>
                        <h4 className="mt-2 font-bold text-slate-900 dark:text-white">
                          {item.name}
                        </h4>
                        <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {formatMoney(item.unitPriceGhs)}
                          </span>
                          <span>Stock: {item.stockQuantity}</span>
                        </div>
                      </div>

                      {canManageCatalog && (
                        <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => startEditCatalogItem(item)}
                            className="rounded px-2.5 py-1 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-950/50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCatalogItem(item.id)}
                            className="rounded px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
