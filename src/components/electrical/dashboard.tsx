import { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Zap,
  Package,
  FileText,
  ShoppingCart,
  Receipt,
  Wallet,
  Settings,
  Boxes,
  AlertTriangle,
} from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../lib/helpers";
import { DEFAULT_EXPENSE_CATEGORIES } from "../../lib/storage";
import { supabase } from "../../lib/supabaseClient";
import type {
  ElectricalBankDeposit,
  ElectricalDebtPayment,
  ElectricalExpense,
  ElectricalProduct,
  ElectricalQuote,
  ElectricalSaleRecord,
  ElectricalTabId,
} from "./types";
import {
  computeElectricalInventoryValuation,
  deductElectricalStock,
  getElectricalProductsForBranch,
  roundMoney,
  roundQty,
  saveElectricalProductsForBranch,
} from "./engine";
import { ElectricalPosTab } from "./pos/ElectricalPosTab";
import { ElectricalInventoryTab } from "./inventory/ElectricalInventoryTab";
import { ElectricalStockPage } from "./inventory/ElectricalStockPage";
import { ElectricalQuotesCashbookTab } from "./cashbook/ElectricalQuotesCashbookTab";
import { ElectricalSettingsTab } from "./settings/ElectricalSettingsTab";
import { ElectricalReceiptModal } from "./receipts/ElectricalReceiptModal";
import { BranchReportView, BranchTransferDesk, type BranchStockTransfer } from "../common/BranchOperations";

const DEFAULT_ELECTRICAL_CATEGORIES = [
  "Cables & Wires",
  "Breakers & DBs",
  "Switches & Sockets",
  "Lighting & LED",
  "Solar & Inverters",
  "Conduit & Trunking",
  "Earthing & Surge",
  "Tools & Meters",
];
const MAIN_BRANCH_ID = "main";
const ElectricalSubBranchExtensions = lazy(
  () => import("./branches/sub-branch/ElectricalSubBranchExtensions"),
);
const ElectricalMainBranchExtensions = lazy(
  () => import("./branches/main/ElectricalMainBranchExtensions"),
);
type ElectricalBranchAccess = {
  branch_id: string;
  branch_role: string;
  branch_name?: string;
};

function readCachedElectricalBranchAccess(key: string): ElectricalBranchAccess[] | null {
  if (typeof window === "undefined" || !key) return null;
  try {
    const value = window.localStorage.getItem(key);
    if (!value) return null;
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item) =>
      item && typeof item.branch_id === "string" && typeof item.branch_role === "string",
    );
  } catch {
    return null;
  }
}

function saveBranchProducts(
  prev: Record<string, any>,
  branchId: string,
  branchProducts: ElectricalProduct[],
) {
  const catalog: ElectricalProduct[] = Array.isArray(prev.settings?.electricalProducts)
    ? prev.settings.electricalProducts
    : [];
  const nextCatalog = saveElectricalProductsForBranch(catalog, branchProducts, branchId, MAIN_BRANCH_ID);
  return {
    ...prev,
    settings: { ...prev.settings, electricalProducts: nextCatalog },
  };
}

