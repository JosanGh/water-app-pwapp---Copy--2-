import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { FileText, Package, Search, ShoppingCart, Trash2 } from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import {
  calculateElectricalTotals,
  computeWarrantyExpiryISO,
  deductElectricalStock,
  resolveElectricalUnitPrice,
  roundMoney,
  roundQty,
  validateElectricalStock,
  createElectricalDocumentNumber,
} from "../engine";
import type {
  ElectricalCartItem,
  ElectricalPaymentMethod,
  ElectricalProduct,
  ElectricalQuote,
  ElectricalSale,
  ElectricalSaleRecord,
  ElectricalUnitMode,
} from "../types";
import PaystackMomoTender from "../../payout/PaystackMomoTender";
import { useWorkspacePaymentsAccess } from "../../payout/useWorkspacePaymentsAccess";

interface ElectricalPosTabProps {
  products: ElectricalProduct[];
  existingSales?: ElectricalSaleRecord[];
  categories: string[];
  taxRatePercent: number;
  cashierName: string;
  branchId?: string;
  isMigrationLocked: boolean;
  onCompleteSale: (
    sale: ElectricalSale,
    nextProducts: ElectricalProduct[],
    options?: { printReceipt?: boolean },
  ) => boolean | void | Promise<boolean | void>;
  onSaveQuote: (quote: ElectricalQuote) => boolean | void | Promise<boolean | void>;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
  organizationId?: string;
}

