import { describe, it } from "node:test";
import {
  allocateFefoBatches,
  calculatePharmacyCartTotals,
  deductPharmacyBatches,
  findPharmacyDrugByCode,
  getDrugSellableStock,
  getDrugTotalStock,
  getExpiryAlerts,
  resolvePharmacyUnitPrice,
  restorePharmacyBatches,
  roundMoney,
  roundQty,
  validateAndPreparePharmacySale,
} from "./engine.ts";
import type { PharmacyCartItem, PharmacyDrug } from "./types.ts";

function assertEqual<T>(actual: T, expected: T, label?: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(
      `${label ? `${label}: ` : ""}expected ${expectedJson}, got ${actualJson}`,
    );
  }
}

function assertTrue(condition: unknown, label?: string): void {
  if (!condition) {
    throw new Error(label || "Expected condition to be true");
  }
}

function makeDrug(overrides: Partial<PharmacyDrug> = {}): PharmacyDrug {
  return {
    id: "drug-1",
    sku: "PARA-500",
    barcode: "5901234567890",
    genericName: "Paracetamol",
    brandName: "Panadol",
    strength: "500mg",
    dosageForm: "Tablet",
    category: "Analgesics & Antipyretics",
    scheduleClass: "OTC",
    baseUnit: "Tablet",
    packName: "Strip (10)",
    unitsPerPack: 10,
    sellingPrice: 1.0,
    packPrice: 9.0,
    nhisCovered: true,
    nhisTopUpPrice: 0.4,
    reorderLevel: 25,
    batches: [
      {
        id: "batch-expired",
        batchNumber: "EXP-101",
        expiryDate: "2026-10-15",
        qtyAvailable: 40,
        costPerBaseUnit: 0.45,
        supplier: "MedSource GH",
        receivedDate: "2026-01-05",
      },
      {
        id: "batch-today",
        batchNumber: "DUE-TODAY",
        expiryDate: "2026-12-11",
        qtyAvailable: 15,
        costPerBaseUnit: 0.5,
        supplier: "MedSource GH",
        receivedDate: "2026-03-01",
      },
      {
        id: "batch-soon",
        batchNumber: "SOON-202",
        expiryDate: "2026-12-28",
        qtyAvailable: 12,
        costPerBaseUnit: 0.55,
        supplier: "Apex Pharma",
        receivedDate: "2026-05-10",
      },
      {
        id: "batch-later",
        batchNumber: "LATER-303",
        expiryDate: "2027-09-30",
        qtyAvailable: 50,
        costPerBaseUnit: 0.6,
        supplier: "Apex Pharma",
        receivedDate: "2026-08-20",
      },
    ],
    ...overrides,
  };
}

describe("pharmacy barcode lookup", () => {
  it("resolves base and pack barcodes to the correct stock unit", () => {
    const drug = makeDrug({ packBarcode: " 0987654321 " });
    assertEqual(findPharmacyDrugByCode([drug], " 5901234567890 "), {
      drug,
      unitMode: "base",
    });
    assertEqual(findPharmacyDrugByCode([drug], "0987654321"), {
      drug,
      unitMode: "pack",
    });
    assertEqual(findPharmacyDrugByCode([drug], " para-500 "), {
      drug,
      unitMode: "base",
    });
    assertEqual(findPharmacyDrugByCode([drug], "unknown-code"), null);
  });
});

describe("pharmacy engine rounding and stock helpers", () => {
  it("rounds currency to 2 decimals and quantities to 3 decimals", () => {
    assertEqual(roundMoney(12.345), 12.35, "roundMoney up");
    assertEqual(roundMoney(12.344), 12.34, "roundMoney down");
    assertEqual(roundMoney(Number.NaN), 0, "roundMoney NaN");

    assertEqual(roundQty(2.1236), 2.124, "roundQty up");
    assertEqual(roundQty(2.1232), 2.123, "roundQty down");
  });

  it("separates unexpired sellable stock from total stock including expired batches", () => {
    const asOfDate = "2026-12-11";
    const drug = makeDrug();

    assertEqual(getDrugTotalStock(drug), 117, "total stock");
    assertEqual(
      getDrugSellableStock(drug, asOfDate),
      62,
      "sellable unexpired stock",
    );
  });
});

describe("pharmacy pricing resolution", () => {
  it("resolves base, pack, and NHIS top-up prices", () => {
    const drug = makeDrug();

    assertEqual(resolvePharmacyUnitPrice(drug, "base", false), 1.0);
    assertEqual(resolvePharmacyUnitPrice(drug, "pack", false), 9.0);
    assertEqual(resolvePharmacyUnitPrice(drug, "base", true), 0.4);
    assertEqual(resolvePharmacyUnitPrice(drug, "pack", true), 4.0);
  });

  it("falls back to sellingPrice * unitsPerPack when packPrice is omitted", () => {
    const drug = makeDrug({
      packPrice: undefined,
      sellingPrice: 2.25,
      unitsPerPack: 8,
    });

    assertEqual(resolvePharmacyUnitPrice(drug, "pack", false), 18);
  });
});

