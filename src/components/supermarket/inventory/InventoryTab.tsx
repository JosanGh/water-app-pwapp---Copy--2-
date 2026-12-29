import {
  memo,
  useMemo,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  Package,
  Edit3,
  Trash2,
  Upload,
  Download,
  Search,
  X,
} from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import { parseProductsCsv, roundMoney, roundQty } from "../engine";
import type { SupermarketProduct, TaxCategory } from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface InventoryTabProps {
  products: SupermarketProduct[];
  intake: Array<Record<string, unknown>>;
  categories: string[];
  isMigrationLocked: boolean;
  isOwner: boolean;
  onSaveProduct: (product: SupermarketProduct, isEdit: boolean) => void;
  onDeleteProduct: (product: SupermarketProduct) => void;
  onBulkImportProducts: (products: SupermarketProduct[]) => void;
  onRestockProduct: (params: {
    product: SupermarketProduct;
    baseQtyAdded: number;
    displayQtyLabel: string;
    unitCostPerBase: number;
    totalCost: number;
    supplier: string;
    expiryDate: string;
  }) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

const EMPTY_FORM = {
  id: "",
  name: "",
  sku: "",
  barcode: "",
  packBarcode: "",
  category: "",
  baseUnit: "Piece",
  packName: "",
  unitsPerPack: "1",
  costPrice: "",
  sellingPrice: "",
  packPrice: "",
  wholesaleMinQty: "",
  wholesalePrice: "",
  taxCategory: "standard_vat" as TaxCategory,
  stockQty: "",
  reorderLevel: "5",
  expiryDate: "",
  supplier: "",
};

export const InventoryTab = memo(function InventoryTab({
  products,
  intake,
  categories,
  isMigrationLocked,
  isOwner,
  onSaveProduct,
  onDeleteProduct,
  onBulkImportProducts,
  onRestockProduct,
  showToast,
}: InventoryTabProps) {
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    category: categories[0] || "General Groceries",
  });
  const [editingId, setEditingId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");

  const [restockProductId, setRestockProductId] = useState("");
  const [restockMode, setRestockMode] = useState<"base" | "pack">("base");
  const [restockQty, setRestockQty] = useState("");
  const [restockTotalCost, setRestockTotalCost] = useState("");
  const [restockSupplier, setRestockSupplier] = useState("");
  const [restockExpiry, setRestockExpiry] = useState("");
  const [restockCode, setRestockCode] = useState("");
  const restockQtyInput = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogNewestFirst, setCatalogNewestFirst] = useState(true);
  const catalogPageSize = 12;
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "expiring">("all");
  const [csvErrors, setCsvErrors] = useState<string[]>([]);

  const selectedRestockProduct = useMemo(
    () => products.find((p) => p.id === restockProductId) || null,
    [products, restockProductId],
  );
  const selectedRestockProductKey = selectedRestockProduct?.id || "";
  useEffect(() => {
    if (selectedRestockProductKey) restockQtyInput.current?.focus();
  }, [selectedRestockProductKey]);

  const handleRestockCodeScan = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = restockCode.trim().toLowerCase();
    if (!code) return;
    const product = products.find(
      (item) =>
        item.barcode?.trim().toLowerCase() === code ||
        item.packBarcode?.trim().toLowerCase() === code ||
        item.sku.trim().toLowerCase() === code,
    );
    if (!product) {
      setEditingId("");
      setForm({
        ...EMPTY_FORM,
        category: categories[0] || "General Groceries",
        barcode: restockCode.trim(),
      });
      showToast?.(
        "New product form opened with the scanned code. Complete the product details, save, then enter the received stock.",
        "ok",
      );
      return;
    }
    setRestockProductId(product.id);
    setRestockMode(
      product.packBarcode?.trim().toLowerCase() === code ? "pack" : "base",
    );
    setRestockCode("");
  };

  const resetForm = () => {
    setForm({ ...EMPTY_FORM, category: categories[0] || "General Groceries" });
    setEditingId("");
  };

  const handleStartEdit = (product: SupermarketProduct) => {
    setEditingId(product.id);
    setForm({
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode || "",
      packBarcode: product.packBarcode || "",
      category: product.category,
      baseUnit: product.baseUnit || "Piece",
      packName: product.packName || "",
      unitsPerPack: String(product.unitsPerPack || 1),
      costPrice: String(product.costPrice ?? ""),
      sellingPrice: String(product.sellingPrice ?? ""),
      packPrice: product.packPrice ? String(product.packPrice) : "",
      wholesaleMinQty: product.wholesaleMinQty
        ? String(product.wholesaleMinQty)
        : "",
      wholesalePrice: product.wholesalePrice
        ? String(product.wholesalePrice)
        : "",
      taxCategory: product.taxCategory || "standard_vat",
      stockQty: String(product.stockQty ?? 0),
      reorderLevel: String(product.reorderLevel ?? 5),
      expiryDate: product.expiryDate || "",
      supplier: product.supplier || "",
    });
  };

  const handleProductSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast?.("Workspace is locked pending legacy migration.", "warn");
      return;
    }

    const cleanName = form.name.trim();
    const sellingPrice = roundMoney(Number(form.sellingPrice));
    const cleanCodes = [form.sku, form.barcode, form.packBarcode]
      .map((value) => value.trim().toLocaleLowerCase())
      .filter(Boolean);
    if (!cleanName || sellingPrice <= 0) {
      showToast?.("Product name and positive selling price are required.", "warn");
      return;
    }

    const duplicate = products.some(
      (p) =>
        p.id !== editingId &&
        (p.name.trim().toLowerCase() === cleanName.toLowerCase() ||
          [p.sku, p.barcode, p.packBarcode]
            .map((value) => String(value || "").trim().toLocaleLowerCase())
            .some((value) => value && cleanCodes.includes(value))),
    );
    if (duplicate) {
      showToast?.("Another product already uses this name or barcode.", "warn");
      return;
    }

    const product: SupermarketProduct = {
      id: editingId || uid(),
      createdAt: editingId
        ? products.find((item) => item.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
      name: cleanName,
      sku: form.sku.trim() || `SKU-${Date.now().toString().slice(-5)}`,
      barcode: form.barcode.trim() || undefined,
      packBarcode: form.packBarcode.trim() || undefined,
      category: form.category || categories[0] || "General Groceries",
      baseUnit: form.baseUnit.trim() || "Piece",
      packName: form.packName.trim() || undefined,
      unitsPerPack: Math.max(1, Number(form.unitsPerPack) || 1),
      costPrice: Math.max(0, roundMoney(Number(form.costPrice))),
      sellingPrice,
      packPrice:
        Number(form.packPrice) > 0 ? roundMoney(Number(form.packPrice)) : undefined,
      wholesaleMinQty:
        Number(form.wholesaleMinQty) > 0
          ? roundQty(Number(form.wholesaleMinQty))
          : undefined,
      wholesalePrice:
        Number(form.wholesalePrice) > 0
          ? roundMoney(Number(form.wholesalePrice))
          : undefined,
      taxCategory: form.taxCategory,
      stockQty: Math.max(0, roundQty(Number(form.stockQty))),
      reorderLevel: Math.max(0, roundQty(Number(form.reorderLevel))),
      expiryDate: form.expiryDate || undefined,
      supplier: form.supplier.trim() || undefined,
    };

    onSaveProduct(product, Boolean(editingId));
    if (!editingId && restockCode.trim()) {
      setRestockProductId(product.id);
      setRestockMode("base");
      setRestockCode("");
    }
    resetForm();
  };

  const handleRestockSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRestockProduct) {
      showToast?.("Select a product to restock.", "warn");
      return;
    }
    const enteredQty = roundQty(Number(restockQty));
    if (enteredQty <= 0) {
      showToast?.("Restock quantity must be positive.", "warn");
      return;
    }

    const packMultiplier =
      restockMode === "pack"
        ? Math.max(1, selectedRestockProduct.unitsPerPack || 1)
        : 1;
    const baseQtyAdded = roundQty(enteredQty * packMultiplier);
    const totalCost =
      restockTotalCost !== ""
        ? Math.max(0, roundMoney(Number(restockTotalCost)))
        : roundMoney(baseQtyAdded * (selectedRestockProduct.costPrice || 0));
    const unitCostPerBase =
      baseQtyAdded > 0 ? roundMoney(totalCost / baseQtyAdded) : 0;

    const unitText =
      restockMode === "pack" && selectedRestockProduct.packName
        ? `${enteredQty} ${selectedRestockProduct.packName} (${baseQtyAdded} ${selectedRestockProduct.baseUnit})`
        : `${baseQtyAdded} ${selectedRestockProduct.baseUnit}`;

    onRestockProduct({
      product: selectedRestockProduct,
      baseQtyAdded,
      displayQtyLabel: unitText,
      unitCostPerBase,
      totalCost,
      supplier:
        restockSupplier.trim() ||
        selectedRestockProduct.supplier ||
        "Supplier Delivery",
      expiryDate: restockExpiry,
    });

    setRestockQty("");
    setRestockTotalCost("");
    setRestockSupplier("");
    setRestockExpiry("");
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    const { products: imported, errors } = parseProductsCsv(text, uid);
    setCsvErrors(errors);
    if (imported.length > 0) {
      onBulkImportProducts(imported);
    } else if (errors.length > 0) {
      showToast?.(errors[0], "warn");
    }
  };

  const handleExportCsv = () => {
    if (!products.length) {
      showToast?.("No products to export.", "warn");
      return;
    }
    const headers = [
      "name",
      "sku",
      "barcode",
      "category",
      "baseUnit",
      "packName",
      "unitsPerPack",
      "costPrice",
      "sellingPrice",
      "packPrice",
      "taxCategory",
      "stockQty",
      "reorderLevel",
      "expiryDate",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      headers.join(","),
      ...products.map((p) =>
        headers.map((k) => esc(p[k as keyof SupermarketProduct])).join(","),
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `supermarket-inventory-${todayISO()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const todayMs = Date.parse(`${todayISO()}T12:00:00`);
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = products.filter((p) => {
      if (stockFilter === "low" && p.stockQty > p.reorderLevel) return false;
      if (stockFilter === "expiring") {
        if (!p.expiryDate) return false;
        const daysLeft = Math.round(
          (Date.parse(`${p.expiryDate}T12:00:00`) - todayMs) / 86_400_000,
        );
        if (!Number.isFinite(daysLeft) || daysLeft > 14) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
    const sourceOrder = new Map(products.map((product, index) => [product.id, index]));
    return [...matches].sort((a, b) => {
      const time = (product: SupermarketProduct) => {
        const metadata = (product as SupermarketProduct & { catalogRecordMetadata?: { recordUpdatedAt?: string } }).catalogRecordMetadata;
        return Date.parse(product.createdAt || metadata?.recordUpdatedAt || "") || 0;
      };
      const timeA = time(a);
      const timeB = time(b);
      const difference = timeA && timeB ? timeB - timeA : (sourceOrder.get(a.id) || 0) - (sourceOrder.get(b.id) || 0);
      return (catalogNewestFirst ? difference : -difference) || a.name.localeCompare(b.name);
    });
  }, [products, search, stockFilter, todayMs, catalogNewestFirst]);
  const catalogPageCount = Math.max(1, Math.ceil(filteredProducts.length / catalogPageSize));
  const visibleProducts = filteredProducts.slice((Math.min(catalogPage, catalogPageCount) - 1) * catalogPageSize, Math.min(catalogPage, catalogPageCount) * catalogPageSize);
  useEffect(() => setCatalogPage(1), [search, stockFilter, catalogNewestFirst]);

  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Product Create / Edit Form */}
        <form
          onSubmit={handleProductSubmit}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
        >
          <div className="flex items-center justify-between border-b dark:border-[#24363D] pb-2">
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
              <Package size={16} />
              {editingId ? "Edit Product" : "Add Product (Retail & Carton Units)"}
            </p>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#C4472F] inline-flex items-center gap-1"
              >
                <X size={13} /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Product Name"
              className="inp"
              required
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="inp"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="SKU (auto if blank)"
              className="inp"
            />
            <input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="Single Barcode"
              className="inp"
            />
            <input
              value={form.baseUnit}
              onChange={(e) => setForm({ ...form, baseUnit: e.target.value })}
              placeholder="Base Unit (e.g. Tin, Piece)"
              className="inp"
            />
            <select
              value={form.taxCategory}
              onChange={(e) =>
                setForm({ ...form, taxCategory: e.target.value as TaxCategory })
              }
              className="inp"
            >
              <option value="standard_vat">Standard VAT</option>
              <option value="flat_3">3% Flat Rate</option>
              <option value="exempt">Tax-Exempt Food</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.costPrice}
              onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
              placeholder="Cost / Base Unit (GH₵)"
              className="inp"
            />
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.sellingPrice}
              onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
              placeholder="Selling Price / Unit (GH₵)"
              className="inp"
              required
            />
            <input
              value={form.packName}
              onChange={(e) => setForm({ ...form, packName: e.target.value })}
              placeholder="Pack Name (e.g. Carton)"
              className="inp"
            />
            <input
              type="number"
              min="1"
              step="1"
              value={form.unitsPerPack}
              onChange={(e) => setForm({ ...form, unitsPerPack: e.target.value })}
              placeholder="Units Per Pack (e.g. 24)"
              className="inp"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.packPrice}
              onChange={(e) => setForm({ ...form, packPrice: e.target.value })}
              placeholder="Carton/Pack Price (Optional)"
              className="inp"
            />
            <input
              value={form.packBarcode}
              onChange={(e) => setForm({ ...form, packBarcode: e.target.value })}
              placeholder="Carton Barcode (Optional)"
              className="inp"
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.stockQty}
              onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
              placeholder="Stock Qty (Base Units)"
              className="inp"
            />
            <input
              type="number"
              min="0"
              step="1"
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
              placeholder="Reorder Alert Level"
              className="inp"
            />
            <input
              type="date"
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              className="inp"
            />
            <input
              value={form.supplier}
              onChange={(e) => setForm({ ...form, supplier: e.target.value })}
              placeholder="Default Supplier"
              className="inp"
            />
          </div>

          <button
            type="submit"
            disabled={isMigrationLocked}
            className="btn-primary w-full"
          >
            {editingId ? "Save Product Changes" : "Add Product to Catalog"}
          </button>
        </form>

        {/* Supplier Restock + CSV Tools */}
        <div className="space-y-4">
          <form
            onSubmit={handleRestockSubmit}
            className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
          >
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
              Receive Supplier Stock (Restock)
            </p>
            <input
              value={restockCode}
              onChange={(event) => setRestockCode(event.target.value)}
              onKeyDown={handleRestockCodeScan}
              placeholder="Scan product or carton barcode / SKU"
              className="inp"
              aria-label="Scan product or carton code to select restock item"
            />
            <select
              value={restockProductId}
              onChange={(e) => {
                setRestockProductId(e.target.value);
                setRestockMode("base");
              }}
              className="inp"
              required
            >
              <option value="">Select Product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty} {p.baseUnit})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={restockMode}
                onChange={(e) =>
                  setRestockMode(e.target.value as "base" | "pack")
                }
                disabled={
                  !selectedRestockProduct?.packName ||
                  (selectedRestockProduct?.unitsPerPack || 1) <= 1
                }
                className="inp"
              >
                <option value="base">
                  Receive in {selectedRestockProduct?.baseUnit || "Base Units"}
                </option>
                {selectedRestockProduct?.packName &&
                  selectedRestockProduct.unitsPerPack > 1 && (
                    <option value="pack">
                      Receive in {selectedRestockProduct.packName} (×
                      {selectedRestockProduct.unitsPerPack})
                    </option>
                  )}
              </select>
              <input
                ref={restockQtyInput}
                type="number"
                min="0.01"
                step="0.01"
                value={restockQty}
                onChange={(e) => setRestockQty(e.target.value)}
                placeholder="Quantity Received"
                className="inp"
                required
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={restockTotalCost}
                onChange={(e) => setRestockTotalCost(e.target.value)}
                placeholder="Total Invoice Cost (GH₵)"
                className="inp"
              />
              <input
                value={restockSupplier}
                onChange={(e) => setRestockSupplier(e.target.value)}
                placeholder="Supplier Name"
                className="inp"
              />
              <input
                type="date"
                value={restockExpiry}
                onChange={(e) => setRestockExpiry(e.target.value)}
                className="inp col-span-2"
              />
            </div>

            <button
              type="submit"
              disabled={isMigrationLocked}
              className="btn-success w-full"
            >
              Record Supplier Stock Intake
            </button>

            <div className="pt-2 border-t dark:border-[#24363D] text-xs space-y-1 max-h-28 overflow-y-auto">
              <p className="font-semibold text-[#5B6B68] dark:text-[#9BB0AE]">
                Recent Deliveries ({intake.length})
              </p>
              {intake.slice(0, 4).map((r, i) => (
                <div key={String(r.id || i)} className="flex justify-between">
                  <span>
                    {String(r.date || "")} · {String(r.productName || "")} (+
                    {String(r.qtyLabel || r.qty || 0)})
                  </span>
                  <span className="font-mono">{fmtGHS(Number(r.totalCost) || 0)}</span>
                </div>
              ))}
            </div>
          </form>

          {/* Bulk CSV Import / Export */}
          <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2">
            <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100">
              Bulk Catalog CSV Import &amp; Export
            </p>
            <p className="text-[11px] text-[#5B6B68] dark:text-[#9BB0AE]">
              Columns: <code>name, sku, barcode, category, baseUnit, packName, unitsPerPack, costPrice, sellingPrice, packPrice, stockQty, reorderLevel, expiryDate</code>
            </p>
            <div className="flex flex-wrap gap-2">
              <label className="btn-primary cursor-pointer text-xs py-2 px-3">
                <Upload size={14} /> Import CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvUpload}
                  disabled={isMigrationLocked}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold"
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
            {csvErrors.length > 0 && (
              <div className="text-[11px] text-[#C4472F] bg-red-50 dark:bg-red-950/30 p-2 rounded-lg space-y-0.5 max-h-24 overflow-y-auto">
                {csvErrors.map((err, idx) => (
                  <p key={idx}>{err}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Catalog Table */}
      <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-[#0B3B45] dark:text-gray-100">
            Inventory Catalog ({filteredProducts.length})
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={stockFilter}
              onChange={(e) =>
                setStockFilter(e.target.value as "all" | "low" | "expiring")
              }
              className="inp w-auto"
            >
              <option value="all">All Items</option>
              <option value="low">Low / Out of Stock</option>
              <option value="expiring">Expired / Expiring Soon</option>
            </select>
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search catalog..."
                className="inp pl-8 w-56"
              />
            </div>
          </div>
        </div>

        <RecordListControls
          total={filteredProducts.length}
          page={Math.min(catalogPage, catalogPageCount)}
          pageSize={catalogPageSize}
          onPageChange={setCatalogPage}
          newestFirst={catalogNewestFirst}
          onNewestFirstChange={setCatalogNewestFirst}
        />

        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
              <th className="p-2">Product / Barcode</th>
              <th className="p-2">Category</th>
              <th className="p-2 text-right">Cost</th>
              <th className="p-2 text-right">Retail / Pack</th>
              <th className="p-2 text-right">Stock</th>
              <th className="p-2">Expiry</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-gray-400">
                  No matching inventory items.
                </td>
              </tr>
            ) : (
              visibleProducts.map((p) => (
                <tr key={p.id} className="border-t dark:border-[#24363D]">
                  <td className="p-2">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-[10px] font-mono text-gray-400">
                      {p.sku}
                      {p.barcode ? ` · ${p.barcode}` : ""}
                    </p>
                  </td>
                  <td className="p-2">{p.category}</td>
                  <td className="p-2 text-right font-mono">
                    {fmtGHS(p.costPrice)}
                  </td>
                  <td className="p-2 text-right font-mono">
                    <strong>{fmtGHS(p.sellingPrice)}</strong>
                    {p.packName && p.unitsPerPack > 1 && (
                      <span className="block text-[10px] text-gray-400">
                        {p.packName} ({p.unitsPerPack}):{" "}
                        {fmtGHS(p.packPrice || p.sellingPrice * p.unitsPerPack)}
                      </span>
                    )}
                  </td>
                  <td
                    className={`p-2 text-right font-mono font-bold ${
                      p.stockQty <= p.reorderLevel
                        ? "text-[#C4472F]"
                        : "text-[#2A6E4A]"
                    }`}
                  >
                    {fmt(p.stockQty, 2)} {p.baseUnit}
                  </td>
                  <td className="p-2 font-mono">{p.expiryDate || "—"}</td>
                  <td className="p-2 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(p)}
                      className="text-[#1C8C9E] font-semibold inline-flex items-center gap-0.5 hover:underline"
                    >
                      <Edit3 size={12} /> Edit
                    </button>
                    {isOwner &&
                      (confirmDeleteId === p.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProduct(p);
                              setConfirmDeleteId("");
                            }}
                            className="text-red-600 font-bold hover:underline"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId("")}
                            className="text-gray-500 hover:underline"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="text-[#C4472F] font-semibold inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      ))}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