export const ElectricalPosTab = memo(function ElectricalPosTab({
  products,
  existingSales = [],
  categories,
  taxRatePercent,
  cashierName,
  branchId = "main",
  isMigrationLocked,
  onCompleteSale,
  onSaveQuote,
  showToast,
  organizationId,
}: ElectricalPosTabProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<ElectricalCartItem[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [payMethod, setPayMethod] = useState<ElectricalPaymentMethod>("Cash");
  const [splitCash, setSplitCash] = useState("");
  const [splitMomo, setSplitMomo] = useState("");
  const [momoReference, setMomoReference] = useState("");
  const [cashTendered, setCashTendered] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [projectName, setProjectName] = useState("");
  const checkoutLock = useRef(false);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const quoteLock = useRef(false);
  const [quotePending, setQuotePending] = useState(false);
  const [paystackMomoReference, setPaystackMomoReference] = useState("");
  const checkoutFormRef = useRef<HTMLFormElement>(null);
  const { active: paymentsActive } = useWorkspacePaymentsAccess(organizationId, "electrical-shop");

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.spec || "").toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q)
      );
    });
  }, [category, products, search]);

  const addToCart = useCallback(
    (product: ElectricalProduct, unitMode: ElectricalUnitMode = "base") => {
      const unitsPerPack = Math.max(1, Number(product.unitsPerPack) || 1);
      if (product.requiresSerial && unitMode !== "base") {
        showToast?.("Serialized items must be sold one base unit at a time.", "warn");
        return;
      }
      const multiplier = unitMode === "pack" ? unitsPerPack : 1;
      const lineKey = product.requiresSerial ? `${product.id}:base:${uid()}` : `${product.id}:${unitMode}`;
      const currentDemand = cart
        .filter((item) => item.productId === product.id)
        .reduce((sum, item) => sum + item.qty * item.multiplier, 0);

      if (roundQty(currentDemand + multiplier) > product.stockQty) {
        showToast?.(
          `Not enough stock for ${product.name} (${product.stockQty} ${product.baseUnit} left).`,
          "warn",
        );
        return;
      }

      const existing = product.requiresSerial ? undefined : cart.find((item) => item.lineKey === lineKey);
      if (existing) {
        setCart((prev) => prev.map((item) =>
          item.lineKey === lineKey ? { ...item, qty: roundQty(item.qty + 1) } : item,
        ));
        return;
      }

      const unitLabel =
        unitMode === "pack" && product.packName
          ? `${product.packName} (${unitsPerPack} ${product.baseUnit})`
          : product.baseUnit || "Piece";

      setCart((prev) => [
        ...prev,
        {
          lineKey,
          productId: product.id,
          name: product.name,
          spec: product.spec,
          unitMode,
          unitLabel,
          multiplier,
          qty: 1,
          unitPrice: resolveElectricalUnitPrice(product, unitMode),
          costPerBaseUnit: Number(product.costPrice) || 0,
          warrantyMonths: Number(product.warrantyMonths) || 0,
        },
      ]);
    },
    [cart, showToast],
  );

  const handleSearchEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === q) ||
        p.sku.toLowerCase() === q,
    );
    if (match) {
      addToCart(match, "base");
      setSearch("");
    }
  };

  const updateCartQty = (lineKey: string, rawQty: number) => {
    const nextQty = roundQty(rawQty);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.lineKey !== lineKey));
      return;
    }

    const target = cart.find((item) => item.lineKey === lineKey);
    if (!target) return;
    if (productsById.get(target.productId)?.requiresSerial && nextQty !== 1) {
      showToast?.("Add one serialized unit per line and enter its serial number.", "warn");
      return;
    }
    const product = productsById.get(target.productId);
    if (!product) return;

    const otherDemand = cart
      .filter((item) => item.productId === target.productId && item.lineKey !== lineKey)
      .reduce((sum, item) => sum + item.qty * item.multiplier, 0);

    if (roundQty(otherDemand + nextQty * target.multiplier) > product.stockQty) {
      showToast?.(
        `Only ${product.stockQty} ${product.baseUnit} left for ${product.name}.`,
        "warn",
      );
      return;
    }

    setCart((prev) => prev.map((item) =>
      item.lineKey === lineKey ? { ...item, qty: nextQty } : item,
    ));
  };

  const updateLineSerial = (lineKey: string, serialNumber: string) => {
    setCart((prev) =>
      prev.map((c) => (c.lineKey === lineKey ? { ...c, serialNumber } : c)),
    );
  };

  const totals = useMemo(
    () =>
      calculateElectricalTotals(
        cart,
        Number(discountInput) || 0,
        taxRatePercent,
      ),
    [cart, discountInput, taxRatePercent],
  );
  useEffect(() => { setPaystackMomoReference(""); }, [cart, totals.totalAmount]);
  useEffect(() => { if (payMethod !== "Paystack MoMo") setPaystackMomoReference(""); }, [payMethod]);

  const clearForm = () => {
    setCart([]);
    setDiscountInput("");
    setSplitCash("");
    setSplitMomo("");
    setMomoReference("");
    setCashTendered("");
    setCustomerName("");
    setCustomerPhone("");
    setProjectName("");
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (checkoutLock.current) return;
    if (isMigrationLocked) {
      showToast?.("Workspace is locked pending legacy migration.", "warn");
      return;
    }

    const stockCheck = validateElectricalStock(cart, productsById);
    if (!stockCheck.ok) {
      showToast?.(stockCheck.message, "warn");
      return;
    }

    for (const item of cart) {
      const prod = productsById.get(item.productId);
      if (prod?.requiresSerial && (item.qty !== 1 || item.multiplier !== 1 || !item.serialNumber?.trim())) {
        showToast?.(`Serial number is required for ${item.name}.`, "warn");
        return;
      }
    }
    const usedSerials = new Set(
      existingSales
        .filter((sale) => !sale.voided)
        .flatMap((sale) => (sale.items || []).map((item) => item.serialNumber?.trim().toLowerCase()).filter(Boolean) as string[]),
    );
    const cartSerials = new Set<string>();
    for (const item of cart) {
      const serial = item.serialNumber?.trim().toLowerCase();
      if (!serial) continue;
      if (usedSerials.has(serial) || cartSerials.has(serial)) {
        showToast?.(`Serial number ${item.serialNumber} has already been used. Check the item or serial entry.`, "warn");
        return;
      }
      cartSerials.add(serial);
    }

    let cashAmount = 0;
    let recordedCashTendered: number | undefined;
    let changeDue = 0;
    let momoAmount = 0;
    let balanceDue = 0;

    if (payMethod === "Cash") {
      cashAmount = totals.totalAmount;
      recordedCashTendered = cashTendered.trim() ? roundMoney(Number(cashTendered)) : totals.totalAmount;
      if (!Number.isFinite(recordedCashTendered) || recordedCashTendered < totals.totalAmount) {
        showToast?.(`Cash received must be at least ${fmtGHS(totals.totalAmount)}.`, "warn");
        return;
      }
      changeDue = roundMoney(recordedCashTendered - totals.totalAmount);
    } else if (payMethod === "Mobile Money") {
      if (!momoReference.trim()) {
        showToast?.("Enter the MoMo transaction reference for reconciliation.", "warn");
        return;
      }
      momoAmount = totals.totalAmount;
    } else if (payMethod === "Paystack MoMo") {
      if (!paystackMomoReference) {
        showToast?.("Verify the Paystack MoMo payment before recording this sale.", "warn");
        return;
      }
      momoAmount = totals.totalAmount;
    } else if (payMethod === "Split") {
      cashAmount = roundMoney(Number(splitCash));
      momoAmount = roundMoney(Number(splitMomo));
      if (!Number.isFinite(cashAmount) || !Number.isFinite(momoAmount) || cashAmount < 0 || momoAmount < 0 || roundMoney(cashAmount + momoAmount) !== totals.totalAmount) {
        showToast?.(
          `Cash + MoMo (${fmtGHS(cashAmount + momoAmount)}) must equal ${fmtGHS(totals.totalAmount)}.`,
          "warn",
        );
        return;
      }
      if (momoAmount > 0 && !momoReference.trim()) {
        showToast?.("Enter the MoMo transaction reference for reconciliation.", "warn");
        return;
      }
    } else if (payMethod === "Credit") {
      if (!customerName.trim()) {
        showToast?.("Client or contractor name is required for credit sales.", "warn");
        return;
      }
      balanceDue = totals.totalAmount;
    }

    const saleDate = todayISO();
    const saleItems = cart.map((item) => {
      const baseUnitsSold = roundQty(item.qty * Math.max(1, item.multiplier));
      return {
        productId: item.productId,
        name: item.name,
        spec: item.spec,
        unitMode: item.unitMode,
        unitLabel: item.unitLabel,
        qty: item.qty,
        baseUnitsSold,
        unitPrice: item.unitPrice,
        costOfGoods: roundMoney(baseUnitsSold * item.costPerBaseUnit),
        lineTotal: roundMoney(item.qty * item.unitPrice),
        serialNumber: item.serialNumber?.trim() || undefined,
        warrantyUntil: computeWarrantyExpiryISO(saleDate, item.warrantyMonths),
      };
    });

    const sale: ElectricalSale = {
      id: uid(),
      receiptNo: createElectricalDocumentNumber("EL"),
      date: saleDate,
      createdAt: new Date().toISOString(),
      contractorName: customerName.trim() || undefined,
      items: saleItems,
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxRatePercent,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      costOfGoods: totals.costOfGoods,
      grossProfit: totals.grossProfit,
      method: payMethod === "Paystack MoMo" ? "Mobile Money" : payMethod,
      cashAmount,
      cashTendered: recordedCashTendered,
      changeDue,
      momoAmount,
      momoReference: (payMethod === "Paystack MoMo" ? paystackMomoReference : momoReference.trim()) || undefined,
      balanceDue,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      cashierName,
      branchId,
    };

    const nextProducts = deductElectricalStock(products, saleItems);
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const printReceipt =
      !(submitter instanceof HTMLButtonElement) || submitter.dataset.printReceipt !== "false";
    checkoutLock.current = true;
    setCheckoutPending(true);
    try {
      const saved = await onCompleteSale(sale, nextProducts, { printReceipt });
      if (saved !== false) clearForm();
    } catch (error) {
      showToast?.(error instanceof Error ? error.message : "Could not save this sale.", "warn");
    } finally {
      checkoutLock.current = false;
      setCheckoutPending(false);
    }
  };

  const handleCreateQuote = async () => {
    if (quoteLock.current || isMigrationLocked) return;
    if (!cart.length) {
      showToast?.("Add items to create a contractor quote.", "warn");
      return;
    }
    if (!customerName.trim()) {
      showToast?.("Enter contractor or customer name for the quote.", "warn");
      return;
    }

    const quoteDate = todayISO();
    const quoteNo = createElectricalDocumentNumber("QT");
    const client = customerName.trim();

    const quote: ElectricalQuote = {
      id: uid(),
      quoteNo,
      quoteNumber: quoteNo,
      date: quoteDate,
      ts: new Date().toISOString(),
      validUntil: computeWarrantyExpiryISO(quoteDate, 1) || quoteDate,
      contractorName: client,
      contractorPhone: customerPhone.trim() || undefined,
      customerName: client,
      customerPhone: customerPhone.trim() || undefined,
      projectName: projectName.trim() || undefined,
      projectRef: projectName.trim() || undefined,
      items: cart,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      taxRatePercent,
      discount: totals.discount,
      totalAmount: totals.totalAmount,
      status: "open",
      createdBy: cashierName,
      branchId,
    };

    quoteLock.current = true;
    setQuotePending(true);
    try {
      const saved = await onSaveQuote(quote);
      if (saved !== false) clearForm();
    } catch (error) {
      showToast?.(
        error instanceof Error ? error.message : "Could not save the contractor quote.",
        "warn",
      );
    } finally {
      quoteLock.current = false;
      setQuotePending(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchEnter}
              placeholder="Search cable size, breaker amperage, brand, or scan SKU..."
              className="inp pl-8"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="inp w-auto"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {payMethod === "Cash" && (
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={totals.totalAmount} step="0.01" value={cashTendered} onChange={(e) => setCashTendered(e.target.value)} placeholder={`Cash received (min ${totals.totalAmount.toFixed(2)})`} className="inp" />
              <div className="flex items-center rounded-lg bg-[#F7F8F5] px-3 text-xs font-semibold dark:bg-[#0B1417]">Change: {fmtGHS(Math.max(0, roundMoney((Number(cashTendered) || totals.totalAmount) - totals.totalAmount)))}</div>
            </div>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
            {products.length === 0
              ? "No electrical items yet. Add stock in Inventory & Coils."
              : "No matching items found."}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredProducts.map((p) => {
              const out = p.stockQty <= 0;
              const hasPack = Boolean(p.packName && p.unitsPerPack > 1);
              const canSellPack = hasPack && p.stockQty >= p.unitsPerPack;
              const packPrice = resolveElectricalUnitPrice(p, "pack");

              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                    out
                      ? "opacity-50 bg-gray-50 dark:bg-[#0B1417] border-gray-200 dark:border-[#24363D]"
                      : "bg-[#F7F8F5] dark:bg-[#0B1417] border-[#DDE3DA] dark:border-[#24363D]"
                  }`}
                >
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100 line-clamp-1">
                        {p.name}
                      </p>
                      <span className="font-mono text-xs font-bold text-[#2A6E4A] dark:text-[#6EE7B7] shrink-0">
                        {fmtGHS(p.sellingPrice)}
                      </span>
                    </div>
                    {(p.spec || p.brand) && (
                      <p className="text-[11px] text-[#1C8C9E] font-medium truncate">
                        {[p.brand, p.spec].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    <div className="flex justify-between items-center mt-1 text-[11px] text-[#5B6B68] dark:text-[#9BB0AE]">
                      <span>
                        {p.warrantyMonths > 0
                          ? `${p.warrantyMonths}m warranty`
                          : p.category}
                      </span>
                      <span
                        className={
                          p.stockQty <= p.reorderLevel
                            ? "text-[#C4472F] font-semibold"
                            : ""
                        }
                      >
                        {fmt(p.stockQty, 2)} {p.baseUnit}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={out}
                      onClick={() => addToCart(p, "base")}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-[#0B3B45] text-white text-[11px] font-semibold hover:brightness-110 disabled:opacity-40"
                    >
                      + {p.baseUnit || "Piece"}
                    </button>
                    {hasPack && (
                      <button
                        type="button"
                        disabled={!canSellPack}
                        onClick={() => addToCart(p, "pack")}
                        className="py-1.5 px-2 rounded-lg bg-[#1C8C9E] text-white text-[11px] font-semibold hover:brightness-110 disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <Package size={12} /> {p.packName} ({fmtGHS(packPrice)})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Invoice / Quote Builder */}
      <form
        ref={checkoutFormRef}
        onSubmit={handleCheckout}
        className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 flex flex-col"
      >
        <div className="flex items-center justify-between border-b dark:border-[#24363D] pb-2">
          <p className="font-bold text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
            <ShoppingCart size={16} /> Order / Quote ({cart.length})
          </p>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs text-[#C4472F] font-semibold hover:underline"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 max-h-60 overflow-y-auto space-y-2">
          {cart.length === 0 ? (
            <p className="text-xs text-center text-gray-400 py-8">
              Tap items on the left. You can type fractional cable lengths (e.g.
              12.5) directly.
            </p>
          ) : (
            cart.map((item) => {
              const prod = productsById.get(item.productId);
              const showSerial = Boolean(
                prod?.requiresSerial || item.warrantyMonths > 0,
              );
              return (
                <div
                  key={item.lineKey}
                  className="p-2 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{item.name}</p>
                      <p className="text-[11px] text-gray-500">
                        {item.unitLabel} @ {fmtGHS(item.unitPrice)} ={" "}
                        <strong>{fmtGHS(item.qty * item.unitPrice)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={prod?.requiresSerial ? "1" : "0.001"}
                        max={prod?.requiresSerial ? "1" : undefined}
                        step={prod?.requiresSerial ? "1" : "0.001"}
                        value={item.qty}
                        disabled={Boolean(prod?.requiresSerial)}
                        onChange={(e) =>
                          updateCartQty(item.lineKey, Number(e.target.value))
                        }
                        aria-label={`Quantity for ${item.name}`}
                        className="inp w-16 py-1 px-1.5 text-center font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.lineKey, 0)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#C4472F] p-1"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  {showSerial && (
                    <input
                      value={item.serialNumber || ""}
                      onChange={(e) =>
                        updateLineSerial(item.lineKey, e.target.value)
                      }
                      placeholder={
                        prod?.requiresSerial
                          ? "Serial No. (Required for Warranty)"
                          : "Serial No. (Optional)"
                      }
                      className="inp py-1 text-[11px]"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="space-y-2 border-t dark:border-[#24363D] pt-2 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              step="0.01"
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              placeholder="Discount (GH₵)"
              className="inp"
            />
            <select
              value={payMethod}
              onChange={(e) =>
                setPayMethod(e.target.value as ElectricalPaymentMethod)
              }
              className="inp"
            >
              <option value="Cash">Cash</option>
              <option value="Mobile Money">Mobile Money</option>
                  {paymentsActive && <option value="Paystack MoMo">Paystack MoMo</option>}
              <option value="Split">Split (Cash + MoMo)</option>
              <option value="Credit">Contractor Credit</option>
            </select>
          </div>

          {payMethod === "Paystack MoMo" && <PaystackMomoTender key={`${totals.totalAmount}:${cart.length}`} active={paymentsActive} organizationId={organizationId || ""} productId="electrical-shop" amountGhs={totals.totalAmount} description="Electrical shop POS sale" onVerified={(reference: string) => { setPaystackMomoReference(reference); window.setTimeout(() => checkoutFormRef.current?.requestSubmit(), 0); }} />}
          {(payMethod === "Mobile Money" || payMethod === "Split") && (
            <input
              value={momoReference}
              onChange={(e) => setMomoReference(e.target.value)}
              placeholder="MoMo Transaction Ref"
              className="inp"
            />
          )}

          {payMethod === "Split" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={splitCash}
                onChange={(e) => setSplitCash(e.target.value)}
                placeholder="Cash GH₵"
                className="inp"
                required
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={splitMomo}
                onChange={(e) => setSplitMomo(e.target.value)}
                placeholder="MoMo GH₵"
                className="inp"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Client / Electrician Name"
              className="inp"
              required={payMethod === "Credit"}
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (Optional)"
              className="inp"
            />
          </div>
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Site / Project Name (For Quotes)"
            className="inp"
          />

          <div className="rounded-xl bg-[#F7F8F5] dark:bg-[#0B1417] p-2.5 space-y-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{fmtGHS(totals.subtotal)}</span>
            </div>
            {totals.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>VAT / Tax ({taxRatePercent}%)</span>
                <span>{fmtGHS(totals.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-[#0B3B45] dark:text-gray-100">
              <span>Total</span>
              <span>{fmtGHS(totals.totalAmount)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={cart.length === 0 || isMigrationLocked || checkoutPending || quotePending}
              onClick={() => void handleCreateQuote()}
              className="rounded-lg border border-[#0B3B45] dark:border-[#6EE7B7] py-2 px-3 text-xs font-bold text-[#0B3B45] dark:text-[#6EE7B7] inline-flex items-center justify-center gap-1 disabled:opacity-40"
            >
              <FileText size={13} /> {quotePending ? "Saving Quote…" : "Save Quote"}
            </button>
            <button
              type="submit"
              data-print-receipt="false"
              disabled={cart.length === 0 || isMigrationLocked || checkoutPending}
              className="rounded-lg border border-[#1C8C9E] py-2 px-2 text-xs font-bold text-[#0B3B45] dark:text-[#6EE7B7] disabled:opacity-40"
            >
              Save Sale
            </button>
            <button
              type="submit"
              data-print-receipt="true"
              disabled={cart.length === 0 || isMigrationLocked || checkoutPending}
              className="btn-primary py-2 px-2 text-xs"
            >
              Save &amp; Print
            </button>
          </div>
        </div>
      </form>
    </div>
  );
});
