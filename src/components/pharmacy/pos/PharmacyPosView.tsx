import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  BadgeCheck,
  FileSignature,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import {
  calculatePharmacyCartTotals,
  findPharmacyDrugByCode,
  getDrugSellableStock,
  resolvePharmacyUnitPrice,
  roundMoney,
  roundQty,
  validateAndPreparePharmacySale,
} from "../engine";
import type {
  DrugScheduleClass,
  PharmacyCartItem,
  PharmacyDrug,
  PharmacyPaymentMethod,
  PharmacySaleRecord,
  PharmacyUnitMode,
} from "../types";
import PaystackMomoTender from "../../payout/PaystackMomoTender";
import { useWorkspacePaymentsAccess } from "../../payout/useWorkspacePaymentsAccess";

interface PharmacyPosViewProps {
  drugs: PharmacyDrug[];
  categories: string[];
  taxRatePercent: number;
  dispenserName: string;
  isMigrationLocked: boolean;
  onCompleteSale: (sale: PharmacySaleRecord) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
  organizationId?: string;
}

const SCHEDULE_BADGE: Record<DrugScheduleClass, string> = {
  OTC: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  POM: "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  Controlled:
    "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
};

export const PharmacyPosView = memo(function PharmacyPosView({
  drugs,
  categories,
  taxRatePercent,
  dispenserName,
  isMigrationLocked,
  onCompleteSale,
  showToast,
  organizationId,
}: PharmacyPosViewProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [cart, setCart] = useState<PharmacyCartItem[]>([]);

  // Payment & discount state
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState<PharmacyPaymentMethod>("Cash");
  const [cashTendered, setCashTendered] = useState("");
  const [momoAmount, setMomoAmount] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paystackMomoReference, setPaystackMomoReference] = useState("");
  const checkoutFormRef = useRef<HTMLFormElement>(null);
  const { active: paymentsActive } = useWorkspacePaymentsAccess(organizationId, "pharmacy");

  // Prescription metadata (required automatically when POM or Controlled is in cart)
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientAge, setPatientAge] = useState("");
  const [prescriberName, setPrescriberName] = useState("");
  const [prescriberLicense, setPrescriberLicense] = useState("");
  const [facilityName, setFacilityName] = useState("");

  const today = todayISO();

  const filteredDrugs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drugs.filter((d) => {
      if (selectedCategory !== "ALL" && d.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        d.genericName.toLowerCase().includes(q) ||
        (d.brandName || "").toLowerCase().includes(q) ||
        (d.strength || "").toLowerCase().includes(q) ||
        d.sku.toLowerCase().includes(q) ||
        (d.barcode || "").toLowerCase().includes(q) ||
        (d.packBarcode || "").toLowerCase().includes(q)
      );
    });
  }, [drugs, search, selectedCategory]);

  const requiresPrescription = useMemo(
    () =>
      cart.some(
        (item) =>
          item.scheduleClass === "POM" || item.scheduleClass === "Controlled",
      ),
    [cart],
  );

  const totals = useMemo(
    () =>
      calculatePharmacyCartTotals(cart, {
        discount: Number(discount) || 0,
        taxRatePercent,
      }),
    [cart, discount, taxRatePercent],
  );
  useEffect(() => { setPaystackMomoReference(""); }, [cart, totals.totalAmount]);
  useEffect(() => { if (method !== "Paystack MoMo") setPaystackMomoReference(""); }, [method]);

  const addToCart = (
    drug: PharmacyDrug,
    unitMode: PharmacyUnitMode = "base",
    isNhis = false,
  ) => {
    const sellable = getDrugSellableStock(drug, today);
    if (sellable <= 0) {
      showToast(
        `No unexpired stock available for ${drug.genericName}.`,
        "warn",
      );
      return;
    }

    const lineKey = `${drug.id}:${unitMode}:${isNhis ? "nhis" : "cash"}`;
    const multiplier =
      unitMode === "pack" ? Math.max(1, Number(drug.unitsPerPack) || 1) : 1;
    const unitLabel =
      unitMode === "pack" && drug.packName ? drug.packName : drug.baseUnit;
    const unitPrice = resolvePharmacyUnitPrice(drug, unitMode, isNhis);

    setCart((prev) => {
      const existing = prev.find((it) => it.lineKey === lineKey);
      if (existing) {
        return prev.map((it) =>
          it.lineKey === lineKey ? { ...it, qty: roundQty(it.qty + 1) } : it,
        );
      }
      return [
        ...prev,
        {
          lineKey,
          drugId: drug.id,
          genericName: drug.genericName,
          brandName: drug.brandName,
          strength: drug.strength,
          scheduleClass: drug.scheduleClass,
          unitMode,
          unitLabel,
          multiplier,
          qty: 1,
          unitPrice,
          isNhis,
          dosageInstructions: "",
        },
      ];
    });
  };

  const handleCodeScan = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = search.trim().toLowerCase();
    if (!code) return;
    const match = findPharmacyDrugByCode(drugs, code);
    if (!match) {
      showToast("No medicine matches that unit barcode, pack barcode, or SKU.", "warn");
      return;
    }
    addToCart(match.drug, match.unitMode);
    setSearch("");
  };

  const updateLine = (lineKey: string, patch: Partial<PharmacyCartItem>) => {
    setCart((prev) =>
      prev
        .map((it) => (it.lineKey === lineKey ? { ...it, ...patch } : it))
        .filter((it) => it.qty > 0),
    );
  };

  const handleCheckout = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;

    const hasRxDetails = Boolean(
      patientName.trim() && prescriberName.trim(),
    );

    const validation = validateAndPreparePharmacySale(
      drugs,
      cart,
      today,
      hasRxDetails,
    );
    if (!validation.ok) {
      showToast(validation.message, "warn");
      return;
    }

    const total = totals.totalAmount;
    let cashAmount = 0;
    let momoAmt = 0;
    let creditAmount = 0;

    if (method === "Cash") {
      cashAmount = total;
    } else if (method === "MoMo" || method === "Paystack MoMo" || method === "Card") {
      if (method === "Paystack MoMo" && !paystackMomoReference) {
        showToast("Verify the Paystack MoMo payment before recording this sale.", "warn");
        return;
      }
      momoAmt = total;
    } else if (method === "Credit") {
      if (!customerName.trim() && !patientName.trim()) {
        showToast("Enter customer or patient name for credit dispensing.", "warn");
        return;
      }
      creditAmount = total;
    } else if (method === "Split") {
      cashAmount = Math.max(0, roundMoney(Number(cashTendered) || 0));
      momoAmt = Math.max(0, roundMoney(Number(momoAmount) || 0));
      creditAmount = Math.max(0, roundMoney(total - cashAmount - momoAmt));
      if (creditAmount > 0 && !customerName.trim() && !patientName.trim()) {
        showToast("Enter patient/customer name for unpaid split balance.", "warn");
        return;
      }
    }

    const nowISO = new Date().toISOString();
    const sale: PharmacySaleRecord = {
      id: uid(),
      receiptNo: `RX-${Date.now().toString().slice(-6)}`,
      date: today,
      createdAt: nowISO,
      items: validation.stampedItems,
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxAmount: totals.taxAmount,
      taxRatePercent,
      totalAmount: total,
      costOfGoods: totals.costOfGoods,
      grossProfit: totals.grossProfit,
      method: method === "Paystack MoMo" ? "MoMo" : method,
      cashAmount,
      momoAmount: momoAmt,
      creditAmount,
      balanceDue: creditAmount,
      customerName: customerName.trim() || patientName.trim() || undefined,
      customerPhone: customerPhone.trim() || patientPhone.trim() || undefined,
      ...(method === "Paystack MoMo" ? { momoReference: paystackMomoReference } : {}),
      ...(requiresPrescription || hasRxDetails
        ? {
            prescription: {
              patientName: patientName.trim() || customerName.trim(),
              patientPhone: patientPhone.trim() || customerPhone.trim() || undefined,
              patientAge: patientAge.trim() || undefined,
              prescriberName: prescriberName.trim() || "Walk-in / OTC",
              prescriberLicense: prescriberLicense.trim() || undefined,
              facilityName: facilityName.trim() || undefined,
            },
          }
        : {}),
      dispensedBy: dispenserName,
    };

    onCompleteSale(sale);
    setCart([]);
    setDiscount("");
    setCashTendered("");
    setMomoAmount("");
    setPaystackMomoReference("");
    setPatientName("");
    setPatientPhone("");
    setPatientAge("");
    setPrescriberName("");
    setPrescriberLicense("");
    setFacilityName("");
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* Left 7 Columns: Botanical Search & Medicine Cards */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#3B7A5E] dark:text-emerald-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleCodeScan}
                placeholder="Search generic, brand, strength or barcode..."
                className="w-full rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] pl-9 pr-3 py-2 text-sm text-[#102A20] dark:text-emerald-50 focus:outline-none focus:ring-2 focus:ring-[#1B6B4A]"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs font-semibold text-[#134E36] dark:text-emerald-200"
            >
              <option value="ALL">All Therapeutic Classes</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 max-h-[64vh] overflow-y-auto pr-1">
            {filteredDrugs.length === 0 ? (
              <div className="sm:col-span-2 rounded-xl border border-dashed border-[#C8DDD3] dark:border-[#27463B] p-8 text-center text-sm text-[#567467] dark:text-emerald-300/70">
                No matching medicines found. Add stock in Drugs &amp; Batches.
              </div>
            ) : (
              filteredDrugs.map((drug) => {
                const sellable = getDrugSellableStock(drug, today);
                const outOfStock = sellable <= 0;
                const lowStock = !outOfStock && sellable <= drug.reorderLevel;
                const hasPack =
                  Boolean(drug.packName) && Number(drug.unitsPerPack) > 1;

                return (
                  <div
                    key={drug.id}
                    className={`rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 ${
                      outOfStock
                        ? "border-gray-200 dark:border-[#1E332B] bg-gray-50/70 dark:bg-[#0D1A15]/60 opacity-65"
                        : "border-[#D4E4DC] dark:border-[#223E33] bg-[#F9FCFA] dark:bg-[#142720] hover:border-[#1B6B4A] dark:hover:border-emerald-500"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-sm text-[#102A20] dark:text-white leading-snug">
                          {drug.genericName}{" "}
                          {drug.strength && (
                            <span className="text-[#1B6B4A] dark:text-emerald-300">
                              {drug.strength}
                            </span>
                          )}
                        </p>
                        <span
                          className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            SCHEDULE_BADGE[drug.scheduleClass]
                          }`}
                        >
                          {drug.scheduleClass}
                        </span>
                      </div>

                      <p className="text-xs text-[#567467] dark:text-emerald-200/70">
                        {[drug.brandName, drug.dosageForm, drug.sku]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span
                          className={`font-mono font-bold ${
                            outOfStock
                              ? "text-rose-600 dark:text-rose-400"
                              : lowStock
                                ? "text-amber-600 dark:text-amber-300"
                                : "text-[#1B6B4A] dark:text-emerald-300"
                          }`}
                        >
                          {fmt(sellable, 0)} {drug.baseUnit}s valid
                        </span>
                        {drug.nhisCovered && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/70 px-2 py-0.5 rounded-full">
                            <ShieldCheck size={11} /> NHIS
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#E3EFE9] dark:border-[#1E372D]">
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addToCart(drug, "base", false)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#1B6B4A] hover:bg-[#145439] disabled:opacity-40 text-white text-xs font-semibold py-1.5 px-2 transition"
                      >
                        <Plus size={13} />
                        {drug.baseUnit} ({fmtGHS(drug.sellingPrice)})
                      </button>

                      {hasPack && (
                        <button
                          type="button"
                          disabled={sellable < drug.unitsPerPack}
                          onClick={() => addToCart(drug, "pack", false)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#E4F3EC] hover:bg-[#D2EAD9] dark:bg-[#1C3B2F] dark:hover:bg-[#244B3C] disabled:opacity-40 text-[#134E36] dark:text-emerald-200 text-xs font-semibold py-1.5 px-2 transition"
                        >
                          {drug.packName} (
                          {fmtGHS(
                            resolvePharmacyUnitPrice(drug, "pack", false),
                          )}
                          )
                        </button>
                      )}

                      {drug.nhisCovered && (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(drug, "base", true)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-[11px] font-semibold py-1.5 px-2 transition"
                        >
                          <BadgeCheck size={12} /> NHIS (
                          {fmtGHS(drug.nhisTopUpPrice ?? 0)})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right 5 Columns: Dispensing Basket, Dosage Instructions & Checkout */}
      <form
        ref={checkoutFormRef}
        onSubmit={handleCheckout}
        className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#E4F3EC] dark:bg-[#1B3A2E] flex items-center justify-center text-[#1B6B4A] dark:text-emerald-300">
              <Pill size={16} />
            </div>
            <div>
              <h2 className="font-bold text-sm text-[#102A20] dark:text-white">
                Dispensing Basket ({cart.length})
              </h2>
              <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
                Auto-allocates earliest-expiring valid batches (FEFO)
              </p>
            </div>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
            >
              Clear
            </button>
          )}
        </div>

        {/* Cart Lines */}
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {cart.length === 0 ? (
            <div className="rounded-xl bg-[#F6FBF8] dark:bg-[#0B1713] p-6 text-center text-xs text-[#567467] dark:text-emerald-300/70">
              Select medicines from the left catalog to begin dispensing.
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.lineKey}
                className="rounded-xl border border-[#DCECE4] dark:border-[#213D32] bg-[#F8FCF9] dark:bg-[#142720] p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-xs text-[#102A20] dark:text-white">
                      {item.genericName} {item.strength || ""}{" "}
                      {item.isNhis && (
                        <span className="ml-1 text-[10px] font-bold text-teal-600 dark:text-teal-300">
                          [NHIS]
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
                      {item.unitLabel} · {fmtGHS(item.unitPrice)} each
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateLine(item.lineKey, { qty: 0 })}
                    aria-label="Remove item"
                    className="text-rose-500 hover:text-rose-700 p-1"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={item.qty}
                    onChange={(e) =>
                      updateLine(item.lineKey, {
                        qty: roundQty(Number(e.target.value)),
                      })
                    }
                    className="col-span-4 rounded-lg border border-[#C8DDD3] dark:border-[#27463B] bg-white dark:bg-[#0B1713] px-2 py-1 text-xs font-mono font-bold text-center"
                  />
                  <input
                    type="text"
                    value={item.dosageInstructions || ""}
                    onChange={(e) =>
                      updateLine(item.lineKey, {
                        dosageInstructions: e.target.value,
                      })
                    }
                    placeholder="Sig: e.g. 1 tab 3x daily x 5d"
                    className="col-span-8 rounded-lg border border-[#C8DDD3] dark:border-[#27463B] bg-white dark:bg-[#0B1713] px-2.5 py-1 text-xs"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Mandatory Prescription Box when POM or Controlled is in Basket */}
        {requiresPrescription && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/90 dark:bg-amber-950/40 p-3 space-y-2">
            <p className="text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
              <FileSignature size={14} />
              Prescription Details Required (POM / Controlled)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Patient Full Name *"
                required
                className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0E1B16] px-2.5 py-1.5 text-xs"
              />
              <input
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                placeholder="Patient Phone"
                className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0E1B16] px-2.5 py-1.5 text-xs"
              />
              <input
                value={prescriberName}
                onChange={(e) => setPrescriberName(e.target.value)}
                placeholder="Prescriber / Doctor Name *"
                required
                className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0E1B16] px-2.5 py-1.5 text-xs"
              />
              <input
                value={prescriberLicense}
                onChange={(e) => setPrescriberLicense(e.target.value)}
                placeholder="MDC / Reg No. (Optional)"
                className="rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0E1B16] px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        )}

        {/* Payment & Totals */}
        <div className="space-y-2.5 pt-2 border-t border-[#E3EFE9] dark:border-[#1E372D]">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as PharmacyPaymentMethod)
              }
              className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs font-semibold"
            >
              <option value="Cash">Cash Payment</option>
              <option value="MoMo">Mobile Money (MoMo)</option>
              {paymentsActive && <option value="Paystack MoMo">Paystack MoMo</option>}
              <option value="Card">POS Card</option>
              <option value="Credit">Patient / Corporate Credit</option>
              <option value="Split">Split Payment</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              placeholder="Discount (GH₵)"
              className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs"
            />
          </div>

          {method === "Split" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={cashTendered}
                onChange={(e) => setCashTendered(e.target.value)}
                placeholder="Cash Amount (GH₵)"
                className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-white dark:bg-[#0B1713] px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={momoAmount}
                onChange={(e) => setMomoAmount(e.target.value)}
                placeholder="MoMo Amount (GH₵)"
                className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-white dark:bg-[#0B1713] px-3 py-1.5 text-xs"
              />
            </div>
          )}
          {method === "Paystack MoMo" && <PaystackMomoTender key={`${totals.totalAmount}:${cart.length}`} active={paymentsActive} organizationId={organizationId || ""} productId="pharmacy" amountGhs={totals.totalAmount} description="Pharmacy POS sale" onVerified={(reference: string) => { setPaystackMomoReference(reference); window.setTimeout(() => checkoutFormRef.current?.requestSubmit(), 0); }} />}

          {!requiresPrescription && (
            <div className="grid grid-cols-2 gap-2">
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  method === "Credit"
                    ? "Patient / Account Name *"
                    : "Customer Name (Optional)"
                }
                required={method === "Credit"}
                className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-1.5 text-xs"
              />
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (Optional)"
                className="rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-1.5 text-xs"
              />
            </div>
          )}

          <div className="rounded-xl bg-[#EEF7F2] dark:bg-[#142921] p-3 space-y-1 text-xs">
            <div className="flex justify-between text-[#567467] dark:text-emerald-200/80">
              <span>Subtotal</span>
              <span className="font-mono">{fmtGHS(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                <span>Discount</span>
                <span className="font-mono">-{fmtGHS(totals.discount)}</span>
              </div>
            )}
            {totals.taxAmount > 0 && (
              <div className="flex justify-between text-[#567467] dark:text-emerald-200/80">
                <span>Tax ({taxRatePercent}%)</span>
                <span className="font-mono">{fmtGHS(totals.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-1.5 border-t border-[#D4E4DC] dark:border-[#234135] font-extrabold text-base text-[#102A20] dark:text-white">
              <span>Total Payable</span>
              <span className="font-mono text-[#1B6B4A] dark:text-emerald-300">
                {fmtGHS(totals.totalAmount)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!cart.length || isMigrationLocked}
            className="w-full rounded-xl bg-gradient-to-r from-[#1B6B4A] to-[#1D7874] hover:from-[#15573C] hover:to-[#16605D] disabled:opacity-45 text-white font-bold text-sm py-3 shadow-sm transition flex items-center justify-center gap-2"
          >
            <Sparkles size={16} />
            Dispense &amp; Print Label Receipt
          </button>
        </div>
      </form>
    </div>
  );
});
