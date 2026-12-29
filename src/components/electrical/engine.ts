import type {
  ElectricalCartItem,
  ElectricalDebtPayment,
  ElectricalProduct,
  ElectricalSale,
  ElectricalSaleItem,
} from "./types";

function electricalRandomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function createElectricalDocumentNumber(prefix: "EL" | "QT", now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = electricalRandomId().replace(/[^a-z0-9]/gi, "").slice(0, 12).toUpperCase();
  return `${prefix}-${date}-${suffix}`;
}

export interface ElectricalCreditSaleBalance {
  saleId: string;
  receiptNo: string;
  customerName: string;
  creditAmount: number;
  paidAmount: number;
  balance: number;
  date: string;
}

export function getElectricalCreditSaleBalances(
  sales: ElectricalSale[],
  payments: ElectricalDebtPayment[],
): ElectricalCreditSaleBalance[] {
  const balances = sales
    .filter((sale) => !sale.voided)
    .map((sale) => {
      const amount = Number(
        sale.creditAmount ??
          (sale.method === "Credit" ? sale.totalAmount : sale.balanceDue),
      ) || 0;
      const paid = payments
        .filter((payment) => payment.saleId === sale.id)
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      return {
        saleId: sale.id,
        receiptNo: sale.receiptNo,
        customerName: sale.customerName || sale.contractorName || "Customer",
        creditAmount: roundMoney(Math.max(0, amount)),
        paidAmount: roundMoney(Math.max(0, paid)),
        balance: roundMoney(Math.max(0, amount - paid)),
        date: sale.date,
      };
    })
    .filter((sale) => sale.creditAmount > 0)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  // Older repayments were recorded against a customer name. Allocate those
  // payments oldest invoice first so historical balances remain usable.
  const legacyPaidByCustomer = new Map<string, number>();
  for (const payment of payments) {
    if (payment.saleId) continue;
    const key = payment.customerName.trim().toLocaleLowerCase();
    if (!key) continue;
    legacyPaidByCustomer.set(
      key,
      roundMoney((legacyPaidByCustomer.get(key) || 0) + (Number(payment.amount) || 0)),
    );
  }

  for (const balance of balances) {
    const key = balance.customerName.trim().toLocaleLowerCase();
    const legacyPaid = legacyPaidByCustomer.get(key) || 0;
    const applied = Math.min(balance.balance, legacyPaid);
    balance.paidAmount = roundMoney(balance.paidAmount + applied);
    balance.balance = roundMoney(balance.balance - applied);
    legacyPaidByCustomer.set(key, roundMoney(legacyPaid - applied));
  }

  return balances;
}

export function getElectricalProductsForBranch(
  catalog: ElectricalProduct[],
  branchId: string,
  mainBranchId = "main",
): ElectricalProduct[] {
  return catalog.map((product) => ({
    ...product,
    stockQty: product.stockByBranch
      ? roundQty(Number(product.stockByBranch[branchId]) || 0)
      : branchId === mainBranchId
        ? roundQty(Number(product.stockQty) || 0)
        : 0,
  }));
}

export function saveElectricalProductsForBranch(
  catalog: ElectricalProduct[],
  branchProducts: ElectricalProduct[],
  branchId: string,
  mainBranchId = "main",
): ElectricalProduct[] {
  const catalogById = new Map(catalog.map((product) => [product.id, product]));
  return branchProducts.map((product) => {
    const existing = catalogById.get(product.id);
    const stockByBranch = {
      ...(existing?.stockByBranch || (existing ? { [mainBranchId]: existing.stockQty } : {})),
      ...(product.stockByBranch || {}),
      [branchId]: roundQty(Number(product.stockQty) || 0),
    };
    return {
      ...existing,
      ...product,
      stockByBranch,
      stockQty: roundQty(Number(stockByBranch[mainBranchId]) || 0),
    };
  });
}

export const roundMoney = (val: number): number =>
  Math.round((Number(val) || 0) * 100) / 100;

export const roundQty = (val: number): number =>
  Math.round((Number(val) || 0) * 1000) / 1000;

type QuoteOrCartLine = Partial<ElectricalCartItem> &
  Partial<ElectricalSaleItem> & {
    productId: string;
    name?: string;
    qty?: number;
    qtySold?: number;
    multiplier?: number;
    baseUnitsSold?: number;
    unitPrice?: number;
    lineTotal?: number;
    costPerBaseUnit?: number;
    costOfGoods?: number;
  };

function getLineQty(item: QuoteOrCartLine): number {
  return Number(item.qtySold ?? item.qty ?? 0) || 0;
}

function getLineMultiplier(item: QuoteOrCartLine): number {
  const mult = Number(item.multiplier);
  if (Number.isFinite(mult) && mult > 0) return mult;
  const qty = getLineQty(item);
  const base = Number(item.baseUnitsSold);
  if (qty > 0 && Number.isFinite(base) && base > 0) {
    return base / qty;
  }
  return 1;
}

