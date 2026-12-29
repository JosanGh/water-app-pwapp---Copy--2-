import test from "node:test";
import assert from "node:assert/strict";
import {
  applySaleToProducts,
  calculateCartTotals,
  computeShiftReconciliation,
  getSupermarketProductsForBranch,
  parseProductsCsv,
  resolveLineUnitPrice,
  restoreSaleToProducts,
  saveSupermarketProductsForBranch,
  validateCartStock,
} from "./engine.ts";
import type { CartItem, SupermarketProduct } from "./types.ts";

const SAMPLE_MILK: SupermarketProduct = {
  id: "milk-1",
  name: "Ideal Milk 160g",
  sku: "SKU-MILK",
  category: "Dairy & Bakery",
  baseUnit: "Tin",
  packName: "Carton",
  unitsPerPack: 24,
  costPrice: 8,
  sellingPrice: 10,
  packPrice: 220,
  wholesaleMinQty: 6,
  wholesalePrice: 9.5,
  taxCategory: "standard_vat",
  stockQty: 26,
  reorderLevel: 10,
};

test("resolves retail, wholesale, and carton pricing", () => {
  assert.equal(resolveLineUnitPrice(SAMPLE_MILK, "base", 1), 10);
  assert.equal(resolveLineUnitPrice(SAMPLE_MILK, "base", 6), 9.5);
  assert.equal(resolveLineUnitPrice(SAMPLE_MILK, "pack", 1), 220);
});

test("blocks checkout when combined carton + single pieces exceed stock", () => {
  const byId = new Map([[SAMPLE_MILK.id, SAMPLE_MILK]]);
  const cart: CartItem[] = [
    {
      lineKey: "milk-1:pack",
      productId: "milk-1",
      name: SAMPLE_MILK.name,
      unitMode: "pack",
      unitLabel: "Carton (24 Tins)",
      multiplier: 24,
      qty: 1,
      unitPrice: 220,
      costPerBaseUnit: 8,
      taxCategory: "standard_vat",
    },
    {
      lineKey: "milk-1:base",
      productId: "milk-1",
      name: SAMPLE_MILK.name,
      unitMode: "base",
      unitLabel: "Tin",
      multiplier: 1,
      qty: 3, // 24 + 3 = 27 > 26 stockQty
      unitPrice: 10,
      costPerBaseUnit: 8,
      taxCategory: "standard_vat",
    },
  ];
  const check = validateCartStock(cart, byId);
  assert.equal(check.ok, false);
});

test("calculates Ghana tax-inclusive VAT breakdown and gross profit accurately", () => {
  const cart: CartItem[] = [
    {
      lineKey: "item-1:base",
      productId: "item-1",
      name: "Taxed Item",
      unitMode: "base",
      unitLabel: "Piece",
      multiplier: 1,
      qty: 1,
      unitPrice: 115,
      costPerBaseUnit: 80,
      taxCategory: "standard_vat",
    },
  ];
  const totals = calculateCartTotals(cart, 0, {
    standardVatPercent: 15,
    flatRatePercent: 3,
    taxMode: "inclusive",
  });
  assert.equal(totals.totalAmount, 115);
  assert.equal(totals.taxAmount, 15);
  assert.equal(totals.costOfGoods, 80);
  assert.equal(totals.grossProfit, 20);
});

test("deducts base units on sale and restores exact stock on void", () => {
  const afterSale = applySaleToProducts([SAMPLE_MILK], [
    { productId: "milk-1", baseUnitsSold: 24 },
  ]);
  assert.equal(afterSale[0].stockQty, 2);

  const restored = restoreSaleToProducts(afterSale, {
    items: [
      {
        productId: "milk-1",
        name: SAMPLE_MILK.name,
        unitMode: "pack",
        unitLabel: "Carton",
        qty: 1,
        baseUnitsSold: 24,
        unitPrice: 220,
        costOfGoods: 192,
        taxCategory: "standard_vat",
        taxAmount: 28.7,
        lineTotal: 220,
      },
    ],
  });
  assert.equal(restored[0].stockQty, 26);
});

test("keeps supermarket inventory balances isolated by branch", () => {
  const mainProducts = getSupermarketProductsForBranch([SAMPLE_MILK], "main");
  const branchProducts = getSupermarketProductsForBranch([SAMPLE_MILK], "east");
  assert.equal(mainProducts[0].stockQty, SAMPLE_MILK.stockQty);
  assert.equal(branchProducts[0].stockQty, 0);

  const stockedBranch = saveSupermarketProductsForBranch(
    [SAMPLE_MILK],
    [{ ...branchProducts[0], stockQty: 8 }],
    "east",
  );
  assert.equal(getSupermarketProductsForBranch(stockedBranch, "main")[0].stockQty, 26);
  assert.equal(getSupermarketProductsForBranch(stockedBranch, "east")[0].stockQty, 8);
});

test("computes blind shift cash and MoMo variance", () => {
  const res = computeShiftReconciliation({
    openingFloat: 200,
    cashSales: 500,
    momoSales: 300,
    cashDebtRepayments: 50,
    momoDebtRepayments: 0,
    cashExpenses: 40,
    bankDeposits: 100,
    countedCash: 600,
    countedMomo: 300,
  });
  assert.equal(res.expectedCash, 610);
  assert.equal(res.cashVariance, -10);
  assert.equal(res.expectedMomo, 300);
  assert.equal(res.momoVariance, 0);
});

test("parses CSV rows and flags malformed lines without crashing", () => {
  const csv = [
    "name,category,sellingPrice,stockQty",
    "Milo 400g,Beverages & Drinks,45,20",
    ",Snacks,0,5",
  ].join("\n");
  const res = parseProductsCsv(csv, () => "id-1");
  assert.equal(res.products.length, 1);
  assert.equal(res.errors.length, 1);
});
