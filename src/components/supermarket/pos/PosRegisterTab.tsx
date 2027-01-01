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
import { ShoppingCart, Search, Plus, Minus, Play, Package, Lock, X } from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import {
  calculateCartTotals,
  resolveLineUnitPrice,
  roundMoney,
  roundQty,
  validateCartStock,
} from "../engine";
import type {
  CartItem,
  SaleUnitMode,
  SupermarketPaymentMethod,
  SupermarketProduct,
  SupermarketSale,
  SupermarketShift,
  TaxRatesConfig,
} from "../types";
import PaystackMomoTender from "../../payout/PaystackMomoTender";
import { useWorkspacePaymentsAccess } from "../../payout/useWorkspacePaymentsAccess";

interface PosRegisterTabProps {
  products: SupermarketProduct[];
  categories: string[];
  taxConfig: TaxRatesConfig;
  activeShift: SupermarketShift | null;
  canCloseShift: boolean;
  cashierName: string;
  isMigrationLocked: boolean;
  onOpenShift: (openingFloat: number) => void;
  onCloseShift: (countedCash: number, countedMomo: number, notes?: string) => void;
  onCompleteSale: (sale: SupermarketSale) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
  organizationId?: string;
}

export const PosRegisterTab = memo(function PosRegisterTab({
  products,
  categories,
  taxConfig,
  activeShift,
  canCloseShift,
  cashierName,
  isMigrationLocked,
  onOpenShift,
  onCloseShift,
  onCompleteSale,
  showToast,
  organizationId,
}: PosRegisterTabProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountInput, setDiscountInput] = useState("");
  const [payMethod, setPayMethod] = useState<SupermarketPaymentMethod>("Cash");
  const [cashTendered, setCashTendered] = useState("");
  const [splitCash, setSplitCash] = useState("");
  const [splitMomo, setSplitMomo] = useState("");
  const [momoReference, setMomoReference] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [floatInput, setFloatInput] = useState("");
  const [showCloseShift, setShowCloseShift] = useState(false);
  const [countedCash, setCountedCash] = useState("");
  const [countedMomo, setCountedMomo] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [paystackMomoReference, setPaystackMomoReference] = useState("");
  const checkoutFormRef = useRef<HTMLFormElement>(null);
  const { active: paymentsActive } = useWorkspacePaymentsAccess(organizationId, "supermarket");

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
        (p.barcode || "").toLowerCase().includes(q) ||
        (p.packBarcode || "").toLowerCase().includes(q)
      );
    });
  }, [category, products, search]);

  const addToCart = useCallback(
    (product: SupermarketProduct, unitMode: SaleUnitMode = "base") => {
      const unitsPerPack = Math.max(1, Number(product.unitsPerPack) || 1);
      const multiplier = unitMode === "pack" ? unitsPerPack : 1;
      const lineKey = `${product.id}:${unitMode}`;

      setCart((prev) => {
        const currentProductDemand = prev
          .filter((c) => c.productId === product.id)
          .reduce((sum, c) => sum + c.qty * c.multiplier, 0);

        if (roundQty(currentProductDemand + multiplier) > product.stockQty) {
          showToast?.(
            `Not enough stock for ${product.name} (${product.stockQty} ${product.baseUnit} left).`,
            "warn",
          );
          return prev;
        }

        const existing = prev.find((c) => c.lineKey === lineKey);
        if (existing) {
          const nextQty = existing.qty + 1;
          const nextPrice = resolveLineUnitPrice(product, unitMode, nextQty);
          return prev.map((c) =>
            c.lineKey === lineKey ? { ...c, qty: nextQty, unitPrice: nextPrice } : c,
          );
        }

        const unitLabel =
          unitMode === "pack" && product.packName
            ? `${product.packName} (${unitsPerPack} ${product.baseUnit}s)`
            : product.baseUnit || "Piece";

        return [
          ...prev,
          {
            lineKey,
            productId: product.id,
            name: product.name,
            unitMode,
            unitLabel,
            multiplier,
            qty: 1,
            unitPrice: resolveLineUnitPrice(product, unitMode, 1),
            costPerBaseUnit: Number(product.costPrice) || 0,
            taxCategory: product.taxCategory || "standard_vat",
          },
        ];
      });
    },
    [showToast],
  );

  const handleBarcodeEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;

    const packMatch = products.find(
      (p) => p.packBarcode && p.packBarcode.toLowerCase() === q,
    );
    if (packMatch) {
      addToCart(packMatch, "pack");
      setSearch("");
      return;
    }

    const baseMatch = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === q) ||
        p.sku.toLowerCase() === q,
    );
    if (baseMatch) {
      addToCart(baseMatch, "base");
      setSearch("");
    }
  };

  const updateCartQty = (lineKey: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.lineKey !== lineKey));
      return;
    }

    setCart((prev) => {
      const target = prev.find((c) => c.lineKey === lineKey);
      if (!target) return prev;
      const product = productsById.get(target.productId);
      if (!product) return prev;

      const otherLinesDemand = prev
        .filter((c) => c.productId === target.productId && c.lineKey !== lineKey)
        .reduce((sum, c) => sum + c.qty * c.multiplier, 0);

      if (roundQty(otherLinesDemand + nextQty * target.multiplier) > product.stockQty) {
        showToast?.(
          `Only ${product.stockQty} ${product.baseUnit}(s) available for ${product.name}.`,
          "warn",
        );
        return prev;
      }

      const nextPrice = resolveLineUnitPrice(product, target.unitMode, nextQty);
      return prev.map((c) =>
        c.lineKey === lineKey ? { ...c, qty: nextQty, unitPrice: nextPrice } : c,
      );
    });
  };

  const totals = useMemo(
    () => calculateCartTotals(cart, Number(discountInput) || 0, taxConfig),
    [cart, discountInput, taxConfig],
  );
  useEffect(() => { setPaystackMomoReference(""); }, [cart, totals.totalAmount]);
  useEffect(() => { if (payMethod !== "Paystack MoMo") setPaystackMomoReference(""); }, [payMethod]);

  const computedChange = useMemo(() => {
    if (payMethod !== "Cash") return 0;
    const tendered = roundMoney(Number(cashTendered));
    return tendered > totals.totalAmount
      ? roundMoney(tendered - totals.totalAmount)
      : 0;
  }, [cashTendered, payMethod, totals.totalAmount]);

  const handleCheckout = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast?.("Workspace is locked pending legacy migration.", "warn");
      return;
    }

    const stockCheck = validateCartStock(cart, productsById);
    if (!stockCheck.ok) {
      showToast?.(stockCheck.message, "warn");
      return;
    }

    let cashAmount = 0;
    let momoAmount = 0;
    let balanceDue = 0;
    let tenderedValue = 0;
    let changeDueValue = 0;

    if (payMethod === "Cash") {
      cashAmount = totals.totalAmount;
      tenderedValue = roundMoney(Number(cashTendered));
      if (tenderedValue > 0 && tenderedValue < totals.totalAmount) {
        showToast?.("Cash tendered is less than total due.", "warn");
        return;
      }
      changeDueValue =
        tenderedValue > totals.totalAmount
          ? roundMoney(tenderedValue - totals.totalAmount)
          : 0;
    } else if (payMethod === "Mobile Money" || payMethod === "Paystack MoMo") {
      if (payMethod === "Paystack MoMo" && !paystackMomoReference) {
        showToast?.("Verify the Paystack MoMo payment before recording this sale.", "warn");
        return;
      }
      momoAmount = totals.totalAmount;
    } else if (payMethod === "Split") {
      cashAmount = roundMoney(Number(splitCash));
      momoAmount = roundMoney(Number(splitMomo));
      if (Math.abs(cashAmount + momoAmount - totals.totalAmount) > 0.05) {
        showToast?.(
          `Cash + MoMo (${fmtGHS(cashAmount + momoAmount)}) must equal ${fmtGHS(totals.totalAmount)}.`,
          "warn",
        );
        return;
      }
    } else if (payMethod === "Credit") {
      if (!customerName.trim()) {
        showToast?.("Customer name is required for credit sales.", "warn");
        return;
      }
      balanceDue = totals.totalAmount;
    }

    const breakdownMap = new Map(
      totals.lineBreakdowns.map((b) => [b.lineKey, b]),
    );

    const newSale: SupermarketSale = {
      id: uid(),
      receiptNo: `SM-${Date.now().toString().slice(-6)}`,
      date: todayISO(),
      createdAt: new Date().toISOString(),
      shiftId: activeShift?.id,
      items: cart.map((item) => {
        const bd = breakdownMap.get(item.lineKey);
        return {
          productId: item.productId,
          name: item.name,
          unitMode: item.unitMode,
          unitLabel: item.unitLabel,
          qty: item.qty,
          baseUnitsSold: bd?.baseUnitsSold ?? item.qty * item.multiplier,
          unitPrice: item.unitPrice,
          costOfGoods: bd?.lineCogs ?? 0,
          taxCategory: item.taxCategory,
          taxAmount: bd?.lineTax ?? 0,
          lineTotal: bd?.lineTotal ?? roundMoney(item.qty * item.unitPrice),
        };
      }),
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxAmount: totals.taxAmount,
      taxMode: taxConfig.taxMode,
      totalAmount: totals.totalAmount,
      costOfGoods: totals.costOfGoods,
      grossProfit: totals.grossProfit,
      method: payMethod === "Paystack MoMo" ? "Mobile Money" : payMethod,
      cashAmount,
      momoAmount,
      momoReference: (payMethod === "Paystack MoMo" ? paystackMomoReference : momoReference.trim()) || undefined,
      amountTendered: tenderedValue > 0 ? tenderedValue : undefined,
      changeDue: changeDueValue > 0 ? changeDueValue : undefined,
      balanceDue,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      cashierName,
    };

    onCompleteSale(newSale);

    setCart([]);
    setDiscountInput("");
    setCashTendered("");
    setSplitCash("");
    setSplitMomo("");
    setMomoReference("");
    setPaystackMomoReference("");
    setCustomerName("");
    setCustomerPhone("");
  };

  return (
    <div className="space-y-4">
      {/* Shift Banner */}
      <div className="bg-white dark:bg-[#132025] px-4 py-3 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] flex flex-wrap items-center justify-between gap-2 text-xs">
        {activeShift ? (
          <>
            <div className="flex items-center gap-2 text-[#2A6E4A] dark:text-[#6EE7B7] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#2A6E4A]" />
              <span>
                Active Shift: {activeShift.cashierName} · Opening Float{" "}
                {fmtGHS(activeShift.openingFloat)}
              </span>
            </div>
            {canCloseShift && (
              <button
                type="button"
                disabled={isMigrationLocked}
                onClick={() => setShowCloseShift((open) => !open)}
                className="btn-primary py-1.5 px-3 text-xs bg-[#A63F36]"
              >
                {showCloseShift ? <X size={13} /> : <Lock size={13} />}
                {showCloseShift ? "Cancel Close" : "Close Shift"}
              </button>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onOpenShift(Math.max(0, roundMoney(Number(floatInput))));
              setFloatInput("");
            }}
            className="flex flex-wrap items-center gap-2 w-full sm:w-auto"
          >
            <span className="text-[#5B6B68] dark:text-[#9BB0AE] font-semibold">
              No active register shift open (optional):
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={floatInput}
              onChange={(e) => setFloatInput(e.target.value)}
              placeholder="Opening Cash Float GH₵"
              className="inp w-48"
            />
            <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
              <Play size={13} /> Open Shift
            </button>
          </form>
        )}
      </div>

      {activeShift && canCloseShift && showCloseShift && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onCloseShift(
              Math.max(0, roundMoney(Number(countedCash))),
              Math.max(0, roundMoney(Number(countedMomo))),
              closeNotes.trim() || undefined,
            );
            setCountedCash("");
            setCountedMomo("");
            setCloseNotes("");
            setShowCloseShift(false);
          }}
          className="rounded-2xl border border-[#E8C4BE] bg-[#FFF8F6] dark:bg-[#241918] p-4 space-y-3"
        >
          <div>
            <p className="font-bold text-sm text-[#7D2C25] dark:text-[#FCA5A5]">Blind shift close count</p>
            <p className="mt-1 text-xs text-[#6B4E4A] dark:text-[#D6B7B2]">
              Count the drawer cash and MoMo receipts before submitting. Expected totals and variances will be recorded in the shift report.
            </p>
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            <input type="number" min="0" step="0.01" value={countedCash} onChange={(event) => setCountedCash(event.target.value)} placeholder="Counted Drawer Cash (GHS)" className="inp" required />
            <input type="number" min="0" step="0.01" value={countedMomo} onChange={(event) => setCountedMomo(event.target.value)} placeholder="Counted MoMo Total (GHS)" className="inp" required />
            <input value={closeNotes} onChange={(event) => setCloseNotes(event.target.value)} placeholder="Shift notes (optional)" className="inp" />
          </div>
          <button type="submit" disabled={isMigrationLocked} className="btn-primary bg-[#A63F36]">
            Submit Count &amp; Close Shift
          </button>
        </form>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Product Grid */}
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
                onKeyDown={handleBarcodeEnter}
                placeholder="Scan single/carton barcode or search product..."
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
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
              {products.length === 0
                ? "No products in inventory yet. Add items in Inventory & Expiry."
                : "No products match your search."}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const out = p.stockQty <= 0;
                const hasPack = Boolean(p.packName && p.unitsPerPack > 1);
                const canSellPack = hasPack && p.stockQty >= p.unitsPerPack;
                const packPrice = resolveLineUnitPrice(p, "pack", 1);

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
                      <div className="flex justify-between items-center mt-1 text-[11px] text-[#5B6B68] dark:text-[#9BB0AE]">
                        <span>{p.category}</span>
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
                          title={`${p.packName} (${p.unitsPerPack} ${p.baseUnit}s)`}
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

        {/* Basket & Checkout */}
        <form
          ref={checkoutFormRef}
          onSubmit={handleCheckout}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 flex flex-col"
        >
          <div className="flex items-center justify-between border-b dark:border-[#24363D] pb-2">
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
              <ShoppingCart size={16} /> Basket ({cart.length})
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

          <div className="flex-1 max-h-56 overflow-y-auto space-y-2">
            {cart.length === 0 ? (
              <p className="text-xs text-center text-gray-400 py-8">
                Scan a barcode or tap an item to start checkout.
              </p>
            ) : (
              cart.map((item) => (
                <div
                  key={item.lineKey}
                  className="p-2 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">{item.name}</p>
                    <p className="text-[11px] text-gray-500">
                      {item.unitLabel} · {fmtGHS(item.unitPrice)} × {item.qty} ={" "}
                      <strong>{fmtGHS(item.unitPrice * item.qty)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.lineKey, item.qty - 1)}
                      aria-label={`Decrease ${item.name}`}
                      className="w-6 h-6 rounded border border-[#DDE3DA] dark:border-[#24363D] flex items-center justify-center"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-6 text-center font-mono font-bold">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.lineKey, item.qty + 1)}
                      aria-label={`Increase ${item.name}`}
                      className="w-6 h-6 rounded border border-[#DDE3DA] dark:border-[#24363D] flex items-center justify-center"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2 border-t dark:border-[#24363D] pt-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-gray-500">
                  Discount (GH₵)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0.00"
                  className="inp mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as SupermarketPaymentMethod)
                  }
                  className="inp mt-0.5"
                >
                  <option value="Cash">Cash</option>
                  <option value="Mobile Money">Mobile Money</option>
                  {paymentsActive && <option value="Paystack MoMo">Paystack MoMo</option>}
                  <option value="Split">Split (Cash + MoMo)</option>
                  <option value="Credit">Customer Credit</option>
                </select>
              </div>
            </div>

            {payMethod === "Cash" && (
              <div className="grid grid-cols-2 gap-2 items-center">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder="Cash Tendered (Optional)"
                  className="inp"
                />
                <div className="text-right font-mono text-[11px]">
                  Change Due:{" "}
                  <strong className="text-[#2A6E4A]">{fmtGHS(computedChange)}</strong>
                </div>
              </div>
            )}

            {payMethod === "Paystack MoMo" && <PaystackMomoTender key={`${totals.totalAmount}:${cart.length}`} active={paymentsActive} organizationId={organizationId || ""} productId="supermarket" amountGhs={totals.totalAmount} description="Supermarket POS sale" onVerified={(reference: string) => { setPaystackMomoReference(reference); window.setTimeout(() => checkoutFormRef.current?.requestSubmit(), 0); }} />}
            {(payMethod === "Mobile Money" || payMethod === "Split") && (
              <input
                value={momoReference}
                onChange={(e) => setMomoReference(e.target.value)}
                placeholder="MoMo Transaction Ref / ID (Recommended)"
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

            {(payMethod === "Credit" || customerName) && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name"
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
            )}

            <div className="rounded-xl bg-[#F7F8F5] dark:bg-[#0B1417] p-2.5 space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{fmtGHS(totals.subtotal)}</span>
              </div>
              {totals.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span>
                    VAT / Levy ({taxConfig.taxMode === "inclusive" ? "Included" : "Added"})
                  </span>
                  <span>{fmtGHS(totals.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-[#0B3B45] dark:text-gray-100">
                <span>Total Due</span>
                <span>{fmtGHS(totals.totalAmount)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={cart.length === 0 || isMigrationLocked}
              className="btn-primary w-full py-2.5"
            >
              Complete Sale &amp; Print Receipt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
});
