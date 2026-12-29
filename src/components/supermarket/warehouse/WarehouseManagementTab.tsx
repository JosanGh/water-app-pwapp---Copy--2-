import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowRightLeft, Warehouse } from "lucide-react";
import { uid } from "../../../lib/helpers";
import type { SupermarketProduct } from "../types";
import { RecordListControls } from "../../common/RecordListControls";

export interface SupermarketWarehouse {
  id: string;
  name: string;
  location?: string;
  status: "active" | "inactive";
  createdAt: string;
}

export interface SupermarketWarehouseInventory {
  id: string;
  warehouseId: string;
  productId: string;
  stockQty: number;
}

export interface SupermarketWarehouseTransfer {
  id: string;
  kind: "supplier_receipt" | "store_transfer";
  warehouseId: string;
  productId: string;
  quantity: number;
  fromName: string;
  toName: string;
  branchId?: string;
  reference?: string;
  notes?: string;
  createdAt: string;
  createdByName: string;
}

export interface StoreTransferTarget {
  id: string;
  name: string;
}

interface WarehouseManagementTabProps {
  products: SupermarketProduct[];
  branches: StoreTransferTarget[];
  warehouses: SupermarketWarehouse[];
  inventory: SupermarketWarehouseInventory[];
  transfers: SupermarketWarehouseTransfer[];
  ownerName: string;
  isMigrationLocked: boolean;
  onCreateWarehouse: (warehouse: SupermarketWarehouse) => void;
  onReceiveStock: (entry: {
    warehouseId: string;
    productId: string;
    quantity: number;
    reference?: string;
    notes?: string;
  }) => void;
  onTransferStock: (entry: {
    warehouseId: string;
    productId: string;
    branchId: string;
    quantity: number;
    reference?: string;
    notes?: string;
  }) => void;
  showToast?: (message: string, tone?: "ok" | "warn") => void;
}

