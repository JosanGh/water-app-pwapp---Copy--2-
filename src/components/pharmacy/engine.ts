import type {
  PharmacyBatch,
  PharmacyBatchDeduction,
  PharmacyCartItem,
  PharmacyDrug,
  PharmacySaleItem,
  PharmacyUnitMode,
} from "./types";

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function roundQty(value: number): number {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

export function findPharmacyDrugByCode(
  drugs: PharmacyDrug[],
  rawCode: string,
): { drug: PharmacyDrug; unitMode: PharmacyUnitMode } | null {
  const code = String(rawCode || "").trim().toLowerCase();
  if (!code) return null;
  const packDrug = drugs.find(
    (drug) => drug.packBarcode?.trim().toLowerCase() === code,
  );
  if (packDrug) return { drug: packDrug, unitMode: "pack" };
  const baseDrug = drugs.find(
    (drug) =>
      drug.barcode?.trim().toLowerCase() === code ||
      drug.sku.trim().toLowerCase() === code,
  );
  return baseDrug ? { drug: baseDrug, unitMode: "base" } : null;
}

export function getPharmacyDrugsForBranch(
  catalog: PharmacyDrug[],
  branchId: string,
): PharmacyDrug[] {
  return catalog.map((drug) => ({
    ...drug,
    batches: (drug.batches || []).map((batch) => ({
      ...batch,
      qtyAvailable: branchId === "main"
        ? Number(batch.stockByBranch?.main ?? batch.qtyAvailable) || 0
        : Number(batch.stockByBranch?.[branchId]) || 0,
    })),
  }));
}

export function savePharmacyDrugsForBranch(
  catalog: PharmacyDrug[],
  branchDrugs: PharmacyDrug[],
  branchId: string,
): PharmacyDrug[] {
  const edited = new Map(branchDrugs.map((drug) => [String(drug.id), drug]));
  const merged = catalog.map((drug) => {
    const next = edited.get(String(drug.id));
    if (!next) return drug;
    const oldBatches = new Map((drug.batches || []).map((batch) => [String(batch.id), batch]));
    return {
      ...drug,
      ...next,
      batches: (next.batches || []).map((batch) => {
        const old = oldBatches.get(String(batch.id));
        return {
          ...old,
          ...batch,
          stockByBranch: {
            ...(old?.stockByBranch || {}),
            [branchId]: Number(batch.qtyAvailable) || 0,
          },
        };
      }),
    };
  });
  for (const [id, drug] of edited) {
    if (!catalog.some((item) => String(item.id) === id)) {
      merged.push({
        ...drug,
        batches: (drug.batches || []).map((batch) => ({
          ...batch,
          stockByBranch: { ...(batch.stockByBranch || {}), [branchId]: Number(batch.qtyAvailable) || 0 },
        })),
      });
    }
  }
  return merged;
}

export function getDrugSellableStock(
  drug: PharmacyDrug,
  asOfDateISO: string,
): number {
  return roundQty(
    (drug.batches || [])
      .filter((b) => b.qtyAvailable > 0 && b.expiryDate > asOfDateISO)
      .reduce((sum, b) => sum + Number(b.qtyAvailable || 0), 0),
  );
}

export function getDrugTotalStock(drug: PharmacyDrug): number {
  return roundQty(
    (drug.batches || []).reduce((sum, b) => sum + Number(b.qtyAvailable || 0), 0),
  );
}

export function resolvePharmacyUnitPrice(
  drug: PharmacyDrug,
  unitMode: PharmacyUnitMode,
  isNhis = false,
): number {
  if (isNhis && drug.nhisCovered && typeof drug.nhisTopUpPrice === "number") {
    const base = roundMoney(drug.nhisTopUpPrice);
    return unitMode === "pack"
      ? roundMoney(base * Math.max(1, drug.unitsPerPack || 1))
      : base;
  }
  if (unitMode === "pack") {
    const units = Math.max(1, Number(drug.unitsPerPack) || 1);
    if (Number(drug.packPrice) > 0) return roundMoney(Number(drug.packPrice));
    return roundMoney((Number(drug.sellingPrice) || 0) * units);
  }
  return roundMoney(Number(drug.sellingPrice) || 0);
}

/**
 * Allocates stock across non-expired batches using FEFO (First-Expired, First-Out).
 */
export function allocateFefoBatches(
  drug: PharmacyDrug,
  neededBaseUnits: number,
  asOfDateISO: string,
):
  | { ok: true; deductions: PharmacyBatchDeduction[]; costOfGoods: number }
  | { ok: false; message: string } {
  const validBatches = [...(drug.batches || [])]
    .filter((b) => b.qtyAvailable > 0 && b.expiryDate > asOfDateISO)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const available = roundQty(
    validBatches.reduce((sum, b) => sum + Number(b.qtyAvailable || 0), 0),
  );

  if (neededBaseUnits > available) {
    return {
      ok: false,
      message: `Insufficient unexpired stock for ${drug.genericName}${
        drug.strength ? ` ${drug.strength}` : ""
      }: need ${neededBaseUnits} ${drug.baseUnit}(s), only ${available} unexpired available.`,
    };
  }

  let remaining = roundQty(neededBaseUnits);
  const deductions: PharmacyBatchDeduction[] = [];
  let costOfGoods = 0;

  for (const batch of validBatches) {
    if (remaining <= 0) break;
    const take = roundQty(Math.min(batch.qtyAvailable, remaining));
    if (take <= 0) continue;
    deductions.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      baseUnitsDeducted: take,
      costPerBaseUnit: roundMoney(batch.costPerBaseUnit),
    });
    costOfGoods = roundMoney(costOfGoods + take * batch.costPerBaseUnit);
    remaining = roundQty(remaining - take);
  }

  return { ok: true, deductions, costOfGoods };
}

