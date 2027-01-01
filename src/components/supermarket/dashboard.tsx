import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  BarChart3,
  Package,
  Receipt,
  Settings2,
  ShoppingCart,
  Warehouse,
} from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../lib/helpers";
import { supabase } from "../../lib/supabaseClient";
import {
  analyzeInventory,
  applySaleToProducts,
  computeShiftReconciliation,
  DEFAULT_TAX_CONFIG,
  getSupermarketProductsForBranch,
  restoreSaleToProducts,
  roundMoney,
  roundQty,
  saveSupermarketProductsForBranch,
} from "./engine";
import { ReceiptModal } from "./ReceiptModal";
import { PosRegisterTab } from "./pos/PosRegisterTab";
import { InventoryTab } from "./inventory/InventoryTab";
import { CashbookTab } from "./cashbook/CashbookTab";
import { ShiftReportsTab } from "./reports/ShiftReportsTab";
import { StoreSettingsTab } from "./settings/StoreSettingsTab";
import { BranchReportView, BranchTransferDesk, type BranchStockTransfer } from "../common/BranchOperations";
import {
  WarehouseManagementTab,
  type SupermarketWarehouse,
  type SupermarketWarehouseInventory,
  type SupermarketWarehouseTransfer,
} from "./warehouse/WarehouseManagementTab";
import type {
  SupermarketProduct,
  SupermarketSale,
  SupermarketShift,
  TaxRatesConfig,
} from "./types";

const DEFAULT_CATEGORIES = [
  "Beverages & Drinks",
  "Grains, Rice & Pasta",
  "Cooking Oil & Condiments",
  "Dairy & Bakery",
  "Snacks & Confectionery",
  "Household & Toiletries",
  "Frozen & Chilled",
  "Personal Care",
  "General Groceries",
];

const MainBranchExtensions = lazy(() => import("./branches/main/MainBranchExtensions"));
const SubBranchExtensions = lazy(() => import("./branches/sub-branch/SubBranchExtensions"));

type SupermarketBranchAccess = { branch_id: string; branch_name?: string; branch_role: string };

function readCachedBranchAccess(key: string): SupermarketBranchAccess[] | null {
  if (typeof window === "undefined" || !key) return null;
  try {
    const value = window.localStorage.getItem(key);
    if (!value) return null;
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item) => item && typeof item.branch_id === "string" && typeof item.branch_role === "string");
  } catch {
    return null;
  }
}

