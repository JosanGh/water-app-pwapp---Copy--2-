import {
  Component,
  useCallback,
  useMemo,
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
} from "lucide-react";
import { fmtGHS, todayISO, uid } from "../../lib/helpers";
import {
  analyzeInventory,
  applySaleToProducts,
  DEFAULT_TAX_CONFIG,
  restoreSaleToProducts,
  roundMoney,
  roundQty,
} from "./engine";
import { ReceiptModal } from "./ReceiptModal";
import { PosRegisterTab } from "./pos/PosRegisterTab";
import { InventoryTab } from "./inventory/InventoryTab";
import { CashbookTab } from "./cashbook/CashbookTab";
import { ShiftReportsTab } from "./reports/ShiftReportsTab";
import { StoreSettingsTab } from "./settings/StoreSettingsTab";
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
  ) => void;
  session?: { id?: string; name?: string; role?: string };
  organization?: { id?: string; name?: string; role?: string };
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
  mutate,
  session = {},
  organization = {},
  syncStatus = "idle",
  showToast,
  onSaveBusinessDetails,
  activeSection,
  onSectionChange,
}: SupermarketDashboardProps) {
  const role = String(session?.role || organization?.role || "cashier").toLowerCase();
  const isOwner = role === "owner";
  const canManageInventory = role === "owner" || role === "manager";
  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const availableTabs = useMemo(
    () => [
      { id: "pos", label: "POS Checkout", icon: ShoppingCart },
      ...(canManageInventory
        ? [
            { id: "inventory", label: "Inventory & Expiry", icon: Package },
            { id: "reports", label: "Z-Report & Profit", icon: BarChart3 },
          ]
        : []),
      { id: "cashbook", label: "Sales & Cashbook", icon: Receipt },
      ...(isOwner
        ? [{ id: "settings", label: "Store & Team", icon: Settings2 }]
        : []),
    ],
    [canManageInventory, isOwner],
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

  const products: SupermarketProduct[] = useMemo(
    () =>
      Array.isArray(data?.settings?.supermarketProducts)
        ? data.settings.supermarketProducts
        : [],
    [data?.settings?.supermarketProducts],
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
      Array.isArray(data?.settings?.supermarketShifts)
        ? data.settings.supermarketShifts
        : [],
    [data?.settings?.supermarketShifts],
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

  const sales: SupermarketSale[] = useMemo(
    () => (Array.isArray(data?.sales) ? data.sales : []),
    [data?.sales],
  );
  const intake = useMemo(
    () => (Array.isArray(data?.intake) ? data.intake : []),
    [data?.intake],
  );
  const debtPayments = useMemo(
    () => (Array.isArray(data?.debtPayments) ? data.debtPayments : []),
    [data?.debtPayments],
  );
  const expenses = useMemo(
    () => (Array.isArray(data?.expenses) ? data.expenses : []),
    [data?.expenses],
  );
  const bankDeposits = useMemo(
    () => (Array.isArray(data?.bankDeposits) ? data.bankDeposits : []),
    [data?.bankDeposits],
  );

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
          settings: {
            ...prev?.settings,
            supermarketShifts: [shift, ...(prev?.settings?.supermarketShifts || [])].slice(
              0,
              60,
            ),
          },
        }),
        "Opened Supermarket Shift",
        `Float: ${fmtGHS(openingFloat)}`,
      );
      showToast?.("Register shift opened!");
    },
    [mutate, session?.id, session?.name, showToast],
  );

  const handleCloseShift = useCallback(
    (closedShift: SupermarketShift) => {
      mutate(
        (prev) => ({
          ...prev,
          settings: {
            ...prev?.settings,
            supermarketShifts: (prev?.settings?.supermarketShifts || []).map(
              (s: SupermarketShift) => (s.id === closedShift.id ? closedShift : s),
            ),
          },
        }),
        "Closed Supermarket Shift",
        `${closedShift.cashierName} · Cash variance: ${fmtGHS(closedShift.cashVariance || 0)}`,
      );
    },
    [mutate],
  );

  const handleCompleteSale = useCallback(
    (newSale: SupermarketSale) => {
      mutate(
        (prev) => {
          const list = Array.isArray(prev?.settings?.supermarketProducts)
            ? prev.settings.supermarketProducts
            : [];
          return {
            ...prev,
            sales: [newSale, ...(prev?.sales || [])],
            settings: {
              ...prev?.settings,
              supermarketProducts: applySaleToProducts(list, newSale.items),
            },
          };
        },
        "Supermarket POS Sale",
        `${newSale.receiptNo} · ${newSale.items.length} item(s) · ${fmtGHS(newSale.totalAmount)}`,
      );
      setReceiptSale(newSale);
      showToast?.(`Sale ${newSale.receiptNo} completed!`);
    },
    [mutate, showToast],
  );

  const handleVoidSale = useCallback(
    (sale: SupermarketSale) => {
      if (!isOwner) return;
      mutate(
        (prev) => {
          const list = Array.isArray(prev?.settings?.supermarketProducts)
            ? prev.settings.supermarketProducts
            : [];
          return {
            ...prev,
            sales: (prev?.sales || []).filter((s: SupermarketSale) => s.id !== sale.id),
            settings: {
              ...prev?.settings,
              supermarketProducts: restoreSaleToProducts(list, sale),
            },
          };
        },
        "Voided Supermarket Sale",
        `${sale.receiptNo || sale.id} · Stock restored`,
      );
      showToast?.("Sale voided and stock restored.");
    },
    [isOwner, mutate, showToast],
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
          return {
            ...prev,
            settings: {
              ...prev?.settings,
              supermarketProducts: isEdit
                ? list.map((p) => (p.id === product.id ? product : p))
                : [product, ...list],
            },
          };
        },
        isEdit ? "Updated Supermarket Product" : "Added Supermarket Product",
        `${product.name} (${fmtGHS(product.sellingPrice)})`,
      );
      showToast?.(isEdit ? "Product updated!" : "Product added to catalog!");
    },
    [mutate, showToast],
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
          const existingNames = new Set(
            existing.map((p) => p.name.trim().toLowerCase()),
          );
          const uniqueNew: SupermarketProduct[] = [];
          for (const item of imported) {
            const key = item.name.trim().toLowerCase();
            if (existingNames.has(key)) {
              skippedCount += 1;
            } else {
              existingNames.add(key);
              uniqueNew.push(item);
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
    [mutate, showToast],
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
          return {
            ...prev,
            intake: [intakeEntry, ...(prev?.intake || [])],
            settings: {
              ...prev?.settings,
              supermarketProducts: list.map((p) =>
                p.id === params.product.id
                  ? {
                      ...p,
                      stockQty: roundQty((Number(p.stockQty) || 0) + params.baseQtyAdded),
                      costPrice:
                        params.unitCostPerBase > 0
                          ? params.unitCostPerBase
                          : p.costPrice,
                      expiryDate: params.expiryDate || p.expiryDate,
                    }
                  : p,
              ),
            },
          };
        },
        "Supermarket Restock",
        `+${params.displayQtyLabel} ${params.product.name} (${fmtGHS(params.totalCost)})`,
      );
      showToast?.(`Restocked +${params.displayQtyLabel} ${params.product.name}`);
    },
    [mutate, session?.name, showToast],
  );

  return (
    <div className="space-y-5">
      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B45] via-[#12505C] to-[#1C8C9E] p-5 text-white shadow-lg shadow-[#0B3B45]/10 sm:p-6">
        <div className="mb-5">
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
        <TabBoundary tabName="POS Checkout" key="pos">
          <PosRegisterTab
            products={products}
            categories={categories}
            taxConfig={taxConfig}
            activeShift={activeShift}
            cashierName={session?.name || "Cashier"}
            isMigrationLocked={isMigrationLocked}
            onOpenShift={handleOpenShift}
            onCompleteSale={handleCompleteSale}
            showToast={showToast}
          />
        </TabBoundary>
      )}

      {activeTab === "inventory" && canManageInventory && (
        <TabBoundary tabName="Inventory & Expiry" key="inventory">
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
        <TabBoundary tabName="Sales & Cashbook" key="cashbook">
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
                  debtPayments: [entry, ...(prev?.debtPayments || [])],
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
                  expenses: [entry, ...(prev?.expenses || [])],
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
                  bankDeposits: [entry, ...(prev?.bankDeposits || [])],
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
        <TabBoundary tabName="Z-Report & Profit" key="reports">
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
