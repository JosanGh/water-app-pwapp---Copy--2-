export type PharmacyTabId =
  | "pos"
  | "inventory"
  | "clinical"
  | "cashbook"
  | "reports"
  | "transfers"
  | "settings";

export type DrugScheduleClass = "OTC" | "POM" | "Controlled";
export type PharmacyUnitMode = "base" | "pack";
export type PharmacyPaymentMethod = "Cash" | "MoMo" | "Paystack MoMo" | "Card" | "Credit" | "Split";

export interface PharmacyBatch {
  id: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  qtyAvailable: number; // In base units (e.g. tablets, bottles, vials)
  costPerBaseUnit: number;
  supplier?: string;
  receivedDate: string;
  stockByBranch?: Record<string, number>;
}

export interface PharmacyDrug {
  id: string;
  sku: string;
  barcode?: string;
  packBarcode?: string;
  genericName: string; // e.g. "Amoxicillin"
  brandName?: string; // e.g. "Amoxil"
  strength?: string; // e.g. "500mg"
  dosageForm: string; // "Capsule" | "Tablet" | "Syrup" | "Injection" | "Cream" | "Drops"
  category: string;
  scheduleClass: DrugScheduleClass;
  baseUnit: string; // "Tablet", "Capsule", "Bottle", "Vial", "Tube"
  packName?: string; // "Strip (10)", "Box (100)"
  unitsPerPack: number;
  sellingPrice: number; // Price per base unit (GHS)
  packPrice?: number; // Optional full strip/box price
  nhisCovered?: boolean;
  nhisTopUpPrice?: number; // Patient co-pay per base unit if NHIS covered
  reorderLevel: number; // Base units
  batches: PharmacyBatch[];
}

export interface PharmacyCartItem {
  lineKey: string;
  drugId: string;
  genericName: string;
  brandName?: string;
  strength?: string;
  scheduleClass: DrugScheduleClass;
  unitMode: PharmacyUnitMode;
  unitLabel: string;
  multiplier: number;
  qty: number;
  unitPrice: number;
  isNhis?: boolean;
  dosageInstructions?: string; // e.g. "2 tabs 3x daily after meals"
}

export interface PharmacyBatchDeduction {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  baseUnitsDeducted: number;
  costPerBaseUnit: number;
}

export interface PharmacySaleItem extends PharmacyCartItem {
  baseUnitsSold: number;
  lineTotal: number;
  costOfGoods: number;
  batchesUsed: PharmacyBatchDeduction[];
}

export interface PharmacyPrescriptionInfo {
  patientName: string;
  patientPhone?: string;
  patientAge?: string;
  prescriberName: string;
  prescriberLicense?: string;
  facilityName?: string;
  notes?: string;
}

export interface PharmacySaleRecord {
  id: string;
  receiptNo: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  items: PharmacySaleItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  taxRatePercent: number;
  totalAmount: number;
  costOfGoods: number;
  grossProfit: number;
  method: PharmacyPaymentMethod;
  cashAmount: number;
  momoAmount: number;
  momoReference?: string;
  creditAmount: number;
  balanceDue: number;
  customerName?: string;
  customerPhone?: string;
  prescription?: PharmacyPrescriptionInfo;
  dispensedBy: string;
  voided?: boolean;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  branchId?: string;
}

export interface PharmacyDebtPayment {
  id: string;
  date: string;
  createdAt: string;
  customerName: string;
  customerPhone?: string;
  saleId?: string;
  amount: number;
  method: "Cash" | "MoMo" | "Bank";
  note?: string;
  recordedBy: string;
  branchId?: string;
}

export interface PharmacyExpense {
  id: string;
  date: string;
  createdAt: string;
  category: string;
  description: string;
  amount: number;
  method: "Cash" | "MoMo" | "Bank";
  recordedBy: string;
  branchId?: string;
}

export interface PharmacyBankDeposit {
  id: string;
  date: string;
  createdAt: string;
  bankName: string;
  reference?: string;
  amount: number;
  recordedBy: string;
  branchId?: string;
}
