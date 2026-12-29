import type {
  CartItem,
  CartTotals,
  SupermarketProduct,
  SupermarketSale,
  TaxCategory,
  TaxRatesConfig,
} from "./types";

export const DEFAULT_TAX_CONFIG: TaxRatesConfig = {
  standardVatPercent: 15,
  flatRatePercent: 3,
  taxMode: "inclusive",
};

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function roundQty(value: number): number {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

export function getSupermarketProductsForBranch(
  catalog: SupermarketProduct[],
  branchId: string,
  mainBranchId = "main",
): SupermarketProduct[] {
  return catalog.map((product) => ({
    ...product,
    stockQty: product.stockByBranch
      ? roundQty(Number(product.stockByBranch[branchId]) || 0)
      : branchId === mainBranchId
        ? roundQty(Number(product.stockQty) || 0)
        : 0,
  }));
}

export function saveSupermarketProductsForBranch(
  catalog: SupermarketProduct[],
  branchProducts: SupermarketProduct[],
  branchId: string,
  mainBranchId = "main",
): SupermarketProduct[] {
  const catalogById = new Map(catalog.map((product) => [product.id, product]));
  const branchIds = new Set(branchProducts.map((product) => product.id));
  const updated = branchProducts.map((product) => {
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
  return [...updated, ...catalog.filter((product) => !branchIds.has(product.id))];
}

export function getTaxRateForCategory(
  category: TaxCategory | undefined,
  config: TaxRatesConfig = DEFAULT_TAX_CONFIG,
): number {
  if (category === "standard_vat") return Math.max(0, Number(config.standardVatPercent) || 0);
  if (category === "flat_3") return Math.max(0, Number(config.flatRatePercent) || 0);
  return 0;
}

/**
 * Resolves effective price for a single line item, applying pack pricing
 * or wholesale tier pricing automatically.
 */
export function resolveLineUnitPrice(
  product: SupermarketProduct,
  unitMode: "base" | "pack",
  qty: number,
): number {
  if (unitMode === "pack") {
    const units = Math.max(1, Number(product.unitsPerPack) || 1);
    if (Number(product.packPrice) > 0) {
      return roundMoney(Number(product.packPrice));
    }
    return roundMoney((Number(product.sellingPrice) || 0) * units);
  }

  const minWholesale = Number(product.wholesaleMinQty) || 0;
  const wholesalePrice = Number(product.wholesalePrice) || 0;
  if (minWholesale > 0 && wholesalePrice > 0 && qty >= minWholesale) {
    return roundMoney(wholesalePrice);
  }
  return roundMoney(Number(product.sellingPrice) || 0);
}

/**
 * Validates combined base-unit demand across ALL cart lines referencing the same product
 * (e.g. 1 Carton of 24 + 3 single pieces = 27 base units).
 */
export function validateCartStock(
  cart: CartItem[],
  productsById: Map<string, SupermarketProduct>,
): { ok: true } | { ok: false; message: string } {
  if (!cart.length) {
    return { ok: false, message: "Add at least one item to the basket." };
  }

  const baseDemand = new Map<string, number>();
  for (const item of cart) {
    if (!Number.isFinite(item.qty) || item.qty <= 0) {
      return { ok: false, message: `Invalid quantity for ${item.name}.` };
    }
    const baseUnits = roundQty(item.qty * Math.max(1, item.multiplier));
    baseDemand.set(
      item.productId,
      roundQty((baseDemand.get(item.productId) || 0) + baseUnits),
    );
  }

  for (const [productId, needed] of baseDemand.entries()) {
    const product = productsById.get(productId);
    if (!product) {
      return { ok: false, message: "A product in the basket no longer exists." };
    }
    const available = Number(product.stockQty) || 0;
    if (needed > available) {
      return {
        ok: false,
        message: `Insufficient stock for ${product.name}: need ${needed} ${product.baseUnit}(s), only ${available} left.`,
      };
    }
  }

  return { ok: true };
}

export function calculateCartTotals(
  cart: CartItem[],
  rawDiscount: number,
  taxConfig: TaxRatesConfig = DEFAULT_TAX_CONFIG,
): CartTotals {
  const rawSubtotal = roundMoney(
    cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
  );
  const discount = Math.min(rawSubtotal, Math.max(0, roundMoney(rawDiscount)));
  const discountFactor = rawSubtotal > 0 ? (rawSubtotal - discount) / rawSubtotal : 1;

  let totalTax = 0;
  let totalCogs = 0;
  let finalTotal = 0;

  const lineBreakdowns = cart.map((item) => {
    const grossLine = roundMoney(item.unitPrice * item.qty);
    const netAfterDiscount = roundMoney(grossLine * discountFactor);
    const rate = getTaxRateForCategory(item.taxCategory, taxConfig) / 100;
    const baseUnitsSold = roundQty(item.qty * Math.max(1, item.multiplier));
    const lineCogs = roundMoney(baseUnitsSold * (Number(item.costPerBaseUnit) || 0));

    let lineTax = 0;
    let lineTotal = netAfterDiscount;
    if (rate > 0) {
      if (taxConfig.taxMode === "inclusive") {
        // Extract VAT/levy out of shelf price
        const exTax = netAfterDiscount / (1 + rate);
        lineTax = roundMoney(netAfterDiscount - exTax);
        lineTotal = netAfterDiscount;
      } else {
        lineTax = roundMoney(netAfterDiscount * rate);
        lineTotal = roundMoney(netAfterDiscount + lineTax);
      }
    }

    totalTax = roundMoney(totalTax + lineTax);
    totalCogs = roundMoney(totalCogs + lineCogs);
    finalTotal = roundMoney(finalTotal + lineTotal);

    return {
      lineKey: item.lineKey,
      lineTotal,
      lineTax,
      lineCogs,
      baseUnitsSold,
    };
  });

  const netSalesExTax = roundMoney(finalTotal - totalTax);
  const grossProfit = roundMoney(netSalesExTax - totalCogs);

  return {
    subtotal: rawSubtotal,
    discount,
    taxAmount: totalTax,
    totalAmount: finalTotal,
    costOfGoods: totalCogs,
    grossProfit,
    lineBreakdowns,
  };
}

export function applySaleToProducts(
  products: SupermarketProduct[],
  saleItems: Array<{ productId: string; baseUnitsSold: number }>,
): SupermarketProduct[] {
  const deducted = new Map<string, number>();
  for (const item of saleItems) {
    deducted.set(
      item.productId,
      roundQty((deducted.get(item.productId) || 0) + (Number(item.baseUnitsSold) || 0)),
    );
  }
  return products.map((product) => {
    const qty = deducted.get(product.id);
    if (!qty) return product;
    return {
      ...product,
      stockQty: Math.max(0, roundQty((Number(product.stockQty) || 0) - qty)),
    };
  });
}

export function restoreSaleToProducts(
  products: SupermarketProduct[],
  sale: Pick<SupermarketSale, "items">,
): SupermarketProduct[] {
  const restored = new Map<string, number>();
  for (const item of sale.items || []) {
    const units = Number(item.baseUnitsSold ?? item.qty) || 0;
    restored.set(item.productId, roundQty((restored.get(item.productId) || 0) + units));
  }
  return products.map((product) => {
    const qty = restored.get(product.id);
    if (!qty) return product;
    return {
      ...product,
      stockQty: roundQty((Number(product.stockQty) || 0) + qty),
    };
  });
}

export function analyzeInventory(
  products: SupermarketProduct[],
  referenceDateISO: string,
  expiryWindowDays = 14,
) {
  const refMs = Date.parse(`${referenceDateISO}T12:00:00`);
  const outOfStock: SupermarketProduct[] = [];
  const lowStock: SupermarketProduct[] = [];
  const expired: Array<SupermarketProduct & { daysLeft: number }> = [];
  const expiringSoon: Array<SupermarketProduct & { daysLeft: number }> = [];

  let costValuation = 0;
  let retailValuation = 0;

  for (const product of products) {
    const qty = Number(product.stockQty) || 0;
    const reorder = Number(product.reorderLevel) || 0;
    costValuation += qty * (Number(product.costPrice) || 0);
    retailValuation += qty * (Number(product.sellingPrice) || 0);

    if (qty <= 0) {
      outOfStock.push(product);
    } else if (qty <= reorder) {
      lowStock.push(product);
    }

    if (product.expiryDate && Number.isFinite(refMs)) {
      const expMs = Date.parse(`${product.expiryDate}T12:00:00`);
      if (Number.isFinite(expMs)) {
        const daysLeft = Math.round((expMs - refMs) / 86_400_000);
        if (daysLeft < 0) {
          expired.push({ ...product, daysLeft });
        } else if (daysLeft <= expiryWindowDays) {
          expiringSoon.push({ ...product, daysLeft });
        }
      }
    }
  }

  return {
    outOfStock,
    lowStock,
    expired,
    expiringSoon,
    costValuation: roundMoney(costValuation),
    retailValuation: roundMoney(retailValuation),
  };
}

export function computeShiftReconciliation(params: {
  openingFloat: number;
  cashSales: number;
  momoSales: number;
  cashDebtRepayments: number;
  momoDebtRepayments: number;
  cashExpenses: number;
  bankDeposits: number;
  countedCash: number;
  countedMomo: number;
}) {
  const expectedCash = roundMoney(
    params.openingFloat +
      params.cashSales +
      params.cashDebtRepayments -
      params.cashExpenses -
      params.bankDeposits,
  );
  const expectedMomo = roundMoney(params.momoSales + params.momoDebtRepayments);
  const cashVariance = roundMoney(params.countedCash - expectedCash);
  const momoVariance = roundMoney(params.countedMomo - expectedMomo);

  return {
    expectedCash,
    expectedMomo,
    cashVariance,
    momoVariance,
  };
}

/**
 * Safe CSV parser for bulk supermarket product imports.
 * Expected columns: name,sku,barcode,category,baseUnit,packName,unitsPerPack,costPrice,sellingPrice,packPrice,stockQty,reorderLevel,expiryDate
 */
export function parseProductsCsv(
  csvText: string,
  createId: () => string,
): { products: SupermarketProduct[]; errors: string[] } {
  const lines = String(csvText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      products: [],
      errors: ["CSV must contain a header row and at least one product row."],
    };
  }

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => headers.indexOf(name.toLowerCase());
  const nameIdx = col("name");
  const priceIdx = col("sellingprice");
  if (nameIdx === -1 || priceIdx === -1) {
    return {
      products: [],
      errors: ["CSV header must include at least 'name' and 'sellingPrice'."],
    };
  }

  const products: SupermarketProduct[] = [];
  const errors: string[] = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cells = splitCsvLine(lines[r]);
    const get = (key: string, fallback = "") => {
      const idx = col(key);
      return idx >= 0 && idx < cells.length ? cells[idx] : fallback;
    };

    const name = get("name");
    const sellingPrice = roundMoney(Number(get("sellingPrice", "0")));
    if (!name || sellingPrice <= 0) {
      errors.push(`Row ${r + 1}: missing product name or invalid sellingPrice.`);
      continue;
    }

    const rawTax = get("taxCategory", "inclusive").toLowerCase();
    const taxCategory: TaxCategory =
      rawTax === "exempt" || rawTax === "flat_3" || rawTax === "standard_vat"
        ? rawTax
        : "standard_vat";

    products.push({
      id: createId(),
      name,
      sku: get("sku") || `SKU-${r}-${Date.now().toString().slice(-4)}`,
      barcode: get("barcode") || "",
      category: get("category") || "General Groceries",
      baseUnit: get("baseUnit") || "Piece",
      packName: get("packName") || "",
      unitsPerPack: Math.max(1, Number(get("unitsPerPack", "1")) || 1),
      costPrice: Math.max(0, roundMoney(Number(get("costPrice", "0")))),
      sellingPrice,
      packPrice: Number(get("packPrice", "0")) > 0 ? roundMoney(Number(get("packPrice"))) : undefined,
      taxCategory,
      stockQty: Math.max(0, roundQty(Number(get("stockQty", "0")))),
      reorderLevel: Math.max(0, roundQty(Number(get("reorderLevel", "5")))),
      expiryDate: get("expiryDate") || "",
    });
  }

  return { products, errors };
}
