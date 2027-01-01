export type ElectricalUnitMode = "base" | "pack" | "coil";
export type ElectricalPaymentMethod =
  | "Cash"
  | "Mobile Money"
  | "Paystack MoMo"
  | "Split"
  | "Credit";

export type ElectricalQuoteStatus = "open" | "converted" | "cancelled" | "voided";
export type ElectricalSettlementMethod = "cash" | "momo" | "bank";
export type ElectricalTabId =
  | "pos"
  | "inventory"
  | "stock"
  | "quotes"
  | "sales"
  | "cashbook"
  | "reports"
  | "transfers"
  | "settings";

export interface ElectricalProduct {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  brand?: string;
  spec?: string; // e.g., "2.5mm Twin & Earth", "63A 3-Phase"
  category: string;
  baseUnit: string; // e.g., "Piece", "Yard", "Meter"
  packName?: string; // e.g., "Coil", "Roll", "Box"
  coilPackName?: string;
  unitsPerPack: number; // e.g., 100 for 100-yard cable coil
  costPrice: number; // per base unit
  sellingPrice: number; // per base unit
  packPrice?: number; // optional discounted full-coil / box price
  warrantyMonths: number;
  requiresSerial?: boolean;
  stockQty: number; // always in base units
  stockByBranch?: Record<string, number>;
  reorderLevel: number;
  supplier?: string;
}

export interface ElectricalCartItem {
  lineKey: string;
  productId: string;
  name: string;
  spec?: string;
  unitMode: ElectricalUnitMode;
  unitLabel: string;
  multiplier: number;
  qty: number;
  unitPrice: number;
  costPerBaseUnit: number;
  warrantyMonths: number;
  serialNumber?: string;
}

export interface ElectricalSaleItem {
  productId: string;
  name: string;
  spec?: string;
  unitMode: ElectricalUnitMode;
  soldUnitMode?: ElectricalUnitMode;
  unitLabel: string;
  coilPackName?: string;
  qty: number;
  qtySold?: number;
  baseUnitsSold: number;
  unitPrice: number;
  costOfGoods: number;
  lineTotal: number;
  serialNumber?: string;
  warrantyUntil?: string;
  warrantyExpiresAt?: string;
}

export interface ElectricalSale {
  id: string;
  receiptNo: string;
  date: string;
  createdAt: string;
  ts?: string;
  quoteId?: string;
  contractorName?: string;
  electricianName?: string;
  projectRef?: string;
  items: ElectricalSaleItem[];
  subtotal: number;
  discount: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
  costOfGoods: number;
  grossProfit: number;
  method: ElectricalPaymentMethod;
  paymentMethod?: ElectricalPaymentMethod;
  cashAmount: number;
  cashTendered?: number;
  changeDue?: number;
  momoAmount: number;
  creditAmount?: number;
  momoReference?: string;
  balanceDue: number;
  customerName?: string;
  customerPhone?: string;
  cashierName: string;
  branchId?: string;
  soldBy?: string;
  voided?: boolean;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
}

export type ElectricalSaleRecord = ElectricalSale;

export interface ElectricalQuote {
  id: string;
  quoteNo?: string;
  quoteNumber: string;
  date: string;
  ts?: string;
  validUntil: string;
  contractorName?: string;
  contractorPhone?: string;
  customerName: string;
  customerPhone?: string;
  projectName?: string;
  projectRef?: string;
  items: ElectricalCartItem[];
  subtotal?: number;
  taxRatePercent?: number;
  taxAmount?: number;
  discount: number;
  totalAmount: number;
  status: ElectricalQuoteStatus;
  convertedSaleId?: string;
  createdBy: string;
  branchId?: string;
}

export interface ElectricalDebtPayment {
  id: string;
  date: string;
  ts: string;
  customerName: string;
  amount: number;
  method: ElectricalSettlementMethod;
  note?: string;
  receivedBy: string;
  saleId?: string;
  receiptNo?: string;
  branchId?: string;
}

export interface ElectricalExpense {
  id: string;
  date: string;
  ts: string;
  category: string;
  description: string;
  amount: number;
  recordedBy: string;
  branchId?: string;
}

export interface ElectricalBankDeposit {
  id: string;
  date: string;
  ts: string;
  bankName: string;
  slipRef: string;
  amount: number;
  depositedBy: string;
  branchId?: string;
}
