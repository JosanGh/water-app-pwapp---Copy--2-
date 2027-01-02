import { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  HeartPulse,
  ShieldAlert,
  MapPin,
} from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../lib/helpers";
import { DEFAULT_EXPENSE_CATEGORIES } from "../../lib/storage";
import type {
  PharmacyBankDeposit,
  PharmacyDebtPayment,
  PharmacyDrug,
  PharmacyExpense,
  PharmacySaleRecord,
  PharmacyTabId,
} from "./types";
import {
  deductPharmacyBatches,
  getPharmacyDrugsForBranch,
  getDrugSellableStock,
  getExpiryAlerts,
  savePharmacyDrugsForBranch,
} from "./engine";
import { PharmacyPosView } from "./pos/PharmacyPosView";
import { PharmacyInventoryView } from "./inventory/PharmacyInventoryView";
import { PharmacyClinicalView } from "./clinical/PharmacyClinicalView";
import { PharmacyCashbookView } from "./cashbook/PharmacyCashbookView";
import { PharmacySettingsView } from "./settings/PharmacySettingsView";
import { PharmacyReceiptModal } from "./receipts/PharmacyReceiptModal";
import { supabase } from "../../lib/supabaseClient";
import { BranchReportView, BranchTransferDesk, type BranchStockTransfer } from "../common/BranchOperations";

const DEFAULT_PHARMACY_CATEGORIES = [
  "Antibiotics & Anti-infectives",
  "Analgesics & Antipyretics",
  "Antimalarials",
  "Cardiovascular & BP",
  "Diabetes & Endocrine",
  "Respiratory & Allergy",
  "Gastrointestinal",
  "Vitamins & Supplements",
  "Topical & Dermatological",
  "First Aid & Medical Supplies",
];

const MainBranchExtensions = lazy(() => import("./branches/main/MainBranchExtensions"));
const SubBranchExtensions = lazy(() => import("./branches/sub-branch/SubBranchExtensions"));

