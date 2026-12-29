import { useMemo, useState, type FormEvent } from "react";
import { Download, Printer, Search } from "lucide-react";
import { fmtGHS, todayISO } from "../../../lib/helpers";
import { roundMoney, roundQty } from "../engine";
import type { ElectricalProduct } from "../types";

type IntakeRecord = Record<string, unknown>;

interface ElectricalStockPageProps {
  products: ElectricalProduct[];
  intake: IntakeRecord[];
  isMigrationLocked: boolean;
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

const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

function downloadCsv(filename: string, rows: unknown[][]) {
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ElectricalStockPage({
  products,
  intake,
  isMigrationLocked,
  onRestockProduct,
  showToast,
}: ElectricalStockPageProps) {
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [receiveMode, setReceiveMode] = useState<"base" | "pack">("base");
  const [quantity, setQuantity] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const selected = products.find((product) => product.id === productId);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => !q || [p.name, p.sku, p.brand, p.spec, p.category].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [products, query]);
  const stockedCount = products.filter((p) => p.stockQty > 0).length;
  const lowCount = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.reorderLevel).length;
  const outCount = products.filter((p) => p.stockQty <= 0).length;

  const submitIntake = (event: FormEvent) => {
    event.preventDefault();
    if (isMigrationLocked || !selected) return;
    const enteredQty = roundQty(Number(quantity));
    if (!Number.isFinite(enteredQty) || enteredQty <= 0) {
      showToast?.("Enter a positive quantity received.", "warn");
      return;
    }
    const multiplier = receiveMode === "pack" ? Math.max(1, Number(selected.unitsPerPack) || 1) : 1;
    const qty = roundQty(enteredQty * multiplier);
    const cost = totalCost === "" ? roundMoney(qty * selected.costPrice) : roundMoney(Number(totalCost));
    const cleanSupplier = supplier.trim() || selected.supplier || "Supplier";
    onRestockProduct({
      product: selected,
      baseQtyAdded: qty,
      displayQtyLabel: receiveMode === "pack" && selected.packName
        ? `${enteredQty} ${selected.packName} (${qty} ${selected.baseUnit})`
        : `${qty} ${selected.baseUnit}`,
      unitCostPerBase: qty > 0 ? roundMoney(cost / qty) : 0,
      totalCost: cost,
      supplier: cleanSupplier,
    });
    setQuantity("");
    setTotalCost("");
    setSupplier("");
  };

