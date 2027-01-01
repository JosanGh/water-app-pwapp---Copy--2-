export type TaxCategory = "exempt" | "flat_3" | "standard_vat";
export type TaxMode = "inclusive" | "exclusive";
export type SaleUnitMode = "base" | "pack";
export type SupermarketPaymentMethod =
  | "Cash"
  | "Mobile Money"
  | "Paystack MoMo"
  | "Split"
  | "Credit";

export interface SupermarketProduct {
  id: string;
  createdAt?: string;
  name: string;
  sku: string;
  barcode?: string;
  packBarcode?: string;
  category: string;
  baseUnit: string; // e.g., "Piece", "Tin", "Bottle", "Kg"
  packName?: string; // e.g., "Carton", "Crate", "Pack"
  unitsPerPack: number; // >= 1
  costPrice: number; // cost per base unit
  sellingPrice: number; // retail price per base unit
  packPrice?: number; // optional carton/pack price
  wholesaleMinQty?: number; // optional base-unit threshold
  wholesalePrice?: number; // optional discounted base-unit price
  taxCategory: TaxCategory;
  stockQty: number; // always stored in base units
  stockByBranch?: Record<string, number>;
  reorderLevel: number; // in base units
  expiryDate?: string; // YYYY-MM-DD
  supplier?: string;
}

export interface CartItem {
  lineKey: string; // `${productId}:${unitMode}`
  productId: string;
  name: string;
  unitMode: SaleUnitMode;
  unitLabel: string;
  multiplier: number; // 1 for base, unitsPerPack for pack
  qty: number;
  unitPrice: number;
  costPerBaseUnit: number;
  taxCategory: TaxCategory;
}

export interface SupermarketSaleItem {
  productId: string;
  name: string;
  unitMode: SaleUnitMode;
  unitLabel: string;
  qty: number;
  baseUnitsSold: number;
  unitPrice: number;
  costOfGoods: number;
  taxCategory: TaxCategory;
  taxAmount: number;
  lineTotal: number;
}

export interface SupermarketSale {
  id: string;
  receiptNo: string;
  date: string;
  createdAt: string;
  shiftId?: string;
  branchId?: string;
  items: SupermarketSaleItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  taxMode: TaxMode;
  totalAmount: number;
  costOfGoods: number;
  grossProfit: number;
  method: SupermarketPaymentMethod;
  cashAmount: number;
  momoAmount: number;
  momoReference?: string;
  amountTendered?: number;
  changeDue?: number;
  balanceDue: number;
  customerName?: string;
  customerPhone?: string;
  cashierName: string;
}

export interface SupermarketShift {
  id: string;
  openedAt: string;
  branchId?: string;
  closedAt?: string;
  date: string;
  cashierId: string;
  cashierName: string;
  openingFloat: number;
  status: "open" | "closed";
  expectedCash?: number;
  countedCash?: number;
  expectedMomo?: number;
  countedMomo?: number;
  cashVariance?: number;
  momoVariance?: number;
  notes?: string;
}

export interface TaxRatesConfig {
  standardVatPercent: number; // e.g. 21.9 (15% VAT + 2.5% NHIL + 2.5% GETFund + 1% COVID or custom)
  flatRatePercent: number; // e.g. 3
  taxMode: TaxMode;
}

export interface CartTotals {
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  costOfGoods: number;
  grossProfit: number;
  lineBreakdowns: Array<{
    lineKey: string;
    lineTotal: number;
    lineTax: number;
    lineCogs: number;
    baseUnitsSold: number;
  }>;
}