class TabBoundary extends Component<
  { children: ReactNode; tabName: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Supermarket tab (${this.props.tabName}) error:`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 space-y-2">
          <p className="font-bold">
            The {this.props.tabName} panel encountered a display error.
          </p>
          <p>Other modules and saved records are unaffected.</p>
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="btn-primary text-xs py-1.5 px-3"
          >
            Retry Panel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface SupermarketDashboardProps {
  data?: Record<string, any>;
  mutate: (
    updater: (prev: Record<string, any>) => Record<string, any>,
    action: string,
    detail: string,
    options?: { branchId?: string },
  ) => void | boolean | Promise<unknown>;
  session?: { id?: string; userId?: string; name?: string; role?: string };
  organization?: { id?: string; name?: string; role?: string };
  branchId?: string;
  syncStatus?: string;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  activeSection?: string;
  onSectionChange?: (section: string) => void;
}

export function SupermarketDashboard({
  data = {},
  mutate: mutateWorkspace,
  session = {},
  organization = {},
  branchId = "main",
  syncStatus = "idle",
  showToast,
  onSaveBusinessDetails,
  activeSection,
  onSectionChange,
}: SupermarketDashboardProps) {
  const role = String(session?.role || organization?.role || "cashier").toLowerCase();
  const isOwner = role === "owner";
  const [branchAccess, setBranchAccess] = useState<SupermarketBranchAccess[]>([]);
  const [branchAccessStatus, setBranchAccessStatus] = useState<"loading" | "ready" | "offline" | "error">("loading");
  const [branchAccessIdentity, setBranchAccessIdentity] = useState("");
  const legacyShiftMigrationRef = useRef("");
  const registeredBranches = useMemo(
    () => Array.isArray(data?.settings?.workspaceBranches)
      ? data.settings.workspaceBranches.filter((branch: any) => branch?.id && branch.status === "active")
      : [],
    [data?.settings?.workspaceBranches],
  );
  const branchAccessCacheKey = organization?.id && (session?.userId || session?.id)
    ? `supermarket-branch-access:${organization.id}:${session.userId || session.id}`
    : "";
  useEffect(() => {
    let active = true;
    const applyCached = () => {
      const cached = readCachedBranchAccess(branchAccessCacheKey);
      if (!active) return;
      setBranchAccess(cached || []);
      setBranchAccessStatus(cached ? "offline" : "error");
      setBranchAccessIdentity(cached ? branchAccessCacheKey : "");
    };
    const loadAccess = async () => {
      if (isOwner) {
        setBranchAccessStatus("ready");
        return;
      }
      if (!organization?.id || !supabase) {
        setBranchAccess([]);
        setBranchAccessStatus("error");
        setBranchAccessIdentity("");
        return;
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        applyCached();
        return;
      }
      setBranchAccessStatus("loading");
      try {
        const { data: access, error } = await supabase.rpc(
          "get_my_supermarket_branch_access",
          { p_organization_id: organization.id },
        );
        if (!active) return;
        if (error || !Array.isArray(access)) {
          setBranchAccess([]);
          setBranchAccessStatus("error");
          setBranchAccessIdentity("");
          return;
        }
        const next = access.filter((item: any) => item?.branch_id && item?.branch_role).map((item: any) => ({
          branch_id: String(item.branch_id),
          branch_role: String(item.branch_role),
          ...(item.branch_name ? { branch_name: String(item.branch_name) } : {}),
        }));
        setBranchAccess(next);
        setBranchAccessStatus("ready");
        setBranchAccessIdentity(branchAccessCacheKey);
        try { if (branchAccessCacheKey) window.localStorage.setItem(branchAccessCacheKey, JSON.stringify(next)); } catch { /* cache is optional */ }
      } catch {
        if (!active) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) applyCached();
        else {
          setBranchAccess([]);
          setBranchAccessStatus("error");
          setBranchAccessIdentity("");
        }
      }
    };
    void loadAccess();
    const onOnline = () => { void loadAccess(); };
    const onOffline = () => { if (!isOwner) applyCached(); };
    const onFocus = () => {
      if (!isOwner && (typeof navigator === "undefined" || navigator.onLine)) void loadAccess();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
    };
  }, [branchAccessCacheKey, isOwner, organization?.id]);
  useEffect(() => {
    const legacyShifts = data?.settings?.supermarketShifts;
    const migrationKey = String(organization?.id || "");
    if (
      !isOwner ||
      !migrationKey ||
      !Array.isArray(legacyShifts) ||
      legacyShifts.length === 0 ||
      legacyShiftMigrationRef.current === migrationKey ||
      (typeof navigator !== "undefined" && !navigator.onLine)
    ) return;

    const nextShiftById = new Map<string, SupermarketShift>();
    for (const shift of Array.isArray(data?.supermarketShifts) ? data.supermarketShifts : []) {
      if (shift?.id) nextShiftById.set(String(shift.id), shift);
    }
    for (const shift of legacyShifts as SupermarketShift[]) {
      if (shift?.id && !nextShiftById.has(String(shift.id))) {
        nextShiftById.set(String(shift.id), { ...shift, branchId: shift.branchId || "main" });
      }
    }
    const nextShifts = [...nextShiftById.values()];
    const accepted = mutateWorkspace(
      (prev) => {
        const settings = { ...(prev.settings || {}) };
        delete settings.supermarketShifts;
        return {
          ...prev,
          settings,
          supermarketShifts: nextShifts,
        };
      },
      "Move Supermarket shifts into branch records",
      "Legacy shifts were assigned to the main location.",
    );
    if (accepted !== false) legacyShiftMigrationRef.current = migrationKey;
  }, [data, isOwner, mutateWorkspace, organization?.id]);
  const allBranchOptions = useMemo(
    () => [
      { id: "main", name: `${data?.businessDetails?.name || organization?.name || "Main store"} · Main location` },
      ...registeredBranches.map((branch: any) => ({ id: String(branch.id), name: String(branch.name || "Sub-branch") })),
    ],
    [data?.businessDetails?.name, organization?.name, registeredBranches],
  );
  const branchOptions = isOwner
    ? allBranchOptions
    : branchAccess.flatMap((access) => {
        if (access.branch_id === "main") return [allBranchOptions[0]];
        const registered = allBranchOptions.find((branch: any) => branch.id === access.branch_id);
        return registered ? [{ ...registered, name: access.branch_name || registered.name }] : [];
      });
  const branchSelectionKey = `supermarket-active-branch:${organization?.id || "local"}:${session?.userId || session?.id || "unknown-user"}`;
  const [selectedBranchId, setSelectedBranchId] = useState(() => {
    if (typeof window === "undefined") return branchId;
    return window.sessionStorage.getItem(branchSelectionKey) || branchId;
  });
  const activeBranchId = branchOptions.some((branch: any) => branch.id === selectedBranchId)
    ? selectedBranchId
    : branchOptions[0]?.id || "main";
  const mutate = useCallback(
    (updater: (prev: Record<string, any>) => Record<string, any>, action: string, detail: string) =>
      mutateWorkspace(updater, action, detail, { branchId: activeBranchId }),
    [activeBranchId, mutateWorkspace],
  );
  const effectiveRole = isOwner
    ? "owner"
    : branchAccess.find((access) => access.branch_id === activeBranchId)?.branch_role || "";
  const canManageInventory = effectiveRole === "owner" || effectiveRole === "manager";
  const canAccessCashbook = ["owner", "manager", "cashier"].includes(effectiveRole);
  const branchAccessReady = isOwner || (
    branchAccessIdentity === branchAccessCacheKey &&
    (branchAccessStatus === "ready" || branchAccessStatus === "offline")
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.sessionStorage.getItem(branchSelectionKey);
    setSelectedBranchId(saved || branchId);
  }, [branchSelectionKey, branchId]);
  const handleBranchChange = (nextBranchId: string) => {
    setSelectedBranchId(nextBranchId);
    if (typeof window !== "undefined") window.sessionStorage.setItem(branchSelectionKey, nextBranchId);
    setReceiptSale(null);
  };
  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const availableTabs = useMemo(
    () => [
      { id: "pos", label: "POS Checkout", icon: ShoppingCart },
      ...(canManageInventory
        ? [
            { id: "inventory", label: "Inventory & Expiry", icon: Package },
            { id: "reports", label: "Branch Reports & Z-Report", icon: BarChart3 },
          ]
        : []),
      ...(canAccessCashbook
        ? [{ id: "cashbook", label: "Sales & Cashbook", icon: Receipt }]
        : []),
      ...(isOwner
        ? [
            { id: "warehouses", label: "Warehouses", icon: Warehouse },
            ...(activeBranchId === "main" ? [{ id: "branch-transfers", label: "Main Transfer Desk", icon: Package }] : []),
            { id: "settings", label: "Store & Team", icon: Settings2 },
          ]
        : []),
    ],
    [activeBranchId, canAccessCashbook, canManageInventory, isOwner],
  );

  const [localTab, setLocalTab] = useState("pos");
  const requestedTab = activeSection || localTab;
  const activeTab = availableTabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : "pos";

  const selectTab = useCallback(
    (tabId: string) => {
      if (onSectionChange) onSectionChange(tabId);
      setLocalTab(tabId);
    },
    [onSectionChange],
  );

  const [receiptSale, setReceiptSale] = useState<SupermarketSale | null>(null);

  const productCatalog: SupermarketProduct[] = useMemo(
    () => Array.isArray(data?.settings?.supermarketProducts) ? data.settings.supermarketProducts : [],
    [data?.settings?.supermarketProducts],
  );
  const products: SupermarketProduct[] = useMemo(
    () => getSupermarketProductsForBranch(productCatalog, activeBranchId),
    [productCatalog, activeBranchId],
  );
  const categories: string[] = useMemo(
    () =>
      Array.isArray(data?.settings?.supermarketCategories) &&
      data.settings.supermarketCategories.length > 0
        ? data.settings.supermarketCategories
        : DEFAULT_CATEGORIES,
    [data?.settings?.supermarketCategories],
  );
  const taxConfig: TaxRatesConfig = useMemo(
    () => ({
      standardVatPercent:
        data?.settings?.supermarketTaxConfig?.standardVatPercent ??
        (Number(data?.settings?.supermarketTaxRatePercent) ||
          DEFAULT_TAX_CONFIG.standardVatPercent),
      flatRatePercent:
        data?.settings?.supermarketTaxConfig?.flatRatePercent ??
        DEFAULT_TAX_CONFIG.flatRatePercent,
      taxMode:
        data?.settings?.supermarketTaxConfig?.taxMode ||
        DEFAULT_TAX_CONFIG.taxMode,
    }),
    [data?.settings?.supermarketTaxConfig, data?.settings?.supermarketTaxRatePercent],
  );
  const receiptFooter = String(
    data?.settings?.supermarketReceiptFooter || "Thank you for shopping with us!",
  );

  const shifts: SupermarketShift[] = useMemo(
    () =>
      Array.isArray(data?.supermarketShifts) && data.supermarketShifts.length > 0
        ? data.supermarketShifts.filter((shift: SupermarketShift) => (shift.branchId || "main") === activeBranchId)
        : Array.isArray(data?.settings?.supermarketShifts)
          ? data.settings.supermarketShifts.filter((shift: SupermarketShift) => (shift.branchId || "main") === activeBranchId)
        : [],
    [data?.supermarketShifts, data?.settings?.supermarketShifts, activeBranchId],
  );
  const activeShift = useMemo(
    () =>
      shifts.find(
        (s) => s.status === "open" && s.cashierId === (session?.id || ""),
      ) ||
      shifts.find((s) => s.status === "open") ||
      null,
    [session?.id, shifts],
  );
  const canCloseActiveShift = Boolean(
    activeShift &&
    (canManageInventory || activeShift.cashierId === (session?.id || "")),
  );

  const sales: SupermarketSale[] = useMemo(
    () => (Array.isArray(data?.sales) ? data.sales : []).filter((sale: SupermarketSale) => (sale.branchId || "main") === activeBranchId),
    [data?.sales, activeBranchId],
  );
  const intake = useMemo(
    () => (Array.isArray(data?.intake) ? data.intake : []).filter((item: any) => (item.branchId || "main") === activeBranchId),
    [data?.intake, activeBranchId],
  );
  const debtPayments = useMemo(
    () => (Array.isArray(data?.debtPayments) ? data.debtPayments : []).filter((item: any) => (item.branchId || "main") === activeBranchId),
    [data?.debtPayments, activeBranchId],
  );
  const expenses = useMemo(
    () => (Array.isArray(data?.expenses) ? data.expenses : []).filter((item: any) => (item.branchId || "main") === activeBranchId),
    [data?.expenses, activeBranchId],
  );
  const bankDeposits = useMemo(
    () => (Array.isArray(data?.bankDeposits) ? data.bankDeposits : []).filter((item: any) => (item.branchId || "main") === activeBranchId),
    [data?.bankDeposits, activeBranchId],
  );
  const branchTransfers: BranchStockTransfer[] = Array.isArray(data?.branchStockTransfers)
    ? data.branchStockTransfers.filter((transfer: BranchStockTransfer) =>
        transfer?.fromBranchId === activeBranchId || transfer?.toBranchId === activeBranchId || isOwner,
      )
    : [];
  const reportItems = products.map((product) => ({
    name: product.name,
    stockQty: Number(product.stockQty) || 0,
    costPrice: Number(product.costPrice) || 0,
    reorderLevel: Number(product.reorderLevel) || 0,
  }));
  const branchTransferItems = productCatalog.map((product: SupermarketProduct) => ({
    id: product.id,
    productId: product.id,
    name: product.name,
    unit: product.baseUnit,
    stockByBranch: product.stockByBranch || { main: Number(product.stockQty) || 0 },
  }));

  const today = todayISO();

  const summary = useMemo(() => {
    const paidBySaleId = new Map<string, number>();
    for (const p of debtPayments) {
      if (!p.saleId) continue;
      paidBySaleId.set(
        p.saleId,
        (paidBySaleId.get(p.saleId) || 0) + (Number(p.amount) || 0),
      );
    }

    let todayRevenue = 0;
    let todayProfit = 0;
    let totalCreditOutstanding = 0;
    let cashSalesTotal = 0;
    let momoSalesTotal = 0;

    for (const s of sales) {
      cashSalesTotal += Number(s.cashAmount) || 0;
      momoSalesTotal += Number(s.momoAmount) || 0;
      if (s.date === today) {
        todayRevenue += Number(s.totalAmount) || 0;
        todayProfit += Number(s.grossProfit) || 0;
      }
      const due = Number(s.balanceDue) || 0;
      if (due > 0) {
        totalCreditOutstanding += Math.max(
          0,
          roundMoney(due - (paidBySaleId.get(s.id) || 0)),
        );
      }
    }

    const debtCash = debtPayments
      .filter((p) => String(p.method || "").toLowerCase() === "cash")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalExpenses = expenses.reduce(
      (sum, e) => sum + (Number(e.amount) || 0),
      0,
    );
    const totalDeposits = bankDeposits.reduce(
      (sum, d) => sum + (Number(d.amount) || 0),
      0,
    );

    const invAlerts = analyzeInventory(products, today, 14);

    return {
      todayRevenue: roundMoney(todayRevenue),
      todayProfit: roundMoney(todayProfit),
      totalCreditOutstanding: roundMoney(totalCreditOutstanding),
      cashOnHand: roundMoney(
        cashSalesTotal + debtCash - totalExpenses - totalDeposits,
      ),
      momoSalesTotal: roundMoney(momoSalesTotal),
      totalExpenses: roundMoney(totalExpenses),
      paidBySaleId,
      invAlerts,
    };
  }, [bankDeposits, debtPayments, expenses, products, sales, today]);

  const handleOpenShift = useCallback(
    (openingFloat: number) => {
      const shift: SupermarketShift = {
        id: uid(),
        branchId: activeBranchId,
        openedAt: new Date().toISOString(),
        date: todayISO(),
        cashierId: session?.id || "",
        cashierName: session?.name || "Cashier",
        openingFloat,
        status: "open",
      };
      mutate(
        (prev) => ({
          ...prev,
          supermarketShifts: [
            shift,
            ...(prev?.supermarketShifts || prev?.settings?.supermarketShifts || []),
          ].slice(0, 600),
        }),
        "Opened Supermarket Shift",
        `Float: ${fmtGHS(openingFloat)}`,
      );
      showToast?.("Register shift opened!");
    },
    [activeBranchId, mutate, session?.id, session?.name, showToast],
  );

  const handleCloseShift = useCallback(
    (closedShift: SupermarketShift) => {
      mutate(
        (prev) => ({
          ...prev,
          supermarketShifts: (prev?.supermarketShifts || prev?.settings?.supermarketShifts || []).map(
              (s: SupermarketShift) => (s.id === closedShift.id ? closedShift : s),
            ),
        }),
        "Closed Supermarket Shift",
        `${closedShift.cashierName} · Cash variance: ${fmtGHS(closedShift.cashVariance || 0)}`,
      );
    },
    [mutate],
  );

  const handleCloseActiveShift = useCallback(
    (countedCash: number, countedMomo: number, notes?: string) => {
      if (!activeShift) return;
      const shiftSales = sales.filter(
        (sale) => sale.shiftId === activeShift.id || (!sale.shiftId && sale.date === activeShift.date),
      );
      const cashSales = shiftSales.reduce((sum, sale) => sum + (Number(sale.cashAmount) || 0), 0);
      const momoSales = shiftSales.reduce((sum, sale) => sum + (Number(sale.momoAmount) || 0), 0);
      const shiftDebts = debtPayments.filter((payment) => payment.date === activeShift.date);
      const cashDebtRepayments = shiftDebts
        .filter((payment) => String(payment.method || "").toLowerCase() === "cash")
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      const momoDebtRepayments = shiftDebts
        .filter((payment) => String(payment.method || "").toLowerCase() !== "cash")
        .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      const cashExpenses = expenses
        .filter((expense) => expense.date === activeShift.date)
        .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
      const deposits = bankDeposits
        .filter((deposit) => deposit.date === activeShift.date)
        .reduce((sum, deposit) => sum + (Number(deposit.amount) || 0), 0);
      const reconciliation = computeShiftReconciliation({
        openingFloat: activeShift.openingFloat,
        cashSales,
        momoSales,
        cashDebtRepayments,
        momoDebtRepayments,
        cashExpenses,
        bankDeposits: deposits,
        countedCash,
        countedMomo,
      });
      handleCloseShift({
        ...activeShift,
        status: "closed",
        closedAt: new Date().toISOString(),
        expectedCash: reconciliation.expectedCash,
        countedCash,
        expectedMomo: reconciliation.expectedMomo,
        countedMomo,
        cashVariance: reconciliation.cashVariance,
        momoVariance: reconciliation.momoVariance,
        notes,
      });
      showToast?.("Shift closed and variance logged.");
    },
    [activeShift, bankDeposits, debtPayments, expenses, handleCloseShift, sales, showToast],
  );

  const handleCreateWarehouse = useCallback(
    (warehouse: SupermarketWarehouse) => {
      mutate(
        (prev) => ({
          ...prev,
          supermarketWarehouses: [warehouse, ...(prev.supermarketWarehouses || [])],
        }),
        "Added Supermarket Warehouse",
        warehouse.name,
      );
      showToast?.(`Warehouse ${warehouse.name} added.`);
    },
    [mutate, showToast],
  );

  const handleReceiveWarehouseStock = useCallback(
    (entry: { warehouseId: string; productId: string; quantity: number; reference?: string; notes?: string }) => {
      const quantity = roundQty(entry.quantity);
      const warehouse = (data.supermarketWarehouses || []).find(
        (item: SupermarketWarehouse) => item.id === entry.warehouseId && item.status === "active",
      );
      const product = productCatalog.find((item) => item.id === entry.productId);
      if (!warehouse || !product || quantity <= 0) {
        showToast?.("Choose an active warehouse and product and enter a positive quantity.", "warn");
        return;
      }
      const inventoryId = `${entry.warehouseId}::${entry.productId}`;
      const movement: SupermarketWarehouseTransfer = {
        id: uid(),
        kind: "supplier_receipt",
        warehouseId: entry.warehouseId,
        productId: entry.productId,
        quantity,
        fromName: entry.reference || "Supplier",
        toName: warehouse.name,
        reference: entry.reference,
        notes: entry.notes,
        createdAt: new Date().toISOString(),
        createdByName: session?.name || "Owner",
      };
      mutate(
        (prev) => {
          const rows = prev.supermarketWarehouseInventory || [];
          const current = rows.find((item: SupermarketWarehouseInventory) => item.id === inventoryId);
          const nextInventory = {
            id: inventoryId,
            warehouseId: entry.warehouseId,
            productId: entry.productId,
            stockQty: roundQty((Number(current?.stockQty) || 0) + quantity),
          };
          return {
            ...prev,
            supermarketWarehouseInventory: current
              ? rows.map((item: SupermarketWarehouseInventory) => item.id === inventoryId ? nextInventory : item)
              : [nextInventory, ...rows],
            supermarketWarehouseTransfers: [movement, ...(prev.supermarketWarehouseTransfers || [])],
          };
        },
        "Received Supermarket Warehouse Stock",
        `${product.name}: +${quantity} ${product.baseUnit} at ${warehouse.name}`,
      );
      showToast?.(`Received ${quantity} ${product.baseUnit} of ${product.name} into ${warehouse.name}.`);
    },
    [data.supermarketWarehouses, mutate, productCatalog, session?.name, showToast],
  );

  const handleTransferWarehouseStock = useCallback(
    (entry: { warehouseId: string; productId: string; branchId: string; quantity: number; reference?: string; notes?: string }) => {
      const quantity = roundQty(entry.quantity);
      const warehouse = (data.supermarketWarehouses || []).find(
        (item: SupermarketWarehouse) => item.id === entry.warehouseId && item.status === "active",
      );
      const product = productCatalog.find((item) => item.id === entry.productId);
      const branch = allBranchOptions.find((item) => item.id === entry.branchId);
      const currentWarehouseQty = (data.supermarketWarehouseInventory || []).find(
        (item: SupermarketWarehouseInventory) => item.warehouseId === entry.warehouseId && item.productId === entry.productId,
      )?.stockQty || 0;
      if (!warehouse || !product || !branch || quantity <= 0 || quantity > currentWarehouseQty) {
        showToast?.("Warehouse stock changed or is insufficient. Refresh and check the available quantity.", "warn");
        return;
      }
      const inventoryId = `${entry.warehouseId}::${entry.productId}`;
      const movement: SupermarketWarehouseTransfer = {
        id: uid(),
        kind: "store_transfer",
        warehouseId: entry.warehouseId,
        productId: entry.productId,
        quantity,
        fromName: warehouse.name,
        toName: branch.name,
        branchId: entry.branchId,
        reference: entry.reference,
        notes: entry.notes,
        createdAt: new Date().toISOString(),
        createdByName: session?.name || "Owner",
      };
      mutate(
        (prev) => {
          const warehouseRows = prev.supermarketWarehouseInventory || [];
          const current = warehouseRows.find((item: SupermarketWarehouseInventory) => item.id === inventoryId);
          if (!current || Number(current.stockQty) < quantity) return prev;
          const storeCatalog = Array.isArray(prev.settings?.supermarketProducts)
            ? prev.settings.supermarketProducts
            : [];
          const branchProducts = getSupermarketProductsForBranch(storeCatalog, entry.branchId);
          const destinationProduct = branchProducts.find((item) => item.id === entry.productId);
          if (!destinationProduct) return prev;
          const updatedBranchProducts = branchProducts.map((item) => item.id === entry.productId
            ? { ...item, stockQty: roundQty(Number(item.stockQty) + quantity) }
            : item);
          const nextWarehouseStock = {
            ...current,
            stockQty: roundQty(Number(current.stockQty) - quantity),
          };
          return {
            ...prev,
            settings: {
              ...prev.settings,
              supermarketProducts: saveSupermarketProductsForBranch(
                storeCatalog,
                updatedBranchProducts,
                entry.branchId,
              ),
            },
            supermarketWarehouseInventory: warehouseRows.map((item: SupermarketWarehouseInventory) => item.id === inventoryId ? nextWarehouseStock : item),
            supermarketWarehouseTransfers: [movement, ...(prev.supermarketWarehouseTransfers || [])],
          };
        },
        "Transferred Warehouse Stock to Store",
        `${product.name}: ${quantity} ${product.baseUnit} from ${warehouse.name} to ${branch.name}`,
      );
      showToast?.(`Transferred ${quantity} ${product.baseUnit} of ${product.name} to ${branch.name}.`);
    },
    [allBranchOptions, data.supermarketWarehouses, data.supermarketWarehouseInventory, mutate, productCatalog, session?.name, showToast],
  );

  const handleBranchStockTransfer = useCallback((input: {
    itemId: string; fromBranchId: string; toBranchId: string; quantity: number; reference?: string; notes?: string;
  }) => {
    if (!isOwner || activeBranchId !== "main" || input.fromBranchId === input.toBranchId) return;
    const product = productCatalog.find((item) => item.id === input.itemId);
    const sourceStock = Number(product?.stockByBranch?.[input.fromBranchId] ?? (input.fromBranchId === "main" ? product?.stockQty : 0)) || 0;
    const quantity = roundQty(input.quantity);
    if (!product || quantity <= 0 || quantity > sourceStock) {
      showToast?.("Source branch stock is insufficient. Refresh and try again.", "warn");
      return;
    }
    const branchName = (id: string) => allBranchOptions.find((branch: any) => branch.id === id)?.name || id;
    const transfer: BranchStockTransfer = {
      id: uid(), productId: product.id, productName: product.name, quantity, unit: product.baseUnit,
      fromBranchId: input.fromBranchId, toBranchId: input.toBranchId,
      fromBranchName: branchName(input.fromBranchId), toBranchName: branchName(input.toBranchId),
      reference: input.reference, notes: input.notes, createdAt: new Date().toISOString(),
      createdByName: session?.name || "Owner",
    };
    mutateWorkspace((prev) => {
      const catalog = Array.isArray(prev.settings?.supermarketProducts) ? prev.settings.supermarketProducts : [];
      const current = catalog.find((item: SupermarketProduct) => item.id === product.id);
      if (!current) return prev;
      const balances = { ...(current.stockByBranch || { main: Number(current.stockQty) || 0 }) };
      if ((Number(balances[input.fromBranchId]) || 0) < quantity) return prev;
      balances[input.fromBranchId] = roundQty((Number(balances[input.fromBranchId]) || 0) - quantity);
      balances[input.toBranchId] = roundQty((Number(balances[input.toBranchId]) || 0) + quantity);
      return {
        ...prev,
        settings: { ...prev.settings, supermarketProducts: catalog.map((item: SupermarketProduct) => item.id === product.id
          ? { ...item, stockByBranch: balances, stockQty: roundQty(Number(balances.main) || 0) }
          : item) },
        branchStockTransfers: [transfer, ...(prev.branchStockTransfers || [])],
      };
    }, "Transferred Supermarket Branch Stock", `${product.name}: ${quantity} ${product.baseUnit}, ${transfer.fromBranchName} to ${transfer.toBranchName}`, { branchId: "main" });
    showToast?.(`Transferred ${quantity} ${product.baseUnit} of ${product.name}.`);
  }, [activeBranchId, allBranchOptions, isOwner, mutateWorkspace, productCatalog, session?.name, showToast]);

  const handleCompleteSale = useCallback(
    (sale: SupermarketSale) => {
      const newSale = { ...sale, branchId: activeBranchId };
      mutate(
        (prev) => {
          const list = Array.isArray(prev?.settings?.supermarketProducts)
            ? prev.settings.supermarketProducts
            : [];
          const branchProducts = getSupermarketProductsForBranch(list, activeBranchId);
          return {
            ...prev,
            sales: [newSale, ...(prev?.sales || [])],
            settings: {
              ...prev?.settings,
              supermarketProducts: saveSupermarketProductsForBranch(
                list,
                applySaleToProducts(branchProducts, newSale.items),
                activeBranchId,
              ),
            },
          };
        },
        "Supermarket POS Sale",
        `${newSale.receiptNo} · ${newSale.items.length} item(s) · ${fmtGHS(newSale.totalAmount)}`,
      );
      setReceiptSale(newSale);
      showToast?.(`Sale ${newSale.receiptNo} completed!`);
    },
    [activeBranchId, mutate, showToast],
  );

  const handleVoidSale = useCallback(
    (sale: SupermarketSale) => {
      if (!isOwner) return;
      mutate(
        (prev) => {
          const list = Array.isArray(prev?.settings?.supermarketProducts)
            ? prev.settings.supermarketProducts
            : [];
          const branchIdForSale = sale.branchId || activeBranchId;
          const branchProducts = getSupermarketProductsForBranch(list, branchIdForSale);
          return {
            ...prev,
            sales: (prev?.sales || []).filter((s: SupermarketSale) => s.id !== sale.id),
            settings: {
              ...prev?.settings,
              supermarketProducts: saveSupermarketProductsForBranch(
                list,
                restoreSaleToProducts(branchProducts, sale),
                branchIdForSale,
              ),
            },
          };
        },
        "Voided Supermarket Sale",
        `${sale.receiptNo || sale.id} · Stock restored`,
      );
      showToast?.("Sale voided and stock restored.");
    },
    [activeBranchId, isOwner, mutate, showToast],
  );

  const handleSaveProduct = useCallback(
    (product: SupermarketProduct, isEdit: boolean) => {
      mutate(
        (prev) => {
          const list: SupermarketProduct[] = Array.isArray(
            prev?.settings?.supermarketProducts,
          )
            ? prev.settings.supermarketProducts
            : [];
          const branchProducts = getSupermarketProductsForBranch(list, activeBranchId);
          const nextBranchProducts = isEdit
            ? branchProducts.map((p) => (p.id === product.id ? product : p))
            : [product, ...branchProducts];
          return {
            ...prev,
            settings: {
              ...prev?.settings,
              supermarketProducts: saveSupermarketProductsForBranch(list, nextBranchProducts, activeBranchId),
            },
          };
        },
        isEdit ? "Updated Supermarket Product" : "Added Supermarket Product",
        `${product.name} (${fmtGHS(product.sellingPrice)})`,
      );
      showToast?.(isEdit ? "Product updated!" : "Product added to catalog!");
    },
    [activeBranchId, mutate, showToast],
  );

  const handleDeleteProduct = useCallback(
    (product: SupermarketProduct) => {
      if (!isOwner) return;
      mutate(
        (prev) => ({
          ...prev,
          settings: {
            ...prev?.settings,
            supermarketProducts: (prev?.settings?.supermarketProducts || []).filter(
              (p: SupermarketProduct) => p.id !== product.id,
            ),
          },
        }),
        "Deleted Supermarket Product",
        product.name,
      );
      showToast?.(`${product.name} removed.`);
    },
    [isOwner, mutate, showToast],
  );

  const handleBulkImportProducts = useCallback(
    (imported: SupermarketProduct[]) => {
      let addedCount = 0;
      let skippedCount = 0;
      mutate(
        (prev) => {
          const existing: SupermarketProduct[] = Array.isArray(
            prev?.settings?.supermarketProducts,
          )
            ? prev.settings.supermarketProducts
            : [];
          const branchProducts = getSupermarketProductsForBranch(existing, activeBranchId);
          const existingNames = new Set(branchProducts.map((p) => p.name.trim().toLowerCase()));
          const uniqueNew: SupermarketProduct[] = [];
          for (const item of imported) {
            const key = item.name.trim().toLowerCase();
            if (existingNames.has(key)) {
              skippedCount += 1;
            } else {
              existingNames.add(key);
              uniqueNew.push({
                ...item,
                stockQty: activeBranchId === "main" ? item.stockQty : 0,
                stockByBranch: {
                  ...(item.stockByBranch || (activeBranchId !== "main" ? { main: 0 } : {})),
                  [activeBranchId]: item.stockQty,
                },
              });
            }
          }
          addedCount = uniqueNew.length;
          return {
            ...prev,
            settings: {
              ...prev?.settings,
              supermarketProducts: [...uniqueNew, ...existing],
            },
          };
        },
        "CSV Bulk Product Import",
        `Imported ${imported.length} candidate row(s)`,
      );
      showToast?.(
        `Imported ${addedCount} products${skippedCount ? ` (${skippedCount} duplicates skipped)` : ""}.`,
      );
    },
    [activeBranchId, mutate, showToast],
  );

  const handleRestockProduct = useCallback(
    (params: {
      product: SupermarketProduct;
      baseQtyAdded: number;
      displayQtyLabel: string;
      unitCostPerBase: number;
      totalCost: number;
      supplier: string;
      expiryDate: string;
    }) => {
      const intakeEntry = {
        id: uid(),
        date: todayISO(),
        productId: params.product.id,
        branchId: activeBranchId,
        productName: params.product.name,
        sku: params.product.sku,
        supplier: params.supplier,
        qty: params.baseQtyAdded,
        qtyLabel: params.displayQtyLabel,
        unitCost: params.unitCostPerBase,
        totalCost: params.totalCost,
        expiryDate: params.expiryDate || params.product.expiryDate || "",
        recordedBy: session?.name || "Manager",
      };

      mutate(
        (prev) => {
          const list: SupermarketProduct[] = Array.isArray(
            prev?.settings?.supermarketProducts,
          )
            ? prev.settings.supermarketProducts
            : [];
          const branchProducts = getSupermarketProductsForBranch(list, activeBranchId);
          const nextBranchProducts = branchProducts.map((p) =>
            p.id === params.product.id
              ? {
                  ...p,
                  stockQty: roundQty((Number(p.stockQty) || 0) + params.baseQtyAdded),
                  costPrice: params.unitCostPerBase > 0 ? params.unitCostPerBase : p.costPrice,
                  expiryDate: params.expiryDate || p.expiryDate,
                }
              : p,
          );
          return {
            ...prev,
            intake: [intakeEntry, ...(prev?.intake || [])],
            settings: {
              ...prev?.settings,
              supermarketProducts: saveSupermarketProductsForBranch(list, nextBranchProducts, activeBranchId),
            },
          };
        },
        "Supermarket Restock",
        `+${params.displayQtyLabel} ${params.product.name} (${fmtGHS(params.totalCost)})`,
      );
      showToast?.(`Restocked +${params.displayQtyLabel} ${params.product.name}`);
    },
    [activeBranchId, mutate, session?.name, showToast],
  );

  if (!branchAccessReady && !isOwner) {
    return (
      <div role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        {branchAccessStatus === "error"
          ? "Branch access could not be verified. Reconnect or ask the workspace owner to check your assignment."
          : "Checking your supermarket branch access…"}
      </div>
    );
  }
  if (!isOwner && (!branchOptions.length || !effectiveRole)) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
        You do not have an active supermarket branch assignment. Ask the workspace owner to assign your branch.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B45] via-[#12505C] to-[#1C8C9E] p-5 text-white shadow-lg shadow-[#0B3B45]/10 sm:p-6">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">
            Retail operations
          </p>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {organization?.name || "Supermarket"}
          </h1>
          <p className="mt-1 text-sm text-white/75">
            Offline-first checkout, carton and piece stock, tax, and shift reconciliation.
          </p>
          </div>
          {branchOptions.length > 1 && (
            <label className="grid gap-1 text-xs font-semibold text-white/80">
              Active location
              <select
                value={activeBranchId}
                onChange={(event) => handleBranchChange(event.target.value)}
                className="min-w-52 rounded-xl border border-white/20 bg-[#0B3B45]/70 px-3 py-2 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Select supermarket branch"
              >
                {branchOptions.map((branch: any) => <option key={branch.id} value={branch.id} className="text-slate-900">{branch.name}</option>)}
              </select>
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">
              Today&apos;s Sales
            </p>
            <p className="font-mono text-base font-extrabold text-white">
              {fmtGHS(summary.todayRevenue)}
            </p>
          </div>
          {canManageInventory && (
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">
                Today&apos;s Profit
              </p>
              <p className="font-mono text-base font-extrabold text-white">
                {fmtGHS(summary.todayProfit)}
              </p>
            </div>
          )}
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">
              Cash on Hand
            </p>
            <p className="font-mono text-base font-extrabold text-white">
              {fmtGHS(summary.cashOnHand)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">
              Stock Alerts
            </p>
            <p className="font-mono text-base font-extrabold text-white">
              {summary.invAlerts.lowStock.length +
                summary.invAlerts.outOfStock.length +
                summary.invAlerts.expired.length +
                summary.invAlerts.expiringSoon.length}
            </p>
          </div>
        </div>
      </header>

      <nav
        aria-label="Supermarket workspace pages"
        className="flex gap-2 overflow-x-auto rounded-2xl border border-[#DDE3DA] bg-white p-2 shadow-sm dark:border-[#24363D] dark:bg-[#132025]"
      >
          {availableTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C8C9E] ${
                  active
                    ? "border-[#0B3B45] bg-[#0B3B45] text-white shadow-sm dark:border-[#1C8C9E] dark:bg-[#1C8C9E]"
                    : "border-transparent bg-transparent text-[#5B6B68] hover:border-[#DDE3DA] hover:bg-[#F7F8F5] hover:text-[#0B3B45] dark:text-[#9BB0AE] dark:hover:border-[#24363D] dark:hover:bg-[#0B1417] dark:hover:text-[#EAF3F1]"
                }`}
              >
                <Icon size={14} />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {(summary.invAlerts.lowStock.length > 0 ||
        summary.invAlerts.outOfStock.length > 0 ||
        summary.invAlerts.expired.length > 0 ||
        summary.invAlerts.expiringSoon.length > 0) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700/60 p-3 flex flex-wrap items-center gap-3 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle size={16} className="text-amber-700 shrink-0" />
          {summary.invAlerts.outOfStock.length > 0 && (
            <span>
              <strong>{summary.invAlerts.outOfStock.length}</strong> out of stock
            </span>
          )}
          {summary.invAlerts.lowStock.length > 0 && (
            <span>
              <strong>{summary.invAlerts.lowStock.length}</strong> low stock
            </span>
          )}
          {summary.invAlerts.expired.length > 0 && (
            <span className="text-[#C4472F] font-semibold">
              <strong>{summary.invAlerts.expired.length}</strong> expired
            </span>
          )}
          {summary.invAlerts.expiringSoon.length > 0 && (
            <span>
              <strong>{summary.invAlerts.expiringSoon.length}</strong> expiring within 14 days
            </span>
          )}
        </div>
      )}

      {activeTab === "pos" && (
        <TabBoundary tabName="POS Checkout" key={`pos:${activeBranchId}`}>
          <PosRegisterTab
            products={products}
            categories={categories}
            taxConfig={taxConfig}
            activeShift={activeShift}
            canCloseShift={canCloseActiveShift}
            cashierName={session?.name || "Cashier"}
            isMigrationLocked={isMigrationLocked}
            onOpenShift={handleOpenShift}
            onCloseShift={handleCloseActiveShift}
            onCompleteSale={handleCompleteSale}
            showToast={showToast}
            organizationId={organization?.id}
          />
        </TabBoundary>
      )}

      {activeTab === "inventory" && canManageInventory && (
        <TabBoundary tabName="Inventory & Expiry" key={`inventory:${activeBranchId}`}>
          <InventoryTab
            products={products}
            intake={intake}
            categories={categories}
            isMigrationLocked={isMigrationLocked}
            isOwner={isOwner}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onBulkImportProducts={handleBulkImportProducts}
            onRestockProduct={handleRestockProduct}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeTab === "cashbook" && (
        <TabBoundary tabName="Sales & Cashbook" key={`cashbook:${activeBranchId}`}>
          <CashbookTab
            sales={sales}
            debtPayments={debtPayments}
            expenses={expenses}
            bankDeposits={bankDeposits}
            cashOnHand={summary.cashOnHand}
            momoSalesTotal={summary.momoSalesTotal}
            totalCreditOutstanding={summary.totalCreditOutstanding}
            totalExpenses={summary.totalExpenses}
            paidBySaleId={summary.paidBySaleId}
            canManageInventory={canManageInventory}
            isOwner={isOwner}
            isMigrationLocked={isMigrationLocked}
            staffName={session?.name || "Staff"}
            onSelectReceipt={setReceiptSale}
            onVoidSale={handleVoidSale}
            onRecordDebtPayment={(entry) => {
              mutate(
                (prev) => ({
                  ...prev,
                debtPayments: [{ ...entry, branchId: activeBranchId }, ...(prev?.debtPayments || [])],
                }),
                "Customer Credit Repayment",
                `${entry.customerName || "Customer"} paid ${fmtGHS(entry.amount)}`,
              );
              showToast?.("Credit repayment recorded!");
            }}
            onRecordExpense={(entry) => {
              mutate(
                (prev) => ({
                  ...prev,
                expenses: [{ ...entry, branchId: activeBranchId }, ...(prev?.expenses || [])],
                }),
                "Supermarket Expense",
                `${String(entry.category)}: ${fmtGHS(Number(entry.amount) || 0)}`,
              );
              showToast?.("Expense recorded.");
            }}
            onRecordDeposit={(entry) => {
              mutate(
                (prev) => ({
                  ...prev,
                bankDeposits: [{ ...entry, branchId: activeBranchId }, ...(prev?.bankDeposits || [])],
                }),
                "Supermarket Bank Deposit",
                `${String(entry.bankName)}: ${fmtGHS(Number(entry.amount) || 0)}`,
              );
              showToast?.("Bank deposit recorded.");
            }}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeTab === "reports" && canManageInventory && (
        <TabBoundary tabName="Z-Report & Profit" key={`reports:${activeBranchId}`}>
          <BranchReportView branchName={allBranchOptions.find((branch: any) => branch.id === activeBranchId)?.name || "Store branch"} branchId={activeBranchId} items={reportItems} sales={sales} expenses={expenses} transfers={branchTransfers} />
          <ShiftReportsTab
            products={products}
            sales={sales}
            debtPayments={debtPayments}
            expenses={expenses}
            bankDeposits={bankDeposits}
            shifts={shifts}
            activeShift={activeShift}
            todayRevenue={summary.todayRevenue}
            todayProfit={summary.todayProfit}
            onCloseShift={handleCloseShift}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeTab === "branch-transfers" && isOwner && activeBranchId === "main" && (
        <TabBoundary tabName="Main Transfer Desk" key="main-branch-transfer-desk">
          <BranchTransferDesk branches={allBranchOptions} items={branchTransferItems} transfers={branchTransfers} locked={isMigrationLocked} onTransfer={handleBranchStockTransfer} />
        </TabBoundary>
      )}

      {activeTab === "warehouses" && isOwner && (
        <TabBoundary tabName="Warehouses" key="warehouses">
          <WarehouseManagementTab
            products={productCatalog}
            branches={allBranchOptions}
            warehouses={(data.supermarketWarehouses || []) as SupermarketWarehouse[]}
            inventory={(data.supermarketWarehouseInventory || []) as SupermarketWarehouseInventory[]}
            transfers={(data.supermarketWarehouseTransfers || []) as SupermarketWarehouseTransfer[]}
            ownerName={session?.name || "Owner"}
            isMigrationLocked={isMigrationLocked}
            onCreateWarehouse={handleCreateWarehouse}
            onReceiveStock={handleReceiveWarehouseStock}
            onTransferStock={handleTransferWarehouseStock}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeTab === "settings" && isOwner && (
        <TabBoundary tabName="Store & Team" key="settings">
          <StoreSettingsTab
            organizationId={organization?.id}
            organizationName={organization?.name}
            businessDetails={data?.businessDetails}
            taxConfig={taxConfig}
            receiptFooter={receiptFooter}
            categories={categories}
            onSaveBusinessDetails={onSaveBusinessDetails}
            onSaveSupermarketConfig={(cfg) => {
              mutate(
                (prev) => ({
                  ...prev,
                  settings: {
                    ...prev?.settings,
                    supermarketTaxConfig: cfg.taxConfig,
                    supermarketReceiptFooter: cfg.receiptFooter,
                    supermarketCategories: cfg.categories,
                  },
                }),
                "Updated Supermarket Settings",
                `Tax mode: ${cfg.taxConfig.taxMode}`,
              );
              showToast?.("Supermarket configuration saved.");
            }}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeBranchId === "main" ? (
        <TabBoundary tabName="Supermarket Main features">
          <Suspense fallback={null}><MainBranchExtensions branchId={activeBranchId} /></Suspense>
        </TabBoundary>
      ) : (
        <TabBoundary tabName="Supermarket sub-branch features">
          <Suspense fallback={null}><SubBranchExtensions branchId={activeBranchId} /></Suspense>
        </TabBoundary>
      )}

      <ReceiptModal
        sale={receiptSale}
        companyName={organization?.name}
        businessDetails={data?.businessDetails}
        receiptFooter={receiptFooter}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
}