export function validateAndPreparePharmacySale(
  drugs: PharmacyDrug[],
  cart: PharmacyCartItem[],
  asOfDateISO: string,
  hasPrescriptionDetails: boolean,
):
  | { ok: true; stampedItems: PharmacySaleItem[] }
  | { ok: false; message: string } {
  if (!cart.length) {
    return { ok: false, message: "Add at least one medicine or item to dispense." };
  }

  const requiresRx = cart.some(
    (item) => item.scheduleClass === "POM" || item.scheduleClass === "Controlled",
  );
  if (requiresRx && !hasPrescriptionDetails) {
    return {
      ok: false,
      message:
        "Prescription-Only (POM) or Controlled medicine in basket requires patient & prescriber details.",
    };
  }

  // Clone batch pools in memory so multi-line cart items on the same drug allocate sequentially
  const workingDrugs = new Map<string, PharmacyDrug>(
    drugs.map((d) => [
      d.id,
      { ...d, batches: (d.batches || []).map((b) => ({ ...b })) },
    ]),
  );

  const stampedItems: PharmacySaleItem[] = [];

  for (const item of cart) {
    const drug = workingDrugs.get(item.drugId);
    if (!drug) {
      return {
        ok: false,
        message: `${item.genericName} is no longer in the pharmacy catalog.`,
      };
    }
    const baseUnitsSold = roundQty(item.qty * Math.max(1, item.multiplier));
    if (baseUnitsSold <= 0) {
      return { ok: false, message: `Invalid quantity for ${item.genericName}.` };
    }

    const allocation = allocateFefoBatches(drug, baseUnitsSold, asOfDateISO);
    if (!allocation.ok) return allocation;

    // Decrement in-memory pool for subsequent lines of same drug
    for (const ded of allocation.deductions) {
      const target = drug.batches.find((b) => b.id === ded.batchId);
      if (target) {
        target.qtyAvailable = roundQty(target.qtyAvailable - ded.baseUnitsDeducted);
      }
    }

    stampedItems.push({
      ...item,
      baseUnitsSold,
      lineTotal: roundMoney(item.unitPrice * item.qty),
      costOfGoods: allocation.costOfGoods,
      batchesUsed: allocation.deductions,
    });
  }

  return { ok: true, stampedItems };
}

