import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Edit3,
  Layers,
  PackagePlus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../../lib/helpers";
import {
  getDrugSellableStock,
  getDrugTotalStock,
  findPharmacyDrugByCode,
  roundMoney,
  roundQty,
} from "../engine";
import type { DrugScheduleClass, PharmacyDrug } from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface PharmacyInventoryViewProps {
  drugs: PharmacyDrug[];
  categories: string[];
  userName: string;
  isOwner: boolean;
  isMigrationLocked: boolean;
  onSaveDrugs: (
    nextDrugs: PharmacyDrug[],
    auditTitle: string,
    auditDetail: string,
    intakeEntry?: Record<string, unknown>,
  ) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

const EMPTY_DRUG_FORM = {
  genericName: "",
  brandName: "",
  strength: "",
  dosageForm: "Tablet",
  category: "",
  scheduleClass: "OTC" as DrugScheduleClass,
  sku: "",
  barcode: "",
  packBarcode: "",
  baseUnit: "Tablet",
  packName: "Strip (10)",
  unitsPerPack: "10",
  sellingPrice: "",
  packPrice: "",
  reorderLevel: "20",
  nhisCovered: false,
  nhisTopUpPrice: "",
};

export const PharmacyInventoryView = memo(function PharmacyInventoryView({
  drugs,
  categories,
  userName,
  isOwner,
  isMigrationLocked,
  onSaveDrugs,
  showToast,
}: PharmacyInventoryViewProps) {
  const [form, setForm] = useState({
    ...EMPTY_DRUG_FORM,
    category: categories[0] || "Antibiotics & Anti-infectives",
  });
  const [editingId, setEditingId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [search, setSearch] = useState("");
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogNewestFirst, setCatalogNewestFirst] = useState(true);
  const catalogPageSize = 12;

  // Batch intake form state
  const [batchDrugId, setBatchDrugId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [batchMode, setBatchMode] = useState<"base" | "pack">("base");
  const [batchQty, setBatchQty] = useState("");
  const [batchTotalCost, setBatchTotalCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [batchCode, setBatchCode] = useState("");
  const batchNumberRef = useRef<HTMLInputElement>(null);

  const today = todayISO();

  const selectedBatchDrug = useMemo(
    () => drugs.find((d) => d.id === batchDrugId) || null,
    [drugs, batchDrugId],
  );

  useEffect(() => {
    if (batchDrugId) batchNumberRef.current?.focus();
  }, [batchDrugId]);

  const handleBatchCodeScan = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = batchCode.trim().toLowerCase();
    if (!code) return;
    const match = findPharmacyDrugByCode(drugs, code);
    if (!match) {
      setEditingId("");
      setForm({
        ...EMPTY_DRUG_FORM,
        category: categories[0] || "Antibiotics & Anti-infectives",
        barcode: batchCode.trim(),
      });
      showToast(
        "New medicine form opened with the scanned code. Complete the medicine details, save, then enter the batch details.",
        "ok",
      );
      return;
    }
    setBatchDrugId(match.drug.id);
    setBatchMode(match.unitMode);
    setBatchCode("");
    batchNumberRef.current?.focus();
  };

  const resetForm = () => {
    setForm({
      ...EMPTY_DRUG_FORM,
      category: categories[0] || "Antibiotics & Anti-infectives",
    });
    setEditingId("");
  };

  const handleEdit = (drug: PharmacyDrug) => {
    setEditingId(drug.id);
    setForm({
      genericName: drug.genericName,
      brandName: drug.brandName || "",
      strength: drug.strength || "",
      dosageForm: drug.dosageForm || "Tablet",
      category: drug.category || categories[0] || "Antibiotics & Anti-infectives",
      scheduleClass: drug.scheduleClass,
      sku: drug.sku,
      barcode: drug.barcode || "",
      packBarcode: drug.packBarcode || "",
      baseUnit: drug.baseUnit,
      packName: drug.packName || "",
      unitsPerPack: String(drug.unitsPerPack || 1),
      sellingPrice: String(drug.sellingPrice ?? ""),
      packPrice: drug.packPrice ? String(drug.packPrice) : "",
      reorderLevel: String(drug.reorderLevel ?? 20),
      nhisCovered: Boolean(drug.nhisCovered),
      nhisTopUpPrice:
        typeof drug.nhisTopUpPrice === "number"
          ? String(drug.nhisTopUpPrice)
          : "",
    });
  };

  const handleSaveDrug = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked) return;

    const cleanGeneric = form.genericName.trim();
    const sellingPrice = roundMoney(Number(form.sellingPrice));
    if (!cleanGeneric || sellingPrice <= 0) {
      showToast(
        "Generic drug name and positive unit selling price are required.",
        "warn",
      );
      return;
    }

    const duplicate = drugs.some(
      (d) =>
        d.id !== editingId &&
        d.genericName.trim().toLowerCase() === cleanGeneric.toLowerCase() &&
        (d.strength || "").trim().toLowerCase() ===
          form.strength.trim().toLowerCase(),
    );
    if (duplicate) {
      showToast("A medicine with this generic name and strength already exists.", "warn");
      return;
    }

    const normalizedCodes = [form.sku, form.barcode, form.packBarcode]
      .map((code) => code.trim().toLowerCase())
      .filter(Boolean);
    if (new Set(normalizedCodes).size !== normalizedCodes.length) {
      showToast("SKU, unit barcode, and pack barcode must be different.", "warn");
      return;
    }
    const duplicateCode = drugs.find((drug) => {
      if (drug.id === editingId) return false;
      const savedCodes = [drug.sku, drug.barcode, drug.packBarcode]
        .map((code) => String(code || "").trim().toLowerCase())
        .filter(Boolean);
      return normalizedCodes.some((code) => savedCodes.includes(code));
    });
    if (duplicateCode) {
      showToast(`A SKU or barcode is already assigned to ${duplicateCode.genericName}.`, "warn");
      return;
    }

    const existingDrug = editingId
      ? drugs.find((d) => d.id === editingId)
      : undefined;

    const nextDrug: PharmacyDrug = {
      id: editingId || uid(),
      sku: form.sku.trim() || `RX-${Date.now().toString().slice(-5)}`,
      barcode: form.barcode.trim() || undefined,
      packBarcode: form.packBarcode.trim() || undefined,
      genericName: cleanGeneric,
      brandName: form.brandName.trim() || undefined,
      strength: form.strength.trim() || undefined,
      dosageForm: form.dosageForm.trim() || "Tablet",
      category: form.category || categories[0] || "Antibiotics & Anti-infectives",
      scheduleClass: form.scheduleClass,
      baseUnit: form.baseUnit.trim() || "Tablet",
      packName: form.packName.trim() || undefined,
      unitsPerPack: Math.max(1, Math.floor(Number(form.unitsPerPack) || 1)),
      sellingPrice,
      packPrice:
        Number(form.packPrice) > 0
          ? roundMoney(Number(form.packPrice))
          : undefined,
      reorderLevel: Math.max(0, roundQty(Number(form.reorderLevel))),
      nhisCovered: form.nhisCovered,
      nhisTopUpPrice:
        form.nhisCovered && form.nhisTopUpPrice !== ""
          ? Math.max(0, roundMoney(Number(form.nhisTopUpPrice)))
          : undefined,
      batches: existingDrug?.batches || [],
    };

    const nextDrugs = editingId
      ? drugs.map((d) => (d.id === editingId ? nextDrug : d))
      : [nextDrug, ...drugs];

    onSaveDrugs(
      nextDrugs,
      editingId ? "Updated Medicine Profile" : "Added Medicine to Formulary",
      `${nextDrug.genericName} ${nextDrug.strength || ""} (${nextDrug.scheduleClass})`,
    );
    if (!editingId && batchCode.trim()) {
      setBatchDrugId(nextDrug.id);
      setBatchMode("base");
      setBatchCode("");
    }
    showToast(editingId ? "Medicine updated." : "Medicine added to catalog.");
    resetForm();
  };

  const handleReceiveBatch = (e: FormEvent) => {
    e.preventDefault();
    if (isMigrationLocked || !selectedBatchDrug) return;

    const cleanBatchNo = batchNumber.trim();
    const rawQty = roundQty(Number(batchQty));
    if (!cleanBatchNo || !expiryDate || rawQty <= 0) {
      showToast(
        "Batch number, expiry date, and positive quantity are required.",
        "warn",
      );
      return;
    }

    const mult =
      batchMode === "pack"
        ? Math.max(1, Number(selectedBatchDrug.unitsPerPack) || 1)
        : 1;
    const qtyAvailable = roundQty(rawQty * mult);
    const totalCost = Math.max(0, roundMoney(Number(batchTotalCost) || 0));
    const costPerBaseUnit =
      qtyAvailable > 0 ? roundMoney(totalCost / qtyAvailable) : 0;

    const newBatch = {
      id: uid(),
      batchNumber: cleanBatchNo,
      expiryDate,
      qtyAvailable,
      costPerBaseUnit,
      supplier: supplier.trim() || undefined,
      receivedDate: today,
    };

    const nextDrugs = drugs.map((d) =>
      d.id === selectedBatchDrug.id
        ? { ...d, batches: [newBatch, ...(d.batches || [])] }
        : d,
    );

    const qtyLabel =
      batchMode === "pack" && selectedBatchDrug.packName
        ? `${rawQty} ${selectedBatchDrug.packName} (${qtyAvailable} ${selectedBatchDrug.baseUnit})`
        : `${qtyAvailable} ${selectedBatchDrug.baseUnit}`;

    onSaveDrugs(
      nextDrugs,
      "Received Medicine Batch",
      `${selectedBatchDrug.genericName} · Batch ${cleanBatchNo} · Exp ${expiryDate} (+${qtyLabel})`,
      {
        date: today,
        ts: new Date().toISOString(),
        drugId: selectedBatchDrug.id,
        productName: `${selectedBatchDrug.genericName} ${selectedBatchDrug.strength || ""}`.trim(),
        batchNumber: cleanBatchNo,
        expiryDate,
        qty: qtyAvailable,
        qtyLabel,
        totalCost,
        supplier: supplier.trim() || "Supplier",
        receivedBy: userName,
      },
    );

    showToast(`Batch ${cleanBatchNo} added for ${selectedBatchDrug.genericName}.`);
    setBatchNumber("");
    setExpiryDate("");
    setBatchQty("");
    setBatchTotalCost("");
    setSupplier("");
  };

  const handleDeleteDrug = (drug: PharmacyDrug) => {
    if (isMigrationLocked || !isOwner) return;
    const nextDrugs = drugs.filter((d) => d.id !== drug.id);
    onSaveDrugs(
      nextDrugs,
      "Deleted Medicine From Catalog",
      `${drug.genericName} (${drug.sku})`,
    );
    setConfirmDeleteId("");
    showToast("Medicine removed from catalog.");
  };

  const filteredDrugs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = drugs.filter(
      (d) =>
        !q ||
        d.genericName.toLowerCase().includes(q) ||
        (d.brandName || "").toLowerCase().includes(q) ||
        d.sku.toLowerCase().includes(q) ||
        (d.barcode || "").toLowerCase().includes(q) ||
        (d.packBarcode || "").toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q),
    );
    return [...matches].sort((a, b) => {
      const timestamp = (drug: PharmacyDrug) => {
        const recordedAt = (drug as PharmacyDrug & { catalogRecordMetadata?: { recordUpdatedAt?: string } }).catalogRecordMetadata?.recordUpdatedAt;
        const latestBatch = (drug.batches || []).reduce((latest, batch) => batch.receivedDate > latest ? batch.receivedDate : latest, "");
        return new Date(recordedAt || latestBatch || 0).getTime() || 0;
      };
      const diff = timestamp(b) - timestamp(a);
      return (catalogNewestFirst ? diff : -diff) || a.genericName.localeCompare(b.genericName);
    });
  }, [drugs, search, catalogNewestFirst]);
  const catalogPageCount = Math.max(1, Math.ceil(filteredDrugs.length / catalogPageSize));
  const visibleDrugs = filteredDrugs.slice((Math.min(catalogPage, catalogPageCount) - 1) * catalogPageSize, Math.min(catalogPage, catalogPageCount) * catalogPageSize);
  useEffect(() => setCatalogPage(1), [search, catalogNewestFirst]);

  const inputCls =
    "w-full rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs text-[#102A20] dark:text-emerald-50 focus:outline-none focus:ring-2 focus:ring-[#1B6B4A]";

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Drug Formulary Form */}
        <form
          onSubmit={handleSaveDrug}
          className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2">
            <h2 className="font-bold text-sm text-[#102A20] dark:text-white flex items-center gap-1.5">
              <PackagePlus size={16} className="text-[#1B6B4A] dark:text-emerald-400" />
              {editingId ? "Edit Medicine" : "Add Medicine to Formulary"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-rose-600 dark:text-rose-400 inline-flex items-center gap-1"
              >
                <X size={13} /> Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={form.genericName}
              onChange={(e) => setForm({ ...form, genericName: e.target.value })}
              placeholder="Generic Name (e.g. Amoxicillin) *"
              className={inputCls}
              required
            />
            <input
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              placeholder="Brand Name (e.g. Amoxil)"
              className={inputCls}
            />
            <input
              value={form.strength}
              onChange={(e) => setForm({ ...form, strength: e.target.value })}
              placeholder="Strength (e.g. 500mg, 250mg/5ml)"
              className={inputCls}
            />
            <select
              value={form.dosageForm}
              onChange={(e) => setForm({ ...form, dosageForm: e.target.value })}
              className={inputCls}
            >
              <option value="Tablet">Tablet</option>
              <option value="Capsule">Capsule</option>
              <option value="Syrup">Syrup / Suspension</option>
              <option value="Injection">Injection / Vial</option>
              <option value="Cream">Cream / Ointment</option>
              <option value="Drops">Eye / Ear Drops</option>
              <option value="Device">Medical Device / Kit</option>
            </select>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className={inputCls}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={form.scheduleClass}
              onChange={(e) =>
                setForm({
                  ...form,
                  scheduleClass: e.target.value as DrugScheduleClass,
                })
              }
              className={inputCls}
            >
              <option value="OTC">OTC (Over-the-Counter)</option>
              <option value="POM">POM (Prescription Only)</option>
              <option value="Controlled">Controlled / Narcotic</option>
            </select>
            <input
              value={form.baseUnit}
              onChange={(e) => setForm({ ...form, baseUnit: e.target.value })}
              placeholder="Base Unit (Tablet, Bottle)"
              className={inputCls}
            />
            <input
              value={form.packName}
              onChange={(e) => setForm({ ...form, packName: e.target.value })}
              placeholder="Pack Label (Strip, Box)"
              className={inputCls}
            />
            <input
              type="number"
              min="1"
              step="1"
              value={form.unitsPerPack}
              onChange={(e) => setForm({ ...form, unitsPerPack: e.target.value })}
              placeholder="Units per Pack (e.g. 10)"
              className={inputCls}
            />
            <input
              type="number"
              min="0"
              step="1"
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
              placeholder="Reorder Alert Level (Base Units)"
              className={inputCls}
            />
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.sellingPrice}
              onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
              placeholder="Selling Price / Base Unit (GH₵) *"
              className={inputCls}
              required
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.packPrice}
              onChange={(e) => setForm({ ...form, packPrice: e.target.value })}
              placeholder="Pack Price (Optional GH₵)"
              className={inputCls}
            />
            <input
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="SKU Code"
              className={inputCls}
            />
            <input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="Unit barcode (Optional)"
              className={inputCls}
            />
            <input
              value={form.packBarcode}
              onChange={(e) => setForm({ ...form, packBarcode: e.target.value })}
              placeholder="Pack / carton barcode (Optional)"
              className={inputCls}
            />
          </div>

          <div className="rounded-xl bg-[#F4FAF7] dark:bg-[#142720] p-3 space-y-2 border border-[#DCECE4] dark:border-[#213E33]">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#102A20] dark:text-emerald-100">
              <input
                type="checkbox"
                checked={form.nhisCovered}
                onChange={(e) =>
                  setForm({ ...form, nhisCovered: e.target.checked })
                }
              />
              <ShieldCheck size={14} className="text-teal-600 dark:text-teal-300" />
              NHIS Eligible / Top-up Co-pay Item
            </label>
            {form.nhisCovered && (
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.nhisTopUpPrice}
                onChange={(e) =>
                  setForm({ ...form, nhisTopUpPrice: e.target.value })
                }
                placeholder="Patient NHIS Co-pay per Base Unit (GH₵)"
                className={inputCls}
              />
            )}
          </div>

          <button
            type="submit"
            disabled={isMigrationLocked}
            className="w-full rounded-xl bg-[#1B6B4A] hover:bg-[#15573C] disabled:opacity-45 text-white font-bold text-xs py-2.5 transition"
          >
            {editingId ? "Save Medicine Changes" : "Save Medicine to Formulary"}
          </button>
        </form>

        {/* Batch & Expiry Intake Form */}
        <form
          onSubmit={handleReceiveBatch}
          className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-3"
        >
          <div className="border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2">
            <h2 className="font-bold text-sm text-[#102A20] dark:text-white flex items-center gap-1.5">
              <Layers size={16} className="text-teal-600 dark:text-teal-400" />
              Receive Batch &amp; Expiry Stock
            </h2>
            <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
              Each batch tracks its own lot number, expiry date &amp; unit cost for FEFO dispensing
            </p>
          </div>

          <input
            value={batchCode}
            onChange={(event) => setBatchCode(event.target.value)}
            onKeyDown={handleBatchCodeScan}
            placeholder="Scan unit / pack barcode or SKU, then press Enter"
            className={inputCls}
            aria-label="Scan barcode or SKU to select medicine batch"
          />

          <select
            value={batchDrugId}
            onChange={(e) => {
              setBatchDrugId(e.target.value);
              setBatchMode("base");
            }}
            className={inputCls}
            required
          >
            <option value="">Select Medicine...</option>
            {drugs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.genericName} {d.strength || ""} ({d.dosageForm})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              ref={batchNumberRef}
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="Batch / Lot Number *"
              className={inputCls}
              required
            />
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className={inputCls}
              required
            />
            <select
              value={batchMode}
              onChange={(e) => setBatchMode(e.target.value as "base" | "pack")}
              disabled={
                !selectedBatchDrug?.packName ||
                Number(selectedBatchDrug?.unitsPerPack || 1) <= 1
              }
              className={inputCls}
            >
              <option value="base">
                In {selectedBatchDrug?.baseUnit || "Base Units"}
              </option>
              {selectedBatchDrug?.packName &&
                selectedBatchDrug.unitsPerPack > 1 && (
                  <option value="pack">
                    In {selectedBatchDrug.packName} (×
                    {selectedBatchDrug.unitsPerPack})
                  </option>
                )}
            </select>
            <input
              type="number"
              min="0.5"
              step="0.5"
              value={batchQty}
              onChange={(e) => setBatchQty(e.target.value)}
              placeholder="Quantity Received *"
              className={inputCls}
              required
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={batchTotalCost}
              onChange={(e) => setBatchTotalCost(e.target.value)}
              placeholder="Batch Invoice Cost (GH₵)"
              className={inputCls}
            />
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Wholesaler / Supplier"
              className={inputCls}
            />
          </div>

          <button
            type="submit"
            disabled={isMigrationLocked || !batchDrugId}
            className="w-full rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white font-bold text-xs py-2.5 transition"
          >
            Record Batch Intake
          </button>
        </form>
      </div>

      {/* Formulary & Active Batch Overview Table */}
      <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#102A20] dark:text-white">
            Medicine Catalog ({filteredDrugs.length})
          </h3>
          <div className="relative">
            <Search
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#567467]"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter generic, brand, SKU..."
              className={`${inputCls} pl-8 w-60`}
            />
          </div>
        </div>

        <RecordListControls
          total={filteredDrugs.length}
          page={Math.min(catalogPage, catalogPageCount)}
          pageSize={catalogPageSize}
          onPageChange={setCatalogPage}
          newestFirst={catalogNewestFirst}
          onNewestFirstChange={setCatalogNewestFirst}
        />

        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#EEF7F2] dark:bg-[#0B1713] text-left text-[#134E36] dark:text-emerald-200">
              <th className="p-2.5 rounded-l-lg">Medicine / Strength</th>
              <th className="p-2.5">Schedule</th>
              <th className="p-2.5 text-right">Unit Price</th>
              <th className="p-2.5 text-right">Valid Stock</th>
              <th className="p-2.5 text-right rounded-r-lg">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredDrugs.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="p-6 text-center text-[#567467] dark:text-emerald-300/70"
                >
                  No medicines match your filter.
                </td>
              </tr>
            ) : (
              visibleDrugs.map((drug) => {
                const validQty = getDrugSellableStock(drug, today);
                const totalQty = getDrugTotalStock(drug);
                const expiredOrQuarantined = Math.max(0, totalQty - validQty);

                return (
                  <tr
                    key={drug.id}
                    className="border-t border-[#E6F1EC] dark:border-[#1D362C]"
                  >
                    <td className="p-2.5">
                      <p className="font-bold text-[#102A20] dark:text-white">
                        {drug.genericName}{" "}
                        <span className="text-[#1B6B4A] dark:text-emerald-300">
                          {drug.strength || ""}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
                        {[drug.brandName, drug.dosageForm, drug.sku]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className="p-2.5">
                      <span className="font-semibold px-2 py-0.5 rounded-full bg-[#E8F4EE] dark:bg-[#19352A] text-[#134E36] dark:text-emerald-200">
                        {drug.scheduleClass}
                      </span>
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {fmtGHS(drug.sellingPrice)} / {drug.baseUnit}
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      <span
                        className={`font-bold ${
                          validQty <= drug.reorderLevel
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-[#1B6B4A] dark:text-emerald-300"
                        }`}
                      >
                        {fmt(validQty, 0)} {drug.baseUnit}
                      </span>
                      {expiredOrQuarantined > 0 && (
                        <span className="block text-[10px] text-amber-600 dark:text-amber-300">
                          {fmt(expiredOrQuarantined, 0)} expired/held
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(drug)}
                        className="text-teal-700 dark:text-teal-300 font-semibold inline-flex items-center gap-0.5 hover:underline"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      {isOwner &&
                        (confirmDeleteId === drug.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteDrug(drug)}
                              className="text-rose-600 font-bold hover:underline"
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
                            onClick={() => setConfirmDeleteId(drug.id)}
                            className="text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-0.5 hover:underline"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        ))}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