class SectionBoundary extends Component<
  { sectionName: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Pharmacy section "${this.props.sectionName}" crashed:`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-5 text-sm text-rose-950 dark:text-rose-100 space-y-2"
        >
          <p className="font-bold">
            The {this.props.sectionName} view hit an unexpected display error.
          </p>
          <p>All other pharmacy screens and saved records remain safe.</p>
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="px-3.5 py-1.5 rounded-xl bg-[#1B6B4A] text-white text-xs font-semibold hover:bg-[#15563B]"
          >
            Reload view
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface PharmacyDashboardProps {
  data?: Record<string, any>;
  mutate?: (
    updater: (prev: Record<string, any>) => Record<string, any>,
    action: string,
    detail?: string,
  ) => void;
  session?: { name?: string; role?: string; id?: string };
  organization?: { id?: string; name?: string; role?: string } | null;
  branchId?: string;
  syncStatus?: string;
  activeSection?: PharmacyTabId;
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

const SECTION_TITLES: Record<PharmacyTabId, { title: string; subtitle: string }> = {
  pos: {
    title: "Dispensary & Counter POS",
    subtitle: "FEFO batch dispensing, NHIS co-pay, dosage labels & instant receipts",
  },
  inventory: {
    title: "Medicine Catalog & Batch Intake",
    subtitle: "Manage formulations, pack sizes, supplier batches & expiry dates",
  },
  clinical: {
    title: "Expiry Quarantine & Prescription Register",
    subtitle: "Monitor expiring stock and audit POM / Controlled dispensing logs",
  },
  cashbook: {
    title: "Sales History, Credit & Cashbook",
    subtitle: "Dispensed receipts, patient credit repayments, expenses & bank deposits",
  },
  reports: { title: "Branch Report", subtitle: "Branch stock position, dispensing performance and transfer history" },
  transfers: { title: "Main Transfer Desk", subtitle: "Owner-only stock transfers between Main and pharmacy sub-branches" },
  settings: {
    title: "Pharmacy & Licensing Settings",
    subtitle: "Facility details, Pharmacy Council license, tax & receipt notice",
  },
};

export function PharmacyDashboard({
  data = {},
  mutate,
  session = { name: "Dispenser", role: "cashier" },
  organization = null,
  branchId = "main",
  syncStatus = "idle",
  activeSection = "pos",
  onSaveBusinessDetails,
  showToast = () => {},
}: PharmacyDashboardProps) {
  const userRole = String(session?.role || "cashier").toLowerCase();
  const userName = session?.name || "Dispenser";
  const [activeBranchId, setActiveBranchId] = useState(branchId || "main");
  const [branchAccess, setBranchAccess] = useState<Array<{ branch_id: string; branch_name: string; branch_role: string }> | null>(null);
  const [branchAccessError, setBranchAccessError] = useState("");
  const canAccessBranch = branchAccess !== null && branchAccess.length > 0;
  const activeBranchRole = branchAccess?.find((branch) => branch.branch_id === activeBranchId)?.branch_role || userRole;
  const isCashierOnly = activeBranchRole === "cashier";
  const isOwner = activeBranchRole === "owner";

  useEffect(() => {
    let active = true;
    if (!organization?.id || !supabase) {
      setBranchAccess([{ branch_id: "main", branch_name: organization?.name || "Main location", branch_role: userRole }]);
      setActiveBranchId("main");
      return () => { active = false; };
    }
    setBranchAccess(null);
    setBranchAccessError("");
    void (async () => {
      try {
        const { data: result, error } = await supabase.rpc("get_my_pharmacy_branch_access", { p_organization_id: organization.id });
        if (!active) return;
        if (error) throw error;
        const rows = Array.isArray(result) ? result : [];
        setBranchAccess(rows);
        setActiveBranchId((current) => rows.some((row) => row.branch_id === current) ? current : rows[0]?.branch_id || "");
      } catch (error: unknown) {
        if (!active) return;
        setBranchAccess([]);
        setBranchAccessError(error instanceof Error ? error.message : "Could not verify pharmacy branch access.");
      }
    })();
    return () => { active = false; };
  }, [organization?.id, organization?.name, userRole]);

  useEffect(() => {
    const canUseMainTransferDesk = branchAccess?.some(
      (branch) => branch.branch_id === "main" && branch.branch_role === "owner",
    );
    if (activeSection === "transfers" && canUseMainTransferDesk && activeBranchId !== "main") {
      setActiveBranchId("main");
    }
  }, [activeSection, activeBranchId, branchAccess]);

  const currentSection: PharmacyTabId = isCashierOnly
    ? activeSection === "cashbook"
      ? "cashbook"
      : "pos"
    : activeSection || "pos";

  const [receiptSale, setReceiptSale] = useState<PharmacySaleRecord | null>(null);

  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const catalogDrugs: PharmacyDrug[] = useMemo(
    () =>
      Array.isArray(data?.settings?.pharmacyDrugs)
        ? data.settings.pharmacyDrugs
        : [],
    [data?.settings?.pharmacyDrugs],
  );
  const drugs = useMemo(
    () => getPharmacyDrugsForBranch(catalogDrugs, activeBranchId),
    [catalogDrugs, activeBranchId],
  );
  const categories: string[] = useMemo(
    () =>
      Array.isArray(data?.settings?.pharmacyCategories) &&
      data.settings.pharmacyCategories.length
        ? data.settings.pharmacyCategories
        : DEFAULT_PHARMACY_CATEGORIES,
    [data?.settings?.pharmacyCategories],
  );
  const sales: PharmacySaleRecord[] = useMemo(
    () => (Array.isArray(data?.sales) ? data.sales.filter((row: PharmacySaleRecord) => (row.branchId || "main") === activeBranchId) : []),
    [data?.sales, activeBranchId],
  );
  const debtPayments: PharmacyDebtPayment[] = useMemo(
    () => (Array.isArray(data?.debtPayments) ? data.debtPayments.filter((row: PharmacyDebtPayment) => (row.branchId || "main") === activeBranchId) : []),
    [data?.debtPayments, activeBranchId],
  );
  const expenses: PharmacyExpense[] = useMemo(
    () => (Array.isArray(data?.expenses) ? data.expenses.filter((row: PharmacyExpense) => (row.branchId || "main") === activeBranchId) : []),
    [data?.expenses, activeBranchId],
  );
  const bankDeposits: PharmacyBankDeposit[] = useMemo(
    () => (Array.isArray(data?.bankDeposits) ? data.bankDeposits.filter((row: PharmacyBankDeposit) => (row.branchId || "main") === activeBranchId) : []),
    [data?.bankDeposits, activeBranchId],
  );
  const expenseCategories: string[] = useMemo(
    () =>
      Array.isArray(data?.expenseCategories) && data.expenseCategories.length
        ? data.expenseCategories
        : DEFAULT_EXPENSE_CATEGORIES || [
            "Drug Wholesale Restock",
            "Cold-Chain & Power",
            "Pharmacy Council & FDA Fees",
            "Shop Rent",
            "Miscellaneous",
          ],
    [data?.expenseCategories],
  );

  const taxRatePercent = Number(data?.settings?.pharmacyTaxRatePercent ?? 0);
  const councilLicenseNo = String(data?.settings?.pharmacyLicenseNo ?? "");
  const receiptFooter = String(
    data?.settings?.pharmacyReceiptFooter ??
      "Medicines dispensed in good condition cannot be returned. Keep out of reach of children.",
  );

  const today = todayISO();

  const kpis = useMemo(() => {
    const activeToday = sales.filter((s) => !s.voided && s.date === today);
    const todayRevenue = activeToday.reduce(
      (sum, r) => sum + Number(r.totalAmount || 0),
      0,
    );
    const todayProfit = activeToday.reduce(
      (sum, r) => sum + Number(r.grossProfit || 0),
      0,
    );
    const lowStockCount = drugs.filter(
      (d) => getDrugSellableStock(d, today) <= Number(d.reorderLevel || 0),
    ).length;
    const expiry = getExpiryAlerts(drugs, today);

    return {
      todayRevenue,
      todayProfit,
      dispensedCount: activeToday.length,
      lowStockCount,
      urgentExpiryCount: expiry.expired.length + expiry.within30Days.length,
    };
  }, [sales, drugs, today]);

  const branches = (branchAccess || []).map((branch) => ({ id: branch.branch_id, name: branch.branch_name || branch.branch_id }));
  const branchTransfers: BranchStockTransfer[] = Array.isArray(data?.branchStockTransfers)
    ? data.branchStockTransfers.filter((transfer: BranchStockTransfer) =>
        transfer?.fromBranchId === activeBranchId || transfer?.toBranchId === activeBranchId || isOwner,
      )
    : [];
  const reportItems = drugs.map((drug) => {
    const stockQty = (drug.batches || []).reduce((sum, batch) => sum + (Number(batch.qtyAvailable) || 0), 0);
    const stockCost = (drug.batches || []).reduce((sum, batch) => sum + (Number(batch.qtyAvailable) || 0) * (Number(batch.costPerBaseUnit) || 0), 0);
    return {
      name: `${drug.genericName}${drug.strength ? ` ${drug.strength}` : ""}`,
      stockQty,
      costPrice: stockQty ? stockCost / stockQty : 0,
      reorderLevel: Number(drug.reorderLevel) || 0,
    };
  });
  const transferItems = catalogDrugs.flatMap((drug) => (drug.batches || []).map((batch) => ({
    id: `${drug.id}::${batch.id}`,
    productId: drug.id,
    name: `${drug.genericName}${drug.strength ? ` ${drug.strength}` : ""}`,
    unit: drug.baseUnit,
    stockByBranch: batch.stockByBranch || { main: Number(batch.qtyAvailable) || 0 },
    batchNumber: batch.batchNumber,
    expiryDate: batch.expiryDate,
  })));

  const postBranchStockTransfer = (input: {
    itemId: string; fromBranchId: string; toBranchId: string; quantity: number; reference?: string; notes?: string;
  }) => {
    if (!isOwner || activeBranchId !== "main" || !mutate || input.fromBranchId === input.toBranchId) return;
    const [drugId, batchId] = input.itemId.split("::");
    const drug = catalogDrugs.find((item) => item.id === drugId);
    const batch = drug?.batches.find((item) => item.id === batchId);
    const sourceStock = Number(batch?.stockByBranch?.[input.fromBranchId] ?? (input.fromBranchId === "main" ? batch?.qtyAvailable : 0)) || 0;
    const quantity = Math.round(Number(input.quantity) * 1000) / 1000;
    if (!drug || !batch || quantity <= 0 || quantity > sourceStock) {
      showToast("Source batch stock is insufficient. Refresh and try again.", "warn");
      return;
    }
    const branchName = (id: string) => branches.find((branch) => branch.id === id)?.name || id;
    const transfer: BranchStockTransfer = {
      id: globalThis.crypto?.randomUUID?.() || `bst-${Date.now()}`,
      productId: drug.id,
      productName: `${drug.genericName}${drug.strength ? ` ${drug.strength}` : ""}`,
      quantity,
      unit: drug.baseUnit,
      fromBranchId: input.fromBranchId,
      toBranchId: input.toBranchId,
      fromBranchName: branchName(input.fromBranchId),
      toBranchName: branchName(input.toBranchId),
      batchNumber: batch.batchNumber,
      reference: input.reference,
      notes: input.notes,
      createdAt: new Date().toISOString(),
      createdByName: userName,
    };
    mutate((prev) => {
      const sourceDrug = (prev.settings?.pharmacyDrugs || []).find((item: PharmacyDrug) => item.id === drugId);
      const sourceBatch = sourceDrug?.batches?.find((item: any) => item.id === batchId);
      if (!sourceBatch) return prev;
      const balances = { ...(sourceBatch.stockByBranch || { main: Number(sourceBatch.qtyAvailable) || 0 }) };
      if ((Number(balances[input.fromBranchId]) || 0) < quantity) return prev;
      balances[input.fromBranchId] = Math.round(((Number(balances[input.fromBranchId]) || 0) - quantity) * 1000) / 1000;
      balances[input.toBranchId] = Math.round(((Number(balances[input.toBranchId]) || 0) + quantity) * 1000) / 1000;
      const nextDrugs = (prev.settings?.pharmacyDrugs || []).map((item: PharmacyDrug) => item.id !== drugId ? item : {
        ...item,
        batches: item.batches.map((entry) => entry.id !== batchId ? entry : {
          ...entry,
          qtyAvailable: Number(balances.main) || 0,
          stockByBranch: balances,
        }),
      });
      return {
        ...prev,
        settings: { ...prev.settings, pharmacyDrugs: nextDrugs },
        branchStockTransfers: [transfer, ...(prev.branchStockTransfers || [])],
      };
    }, "Transferred Pharmacy Branch Stock", `${transfer.productName} · ${batch.batchNumber}: ${quantity} ${drug.baseUnit}, ${transfer.fromBranchName} to ${transfer.toBranchName}`);
    showToast(`Transferred ${quantity} ${drug.baseUnit} of ${transfer.productName}.`);
  };

  const handleCompleteSale = (sale: PharmacySaleRecord) => {
    if (!mutate) {
      showToast("Workspace sync is not connected in App.jsx.", "warn");
      return;
    }
    const branchSale = { ...sale, branchId: activeBranchId };
    const nextDrugs = savePharmacyDrugsForBranch(
      (data.settings?.pharmacyDrugs || []) as PharmacyDrug[],
      deductPharmacyBatches(drugs, sale.items),
      activeBranchId,
    );
    mutate(
      (prev) => ({
        ...prev,
        sales: [branchSale, ...(prev.sales || [])],
        settings: {
          ...prev.settings,
          pharmacyDrugs: nextDrugs,
        },
      }),
      "Dispensed Pharmacy Sale",
      `${sale.receiptNo} · ${fmtGHS(sale.totalAmount)}`,
    );
    setReceiptSale(branchSale);
  };

  const handleSaveDrugs = (
    nextDrugs: PharmacyDrug[],
    auditTitle: string,
    auditDetail: string,
    intakeEntry?: Record<string, unknown>,
  ) => {
    if (!mutate) return;
    mutate(
      (prev) => ({
        ...prev,
        intake: intakeEntry
          ? [{ id: uid(), branchId: activeBranchId, ...intakeEntry }, ...(prev.intake || [])]
          : prev.intake || [],
        settings: {
          ...prev.settings,
          pharmacyDrugs: savePharmacyDrugsForBranch(
            (prev.settings?.pharmacyDrugs || []) as PharmacyDrug[], nextDrugs, activeBranchId,
          ),
        },
      }),
      auditTitle,
      auditDetail,
    );
  };

  const meta = SECTION_TITLES[currentSection] || SECTION_TITLES.pos;

  return (
    <div className="space-y-5">
      {!mutate && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/50 dark:border-amber-700 p-4 text-xs text-amber-950 dark:text-amber-100 flex items-center gap-2"
        >
          <AlertTriangle size={16} />
          <span>Connect PharmacyDashboard props in App.jsx to enable live persistence.</span>
        </div>
      )}

      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#103D2A] via-[#1B6B4A] to-[#16697A] p-5 text-white shadow-lg shadow-[#134E36]/15 dark:from-[#0E2E22] dark:via-[#143D2D] dark:to-[#113A44] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100/75">
              <HeartPulse size={14} className="text-emerald-200" />
              Pharmacy operations
            </p>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                {data?.businessDetails?.name || organization?.name || "Pharmacy"}
              </h1>
              {councilLicenseNo && (
                <p className="mt-1 text-xs font-medium text-emerald-100/80">
                  Pharmacy Council registration · {councilLicenseNo}
                </p>
              )}
            </div>
            <div className="border-l-2 border-emerald-200/50 pl-3">
              <p className="text-sm font-bold text-white">{meta.title}</p>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-emerald-100/85">
                {meta.subtitle}
              </p>
            </div>
            {branchAccess?.length ? (
              <label className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold">
                <MapPin size={14} />
                <span className="sr-only">Active pharmacy branch</span>
                <select
                  value={activeBranchId}
                  onChange={(event) => setActiveBranchId(event.target.value)}
                  className="max-w-48 bg-transparent text-white outline-none [&>option]:text-slate-900"
                  aria-label="Active pharmacy branch"
                >
                  {branchAccess.map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.branch_name || branch.branch_id}</option>)}
                </select>
              </label>
            ) : null}
          </div>

          <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-4 lg:w-auto">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                Today&apos;s Revenue
              </p>
              <p className="font-mono font-extrabold text-sm sm:text-base text-white">
                {fmtGHS(kpis.todayRevenue)}
              </p>
            </div>

            {!isCashierOnly && (
              <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                  Gross Margin
                </p>
                <p className="font-mono font-extrabold text-sm sm:text-base text-emerald-200">
                  {fmtGHS(kpis.todayProfit)}
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                Low Stock
              </p>
              <p
                className={`font-mono font-extrabold text-sm sm:text-base ${
                  kpis.lowStockCount > 0 ? "text-amber-300" : "text-emerald-200"
                }`}
              >
                {kpis.lowStockCount} SKUs
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                Expiry Watch
              </p>
              <p
                className={`font-mono font-extrabold text-sm sm:text-base flex items-center gap-1 ${
                  kpis.urgentExpiryCount > 0 ? "text-rose-200" : "text-emerald-200"
                }`}
              >
                {kpis.urgentExpiryCount > 0 && <ShieldAlert size={14} />}
                {kpis.urgentExpiryCount} Batches
              </p>
            </div>
          </div>
        </div>
      </header>

      {branchAccessError && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800">Branch access could not be verified: {branchAccessError}</div>}
      {branchAccess?.length === 0 && organization?.id ? <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">No pharmacy branch is assigned to this account. Ask the pharmacy owner to assign a branch role.</div> : null}

      {/* Single Active Section Mounted in Isolated Error Boundary */}
      {canAccessBranch && currentSection === "reports" && !isCashierOnly && (
        <SectionBoundary key={`branch-report:${activeBranchId}`} sectionName="Branch Report">
          <BranchReportView branchName={branches.find((branch) => branch.id === activeBranchId)?.name || "Pharmacy branch"} branchId={activeBranchId} items={reportItems} sales={sales} expenses={expenses} transfers={branchTransfers} />
        </SectionBoundary>
      )}

      {currentSection === "transfers" && (!isOwner || activeBranchId !== "main") && (
        <section role="alert" className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-sm text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-100"><h2 className="font-bold">Main-only transfer desk</h2><p className="mt-1">Select Main as the active branch to post or review cross-branch stock transfers.</p></section>
      )}
      {canAccessBranch && currentSection === "transfers" && isOwner && activeBranchId === "main" && (
        <SectionBoundary key="pharmacy-main-transfer-desk" sectionName="Main Transfer Desk">
          <BranchTransferDesk branches={branches} items={transferItems} transfers={branchTransfers} locked={isMigrationLocked} onTransfer={postBranchStockTransfer} />
        </SectionBoundary>
      )}

      {canAccessBranch && currentSection === "pos" && (
        <SectionBoundary key="pos" sectionName="Dispensary & POS">
          <PharmacyPosView
            drugs={drugs}
            categories={categories}
            taxRatePercent={taxRatePercent}
            dispenserName={userName}
            isMigrationLocked={isMigrationLocked}
            onCompleteSale={handleCompleteSale}
            showToast={showToast}
            organizationId={organization?.id}
          />
        </SectionBoundary>
      )}

      {canAccessBranch && currentSection === "inventory" && !isCashierOnly && (
        <SectionBoundary key="inventory" sectionName="Drugs & Batches">
          <PharmacyInventoryView
            drugs={drugs}
            categories={categories}
            userName={userName}
            isOwner={isOwner}
            isMigrationLocked={isMigrationLocked}
            onSaveDrugs={handleSaveDrugs}
            showToast={showToast}
          />
        </SectionBoundary>
      )}

      {canAccessBranch && currentSection === "clinical" && !isCashierOnly && (
        <SectionBoundary key="clinical" sectionName="Expiry & Rx Register">
          <PharmacyClinicalView
            drugs={drugs}
            sales={sales}
            isMigrationLocked={isMigrationLocked}
            onSaveDrugs={handleSaveDrugs}
            onViewReceipt={setReceiptSale}
            showToast={showToast}
          />
        </SectionBoundary>
      )}

      {canAccessBranch && currentSection === "cashbook" && (
        <SectionBoundary key="cashbook" sectionName="Sales & Cashbook">
          <PharmacyCashbookView
            drugs={drugs}
            sales={sales}
            debtPayments={debtPayments}
            expenses={expenses}
            bankDeposits={bankDeposits}
            expenseCategories={expenseCategories}
            userRole={activeBranchRole}
            userName={userName}
            isMigrationLocked={isMigrationLocked}
            onVoidSale={({ saleId, nextDrugs, voidReason, voidedBy, voidedAt }) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  sales: (prev.sales || []).map((s: PharmacySaleRecord) =>
                    s.id === saleId
                      ? { ...s, voided: true, voidReason, voidedBy, voidedAt }
                      : s,
                  ),
                  settings: { ...prev.settings, pharmacyDrugs: savePharmacyDrugsForBranch((prev.settings?.pharmacyDrugs || []) as PharmacyDrug[], nextDrugs, activeBranchId) },
                }),
                "Voided Pharmacy Sale",
                `${saleId} · ${voidReason}`,
              );
            }}
            onRecordDebtPayment={(payment) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  debtPayments: [{ ...payment, branchId: activeBranchId }, ...(prev.debtPayments || [])],
                }),
                "Recorded Pharmacy Credit Payment",
                `${payment.customerName} · ${fmtGHS(payment.amount)}`,
              );
            }}
            onRecordExpense={(expense) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  expenses: [{ ...expense, branchId: activeBranchId }, ...(prev.expenses || [])],
                }),
                "Recorded Pharmacy Expense",
                `${expense.category} · ${fmtGHS(expense.amount)}`,
              );
            }}
            onRecordDeposit={(deposit) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  bankDeposits: [{ ...deposit, branchId: activeBranchId }, ...(prev.bankDeposits || [])],
                }),
                "Recorded Pharmacy Bank Deposit",
                `${deposit.bankName} · ${fmtGHS(deposit.amount)}`,
              );
            }}
            onViewReceipt={setReceiptSale}
            showToast={showToast}
          />
        </SectionBoundary>
      )}

      {canAccessBranch && currentSection === "settings" && !isCashierOnly && (
        <SectionBoundary key="settings" sectionName="Pharmacy Settings">
          <PharmacySettingsView
            businessDetails={data?.businessDetails}
            taxRatePercent={taxRatePercent}
            councilLicenseNo={councilLicenseNo}
            receiptFooter={receiptFooter}
            pharmacyCategories={categories}
            expenseCategories={expenseCategories}
            organization={organization}
            userRole={userRole}
            isMigrationLocked={isMigrationLocked}
            onSaveBusinessDetails={onSaveBusinessDetails}
            onSavePharmacySettings={(updates, auditTitle, auditDetail) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  expenseCategories:
                    updates.expenseCategories ?? prev.expenseCategories,
                  settings: {
                    ...prev.settings,
                    ...(updates.pharmacyTaxRatePercent !== undefined
                      ? { pharmacyTaxRatePercent: updates.pharmacyTaxRatePercent }
                      : {}),
                    ...(updates.pharmacyLicenseNo !== undefined
                      ? { pharmacyLicenseNo: updates.pharmacyLicenseNo }
                      : {}),
                    ...(updates.pharmacyReceiptFooter !== undefined
                      ? { pharmacyReceiptFooter: updates.pharmacyReceiptFooter }
                      : {}),
                    ...(updates.pharmacyCategories !== undefined
                      ? { pharmacyCategories: updates.pharmacyCategories }
                      : {}),
                  },
                }),
                auditTitle,
                auditDetail,
              );
            }}
            showToast={showToast}
          />
        </SectionBoundary>
      )}

      {activeBranchId === "main" ? (
        <SectionBoundary sectionName="Pharmacy Main features">
          <Suspense fallback={null}><MainBranchExtensions branchId={activeBranchId} /></Suspense>
        </SectionBoundary>
      ) : (
        <SectionBoundary sectionName="Pharmacy sub-branch features">
          <Suspense fallback={null}><SubBranchExtensions branchId={activeBranchId} /></Suspense>
        </SectionBoundary>
      )}

      {receiptSale && (
        <PharmacyReceiptModal
          sale={receiptSale}
          businessDetails={data?.businessDetails}
          councilLicenseNo={councilLicenseNo}
          receiptFooter={receiptFooter}
          onClose={() => setReceiptSale(null)}
        />
      )}
    </div>
  );
}
