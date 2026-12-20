import test from "node:test";
import assert from "node:assert/strict";
import type { ElectricalCartItem, ElectricalProduct } from "./types.ts";
import {
  calculateElectricalCartTotals,
  computeWarrantyExpiryISO,
  deductElectricalStock,
  normalizeBaseQty,
  restoreElectricalStock,
  validateElectricalStock,
} from "./engine.ts";

const sampleCable: ElectricalProduct = {
  id: "cable-1",
  sku: "CBL-25-RED",
  brand: "Nexans Kabelmetal",
  name: "2.5mm² Single Core PVC Cable",
  category: "Cables & Wires",
  spec: "2.5mm² · 450/750V",
  baseUnit: "m",
  packName: "Coil (100m)",
  unitsPerPack: 100,
  stockQty: 150, // 1.5 coils = 150m
  costPrice: 8,
  sellingPrice: 12,
  packPrice: 1050,
  reorderLevel: 50,
  warrantyMonths: 0,
  requiresSerial: false,
};

const sampleInverter: ElectricalProduct = {
  id: "inv-1",
  sku: "INV-5KVA",
  brand: "Luminous",
  name: "5kVA Hybrid Solar Inverter",
  category: "Solar & Inverters",
  spec: "5kVA · 48V MPPT",
  baseUnit: "unit",
  unitsPerPack: 1,
  stockQty: 3,
  costPrice: 4800,
  sellingPrice: 6200,
  reorderLevel: 1,
  warrantyMonths: 24,
  requiresSerial: true,
};

test("normalizeBaseQty converts coil sales and fractional meters accurately", () => {
  const fullCoil: ElectricalCartItem = {
    lineKey: "cable-1:pack",
    productId: "cable-1",
    name: "2.5mm² Cable",
    spec: "2.5mm² · 450/750V",
    unitMode: "pack",
    unitLabel: "Coil (100m)",
    multiplier: 100,
    qty: 1,
    unitPrice: 1050,
    costPerBaseUnit: 8,
    warrantyMonths: 0,
  };

  const fractionalCut: ElectricalCartItem = {
    ...fullCoil,
    lineKey: "cable-1:base",
    unitMode: "base",
    unitLabel: "m",
    multiplier: 1,
    qty: 12.5,
    unitPrice: 12,
  };

  assert.equal(normalizeBaseQty(fullCoil), 100);
  assert.equal(normalizeBaseQty(fractionalCut), 12.5);
});

test("validateElectricalStock aggregates multi-line demand on same cable SKU", () => {
  const lines: ElectricalCartItem[] = [
    {
      lineKey: "cable-1:pack",
      productId: "cable-1",
      name: "2.5mm² Cable",
      unitMode: "pack",
      unitLabel: "Coil (100m)",
      multiplier: 100,
      qty: 1,
      unitPrice: 1050,
      costPerBaseUnit: 8,
      warrantyMonths: 0,
    },
    {
      lineKey: "cable-1:base",
      productId: "cable-1",
      name: "2.5mm² Cable",
      unitMode: "base",
      unitLabel: "m",
      multiplier: 1,
      qty: 60, // 100 + 60 = 160m > 150m stock
      unitPrice: 12,
      costPerBaseUnit: 8,
      warrantyMonths: 0,
    },
  ];

  const check = validateElectricalStock([sampleCable], lines) as {
    valid: boolean;
    errors: string[];
  };
  assert.equal(check.valid, false);
  assert.ok(check.errors.length > 0);
});

test("computeWarrantyExpiryISO handles zero months and month-end dates", () => {
  assert.equal(computeWarrantyExpiryISO("2026-02-15", 0), undefined);
  assert.equal(computeWarrantyExpiryISO("2026-01-31", 1), "2026-02-28");
  assert.equal(computeWarrantyExpiryISO("2026-05-10", 24), "2028-05-10");
});

test("deductElectricalStock and restoreElectricalStock round-trip cleanly", () => {
  const lines: ElectricalCartItem[] = [
    {
      lineKey: "cable-1:base",
      productId: "cable-1",
      name: "2.5mm² Cable",
      unitMode: "base",
      unitLabel: "m",
      multiplier: 1,
      qty: 25.5,
      unitPrice: 12,
      costPerBaseUnit: 8,
      warrantyMonths: 0,
    },
    {
      lineKey: "inv-1:base",
      productId: "inv-1",
      name: "5kVA Hybrid Solar Inverter",
      unitMode: "base",
      unitLabel: "unit",
      multiplier: 1,
      qty: 1,
      unitPrice: 6200,
      costPerBaseUnit: 4800,
      warrantyMonths: 24,
      serialNumber: "SN-LUM-99102",
    },
  ];

  const totals = calculateElectricalCartTotals(lines, { taxRatePercent: 0 });
  assert.equal(totals.subtotal, 6506);
  assert.equal(totals.grossProfit, 1502); // (306 - 25.5*8) + (6200 - 4800)

  const afterSale = deductElectricalStock([sampleCable, sampleInverter], lines);
  assert.equal(afterSale.find((p) => p.id === "cable-1")?.stockQty, 124.5);
  assert.equal(afterSale.find((p) => p.id === "inv-1")?.stockQty, 2);

  const afterVoid = restoreElectricalStock(afterSale, lines);
  assert.equal(afterVoid.find((p) => p.id === "cable-1")?.stockQty, 150);
  assert.equal(afterVoid.find((p) => p.id === "inv-1")?.stockQty, 3);
});