export function WarehouseManagementTab({
  products,
  branches,
  warehouses,
  inventory,
  transfers,
  ownerName,
  isMigrationLocked,
  onCreateWarehouse,
  onReceiveStock,
  onTransferStock,
  showToast,
}: WarehouseManagementTabProps) {
  const activeWarehouses = useMemo(
    () => warehouses.filter((warehouse) => warehouse.status === "active"),
    [warehouses],
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const warehouseId = activeWarehouses.some((item) => item.id === selectedWarehouseId)
    ? selectedWarehouseId
    : activeWarehouses[0]?.id || "";
  const [warehouseName, setWarehouseName] = useState("");
  const [warehouseLocation, setWarehouseLocation] = useState("");
  const [receiveProductId, setReceiveProductId] = useState("");
  const [receiveQuantity, setReceiveQuantity] = useState("");
  const [receiveReference, setReceiveReference] = useState("");
  const [receiveNotes, setReceiveNotes] = useState("");
  const [transferProductId, setTransferProductId] = useState("");
  const [transferBranchId, setTransferBranchId] = useState(branches[0]?.id || "main");
  const [transferQuantity, setTransferQuantity] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [stockPage, setStockPage] = useState(1);
  const [transferPage, setTransferPage] = useState(1);
  const [transfersNewestFirst, setTransfersNewestFirst] = useState(true);
  const warehousePageSize = 12;

  const selectedWarehouse = activeWarehouses.find((item) => item.id === warehouseId);
  const warehouseInventory = inventory
    .filter((item) => item.warehouseId === warehouseId && Number(item.stockQty) > 0)
    .map((item) => ({
      ...item,
      product: products.find((product) => product.id === item.productId),
    }))
    .filter((item) => item.product)
    .sort((a, b) => a.product!.name.localeCompare(b.product!.name));
  const orderedTransfers = transfers
    .filter((item) => item.warehouseId === warehouseId)
    .slice()
    .sort((a, b) => {
      const difference = Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "");
      return (transfersNewestFirst ? difference : -difference) || a.id.localeCompare(b.id);
    });
  const stockPageCount = Math.max(1, Math.ceil(warehouseInventory.length / warehousePageSize));
  const visibleWarehouseInventory = warehouseInventory.slice((Math.min(stockPage, stockPageCount) - 1) * warehousePageSize, Math.min(stockPage, stockPageCount) * warehousePageSize);
  const transferPageCount = Math.max(1, Math.ceil(orderedTransfers.length / warehousePageSize));
  const visibleTransfers = orderedTransfers.slice((Math.min(transferPage, transferPageCount) - 1) * warehousePageSize, Math.min(transferPage, transferPageCount) * warehousePageSize);
  useEffect(() => {
    setStockPage(1);
    setTransferPage(1);
  }, [warehouseId]);

  const submitWarehouse = (event: FormEvent) => {
    event.preventDefault();
    const name = warehouseName.trim();
    if (!name) return;
    onCreateWarehouse({
      id: uid(),
      name,
      ...(warehouseLocation.trim() ? { location: warehouseLocation.trim() } : {}),
      status: "active",
      createdAt: new Date().toISOString(),
    });
    setWarehouseName("");
    setWarehouseLocation("");
  };

  const submitReceipt = (event: FormEvent) => {
    event.preventDefault();
    const quantity = Number(receiveQuantity);
    if (!warehouseId || !receiveProductId || !Number.isFinite(quantity) || quantity <= 0) {
      showToast?.("Choose a warehouse and product and enter a positive quantity.", "warn");
      return;
    }
    onReceiveStock({
      warehouseId,
      productId: receiveProductId,
      quantity,
      ...(receiveReference.trim() ? { reference: receiveReference.trim() } : {}),
      ...(receiveNotes.trim() ? { notes: receiveNotes.trim() } : {}),
    });
    setReceiveQuantity("");
    setReceiveReference("");
    setReceiveNotes("");
  };

  const submitTransfer = (event: FormEvent) => {
    event.preventDefault();
    const quantity = Number(transferQuantity);
    if (!warehouseId || !transferProductId || !transferBranchId || !Number.isFinite(quantity) || quantity <= 0) {
      showToast?.("Choose a warehouse, product, store branch, and positive quantity.", "warn");
      return;
    }
    const available = inventory.find(
      (item) => item.warehouseId === warehouseId && item.productId === transferProductId,
    )?.stockQty || 0;
    if (quantity > available) {
      showToast?.(`Only ${available} units are available in this warehouse.`, "warn");
      return;
    }
    onTransferStock({
      warehouseId,
      productId: transferProductId,
      branchId: transferBranchId,
      quantity,
      ...(transferReference.trim() ? { reference: transferReference.trim() } : {}),
      ...(transferNotes.trim() ? { notes: transferNotes.trim() } : {}),
    });
    setTransferQuantity("");
    setTransferReference("");
    setTransferNotes("");
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
        <div className="mb-3 flex items-center gap-2">
          <Warehouse size={18} className="text-[#1C8C9E]" />
          <div>
            <h2 className="font-bold text-[#0B3B45] dark:text-gray-100">Warehouses</h2>
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">Warehouse stock is separate from store stock available at POS.</p>
          </div>
        </div>
        <form onSubmit={submitWarehouse} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input value={warehouseName} onChange={(event) => setWarehouseName(event.target.value)} className="inp" placeholder="Warehouse name" required disabled={isMigrationLocked} />
          <input value={warehouseLocation} onChange={(event) => setWarehouseLocation(event.target.value)} className="inp" placeholder="Location (optional)" disabled={isMigrationLocked} />
          <button type="submit" className="btn-primary" disabled={isMigrationLocked}>Add Warehouse</button>
        </form>
        {warehouses.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {warehouses.map((warehouse) => (
              <button
                key={warehouse.id}
                type="button"
                onClick={() => setSelectedWarehouseId(warehouse.id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs ${warehouseId === warehouse.id ? "border-[#1C8C9E] bg-[#E8F6F7] text-[#0B3B45] dark:bg-[#12343A] dark:text-gray-100" : "border-[#DDE3DA] dark:border-[#24363D] dark:text-gray-200"}`}
              >
                <span className="block font-bold">{warehouse.name}</span>
                {warehouse.location && <span className="block opacity-70">{warehouse.location}</span>}
                {warehouse.status === "inactive" && <span className="block text-amber-600">Inactive</span>}
              </button>
            ))}
          </div>
        )}
      </section>

      {!selectedWarehouse ? (
        <div className="rounded-2xl border border-dashed border-[#AAB9B5] p-8 text-center text-sm text-[#5B6B68] dark:border-[#40565B] dark:text-[#9BB0AE]">
          Add a warehouse to receive supplier stock and transfer stock to stores.
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <form onSubmit={submitReceipt} className="space-y-3 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
              <h3 className="flex items-center gap-2 font-bold text-[#0B3B45] dark:text-gray-100"><ArrowDownToLine size={16} /> Receive supplier stock into {selectedWarehouse.name}</h3>
              <select value={receiveProductId} onChange={(event) => setReceiveProductId(event.target.value)} className="inp" required disabled={isMigrationLocked}>
                <option value="">Select product</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
              </select>
              <div className="grid gap-2 sm:grid-cols-2">
                <input type="number" min="0.001" step="0.001" value={receiveQuantity} onChange={(event) => setReceiveQuantity(event.target.value)} className="inp" placeholder="Quantity in base units" required disabled={isMigrationLocked} />
                <input value={receiveReference} onChange={(event) => setReceiveReference(event.target.value)} className="inp" placeholder="Supplier / invoice reference" disabled={isMigrationLocked} />
              </div>
              <input value={receiveNotes} onChange={(event) => setReceiveNotes(event.target.value)} className="inp" placeholder="Notes (optional)" disabled={isMigrationLocked} />
              <button type="submit" className="btn-primary" disabled={isMigrationLocked}>Receive into Warehouse</button>
            </form>

            <form onSubmit={submitTransfer} className="space-y-3 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
              <h3 className="flex items-center gap-2 font-bold text-[#0B3B45] dark:text-gray-100"><ArrowRightLeft size={16} /> Transfer warehouse stock to a store</h3>
              <select value={transferProductId} onChange={(event) => setTransferProductId(event.target.value)} className="inp" required disabled={isMigrationLocked}>
                <option value="">Select product</option>
                {warehouseInventory.map(({ product, stockQty }) => <option key={product!.id} value={product!.id}>{product!.name} · {stockQty} available</option>)}
              </select>
              <div className="grid gap-2 sm:grid-cols-2">
                <select value={transferBranchId} onChange={(event) => setTransferBranchId(event.target.value)} className="inp" disabled={isMigrationLocked}>
                  {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
                <input type="number" min="0.001" step="0.001" value={transferQuantity} onChange={(event) => setTransferQuantity(event.target.value)} className="inp" placeholder="Quantity to transfer" required disabled={isMigrationLocked} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input value={transferReference} onChange={(event) => setTransferReference(event.target.value)} className="inp" placeholder="Transfer reference (optional)" disabled={isMigrationLocked} />
                <input value={transferNotes} onChange={(event) => setTransferNotes(event.target.value)} className="inp" placeholder="Notes (optional)" disabled={isMigrationLocked} />
              </div>
              <button type="submit" className="btn-primary" disabled={isMigrationLocked}>Transfer to Store Inventory</button>
            </form>
          </div>

          <section className="space-y-3 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
            <h3 className="font-bold text-[#0B3B45] dark:text-gray-100">{selectedWarehouse.name} stock</h3>
            <div className="overflow-x-auto">
              <RecordListControls total={warehouseInventory.length} page={Math.min(stockPage, stockPageCount)} pageSize={warehousePageSize} onPageChange={setStockPage} newestFirst={false} onNewestFirstChange={() => {}} sortEnabled={false} />
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b dark:border-[#24363D]"><th className="p-2">Product</th><th className="p-2">SKU</th><th className="p-2 text-right">Warehouse quantity</th><th className="p-2">Unit</th></tr></thead>
                <tbody>
                  {warehouseInventory.length === 0 ? <tr><td colSpan={4} className="p-4 text-center text-gray-400">No warehouse stock recorded.</td></tr> : visibleWarehouseInventory.map((item) => <tr key={item.id} className="border-b dark:border-[#24363D]"><td className="p-2 font-semibold">{item.product!.name}</td><td className="p-2">{item.product!.sku}</td><td className="p-2 text-right font-mono">{item.stockQty}</td><td className="p-2">{item.product!.baseUnit}</td></tr>)}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-[#DDE3DA] bg-white p-4 dark:border-[#24363D] dark:bg-[#132025]">
            <h3 className="font-bold text-[#0B3B45] dark:text-gray-100">Warehouse movement history</h3>
            <div className="overflow-x-auto">
              <RecordListControls total={orderedTransfers.length} page={Math.min(transferPage, transferPageCount)} pageSize={warehousePageSize} onPageChange={setTransferPage} newestFirst={transfersNewestFirst} onNewestFirstChange={setTransfersNewestFirst} />
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b dark:border-[#24363D]"><th className="p-2">Date</th><th className="p-2">Movement</th><th className="p-2">Product</th><th className="p-2 text-right">Quantity</th><th className="p-2">Reference / owner</th></tr></thead>
                <tbody>
                  {orderedTransfers.length === 0 ? <tr><td colSpan={5} className="p-4 text-center text-gray-400">No warehouse movements recorded.</td></tr> : visibleTransfers.map((transfer) => <tr key={transfer.id} className="border-b dark:border-[#24363D]"><td className="p-2">{new Date(transfer.createdAt).toLocaleString()}</td><td className="p-2">{transfer.fromName} → {transfer.toName}</td><td className="p-2">{products.find((product) => product.id === transfer.productId)?.name || transfer.productId}</td><td className="p-2 text-right font-mono">{transfer.quantity}</td><td className="p-2">{transfer.reference || transfer.createdByName || ownerName}</td></tr>)}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