describe("FEFO allocation and sale validation", () => {
  const asOfDate = "2026-12-11";

  it("allocates strictly from unexpired batches in ascending expiry order", () => {
    const drug = makeDrug();
    const result = allocateFefoBatches(drug, 20, asOfDate);

    assertTrue(result.ok, "expected FEFO allocation to succeed");
    if (!result.ok) return;

    assertEqual(result.deductions, [
      {
        batchId: "batch-soon",
        batchNumber: "SOON-202",
        expiryDate: "2026-12-28",
        baseUnitsDeducted: 12,
        costPerBaseUnit: 0.55,
      },
      {
        batchId: "batch-later",
        batchNumber: "LATER-303",
        expiryDate: "2027-09-30",
        baseUnitsDeducted: 8,
        costPerBaseUnit: 0.6,
      },
    ]);
    assertEqual(result.costOfGoods, 11.4, "FEFO cost of goods");
  });

  it("fails allocation when requested quantity exceeds unexpired stock", () => {
    const drug = makeDrug();
    const result = allocateFefoBatches(drug, 63, asOfDate);

    assertEqual(result.ok, false, "expected insufficient stock failure");
    if (result.ok) return;
    assertTrue(
      result.message.includes("Insufficient unexpired stock"),
      "expected clear stock error message",
    );
  });

  it("enforces prescription metadata for POM and Controlled items", () => {
    const pomDrug = makeDrug({
      id: "drug-pom",
      genericName: "Cefuroxime",
      strength: "250mg",
      scheduleClass: "POM",
    });

    const cart: PharmacyCartItem[] = [
      {
        lineKey: "drug-pom:pack:cash",
        drugId: pomDrug.id,
        genericName: pomDrug.genericName,
        strength: pomDrug.strength,
        scheduleClass: pomDrug.scheduleClass,
        unitMode: "pack",
        unitLabel: "Strip (10)",
        multiplier: 10,
        qty: 2,
        unitPrice: 18,
        dosageInstructions: "1 tab twice daily after food for 5 days",
      },
    ];

    const missingRx = validateAndPreparePharmacySale(
      [pomDrug],
      cart,
      asOfDate,
      false,
    );
    assertEqual(missingRx.ok, false, "POM without prescription should fail");

    const validRx = validateAndPreparePharmacySale(
      [pomDrug],
      cart,
      asOfDate,
      true,
    );
    assertTrue(validRx.ok, "POM with prescription should succeed");
    if (!validRx.ok) return;

    assertEqual(validRx.stampedItems[0].baseUnitsSold, 20);
    assertEqual(validRx.stampedItems[0].lineTotal, 36);
    assertEqual(validRx.stampedItems[0].costOfGoods, 11.4);
  });

  it("deducts batches on sale and restores exact batch quantities on void", () => {
    const drug = makeDrug();
    const cart: PharmacyCartItem[] = [
      {
        lineKey: "drug-1:base:cash",
        drugId: drug.id,
        genericName: drug.genericName,
        strength: drug.strength,
        scheduleClass: drug.scheduleClass,
        unitMode: "base",
        unitLabel: "Tablet",
        multiplier: 1,
        qty: 15,
        unitPrice: 1,
      },
    ];

    const prepared = validateAndPreparePharmacySale([drug], cart, asOfDate, false);
    assertTrue(prepared.ok, "expected sale preparation to succeed");
    if (!prepared.ok) return;

    const afterDeduct = deductPharmacyBatches([drug], prepared.stampedItems);
    const soonAfter = afterDeduct[0].batches.find((b) => b.id === "batch-soon");
    const laterAfter = afterDeduct[0].batches.find(
      (b) => b.id === "batch-later",
    );

    assertEqual(soonAfter?.qtyAvailable, 0);
    assertEqual(laterAfter?.qtyAvailable, 47);

    const afterRestore = restorePharmacyBatches(
      afterDeduct,
      prepared.stampedItems,
    );
    assertEqual(afterRestore[0].batches, drug.batches);
  });
});

describe("cart totals and expiry alerts", () => {
  it("calculates subtotal, discount, tax, totalAmount, and grossProfit", () => {
    const totals = calculatePharmacyCartTotals(
      [
        { qty: 2, unitPrice: 15, costOfGoods: 12 },
        { qty: 1, unitPrice: 10, costOfGoods: 6 },
      ],
      { discount: 5, taxRatePercent: 10 },
    );

    assertEqual(totals, {
      subtotal: 40,
      discount: 5,
      taxAmount: 3.5,
      totalAmount: 38.5,
      costOfGoods: 18,
      grossProfit: 17,
    });
  });

  it("buckets batches into expired, within 30 days, and within 90 days", () => {
    const asOfDate = "2026-12-11";
    const drug = makeDrug({
      batches: [
        {
          id: "e1",
          batchNumber: "E1",
          expiryDate: "2026-12-11",
          qtyAvailable: 5,
          costPerBaseUnit: 1,
          receivedDate: "2026-01-01",
        },
        {
          id: "d20",
          batchNumber: "D20",
          expiryDate: "2026-12-31",
          qtyAvailable: 10,
          costPerBaseUnit: 1,
          receivedDate: "2026-01-01",
        },
        {
          id: "d60",
          batchNumber: "D60",
          expiryDate: "2027-02-09",
          qtyAvailable: 20,
          costPerBaseUnit: 1,
          receivedDate: "2026-01-01",
        },
        {
          id: "d200",
          batchNumber: "D200",
          expiryDate: "2027-06-29",
          qtyAvailable: 30,
          costPerBaseUnit: 1,
          receivedDate: "2026-01-01",
        },
      ],
    });

    const alerts = getExpiryAlerts([drug], asOfDate);
    assertEqual(
      alerts.expired.map((x) => x.batch.batchNumber),
      ["E1"],
    );
    assertEqual(
      alerts.within30Days.map((x) => x.batch.batchNumber),
      ["D20"],
    );
    assertEqual(
      alerts.within90Days.map((x) => x.batch.batchNumber),
      ["D60"],
    );
  });
});