function getLineBaseUnits(item: QuoteOrCartLine): number {
  if (typeof item.baseUnitsSold === "number" && Number.isFinite(item.baseUnitsSold)) {
    return roundQty(item.baseUnitsSold);
  }
  return roundQty(getLineQty(item) * getLineMultiplier(item));
}

function getLineTotal(item: QuoteOrCartLine): number {
  if (typeof item.lineTotal === "number" && Number.isFinite(item.lineTotal)) {
    return roundMoney(item.lineTotal);
  }
  return roundMoney(getLineQty(item) * (Number(item.unitPrice) || 0));
}

function getLineCostOfGoods(item: QuoteOrCartLine): number {
  if (typeof item.costOfGoods === "number" && Number.isFinite(item.costOfGoods)) {
    return roundMoney(item.costOfGoods);
  }
  const costPerBase = Number(item.costPerBaseUnit) || 0;
  return roundMoney(getLineBaseUnits(item) * costPerBase);
}

export function resolveElectricalUnitPrice(
  product: ElectricalProduct,
  unitMode: "base" | "pack" | "coil",
): number {
  if (unitMode === "pack" || unitMode === "coil") {
    const units = Math.max(1, Number(product.unitsPerPack) || 1);
    if (Number(product.packPrice) > 0) {
      return roundMoney(Number(product.packPrice));
    }
    return roundMoney((Number(product.sellingPrice) || 0) * units);
  }
  return roundMoney(Number(product.sellingPrice) || 0);
}

export function normalizeBaseQty(item: {
  qty?: number;
  qtySold?: number;
  multiplier?: number;
  lengthPerCoil?: number;
  baseQty?: number;
  baseUnitsSold?: number;
}): number {
  if (typeof item.baseQty === "number" && Number.isFinite(item.baseQty)) {
    return roundQty(item.baseQty);
  }
  if (typeof item.baseUnitsSold === "number" && Number.isFinite(item.baseUnitsSold)) {
    return roundQty(item.baseUnitsSold);
  }
  const qty = Number(item.qtySold ?? item.qty ?? 0) || 0;
  const mult = Number(item.multiplier ?? item.lengthPerCoil ?? 1) || 1;
  return roundQty(qty * Math.max(1, mult));
}

