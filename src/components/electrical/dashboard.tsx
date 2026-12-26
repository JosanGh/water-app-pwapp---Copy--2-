import { Component, useMemo, useState, type ReactNode } from "react";
import {
  Zap,
  Package,
  FileText,
  ShoppingCart,
  Receipt,
  Wallet,
  Settings,
  AlertTriangle,
} from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../lib/helpers";
import { DEFAULT_EXPENSE_CATEGORIES } from "../../lib/storage";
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
  roundMoney,
  roundQty,
} from "./engine";
import { ElectricalPosTab } from "./pos/ElectricalPosTab";
import { ElectricalInventoryTab } from "./inventory/ElectricalInventoryTab";
import { ElectricalQuotesCashbookTab } from "./cashbook/ElectricalQuotesCashbookTab";
import { ElectricalSettingsTab } from "./settings/ElectricalSettingsTab";
import { ElectricalReceiptModal } from "./receipts/ElectricalReceiptModal";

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
  ) => void;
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
  const userRole = String(session?.role || "cashier").toLowerCase();
  const userName = session?.name || "Staff";
  const isCashierOnly = userRole === "cashier";
  const isDriverOnly = userRole === "driver";
  const isOwner = userRole === "owner";
  const canManageShop = userRole === "owner" || userRole === "manager";
  const intake: Array<Record<string, unknown>> = Array.isArray(data?.intake)
    ? data.intake
    : [];

  const [internalTab, setInternalTab] = useState<ElectricalTabId>("pos");
  const currentTab: ElectricalTabId = isDriverOnly
    ? "pos"
    : isCashierOnly
    ? activeSection === "cashbook"
      ? "cashbook"
      : activeSection || internalTab === "pos" || internalTab === "cashbook"
        ? (activeSection || internalTab)
        : "pos"
    : activeSection || internalTab;

  const [receiptSale, setReceiptSale] = useState<ElectricalSaleRecord | null>(null);

  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const products: ElectricalProduct[] = useMemo(
    () =>
      Array.isArray(data?.settings?.electricalProducts)
        ? data.settings.electricalProducts
        : [],
    [data?.settings?.electricalProducts],
  );
  const quotes: ElectricalQuote[] = useMemo(
    () =>
      Array.isArray(data?.settings?.electricalQuotes)
        ? data.settings.electricalQuotes
        : [],
    [data?.settings?.electricalQuotes],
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
    () => (Array.isArray(data?.sales) ? data.sales : []),
    [data?.sales],
  );
  const debtPayments: ElectricalDebtPayment[] = useMemo(
    () => (Array.isArray(data?.debtPayments) ? data.debtPayments : []),
    [data?.debtPayments],
  );
  const expenses: ElectricalExpense[] = useMemo(
    () => (Array.isArray(data?.expenses) ? data.expenses : []),
    [data?.expenses],
  );
  const bankDeposits: ElectricalBankDeposit[] = useMemo(
    () => (Array.isArray(data?.bankDeposits) ? data.bankDeposits : []),
    [data?.bankDeposits],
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
  ) => {
    if (!mutate) {
      showToast("Workspace persistence is not connected in App.jsx yet.", "warn");
      return;
    }
    const resolvedProducts =
      nextProducts ?? deductElectricalStock(products, sale.items || []);
    mutate(
      (prev) => ({
        ...prev,
        sales: [sale, ...(prev.sales || [])],
        settings: {
          ...prev.settings,
          electricalProducts: resolvedProducts,
        },
      }),
      "Completed Electrical Sale",
      `${sale.receiptNo} · ${fmtGHS(sale.totalAmount)}`,
    );
    setReceiptSale(sale);
  };

  const handleSaveSingleProduct = (product: ElectricalProduct, isEdit: boolean) => {
    if (!mutate) return;
    const exists = products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? products.map((p) => (p.id === product.id ? product : p))
      : [product, ...products];

    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          electricalProducts: nextProducts,
        },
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
        ...prev,
        settings: {
          ...prev.settings,
          electricalProducts: nextProducts,
        },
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
      receivedBy: userName,
    };

    mutate(
      (prev) => ({
        ...prev,
        intake: [intakeEntry, ...(prev.intake || [])],
        settings: {
          ...prev.settings,
          electricalProducts: nextProducts,
        },
      }),
      "Received Electrical Stock",
      `${product.name} (+${displayQtyLabel})`,
    );
    showToast(`Recorded stock intake for ${product.name}.`);
  };

  const handleSaveQuote = (quote: ElectricalQuote) => {
    if (!mutate) return;
    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          electricalQuotes: [quote, ...(prev.settings?.electricalQuotes || [])],
        },
      }),
      "Saved Contractor Quote",
      `${quote.quoteNumber} · ${quote.customerName}`,
    );
  };

  const visibleTabs: Array<{ id: ElectricalTabId; label: string; icon: typeof Zap }> = [
    { id: "pos", label: "Point of Sale", icon: ShoppingCart },
    ...(canManageShop
      ? [{ id: "inventory" as const, label: "Inventory & Reels", icon: Package }]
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

  return (
    <div className="space-y-5">
      {!mutate && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-center gap-2"
        >
          <AlertTriangle size={16} />
          <span>
            Connect props to &lt;ElectricalShopDashboard /&gt; in App.jsx to enable live offline/cloud sync.
          </span>
        </div>
      )}

      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B45] via-[#12505C] to-[#1C8C9E] p-5 shadow-lg shadow-[#0B3B45]/10 sm:p-6">
        <div className="mb-5">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">
            Electrical workspace
          </p>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {data?.businessDetails?.name || organization?.name || "Electrical Shop"}
          </h1>
          <p className="mt-1 text-sm text-white/75">
            Cut-to-length cables, contractor quotes, serial warranty &amp; cashbook
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Today&apos;s Sales</p>
            <p className="font-mono text-base font-extrabold text-white">
              {fmtGHS(kpis.todayRevenue)}
            </p>
          </div>
          {!isCashierOnly && (
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65">Today&apos;s Profit</p>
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
            <p
              className="font-mono text-base font-extrabold text-white"
            >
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
            categories={electricalCategories}
            taxRatePercent={taxRatePercent}
            cashierName={userName}
            isMigrationLocked={isMigrationLocked}
            onCompleteSale={handleCompleteSale}
            onSaveQuote={handleSaveQuote}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {currentTab === "inventory" && !isCashierOnly && (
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
            isMigrationLocked={isMigrationLocked}
            activeView={currentTab}
            onViewChange={switchTab}
            onSaveQuotes={(nextQuotes, action, detail) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  settings: { ...prev.settings, electricalQuotes: nextQuotes },
                }),
                action,
                detail,
              );
            }}
            onConvertQuoteToSale={({ nextQuotes, nextProducts, sale }) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  sales: [sale, ...(prev.sales || [])],
                  settings: {
                    ...prev.settings,
                    electricalQuotes: nextQuotes,
                    electricalProducts: nextProducts,
                  },
                }),
                "Converted Proforma Quote to Sale",
                `${sale.receiptNo} · ${fmtGHS(sale.totalAmount)}`,
              );
            }}
            onVoidSale={({ saleId, nextProducts, voidReason, voidedBy, voidedAt }) => {
              if (!mutate) return;
              mutate(
                (prev) => ({
                  ...prev,
                  sales: (prev.sales || []).map((s: ElectricalSaleRecord) =>
                    s.id === saleId
                      ? { ...s, voided: true, voidReason, voidedBy, voidedAt }
                      : s,
                  ),
                  settings: {
                    ...prev.settings,
                    electricalProducts: nextProducts,
                  },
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
                  debtPayments: [payment, ...(prev.debtPayments || [])],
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
                  expenses: [expense, ...(prev.expenses || [])],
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
                  bankDeposits: [deposit, ...(prev.bankDeposits || [])],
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

      {currentTab === "settings" && !isCashierOnly && (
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
