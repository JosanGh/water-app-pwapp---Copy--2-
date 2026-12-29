import { memo, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { Edit3, Package, Search, Trash2, X } from "lucide-react";
import { fmt, fmtGHS, uid } from "../../../lib/helpers";
import { roundMoney, roundQty } from "../engine";
import type { ElectricalProduct } from "../types";

interface ElectricalInventoryTabProps {
  products: ElectricalProduct[];
  intake: Array<Record<string, unknown>>;
  categories: string[];
  userName: string;
  isMigrationLocked: boolean;
  isOwner: boolean;
  onSaveProduct: (product: ElectricalProduct, isEdit: boolean) => void;
  onDeleteProduct: (product: ElectricalProduct) => void;
  onRestockProduct: (params: {
    product: ElectricalProduct;
    baseQtyAdded: number;
    displayQtyLabel: string;
    unitCostPerBase: number;
    totalCost: number;
    supplier: string;
  }) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

const EMPTY_FORM = {
  name: "",
  sku: "",
  barcode: "",
  brand: "",
  spec: "",
  category: "",
  baseUnit: "Piece",
  packName: "",
  unitsPerPack: "1",
  costPrice: "",
  sellingPrice: "",
  packPrice: "",
  warrantyMonths: "0",
  requiresSerial: false,
  stockQty: "",
  reorderLevel: "5",
  supplier: "",
};

export const ElectricalInventoryTab = memo(function ElectricalInventoryTab({
  products,
  intake,
  categories,
  isMigrationLocked,
  isOwner,
  onSaveProduct,
  onDeleteProduct,
  onRestockProduct,
  showToast,
}: ElectricalInventoryTabProps) {
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    category: categories[0] || "Cables & Wiring",
  });
  const [editingId, setEditingId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [search, setSearch] = useState("");

  const [restockProductId, setRestockProductId] = useState("");
  const [restockMode, setRestockMode] = useState<"base" | "pack">("base");
  const [restockQty, setRestockQty] = useState("");
  const [restockTotalCost, setRestockTotalCost] = useState("");
  const [restockSupplier, setRestockSupplier] = useState("");
  const [restockCode, setRestockCode] = useState("");

  const selectedRestock = useMemo(
    () => products.find((p) => p.id === restockProductId) || null,
    [products, restockProductId],
  );

  const handleRestockCodeScan = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = restockCode.trim().toLowerCase();
    if (!code) return;
    const product = products.find(
      (item) =>
        item.barcode?.trim().toLowerCase() === code ||
        item.sku.trim().toLowerCase() === code,
    );
    if (!product) {
      setEditingId("");
      setForm({
        ...EMPTY_FORM,
        category: categories[0] || "Cables & Wiring",
        barcode: restockCode.trim(),
      });
      showToast?.(
        "New item form opened with the scanned code. Complete the item details, save, then enter the received stock.",
        "ok",
      );
      return;
    }
    setRestockProductId(product.id);
    setRestockMode("base");
    setRestockCode("");
  };

  const resetForm = () => {
    setForm({
      ...EMPTY_FORM,
      category: categories[0] || "Cables & Wiring",
    });
    setEditingId("");
  };

  const handleEdit = (p: ElectricalProduct) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || "",
      brand: p.brand || "",
      spec: p.spec || "",
      category: p.category,
      baseUnit: p.baseUnit,
      packName: p.packName || "",
      unitsPerPack: String(p.unitsPerPack || 1),
      costPrice: String(p.costPrice ?? ""),
      sellingPrice: String(p.sellingPrice ?? ""),
      packPrice: p.packPrice ? String(p.packPrice) : "",
      warrantyMonths: String(p.warrantyMonths || 0),
      requiresSerial: Boolean(p.requiresSerial),
      stockQty: String(p.stockQty ?? 0),
      reorderLevel: String(p.reorderLevel ?? 5),
      supplier: p.supplier || "",
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;
    const cleanName = form.name.trim();
    const sellingPrice = roundMoney(Number(form.sellingPrice));
    if (!cleanName || sellingPrice <= 0) {
      showToast?.("Item name and positive selling price are required.", "warn");
      return;
    }

    const duplicate = products.some(
      (p) =>
        p.id !== editingId &&
        p.name.trim().toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      showToast?.("An item with this name already exists.", "warn");
      return;
    }

    const product: ElectricalProduct = {
      id: editingId || uid(),
      name: cleanName,
      sku: form.sku.trim() || `EL-${Date.now().toString().slice(-5)}`,
      barcode: form.barcode.trim() || undefined,
      brand: form.brand.trim() || undefined,
      spec: form.spec.trim() || undefined,
      category: form.category || categories[0] || "Cables & Wiring",
      baseUnit: form.baseUnit.trim() || "Piece",
      packName: form.packName.trim() || undefined,
      unitsPerPack: Math.max(1, Number(form.unitsPerPack) || 1),
      costPrice: Math.max(0, roundMoney(Number(form.costPrice))),
      sellingPrice,
      packPrice:
        Number(form.packPrice) > 0
          ? roundMoney(Number(form.packPrice))
          : undefined,
      warrantyMonths: Math.max(0, Math.floor(Number(form.warrantyMonths) || 0)),
      requiresSerial: form.requiresSerial,
      stockQty: Math.max(0, roundQty(Number(form.stockQty))),
      reorderLevel: Math.max(0, roundQty(Number(form.reorderLevel))),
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

  const handleRestock = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRestock) return;
    const qty = roundQty(Number(restockQty));
    if (qty <= 0) {
      showToast?.("Quantity must be positive.", "warn");
      return;
    }
    const mult =
      restockMode === "pack" ? Math.max(1, selectedRestock.unitsPerPack || 1) : 1;
    const baseQtyAdded = roundQty(qty * mult);
    const totalCost =
      restockTotalCost !== ""
        ? Math.max(0, roundMoney(Number(restockTotalCost)))
        : roundMoney(baseQtyAdded * (selectedRestock.costPrice || 0));
    const unitCostPerBase =
      baseQtyAdded > 0 ? roundMoney(totalCost / baseQtyAdded) : 0;

    const displayQtyLabel =
      restockMode === "pack" && selectedRestock.packName
        ? `${qty} ${selectedRestock.packName} (${baseQtyAdded} ${selectedRestock.baseUnit})`
        : `${baseQtyAdded} ${selectedRestock.baseUnit}`;

    onRestockProduct({
      product: selectedRestock,
      baseQtyAdded,
      displayQtyLabel,
      unitCostPerBase,
      totalCost,
      supplier: restockSupplier.trim() || selectedRestock.supplier || "Supplier",
    });

    setRestockQty("");
    setRestockTotalCost("");
    setRestockSupplier("");
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        (p.spec || "").toLowerCase().includes(q),
    );
  }, [products, search]);

  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
        >
          <div className="flex items-center justify-between border-b dark:border-[#24363D] pb-2">
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
              <Package size={16} />
              {editingId ? "Edit Electrical Item" : "Add Electrical Stock"}
            </p>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#C4472F] inline-flex items-center gap-1"
              >
                <X size={13} /> Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Item Name (e.g. 2.5mm Cable)"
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
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              placeholder="Brand (Schneider, Havells...)"
              className="inp"
            />
            <input
              value={form.spec}
              onChange={(e) => setForm({ ...form, spec: e.target.value })}
              placeholder="Spec / Rating (63A, 2.5mm²)"
              className="inp"
            />
            <input
              value={form.baseUnit}
              onChange={(e) => setForm({ ...form, baseUnit: e.target.value })}
              placeholder="Base Unit (Piece, Yard, Meter)"
              className="inp"
            />
            <input
              value={form.packName}
              onChange={(e) => setForm({ ...form, packName: e.target.value })}
              placeholder="Pack Name (Coil, Box)"
              className="inp"
            />
            <input
              type="number"
              min="1"
              step="1"
              value={form.unitsPerPack}
              onChange={(e) => setForm({ ...form, unitsPerPack: e.target.value })}
              placeholder="Units / Coil or Box (e.g. 100)"
              className="inp"
            />
            <input
              type="number"
              min="0"
              step="1"
              value={form.warrantyMonths}
              onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })}
              placeholder="Warranty Months (0 if none)"
              className="inp"
            />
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
              type="number"
              min="0"
              step="0.01"
              value={form.packPrice}
              onChange={(e) => setForm({ ...form, packPrice: e.target.value })}
              placeholder="Full Coil / Box Price (Optional)"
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
              placeholder="Reorder Level"
              className="inp"
            />
            <input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="Barcode / SKU"
              className="inp"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#0B3B45] dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.requiresSerial}
              onChange={(e) =>
                setForm({ ...form, requiresSerial: e.target.checked })
              }
            />
            Require serial number at checkout (inverters, stabilizers, pumps)
          </label>

          <button type="submit" disabled={isMigrationLocked} className="btn-primary w-full">
            {editingId ? "Save Changes" : "Add Electrical Item"}
          </button>
        </form>

        <form
          onSubmit={handleRestock}
          className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
        >
          <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
            Receive Coils &amp; Supplier Stock
          </p>
          <input
            value={restockCode}
            onChange={(event) => setRestockCode(event.target.value)}
            onKeyDown={handleRestockCodeScan}
            placeholder="Scan product barcode / SKU"
            className="inp"
            aria-label="Scan barcode or SKU to select restock item"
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
            <option value="">Select Electrical Item...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stockQty} {p.baseUnit})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={restockMode}
              onChange={(e) => setRestockMode(e.target.value as "base" | "pack")}
              disabled={
                !selectedRestock?.packName ||
                (selectedRestock?.unitsPerPack || 1) <= 1
              }
              className="inp"
            >
              <option value="base">
                Receive in {selectedRestock?.baseUnit || "Base Units"}
              </option>
              {selectedRestock?.packName && selectedRestock.unitsPerPack > 1 && (
                <option value="pack">
                  Receive in {selectedRestock.packName} (×
                  {selectedRestock.unitsPerPack})
                </option>
              )}
            </select>
            <input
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
          </div>

          <button type="submit" disabled={isMigrationLocked} className="btn-success w-full">
            Record Stock Intake
          </button>

          <div className="pt-2 border-t dark:border-[#24363D] text-xs space-y-1 max-h-40 overflow-y-auto">
            <p className="font-semibold text-[#5B6B68] dark:text-[#9BB0AE]">
              Recent Stock Receipts ({intake.length})
            </p>
            {intake.slice(0, 5).map((r, i) => (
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
      </div>

      <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-[#0B3B45] dark:text-gray-100">
            Electrical Inventory ({filtered.length})
          </p>
          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="inp pl-8 w-56"
            />
          </div>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
              <th className="p-2">Item / Brand &amp; Spec</th>
              <th className="p-2">Warranty</th>
              <th className="p-2 text-right">Cost</th>
              <th className="p-2 text-right">Price / Coil</th>
              <th className="p-2 text-right">Stock</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-gray-400">
                  No matching electrical items.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="border-t dark:border-[#24363D]">
                  <td className="p-2">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-[10px] text-gray-400">
                      {[p.brand, p.spec, p.sku].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="p-2">
                    {p.warrantyMonths > 0 ? `${p.warrantyMonths}m` : "—"}
                    {p.requiresSerial && (
                      <span className="block text-[10px] text-[#1C8C9E]">
                        Serial req.
                      </span>
                    )}
                  </td>
                  <td className="p-2 text-right font-mono">{fmtGHS(p.costPrice)}</td>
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
                  <td className="p-2 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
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