export function computeWarrantyExpiryISO(
  saleDateISO: string,
  warrantyMonths: number,
): string | undefined {
  const months = Math.floor(Number(warrantyMonths) || 0);
  if (months <= 0) return undefined;
  const parts = saleDateISO.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return undefined;
  }
  const [year, month, day] = parts;
  const targetMonthIndex = month - 1 + months;
  const lastDayOfTargetMonth = new Date(year, targetMonthIndex + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  const d = new Date(year, targetMonthIndex, clampedDay, 12, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/**
 * Supports both:
 * - validateElectricalStock(cart, productsById) -> { ok: true } | { ok: false, message: string }
 * - validateElectricalStock(products, items) -> { valid: boolean, errors: string[] }
 */
export function validateElectricalStock(
  cart: QuoteOrCartLine[],
  productsById: Map<string, ElectricalProduct>,
): { ok: true } | { ok: false; message: string };
export function validateElectricalStock(
  products: ElectricalProduct[],
  items: QuoteOrCartLine[],
): { valid: boolean; errors: string[] };
export function validateElectricalStock(
  cartOrProducts: QuoteOrCartLine[] | ElectricalProduct[],
  productsByIdOrItems: Map<string, ElectricalProduct> | QuoteOrCartLine[],
):
  | { ok: true }
  | { ok: false; message: string }
  | { valid: boolean; errors: string[] } {
  const isProductArrayFirst =
    Array.isArray(cartOrProducts) && Array.isArray(productsByIdOrItems);
  const items = (
    isProductArrayFirst ? productsByIdOrItems : cartOrProducts
  ) as QuoteOrCartLine[];
  const productsById = isProductArrayFirst
    ? new Map((cartOrProducts as ElectricalProduct[]).map((p) => [p.id, p]))
    : (productsByIdOrItems as Map<string, ElectricalProduct>);

  const errors: string[] = [];

  if (!items.length) {
    errors.push("Add at least one item to the invoice.");
  } else {
    const demandByProduct = new Map<
      string,
      { name: string; baseUnit: string; needed: number }
    >();

    for (const item of items) {
      const label = item.name || item.productId;
      const qty = getLineQty(item);
      if (!Number.isFinite(qty) || qty <= 0) {
        errors.push(`Invalid quantity for ${label}.`);
        continue;
      }
      const baseUnits = getLineBaseUnits(item);
      const existing = demandByProduct.get(item.productId);
      demandByProduct.set(item.productId, {
        name: label,
        baseUnit: existing?.baseUnit || "unit",
        needed: roundQty((existing?.needed || 0) + baseUnits),
      });
    }

    for (const [, req] of demandByProduct.entries()) {
      const product = productsById.get(
        Array.from(demandByProduct.entries()).find(([, v]) => v === req)![0],
      );
      if (!product) {
        errors.push(`An item in the basket (${req.name}) no longer exists.`);
        continue;
      }
      const available = Number(product.stockQty) || 0;
      if (req.needed > available) {
        errors.push(
          `Insufficient stock for ${req.name}: need ${req.needed} ${product.baseUnit}(s), only ${available} left.`,
        );
      }
    }
  }

  if (isProductArrayFirst) {
    return { valid: errors.length === 0, errors };
  }

  return errors.length === 0 ? { ok: true } : { ok: false, message: errors[0] };
}

export function calculateElectricalTotals(
  cart: QuoteOrCartLine[],
  rawDiscount: number,
  taxRatePercent = 0,
) {
  const subtotal = roundMoney(
    cart.reduce((sum, item) => sum + getLineTotal(item), 0),
  );
  const discount = Math.min(subtotal, Math.max(0, roundMoney(rawDiscount)));
  const netAfterDiscount = roundMoney(subtotal - discount);
  const rate = Math.max(0, Number(taxRatePercent) || 0);
  const taxAmount = rate > 0 ? roundMoney((netAfterDiscount * rate) / 100) : 0;
  const totalAmount = roundMoney(netAfterDiscount + taxAmount);
  const costOfGoods = roundMoney(
    cart.reduce((sum, item) => sum + getLineCostOfGoods(item), 0),
  );
  const grossProfit = roundMoney(netAfterDiscount - costOfGoods);

  return {
    subtotal,
    discount,
    taxAmount,
    totalAmount,
    costOfGoods,
    grossProfit,
  };
}

export function calculateElectricalCartTotals(
  items: QuoteOrCartLine[],
  options?: { discount?: number; taxRatePercent?: number },
) {
  return calculateElectricalTotals(
    items,
    options?.discount ?? 0,
    options?.taxRatePercent ?? 0,
  );
}

export function applyElectricalSaleToProducts(
  products: ElectricalProduct[],
  saleItems: Array<
    Pick<QuoteOrCartLine, "productId"> & {
      baseUnitsSold?: number;
      qty?: number;
      qtySold?: number;
      multiplier?: number;
    }
  >,
): ElectricalProduct[] {
  const deducted = new Map<string, number>();
  for (const item of saleItems) {
    const qty = getLineBaseUnits(item);
    deducted.set(
      item.productId,
      roundQty((deducted.get(item.productId) || 0) + qty),
    );
  }
  return products.map((p) => {
    const qty = deducted.get(p.id);
    if (!qty) return p;
    return {
      ...p,
      stockQty: Math.max(0, roundQty((Number(p.stockQty) || 0) - qty)),
    };
  });
}

export const deductElectricalStock = applyElectricalSaleToProducts;

export function restoreElectricalSaleToProducts(
  products: ElectricalProduct[],
  saleOrItems: Pick<ElectricalSale, "items"> | QuoteOrCartLine[],
): ElectricalProduct[] {
  const items = Array.isArray(saleOrItems) ? saleOrItems : saleOrItems.items || [];
  const restored = new Map<string, number>();
  for (const item of items) {
    const qty = getLineBaseUnits(item);
    restored.set(item.productId, roundQty((restored.get(item.productId) || 0) + qty));
  }
  return products.map((p) => {
    const qty = restored.get(p.id);
    if (!qty) return p;
    return {
      ...p,
      stockQty: roundQty((Number(p.stockQty) || 0) + qty),
    };
  });
}

export const restoreElectricalStock = restoreElectricalSaleToProducts;

export function analyzeElectricalInventory(products: ElectricalProduct[]) {
  const outOfStock: ElectricalProduct[] = [];
  const lowStock: ElectricalProduct[] = [];
  let costValuation = 0;
  let retailValuation = 0;

  for (const p of products) {
    const qty = Number(p.stockQty) || 0;
    costValuation += qty * (Number(p.costPrice) || 0);
    retailValuation += qty * (Number(p.sellingPrice) || 0);
    if (qty <= 0) outOfStock.push(p);
    else if (qty <= (Number(p.reorderLevel) || 0)) lowStock.push(p);
  }

  return {
    outOfStock,
    lowStock,
    costValuation: roundMoney(costValuation),
    retailValuation: roundMoney(retailValuation),
  };
}

export function computeElectricalInventoryValuation(products: ElectricalProduct[]) {
  const analysis = analyzeElectricalInventory(products);
  return {
    ...analysis,
    lowStockCount: analysis.lowStock.length,
    outOfStockCount: analysis.outOfStock.length,
  };
}