  return (
    <div className="space-y-4 electrical-stock-page">
      <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } body * { visibility: hidden !important; } .electrical-stock-print, .electrical-stock-print * { visibility: visible !important; } .electrical-stock-print { position: absolute; inset: 0; width: 100%; color: #111 !important; background: white !important; } .electrical-stock-actions { display: none !important; } }`}</style>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Products', products.length], ['In stock', stockedCount], ['Low stock', lowCount], ['Out of stock', outCount]].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
            <p className="text-xs text-gray-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
        <form onSubmit={submitIntake} className="space-y-3 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
          <h2 className="font-bold">Receive stock</h2>
          <select className="inp" required value={productId} onChange={(e) => { setProductId(e.target.value); setReceiveMode("base"); }}>
            <option value="">Select item</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.stockQty} {p.baseUnit} left</option>)}
          </select>
          {selected && <p className="text-xs text-gray-500">Current balance: {selected.stockQty} {selected.baseUnit}.</p>}
          <div className="grid gap-2 sm:grid-cols-3">
            <select className="inp" value={receiveMode} onChange={(e) => setReceiveMode(e.target.value as "base" | "pack")} disabled={!selected?.packName || Number(selected?.unitsPerPack || 1) <= 1}>
              <option value="base">Receive in {selected?.baseUnit || "base units"}</option>
              {selected?.packName && Number(selected.unitsPerPack) > 1 && <option value="pack">Receive in {selected.packName} (×{selected.unitsPerPack})</option>}
            </select>
            <input className="inp" type="number" min="0.001" step="0.001" required placeholder={`Quantity (${receiveMode === "pack" ? selected?.packName || "pack" : selected?.baseUnit || "unit"})`} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <input className="inp" type="number" min="0" step="0.01" placeholder="Invoice cost (GH₵)" value={totalCost} onChange={(e) => setTotalCost(e.target.value)} />
            <input className="inp" placeholder="Supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <button className="btn-success" disabled={isMigrationLocked || !selected}>Record intake</button>
        </form>
        <section className="rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
          <h2 className="font-bold">Stock records</h2>
          <p className="mt-2 text-sm text-gray-500">{intake.length} stock intake records for this branch.</p>
          <p className="mt-1 text-xs text-gray-500">Latest received by: {intake.length ? String(intake[0]?.receivedBy || "—") : "No intake recorded yet"}</p>
          <div className="electrical-stock-actions mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={() => downloadCsv(`electrical-stock-${todayISO()}.csv`, [["SKU", "Item", "Category", "Available quantity", "Unit", "Reorder level", "Cost price", "Selling price", "Supplier"], ...filtered.map((p) => [p.sku, p.name, p.category, p.stockQty, p.baseUnit, p.reorderLevel, p.costPrice, p.sellingPrice, p.supplier || ""])])}><Download size={15} /> Export stock for Excel</button>
            <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={() => downloadCsv(`electrical-stock-intake-${todayISO()}.csv`, [["Date", "Item", "Quantity", "Supplier", "Total cost", "Received by"], ...intake.map((r) => [r.date, r.productName, r.qtyLabel || r.qty, r.supplier, r.totalCost, r.receivedBy])])}><Download size={15} /> Export intake for Excel</button>
            <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={() => window.print()}><Printer size={15} /> Print A4 report</button>
          </div>
        </section>
      </section>

      <section className="electrical-stock-print space-y-4 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold">Electrical stock and intake report</h2><p className="text-xs text-gray-500">Generated {todayISO()}</p></div>
          <label className="electrical-stock-actions relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input className="inp pl-8" type="search" placeholder="Find stock item" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="border-b text-left"><th className="p-2">SKU</th><th className="p-2">Item / specification</th><th className="p-2">Category</th><th className="p-2">Available</th><th className="p-2">Reorder at</th><th className="p-2">Cost</th><th className="p-2">Selling price</th></tr></thead><tbody>{filtered.map((p) => <tr key={p.id} className="border-b"><td className="p-2">{p.sku}</td><td className="p-2">{p.name}{p.spec ? ` · ${p.spec}` : ""}</td><td className="p-2">{p.category}</td><td className="p-2 font-semibold">{p.stockQty} {p.baseUnit}</td><td className="p-2">{p.reorderLevel} {p.baseUnit}</td><td className="p-2">{fmtGHS(p.costPrice)}</td><td className="p-2">{fmtGHS(p.sellingPrice)}</td></tr>)}</tbody></table></div>
        <div className="overflow-x-auto"><h3 className="mb-2 font-bold">Stock intake history</h3><table className="w-full text-xs"><thead><tr className="border-b text-left"><th className="p-2">Date</th><th className="p-2">Item</th><th className="p-2">Quantity</th><th className="p-2">Supplier</th><th className="p-2">Invoice cost</th><th className="p-2">Received by</th></tr></thead><tbody>{intake.map((r, index) => <tr key={String(r.id || index)} className="border-b"><td className="p-2">{String(r.date || "")}</td><td className="p-2">{String(r.productName || "")}</td><td className="p-2">{String(r.qtyLabel || r.qty || "")}</td><td className="p-2">{String(r.supplier || "")}</td><td className="p-2">{fmtGHS(Number(r.totalCost) || 0)}</td><td className="p-2">{String(r.receivedBy || "")}</td></tr>)}{intake.length === 0 && <tr><td className="p-3 text-gray-500" colSpan={6}>No intake recorded for this branch.</td></tr>}</tbody></table></div>
      </section>
    </div>
  );
}