class TabBoundary extends Component<
  { tabName: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Electrical tab "${this.props.tabName}" crashed:`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-950 dark:text-amber-100 space-y-2"
        >
          <p className="font-bold">The {this.props.tabName} view ran into a display error.</p>
          <p>Other tabs and saved company records were not affected.</p>
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="px-3 py-1.5 rounded-lg bg-[#0B3B45] text-white text-xs font-semibold"
          >
            Retry view
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface ElectricalShopDashboardProps {
  data?: Record<string, any>;
  mutate?: (
    updater: (prev: Record<string, any>) => Record<string, any>,
    action: string,
    detail?: string,
  ) => void | boolean | Promise<void | boolean>;
  session?: { name?: string; role?: string; userId?: string };
  organization?: { id?: string; name?: string; role?: string } | null;
  syncStatus?: string;
  activeSection?: ElectricalTabId;
  onSectionChange?: (tab: ElectricalTabId) => void;
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

export function ElectricalShopDashboard({
  data = {},
  mutate,
  session = { name: "Staff", role: "cashier" },
  organization = null,
  syncStatus = "idle",
  activeSection,
  onSectionChange,
  onSaveBusinessDetails,
  showToast = () => {},
}: ElectricalShopDashboardProps) {
  const workspaceRole = String(session?.role || "cashier").toLowerCase();
  const userName = session?.name || "Staff";
  const isOwner = workspaceRole === "owner";
  const registeredBranches = Array.isArray(data?.settings?.workspaceBranches)
    ? data.settings.workspaceBranches.filter((branch: any) => branch?.id && branch?.status === "active")
    : [];
  const [paidBranchSlots, setPaidBranchSlots] = useState(0);
  const [branchAccess, setBranchAccess] = useState<ElectricalBranchAccess[]>([]);
  const [branchAccessStatus, setBranchAccessStatus] = useState<"loading" | "ready" | "offline" | "error">("loading");
  useEffect(() => {
    let active = true;
    const loadBranchAccess = async () => {
      if (!organization?.id || !supabase) {
        setPaidBranchSlots(0);
        return;
      }
      try {
        const { data: entitlement, error } = await supabase.rpc(
          "get_workspace_branch_entitlement",
          { p_organization_id: organization.id, p_product_id: "electrical-shop" },
        );
        if (!active) return;
        const row = Array.isArray(entitlement) ? entitlement[0] : entitlement;
        setPaidBranchSlots(error ? 0 : Math.max(0, Number(row?.paid_branch_count) || 0));
      } catch {
        if (active) setPaidBranchSlots(0);
      }
    };
    void loadBranchAccess();
    return () => { active = false; };
  }, [organization?.id]);
  useEffect(() => {
    let active = true;
    const cacheKey = organization?.id && session?.userId
      ? `electrical-branch-access:${organization.id}:${session.userId}`
      : "";
    const loadBranchRoles = async () => {
      if (!organization?.id) {
        setBranchAccess([]);
        setBranchAccessStatus("error");
        return;
      }

      const applyCachedBranchAccess = () => {
        const cached = readCachedElectricalBranchAccess(cacheKey);
        if (!active) return;
        if (cached) {
          setBranchAccess(cached);
          setBranchAccessStatus("offline");
        } else {
          setBranchAccess([]);
          setBranchAccessStatus("error");
        }
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        applyCachedBranchAccess();
        return;
      }
      if (!supabase) {
        setBranchAccess([]);
        setBranchAccessStatus("error");
        return;
      }

      setBranchAccessStatus("loading");
      try {
        const { data: roles, error } = await supabase.rpc(
          "get_my_electrical_branch_access",
          { p_organization_id: organization.id },
        );
        if (!active) return;
        if (error || !Array.isArray(roles)) {
          if (typeof navigator !== "undefined" && !navigator.onLine) applyCachedBranchAccess();
          else {
            setBranchAccess([]);
            setBranchAccessStatus("error");
          }
          return;
        }
        const nextAccess = roles
          .filter((role: any) => role?.branch_id && role?.branch_role)
          .map((role: any) => ({
            branch_id: String(role.branch_id),
            branch_role: String(role.branch_role),
            ...(role.branch_name ? { branch_name: String(role.branch_name) } : {}),
          }));
        setBranchAccess(nextAccess);
        setBranchAccessStatus("ready");
        try {
          if (cacheKey) window.localStorage.setItem(cacheKey, JSON.stringify(nextAccess));
        } catch {
          // The online branch list still works when browser storage is unavailable.
        }
      } catch {
        if (!active) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) applyCachedBranchAccess();
        else {
          setBranchAccess([]);
          setBranchAccessStatus("error");
        }
      }
    };
    void loadBranchRoles();
    const handleOnline = () => { void loadBranchRoles(); };
    const handleFocus = () => {
      if (typeof navigator === "undefined" || navigator.onLine) void loadBranchRoles();
    };
    const handleOffline = () => {
      const cached = readCachedElectricalBranchAccess(cacheKey);
      if (!active) return;
      if (cached) {
        setBranchAccess(cached);
        setBranchAccessStatus("offline");
      } else {
        setBranchAccess([]);
        setBranchAccessStatus("error");
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleFocus);
    };
  }, [organization?.id, session?.userId, workspaceRole]);
  const branchLimit = 1 + paidBranchSlots;
  const allowedBranchIds = new Set(branchAccess.map((access) => access.branch_id));
  const branchOptions = [
    ...(isOwner || allowedBranchIds.has(MAIN_BRANCH_ID)
      ? [{ id: MAIN_BRANCH_ID, name: `${data?.businessDetails?.name || organization?.name || "Main shop"} · Main location` }]
      : []),
    ...registeredBranches
      .slice(0, branchLimit)
      .filter((branch: any) => isOwner || allowedBranchIds.has(String(branch.id)))
      .map((branch: any) => ({ id: String(branch.id), name: String(branch.name) })),
  ];

  const [internalTab, setInternalTab] = useState<ElectricalTabId>("pos");
  const branchSelectionKey = `electrical-active-branch:${organization?.id || "local"}:${session?.userId || "unknown-user"}`;
  const [selectedBranchId, setSelectedBranchId] = useState(() =>
    typeof window === "undefined"
      ? MAIN_BRANCH_ID
      : window.sessionStorage.getItem(branchSelectionKey) || MAIN_BRANCH_ID,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedBranchId = window.sessionStorage.getItem(branchSelectionKey);
    setSelectedBranchId(savedBranchId || MAIN_BRANCH_ID);
  }, [branchSelectionKey]);
  const activeBranchId = branchOptions.some((branch) => branch.id === selectedBranchId)
    ? selectedBranchId
    : branchOptions[0]?.id || MAIN_BRANCH_ID;
  const activeBranch = branchOptions.find((branch) => branch.id === activeBranchId);
  const activeLocationName = activeBranchId === MAIN_BRANCH_ID
    ? data?.businessDetails?.name || organization?.name || "Main shop"
    : activeBranch?.name || "Sub-branch";
  const userRole = isOwner
    ? "owner"
    : branchAccess.find((access) => access.branch_id === activeBranchId)?.branch_role || workspaceRole;
  const isCashierOnly = userRole === "cashier";
  const isDriverOnly = userRole === "driver";
  const canManageShop = userRole === "owner" || userRole === "manager";
  const allowedElectricalTabs: ElectricalTabId[] = isDriverOnly
    ? ["pos"]
    : isCashierOnly
      ? ["pos", "quotes", "sales", "cashbook"]
      : ["pos", "inventory", "stock", "quotes", "sales", "cashbook", "reports", "settings", ...(isOwner ? ["transfers" as const] : [])];
  const requestedTab = activeSection || internalTab;
  const currentTab: ElectricalTabId = allowedElectricalTabs.includes(requestedTab)
    ? requestedTab
    : "pos";
  useEffect(() => {
    if (!isOwner || requestedTab !== "transfers" || activeBranchId === MAIN_BRANCH_ID) return;
    setSelectedBranchId(MAIN_BRANCH_ID);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(branchSelectionKey, MAIN_BRANCH_ID);
    }
  }, [activeBranchId, branchSelectionKey, isOwner, requestedTab]);

  const [receiptSale, setReceiptSale] = useState<ElectricalSaleRecord | null>(null);
  useEffect(() => {
    if (!receiptSale) return;
    const receiptBranchId = receiptSale.branchId || MAIN_BRANCH_ID;
    if (activeBranchId !== receiptBranchId) {
      setReceiptSale(null);
      return;
    }
    if (!isOwner) {
      const stillAllowed =
        (branchAccessStatus === "ready" || branchAccessStatus === "offline") &&
        branchAccess.some((access) => access.branch_id === receiptBranchId);
      if (!stillAllowed) setReceiptSale(null);
    }
  }, [isOwner, receiptSale, branchAccessStatus, branchAccess, activeBranchId]);

  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const catalog: ElectricalProduct[] = useMemo(
    () => Array.isArray(data?.settings?.electricalProducts)
      ? data.settings.electricalProducts
      : [],
    [data?.settings?.electricalProducts],
  );
  const products: ElectricalProduct[] = useMemo(
    () => getElectricalProductsForBranch(catalog, activeBranchId, MAIN_BRANCH_ID),
    [catalog, activeBranchId],
  );
  const intake: Array<Record<string, unknown>> = useMemo(
    () => (Array.isArray(data?.intake) ? data.intake : [])
      .filter((record: any) => String(record.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.intake, activeBranchId],
  );
  const quotes: ElectricalQuote[] = useMemo(
    () => (Array.isArray(data?.settings?.electricalQuotes) ? data.settings.electricalQuotes : [])
      .filter((quote: ElectricalQuote) => (quote.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.settings?.electricalQuotes, activeBranchId],
  );
  const electricalCategories: string[] = Array.isArray(data?.settings?.electricalCategories)
    ? data.settings.electricalCategories
    : DEFAULT_ELECTRICAL_CATEGORIES;
  const taxRatePercent = Number(data?.settings?.electricalTaxRatePercent ?? 0);
  const receiptFooter = String(
    data?.settings?.electricalReceiptFooter ??
      "Cut cables are non-returnable. Keep this receipt for serial warranty claims.",
  );

  const expenseCategories: string[] = Array.isArray(data?.expenseCategories) && data.expenseCategories.length
    ? data.expenseCategories
    : DEFAULT_EXPENSE_CATEGORIES || ["Utility & ECG", "Shop Rent", "Transport", "Miscellaneous"];

  const sales: ElectricalSaleRecord[] = useMemo(
    () => (Array.isArray(data?.sales) ? data.sales : [])
      .filter((sale: ElectricalSaleRecord) => (sale.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.sales, activeBranchId],
  );
  const debtPayments: ElectricalDebtPayment[] = useMemo(
    () => (Array.isArray(data?.debtPayments) ? data.debtPayments : [])
      .filter((payment: ElectricalDebtPayment) => (payment.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.debtPayments, activeBranchId],
  );
  const expenses: ElectricalExpense[] = useMemo(
    () => (Array.isArray(data?.expenses) ? data.expenses : [])
      .filter((expense: ElectricalExpense) => (expense.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.expenses, activeBranchId],
  );
  const bankDeposits: ElectricalBankDeposit[] = useMemo(
    () => (Array.isArray(data?.bankDeposits) ? data.bankDeposits : [])
      .filter((deposit: ElectricalBankDeposit) => (deposit.branchId || MAIN_BRANCH_ID) === activeBranchId),
    [data?.bankDeposits, activeBranchId],
  );

  const today = todayISO();

  const kpis = useMemo(() => {
    const activeTodaySales = sales.filter((s) => !s.voided && s.date === today);
    const todayRevenue = activeTodaySales.reduce((s, r) => s + Number(r.totalAmount || 0), 0);
    const todayProfit = activeTodaySales.reduce((s, r) => s + Number(r.grossProfit || 0), 0);
    const valuation = computeElectricalInventoryValuation(products);
    const openQuotesCount = quotes.filter((q) => q.status === "open").length;

    return {
      todayRevenue,
      todayProfit,
      todayReceipts: activeTodaySales.length,
      lowStockCount: valuation.lowStockCount,
      outOfStockCount: valuation.outOfStockCount,
      openQuotesCount,
    };
  }, [sales, products, quotes, today]);

  const switchTab = (tab: ElectricalTabId) => {
    if (onSectionChange) onSectionChange(tab);
    setInternalTab(tab);
  };

  const handleCompleteSale = (
    sale: ElectricalSaleRecord,
    nextProducts?: ElectricalProduct[],
    options?: { printReceipt?: boolean },
  ) => {
    if (!mutate) {
      showToast("Workspace persistence is not connected in App.jsx yet.", "warn");
      return false;
    }
    const resolvedProducts =
      nextProducts ?? deductElectricalStock(products, sale.items || []);
    const saveResult = mutate(
      (prev) => {
        const withBranchProducts = saveBranchProducts(prev, activeBranchId, resolvedProducts);
        return {
          ...withBranchProducts,
          sales: [{ ...sale, branchId: activeBranchId }, ...(prev.sales || [])],
        };
      },
      "Completed Electrical Sale",
      `${sale.receiptNo} · ${fmtGHS(sale.totalAmount)}`,
    );
    return Promise.resolve(saveResult).then((saved) => {
      if (saved === false) return false;
      if (options?.printReceipt !== false) setReceiptSale({ ...sale, branchId: activeBranchId });
      else {
        setReceiptSale(null);
        showToast(`Sale ${sale.receiptNo} saved.`, "ok");
      }
      return true;
    });
  };

  const handleSaveSingleProduct = (product: ElectricalProduct, isEdit: boolean) => {
    if (!mutate) return;
    const exists = products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? products.map((p) => (p.id === product.id ? product : p))
      : [product, ...products];

    mutate(
      (prev) => ({
        ...saveBranchProducts(prev, activeBranchId, nextProducts),
      }),
      isEdit ? "Updated Electrical Item" : "Added Electrical Item",
      `${product.name} (${product.sku})`,
    );
    showToast(isEdit ? "Electrical item updated." : "Electrical item added.");
  };

  const handleDeleteProduct = (product: ElectricalProduct) => {
    if (!mutate) return;
    const nextProducts = products.filter((p) => p.id !== product.id);
    mutate(
      (prev) => ({
        ...saveBranchProducts(prev, activeBranchId, nextProducts),
      }),
      "Deleted Electrical Item",
      `${product.name} (${product.sku})`,
    );
    showToast("Electrical item deleted.");
  };

  const handleRestockProduct = ({
    product,
    baseQtyAdded,
    displayQtyLabel,
    unitCostPerBase,
    totalCost,
    supplier,
  }: {
    product: ElectricalProduct;
    baseQtyAdded: number;
    displayQtyLabel: string;
    unitCostPerBase: number;
    totalCost: number;
    supplier: string;
  }) => {
    if (!mutate) return;
    const nextStockQty = roundQty((Number(product.stockQty) || 0) + baseQtyAdded);
    const nextCostPrice =
      unitCostPerBase > 0 ? roundMoney(unitCostPerBase) : product.costPrice;

    const nextProducts = products.map((p) =>
      p.id === product.id
        ? {
            ...p,
            stockQty: nextStockQty,
            costPrice: nextCostPrice,
            supplier: supplier || p.supplier,
          }
        : p,
    );

    const intakeEntry = {
      id: uid(),
      date: todayISO(),
      ts: new Date().toISOString(),
      productId: product.id,
      productName: product.name,
      qty: baseQtyAdded,
      qtyLabel: displayQtyLabel,
      totalCost,
      supplier,
      branchId: activeBranchId,
      receivedBy: userName,
    };

    mutate(
      (prev) => {
        const withBranchProducts = saveBranchProducts(prev, activeBranchId, nextProducts);
        return {
          ...withBranchProducts,
          intake: [intakeEntry, ...(prev.intake || [])],
        };
      },
      "Received Electrical Stock",
      `${product.name} (+${displayQtyLabel})`,
    );
    showToast(`Recorded stock intake for ${product.name}.`);
  };

  const persistBranchQuotes = async (nextQuotes: ElectricalQuote[]) => {
    if (!organization?.id || !supabase) {
      showToast("Cloud branch quote storage is unavailable.", "warn");
      return false;
    }
    const { error } = await supabase.rpc("save_electrical_branch_quotes", {
      p_organization_id: organization.id,
      p_branch_id: activeBranchId,
      p_quotes: nextQuotes.map((quote) => ({ ...quote, branchId: activeBranchId })),
    });
    if (error) {
      showToast(error.message || "Could not save quotes for this branch.", "warn");
      return false;
    }
    return true;
  };

  const handleSaveQuote = async (quote: ElectricalQuote): Promise<boolean> => {
    if (!mutate) return false;
    const nextQuotes = [
      { ...quote, branchId: activeBranchId },
      ...quotes.filter((item) => item.id !== quote.id),
    ];
    if (!(await persistBranchQuotes(nextQuotes))) return false;
    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          electricalQuotes: [
            ...(prev.settings?.electricalQuotes || []).filter(
              (item: ElectricalQuote) => (item.branchId || MAIN_BRANCH_ID) !== activeBranchId,
            ),
            ...nextQuotes,
          ],
        },
      }),
      "Saved Contractor Quote",
      `${quote.quoteNumber} · ${quote.customerName}`,
    );
    return true;
  };

  const visibleTabs: Array<{ id: ElectricalTabId; label: string; icon: typeof Zap }> = [
    { id: "pos", label: "Point of Sale", icon: ShoppingCart },
    ...(canManageShop
      ? [{ id: "inventory" as const, label: "Inventory & Reels", icon: Package }]
      : []),
    ...(canManageShop
      ? [{ id: "stock" as const, label: "Stock & Intake", icon: Boxes }]
      : []),
    ...(canManageShop
      ? [{ id: "reports" as const, label: "Branch Report", icon: FileText }]
      : []),
    ...(isOwner && activeBranchId === MAIN_BRANCH_ID
      ? [{ id: "transfers" as const, label: "Main Transfer Desk", icon: Package }]
      : []),
    ...(!isDriverOnly
      ? [
          { id: "quotes" as const, label: "Proforma Quotes", icon: FileText },
          { id: "sales" as const, label: "Sales Ledger", icon: Receipt },
          { id: "cashbook" as const, label: "Credit & Cashbook", icon: Wallet },
        ]
      : []),
    ...(canManageShop
      ? [{ id: "settings" as const, label: "Shop Settings", icon: Settings }]
      : []),
  ];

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
  const transferItems = catalog.map((product: ElectricalProduct) => ({
    id: product.id,
    productId: product.id,
    name: product.name,
    unit: product.baseUnit,
    stockByBranch: product.stockByBranch || { [MAIN_BRANCH_ID]: Number(product.stockQty) || 0 },
  }));

  const postBranchStockTransfer = (input: {
    itemId: string; fromBranchId: string; toBranchId: string; quantity: number; reference?: string; notes?: string;
  }) => {
    if (!isOwner || activeBranchId !== MAIN_BRANCH_ID || !mutate || input.fromBranchId === input.toBranchId) return;
    const item = catalog.find((product: ElectricalProduct) => product.id === input.itemId);
    const sourceStock = Number(item?.stockByBranch?.[input.fromBranchId] ?? (input.fromBranchId === MAIN_BRANCH_ID ? item?.stockQty : 0)) || 0;
    const quantity = roundQty(input.quantity);
    if (!item || quantity <= 0 || quantity > sourceStock) {
      showToast("Source branch stock is insufficient. Refresh and try again.", "warn");
      return;
    }
    const branchName = (id: string) => branchOptions.find((branch) => branch.id === id)?.name || id;
    const transfer: BranchStockTransfer = {
      id: globalThis.crypto?.randomUUID?.() || `bst-${Date.now()}`,
      productId: item.id,
      productName: item.name,
      quantity,
      unit: item.baseUnit,
      fromBranchId: input.fromBranchId,
      toBranchId: input.toBranchId,
      fromBranchName: branchName(input.fromBranchId),
      toBranchName: branchName(input.toBranchId),
      reference: input.reference,
      notes: input.notes,
      createdAt: new Date().toISOString(),
      createdByName: userName,
    };
    mutate((prev) => {
      const products = (prev.settings?.electricalProducts || []) as ElectricalProduct[];
      const current = products.find((product) => product.id === item.id);
      if (!current) return prev;
      const balances = { ...(current.stockByBranch || { [MAIN_BRANCH_ID]: Number(current.stockQty) || 0 }) };
      if ((Number(balances[input.fromBranchId]) || 0) < quantity) return prev;
      balances[input.fromBranchId] = roundQty((Number(balances[input.fromBranchId]) || 0) - quantity);
      balances[input.toBranchId] = roundQty((Number(balances[input.toBranchId]) || 0) + quantity);
      return {
        ...prev,
        settings: { ...prev.settings, electricalProducts: products.map((product) => product.id === item.id
          ? { ...product, stockByBranch: balances, stockQty: roundQty(Number(balances[MAIN_BRANCH_ID]) || 0) }
          : product) },
        branchStockTransfers: [transfer, ...(prev.branchStockTransfers || [])],
      };
    }, "Transferred Electrical Shop Branch Stock", `${item.name}: ${quantity} ${item.baseUnit}, ${transfer.fromBranchName} to ${transfer.toBranchName}`);
    showToast(`Transferred ${quantity} ${item.baseUnit} of ${item.name}.`);
  };

  if (!isOwner && branchAccessStatus !== "ready" && branchAccessStatus !== "offline") {
    return (
      <section
        role="status"
        className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <h1 className="font-bold">Branch access is unavailable</h1>
        <p className="mt-1">
          {branchAccessStatus === "loading"
            ? "Checking your Electrical Shop branch access…"
            : "Connect to the internet and retry so the workspace can verify your assigned branch."}
        </p>
      </section>
    );
  }
  if (!isOwner && branchOptions.length === 0) {
    return (
      <section
        role="status"
        className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <h1 className="font-bold">No active branch access</h1>
        <p className="mt-1">Ask the workspace owner to assign you to an active Electrical Shop branch.</p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {!mutate && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-center gap-2"
        >
          <AlertTriangle size={16} />
          <span>
            Connect props to <ElectricalShopDashboard /> in App.jsx to enable live offline/cloud sync.
          </span>
        </div>
      )}

      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B45] via-[#12505C] to-[#1C8C9E] p-5 shadow-lg shadow-[#0B3B45]/10 sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">
              Electrical workspace · {activeBranchId === MAIN_BRANCH_ID ? "Main location" : "Sub-branch"} · {userRole}
            </p>
            {branchAccessStatus === "offline" && !isOwner && (
              <p className="mb-2 text-xs font-medium text-amber-100">
                Offline · using your last synced branch access
              </p>
            )}
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {activeLocationName}
            </h1>
            <p className="mt-1 text-sm text-white/75">
              Cut-to-length cables, contractor quotes, serial warranty & cashbook
            </p>
          </div>
          {branchOptions.length > 1 && (
            <label className="min-w-48 text-xs font-semibold text-white/80">
              Active branch
              <select
                value={activeBranchId}
                onChange={(event) => {
                  const branchId = event.target.value;
                  setSelectedBranchId(branchId);
                  window.sessionStorage.setItem(branchSelectionKey, branchId);
                }}
                className="mt-1 block w-full rounded-lg border border-white/20 bg-[#0B3B45] px-3 py-2 text-sm text-white"
              >
                {branchOptions.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Today's Sales</p>
            <p className="font-mono text-base font-extrabold text-white">
              {fmtGHS(kpis.todayRevenue)}
            </p>
          </div>
          {!isCashierOnly && (
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Today's Profit</p>
              <p className="font-mono text-base font-extrabold text-white">
                {fmtGHS(kpis.todayProfit)}
              </p>
            </div>
          )}
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Open Quotes</p>
            <p className="font-mono text-base font-extrabold text-white">
              {kpis.openQuotesCount}
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Low Stock SKUs</p>
            <p className="font-mono text-base font-extrabold text-white">
              {kpis.lowStockCount + kpis.outOfStockCount}
            </p>
          </div>
        </div>
      </header>

      <nav
        aria-label="Electrical workspace pages"
        className="flex gap-2 overflow-x-auto rounded-2xl border border-[#DDE3DA] bg-white p-2 shadow-sm dark:border-[#24363D] dark:bg-[#132025]"
      >
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = currentTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C8C9E] ${
                active
                  ? "border-[#0B3B45] bg-[#0B3B45] text-white shadow-sm dark:border-[#1C8C9E] dark:bg-[#1C8C9E]"
                  : "border-transparent bg-transparent text-[#5B6B68] hover:border-[#DDE3DA] hover:bg-[#F7F8F5] hover:text-[#0B3B45] dark:text-[#9BB0AE] dark:hover:border-[#24363D] dark:hover:bg-[#0B1417] dark:hover:text-[#EAF3F1]"
              }`}
            >
              <Icon size={15} />
              <span className="whitespace-nowrap">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Isolated Tab Views */}
      {currentTab === "pos" && (
        <TabBoundary key="pos" tabName="Counter POS">
          <ElectricalPosTab
            products={products}
            existingSales={sales}
            categories={electricalCategories}
            taxRatePercent={taxRatePercent}
            cashierName={userName}
            branchId={activeBranchId}
            isMigrationLocked={isMigrationLocked}
            onCompleteSale={handleCompleteSale}
            onSaveQuote={handleSaveQuote}
            showToast={showToast}
            organizationId={organization?.id}
          />
        </TabBoundary>
      )}

      {currentTab === "inventory" && canManageShop && (
        <TabBoundary key="inventory" tabName="Catalog & Reels">
          <ElectricalInventoryTab
            products={products}
            intake={intake}
            categories={electricalCategories}
            userName={userName}
            isMigrationLocked={isMigrationLocked}
            isOwner={isOwner}
            onSaveProduct={handleSaveSingleProduct}
            onDeleteProduct={handleDeleteProduct}
            onRestockProduct={handleRestockProduct}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {currentTab === "stock" && canManageShop && (
        <TabBoundary key="stock" tabName="Stock & Intake">
          <ElectricalStockPage
            products={products}
            intake={intake}
            isMigrationLocked={isMigrationLocked}
            onRestockProduct={handleRestockProduct}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {currentTab === "reports" && canManageShop && (
        <TabBoundary key={`reports:${activeBranchId}`} tabName="Branch Report">
          <BranchReportView branchName={activeLocationName} branchId={activeBranchId} items={reportItems} sales={sales} expenses={expenses} transfers={branchTransfers} />
        </TabBoundary>
      )}

      {currentTab === "transfers" && isOwner && activeBranchId === MAIN_BRANCH_ID && (
        <TabBoundary key="main-transfer-desk" tabName="Main Transfer Desk">
          <BranchTransferDesk branches={branchOptions} items={transferItems} transfers={branchTransfers} locked={isMigrationLocked} onTransfer={postBranchStockTransfer} />
        </TabBoundary>
      )}
      {currentTab === "transfers" && (!isOwner || activeBranchId !== MAIN_BRANCH_ID) && (
        <section role="alert" className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 text-sm text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-100"><h2 className="font-bold">Main-only transfer desk</h2><p className="mt-1">Select Main as the active branch to post or review cross-branch stock transfers.</p></section>
      )}

      {(currentTab === "quotes" ||
        currentTab === "sales" ||
        currentTab === "cashbook") && (
        <TabBoundary key="cashbook" tabName="Quotes & Cashbook">
          <ElectricalQuotesCashbookTab
            products={products}
            quotes={quotes}
            sales={sales}
            debtPayments={debtPayments}
            expenses={expenses}
            bankDeposits={bankDeposits}
            expenseCategories={expenseCategories}
            taxRatePercent={taxRatePercent}
            businessDetails={data?.businessDetails}
            userRole={userRole}
            userName={userName}
            branchId={activeBranchId}
            isMigrationLocked={isMigrationLocked}
            activeView={currentTab}
            onViewChange={switchTab}
            onSaveQuotes={async (nextQuotes, action, detail) => {
              if (!mutate) return false;
              if (!(await persistBranchQuotes(nextQuotes))) return false;
              mutate(
                (prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    electricalQuotes: [
                      ...(prev.settings?.electricalQuotes || []).filter(
                        (quote: ElectricalQuote) => (quote.branchId || MAIN_BRANCH_ID) !== activeBranchId,
                      ),
                      ...nextQuotes.map((quote) => ({ ...quote, branchId: activeBranchId })),
                    ],
                  },
                }),
                action,
                detail,
              );
              return true;
            }}
            onConvertQuoteToSale={async ({ nextQuotes, nextProducts, sale }) => {
              if (!mutate) return false;
              if (!(await persistBranchQuotes(nextQuotes))) return false;
              mutate(
                (prev) => {
                  const withBranchProducts = saveBranchProducts(prev, activeBranchId, nextProducts);
                  return {
                    ...withBranchProducts,
                    sales: [{ ...sale, branchId: sale.branchId || activeBranchId }, ...(prev.sales || [])],
                    settings: {
                      ...withBranchProducts.settings,
                      electricalQuotes: [
                        ...(withBranchProducts.settings?.electricalQuotes || []).filter(
                          (quote: ElectricalQuote) => (quote.branchId || MAIN_BRANCH_ID) !== activeBranchId,
                        ),
                        ...nextQuotes.map((quote) => ({ ...quote, branchId: quote.branchId || activeBranchId })),
                      ],
                    },
                  };
                },
                "Converted Proforma Quote to Sale",
                `${sale.receiptNo} · ${fmtGHS(sale.totalAmount)}`,
              );
              return true;
            }}
            onVoidSale={({ saleId, nextProducts, voidReason, voidedBy, voidedAt }) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...saveBranchProducts(prev, activeBranchId, nextProducts),
                  sales: (prev.sales || []).map((s: ElectricalSaleRecord) =>
                    s.id === saleId
                      ? { ...s, voided: true, voidReason, voidedBy, voidedAt }
                      : s,
                  ),
                }),
                "Voided Electrical Sale",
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
                "Recorded Credit Repayment",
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
                "Recorded Shop Expense",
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
                "Recorded Bank Deposit",
                `${deposit.bankName} · ${fmtGHS(deposit.amount)}`,
              );
            }}
            onViewReceipt={setReceiptSale}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {currentTab === "settings" && canManageShop && (
        <TabBoundary key="settings" tabName="Shop & Tax Settings">
          <ElectricalSettingsTab
            businessDetails={data?.businessDetails}
            taxRatePercent={taxRatePercent}
            receiptFooter={receiptFooter}
            electricalCategories={electricalCategories}
            expenseCategories={expenseCategories}
            organization={organization}
            userRole={userRole}
            isMigrationLocked={isMigrationLocked}
            onSaveBusinessDetails={onSaveBusinessDetails}
            onSaveElectricalSettings={(updates, auditTitle, auditDetail) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  expenseCategories: updates.expenseCategories ?? prev.expenseCategories,
                  settings: {
                    ...prev.settings,
                    ...(updates.electricalTaxRatePercent !== undefined
                      ? { electricalTaxRatePercent: updates.electricalTaxRatePercent }
                      : {}),
                    ...(updates.electricalReceiptFooter !== undefined
                      ? { electricalReceiptFooter: updates.electricalReceiptFooter }
                      : {}),
                    ...(updates.electricalCategories !== undefined
                      ? { electricalCategories: updates.electricalCategories }
                      : {}),
                  },
                }),
                auditTitle,
                auditDetail,
              );
            }}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeBranchId === MAIN_BRANCH_ID ? (
        <TabBoundary key="main-branch-extensions" tabName="Main branch features">
          <Suspense fallback={null}>
            <ElectricalMainBranchExtensions branchId={MAIN_BRANCH_ID} />
          </Suspense>
        </TabBoundary>
      ) : (
        <TabBoundary key={`sub-branch-extensions:${activeBranchId}`} tabName="Sub-branch features">
          <Suspense fallback={null}>
            <ElectricalSubBranchExtensions branchId={activeBranchId} />
          </Suspense>
        </TabBoundary>
      )}

      {receiptSale && (
        <ElectricalReceiptModal
          sale={receiptSale}
          businessDetails={data?.businessDetails}
          receiptFooter={receiptFooter}
          onClose={() => setReceiptSale(null)}
        />
      )}
    </div>
  );
}