export function deductPharmacyBatches(
  drugs: PharmacyDrug[],
  saleItems: PharmacySaleItem[],
): PharmacyDrug[] {
  const byBatch = new Map<string, number>();
  for (const item of saleItems) {
    for (const ded of item.batchesUsed || []) {
      byBatch.set(
        ded.batchId,
        roundQty((byBatch.get(ded.batchId) || 0) + ded.baseUnitsDeducted),
      );
    }
  }
  if (!byBatch.size) return drugs;

  return drugs.map((drug) => ({
    ...drug,
    batches: (drug.batches || []).map((b) => {
      const used = byBatch.get(b.id);
      if (!used) return b;
      return {
        ...b,
        qtyAvailable: Math.max(0, roundQty(b.qtyAvailable - used)),
      };
    }),
  }));
}

export function restorePharmacyBatches(
  drugs: PharmacyDrug[],
  saleItems: PharmacySaleItem[],
): PharmacyDrug[] {
  const byBatch = new Map<string, number>();
  for (const item of saleItems) {
    for (const ded of item.batchesUsed || []) {
      byBatch.set(
        ded.batchId,
        roundQty((byBatch.get(ded.batchId) || 0) + ded.baseUnitsDeducted),
      );
    }
  }
  if (!byBatch.size) return drugs;

  return drugs.map((drug) => ({
    ...drug,
    batches: (drug.batches || []).map((b) => {
      const restored = byBatch.get(b.id);
      if (!restored) return b;
      return {
        ...b,
        qtyAvailable: roundQty(b.qtyAvailable + restored),
      };
    }),
  }));
}

export function calculatePharmacyCartTotals(
  items: Array<{
    qty: number;
    unitPrice: number;
    lineTotal?: number;
    costOfGoods?: number;
  }>,
  opts: { discount?: number; taxRatePercent?: number } = {},
) {
  const subtotal = roundMoney(
    items.reduce(
      (sum, it) => sum + (it.lineTotal ?? roundMoney(it.unitPrice * it.qty)),
      0,
    ),
  );
  const discount = Math.min(subtotal, Math.max(0, roundMoney(opts.discount || 0)));
  const taxable = roundMoney(subtotal - discount);
  const taxRate = Math.max(0, Number(opts.taxRatePercent) || 0);
  const taxAmount = roundMoney((taxable * taxRate) / 100);
  const totalAmount = roundMoney(taxable + taxAmount);
  const costOfGoods = roundMoney(
    items.reduce((sum, it) => sum + Number(it.costOfGoods || 0), 0),
  );
  const grossProfit = roundMoney(taxable - costOfGoods);

  return { subtotal, discount, taxAmount, totalAmount, costOfGoods, grossProfit };
}

export function getExpiryAlerts(drugs: PharmacyDrug[], asOfDateISO: string) {
  const baseMs = new Date(`${asOfDateISO}T00:00:00Z`).getTime();
  const dayMs = 86_400_000;

  const expired: Array<{ drug: PharmacyDrug; batch: PharmacyBatch; daysLeft: number }> = [];
  const within30Days: Array<{ drug: PharmacyDrug; batch: PharmacyBatch; daysLeft: number }> = [];
  const within90Days: Array<{ drug: PharmacyDrug; batch: PharmacyBatch; daysLeft: number }> = [];

  for (const drug of drugs) {
    for (const batch of drug.batches || []) {
      if (batch.qtyAvailable <= 0) continue;
      const expMs = new Date(`${batch.expiryDate}T00:00:00Z`).getTime();
      const daysLeft = Math.floor((expMs - baseMs) / dayMs);
      if (daysLeft <= 0) expired.push({ drug, batch, daysLeft });
      else if (daysLeft <= 30) within30Days.push({ drug, batch, daysLeft });
      else if (daysLeft <= 90) within90Days.push({ drug, batch, daysLeft });
    }
  }

  return { expired, within30Days, within90Days };
}
