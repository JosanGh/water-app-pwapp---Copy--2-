import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  ShoppingCart,
  Package,
  Receipt,
  BarChart3,
  Settings2,
  Plus,
  Minus,
  Trash2,
  Search,
  Printer,
  AlertTriangle,
  ArrowUpDown,
  Wallet,
  Banknote,
  Users,
  Copy,
  Check,
} from "lucide-react";
import { fmt, fmtGHS, todayISO, uid } from "../../lib/helpers";
import { createOrganizationInvite } from "../../lib/supabaseClient";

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

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

function daysUntil(isoDate) {
  if (!isoDate) return null;
  const target = Date.parse(`${isoDate}T12:00:00`);
  if (!Number.isFinite(target)) return null;
  const today = Date.parse(`${todayISO()}T12:00:00`);
  return Math.round((target - today) / 86_400_000);
}

const ReceiptModal = memo(function ReceiptModal({
  sale,
  companyName,
  businessDetails,
  receiptFooter,
  onClose,
}) {
  if (!sale) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white text-[#16211F] p-5 shadow-2xl space-y-4">
        <div id="printable-receipt" className="space-y-3 text-xs font-mono">
          <div className="text-center border-b border-dashed border-gray-400 pb-2">
            <p className="font-bold text-sm uppercase">
              {businessDetails?.name || companyName || "Supermarket"}
            </p>
            {businessDetails?.address && <p>{businessDetails.address}</p>}
            {businessDetails?.phone && <p>Tel: {businessDetails.phone}</p>}
            {businessDetails?.tin && <p>TIN: {businessDetails.tin}</p>}
          </div>

          <div className="flex justify-between text-[11px]">
            <span>Receipt: {sale.receiptNo || sale.id}</span>
            <span>{sale.date}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>Cashier: {sale.cashierName || "Staff"}</span>
            <span>Pay: {sale.method}</span>
          </div>
          {sale.customerName && (
            <p className="text-[11px]">Customer: {sale.customerName}</p>
          )}

          <table className="w-full border-t border-b border-dashed border-gray-400 py-1 text-[11px]">
            <thead>
              <tr className="text-left border-b border-gray-200">
                <th className="py-1">Item</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {(sale.items || []).map((item, idx) => (
                <tr key={item.productId || idx}>
                  <td className="py-1 pr-1">{item.name}</td>
                  <td className="py-1 text-right">
                    {item.qty}x{fmt(item.unitPrice)}
                  </td>
                  <td className="py-1 text-right">{fmt(item.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{fmtGHS(sale.subtotal)}</span>
            </div>
            {Number(sale.discount) > 0 && (
              <div className="flex justify-between">
                <span>Discount</span>
                <span>-{fmtGHS(sale.discount)}</span>
              </div>
            )}
            {Number(sale.taxAmount) > 0 && (
              <div className="flex justify-between">
                <span>VAT / Tax</span>
                <span>{fmtGHS(sale.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm border-t border-dashed border-gray-400 pt-1">
              <span>TOTAL</span>
              <span>{fmtGHS(sale.totalAmount)}</span>
            </div>
            {Number(sale.cashAmount) > 0 && (
              <div className="flex justify-between">
                <span>Cash Paid</span>
                <span>{fmtGHS(sale.cashAmount)}</span>
              </div>
            )}
            {Number(sale.momoAmount) > 0 && (
              <div className="flex justify-between">
                <span>MoMo Paid</span>
                <span>{fmtGHS(sale.momoAmount)}</span>
              </div>
            )}
            {Number(sale.balanceDue) > 0 && (
              <div className="flex justify-between font-bold text-red-700">
                <span>Credit Balance Due</span>
                <span>{fmtGHS(sale.balanceDue)}</span>
              </div>
            )}
          </div>

          <p className="text-center text-[10px] pt-2 border-t border-dashed border-gray-400">
            {receiptFooter || "Thank you for shopping with us!"}
          </p>
        </div>

        <div className="flex gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary flex-1"
          >
            <Printer size={15} /> Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#DDE3DA] text-sm font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
});

export function SupermarketDashboard({
  data = {},
  mutate,
  session = {},
  organization = {},
  syncStatus = "idle",
  showToast,
  onSaveBusinessDetails,
}) {
  const role = String(session?.role || organization?.role || "cashier").toLowerCase();
  const isOwner = role === "owner";
  const canManageInventory = role === "owner" || role === "manager";
  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  const availableTabs = useMemo(() => {
    const tabs = [
      { id: "pos", label: "POS Checkout", icon: ShoppingCart },
      ...(canManageInventory
        ? [
            { id: "inventory", label: "Inventory & Expiry", icon: Package },
            { id: "reports", label: "Overview & Reports", icon: BarChart3 },
          ]
        : []),
      { id: "cashbook", label: "Sales & Cashbook", icon: Receipt },
      ...(isOwner
        ? [{ id: "settings", label: "Store & Team", icon: Settings2 }]
        : []),
    ];
    return tabs;
  }, [canManageInventory, isOwner]);

  const [activeTab, setActiveTab] = useState("pos");
  const [receiptSale, setReceiptSale] = useState(null);

  const products = useMemo(
    () =>
      Array.isArray(data?.settings?.supermarketProducts)
        ? data.settings.supermarketProducts
        : [],
    [data?.settings?.supermarketProducts],
  );
  const categories = useMemo(
    () =>
      Array.isArray(data?.settings?.supermarketCategories) &&
      data.settings.supermarketCategories.length > 0
        ? data.settings.supermarketCategories
        : DEFAULT_CATEGORIES,
    [data?.settings?.supermarketCategories],
  );
  const taxRatePercent = Number(data?.settings?.supermarketTaxRatePercent) || 0;

  const sales = useMemo(() => (Array.isArray(data?.sales) ? data.sales : []), [data?.sales]);
  const intake = useMemo(() => (Array.isArray(data?.intake) ? data.intake : []), [data?.intake]);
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

  // Metrics & Alerts
  const metrics = useMemo(() => {
    const paidBySaleId = new Map();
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
      const totalAmt = Number(s.totalAmount) || 0;
      const cashAmt = Number(s.cashAmount) || 0;
      const momoAmt = Number(s.momoAmount) || 0;
      cashSalesTotal += cashAmt;
      momoSalesTotal += momoAmt;

      if (s.date === today) {
        todayRevenue += totalAmt;
        todayProfit += Number(s.grossProfit) || 0;
      }

      const initialDue = Number(s.balanceDue) || 0;
      if (initialDue > 0) {
        const repaid = paidBySaleId.get(s.id) || 0;
        totalCreditOutstanding += Math.max(0, roundMoney(initialDue - repaid));
      }
    }

    const debtCash = debtPayments
      .filter((p) => String(p.method || "").toLowerCase() === "cash")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const totalDeposits = bankDeposits.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const cashOnHand = roundMoney(cashSalesTotal + debtCash - totalExpenses - totalDeposits);

    const lowStockItems = [];
    const expiringItems = [];
    let stockCostValuation = 0;
    let stockRetailValuation = 0;

    for (const item of products) {
      const qty = Number(item.stockQty) || 0;
      const reorder = Number(item.reorderLevel) || 0;
      stockCostValuation += qty * (Number(item.costPrice) || 0);
      stockRetailValuation += qty * (Number(item.sellingPrice) || 0);
      if (qty <= reorder) lowStockItems.push(item);
      const d = daysUntil(item.expiryDate);
      if (d !== null && d <= 14) expiringItems.push({ ...item, daysLeft: d });
    }

    return {
      todayRevenue: roundMoney(todayRevenue),
      todayProfit: roundMoney(todayProfit),
      totalCreditOutstanding: roundMoney(totalCreditOutstanding),
      cashOnHand,
      momoSalesTotal: roundMoney(momoSalesTotal),
      totalExpenses: roundMoney(totalExpenses),
      totalDeposits: roundMoney(totalDeposits),
      stockCostValuation: roundMoney(stockCostValuation),
      stockRetailValuation: roundMoney(stockRetailValuation),
      lowStockItems,
      expiringItems,
      paidBySaleId,
    };
  }, [bankDeposits, debtPayments, expenses, products, sales, today]);

  // ---------- POS STATE ----------
  const [posSearch, setPosSearch] = useState("");
  const [posCategory, setPosCategory] = useState("all");
  const [cart, setCart] = useState([]);
  const [discountInput, setDiscountInput] = useState("");
  const [payMethod, setPayMethod] = useState("Cash");
  const [splitCash, setSplitCash] = useState("");
  const [splitMomo, setSplitMomo] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const filteredPosProducts = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (posCategory !== "all" && p.category !== posCategory) return false;
      if (!q) return true;
      return (
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q) ||
        String(p.barcode || "").toLowerCase().includes(q)
      );
    });
  }, [posCategory, posSearch, products]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const addToCart = useCallback(
    (product) => {
      if ((Number(product.stockQty) || 0) <= 0) {
        showToast?.(`${product.name} is out of stock.`, "warn");
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === product.id);
        if (existing) {
          if (existing.qty + 1 > Number(product.stockQty)) {
            showToast?.(`Only ${product.stockQty} left in stock for ${product.name}.`, "warn");
            return prev;
          }
          return prev.map((c) =>
            c.productId === product.id ? { ...c, qty: c.qty + 1 } : c,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            unitPrice: Number(product.sellingPrice) || 0,
            costPrice: Number(product.costPrice) || 0,
            qty: 1,
          },
        ];
      });
    },
    [showToast],
  );

  const handleSearchEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = posSearch.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) =>
        String(p.barcode || "").toLowerCase() === q ||
        String(p.sku || "").toLowerCase() === q,
    );
    if (exactMatch) {
      addToCart(exactMatch);
      setPosSearch("");
    }
  };

  const updateCartQty = (productId, nextQty) => {
    const prod = productById.get(productId);
    const maxStock = Number(prod?.stockQty) || 0;
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    if (nextQty > maxStock) {
      showToast?.(`Only ${maxStock} units available for ${prod?.name}.`, "warn");
      return;
    }
    setCart((prev) =>
      prev.map((c) => (c.productId === productId ? { ...c, qty: nextQty } : c)),
    );
  };

  const cartSummary = useMemo(() => {
    const subtotal = roundMoney(
      cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    );
    const cogs = roundMoney(
      cart.reduce((sum, item) => sum + item.costPrice * item.qty, 0),
    );
    const discount = Math.min(subtotal, Math.max(0, roundMoney(discountInput)));
    const afterDiscount = roundMoney(subtotal - discount);
    const taxAmount = roundMoney((afterDiscount * taxRatePercent) / 100);
    const total = roundMoney(afterDiscount + taxAmount);
    const profit = roundMoney(afterDiscount - cogs);
    return { subtotal, discount, taxAmount, total, cogs, profit };
  }, [cart, discountInput, taxRatePercent]);

  const handleCheckout = (e) => {
    e.preventDefault();
    if (isMigrationLocked) {
      showToast?.("Workspace is locked pending legacy migration.", "warn");
      return;
    }
    if (!cart.length) {
      showToast?.("Add at least one item to the basket.", "warn");
      return;
    }

    // Re-verify stock against current state
    for (const item of cart) {
      const liveProd = productById.get(item.productId);
      if (!liveProd || item.qty > (Number(liveProd.stockQty) || 0)) {
        showToast?.(
          `Insufficient stock for ${item.name}. Available: ${liveProd?.stockQty ?? 0}.`,
          "warn",
        );
        return;
      }
    }

    let cashAmount = 0;
    let momoAmount = 0;
    let balanceDue = 0;

    if (payMethod === "Cash") {
      cashAmount = cartSummary.total;
    } else if (payMethod === "Mobile Money") {
      momoAmount = cartSummary.total;
    } else if (payMethod === "Split") {
      cashAmount = roundMoney(splitCash);
      momoAmount = roundMoney(splitMomo);
      if (Math.abs(cashAmount + momoAmount - cartSummary.total) > 0.05) {
        showToast?.(
          `Cash + MoMo (${fmtGHS(cashAmount + momoAmount)}) must equal ${fmtGHS(cartSummary.total)}.`,
          "warn",
        );
        return;
      }
    } else if (payMethod === "Credit") {
      if (!customerName.trim()) {
        showToast?.("Customer name is required for credit sales.", "warn");
        return;
      }
      balanceDue = cartSummary.total;
    }

    const saleId = uid();
    const receiptNo = `SM-${Date.now().toString().slice(-6)}`;
    const saleItems = cart.map((item) => ({
      productId: item.productId,
      name: item.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
      costPrice: item.costPrice,
      lineTotal: roundMoney(item.qty * item.unitPrice),
    }));

    const newSale = {
      id: saleId,
      receiptNo,
      date: todayISO(),
      createdAt: new Date().toISOString(),
      items: saleItems,
      subtotal: cartSummary.subtotal,
      discount: cartSummary.discount,
      taxAmount: cartSummary.taxAmount,
      totalAmount: cartSummary.total,
      costOfGoods: cartSummary.cogs,
      grossProfit: cartSummary.profit,
      method: payMethod,
      cashAmount,
      momoAmount,
      balanceDue,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      cashierName: session?.name || "Staff",
    };

    const qtySoldMap = new Map(cart.map((c) => [c.productId, c.qty]));

    mutate(
      (prev) => {
        const currentProducts = Array.isArray(prev?.settings?.supermarketProducts)
          ? prev.settings.supermarketProducts
          : [];
        const nextProducts = currentProducts.map((p) => {
          const soldQty = qtySoldMap.get(p.id);
          if (!soldQty) return p;
          return {
            ...p,
            stockQty: Math.max(0, roundMoney((Number(p.stockQty) || 0) - soldQty)),
          };
        });
        return {
          ...prev,
          sales: [newSale, ...(prev?.sales || [])],
          settings: {
            ...prev?.settings,
            supermarketProducts: nextProducts,
          },
        };
      },
      "Supermarket POS Sale",
      `${receiptNo} · ${saleItems.length} item(s) · ${fmtGHS(cartSummary.total)} (${payMethod})`,
    );

    setCart([]);
    setDiscountInput("");
    setSplitCash("");
    setSplitMomo("");
    setCustomerName("");
    setCustomerPhone("");
    setReceiptSale(newSale);
    showToast?.(`Sale ${receiptNo} completed!`);
  };

  // ---------- INVENTORY & RESTOCK STATE ----------
  const [prodName, setProdName] = useState("");
  const [prodSku, setProdSku] = useState("");
  const [prodBarcode, setProdBarcode] = useState("");
  const [prodCat, setProdCat] = useState(categories[0] || "General Groceries");
  const [prodCost, setProdCost] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodQty, setProdQty] = useState("");
  const [prodReorder, setProdReorder] = useState("10");
  const [prodExpiry, setProdExpiry] = useState("");
  const [invSearch, setInvSearch] = useState("");

  const [restockProductId, setRestockProductId] = useState("");
  const [restockQty, setRestockQty] = useState("");
  const [restockCost, setRestockCost] = useState("");
  const [restockSupplier, setRestockSupplier] = useState("");
  const [restockExpiry, setRestockExpiry] = useState("");

  const handleAddProduct = (e) => {
    e.preventDefault();
    const cleanName = prodName.trim();
    const cost = roundMoney(prodCost);
    const price = roundMoney(prodPrice);
    const qty = Math.max(0, roundMoney(prodQty));
    const reorder = Math.max(0, roundMoney(prodReorder));

    if (!cleanName || price <= 0) {
      showToast?.("Product name and positive selling price are required.", "warn");
      return;
    }

    const duplicate = products.some(
      (p) =>
        p.name.trim().toLowerCase() === cleanName.toLowerCase() ||
        (prodBarcode.trim() && p.barcode === prodBarcode.trim()),
    );
    if (duplicate) {
      showToast?.("Product name or barcode already exists.", "warn");
      return;
    }

    const newItem = {
      id: uid(),
      name: cleanName,
      sku: prodSku.trim() || `SKU-${Date.now().toString().slice(-5)}`,
      barcode: prodBarcode.trim(),
      category: prodCat,
      costPrice: cost,
      sellingPrice: price,
      stockQty: qty,
      reorderLevel: reorder,
      expiryDate: prodExpiry,
    };

    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev?.settings,
          supermarketProducts: [
            newItem,
            ...(prev?.settings?.supermarketProducts || []),
          ],
        },
      }),
      "Added Supermarket Product",
      `${cleanName} (${fmtGHS(price)})`,
    );

    setProdName("");
    setProdSku("");
    setProdBarcode("");
    setProdCost("");
    setProdPrice("");
    setProdQty("");
    setProdExpiry("");
    showToast?.(`${cleanName} added to inventory!`);
  };

  const handleRestock = (e) => {
    e.preventDefault();
    const target = productById.get(restockProductId);
    const qty = roundMoney(restockQty);
    const unitCost = restockCost === "" ? Number(target?.costPrice) || 0 : roundMoney(restockCost);
    if (!target || qty <= 0) {
      showToast?.("Select a product and enter a positive restock quantity.", "warn");
      return;
    }

    const intakeEntry = {
      id: uid(),
      date: todayISO(),
      productId: target.id,
      productName: target.name,
      sku: target.sku,
      supplier: restockSupplier.trim() || "Supplier Delivery",
      qty,
      unitCost,
      totalCost: roundMoney(qty * unitCost),
      expiryDate: restockExpiry || target.expiryDate || "",
      recordedBy: session?.name || "Manager",
    };

    mutate(
      (prev) => {
        const list = Array.isArray(prev?.settings?.supermarketProducts)
          ? prev.settings.supermarketProducts
          : [];
        return {
          ...prev,
          intake: [intakeEntry, ...(prev?.intake || [])],
          settings: {
            ...prev?.settings,
            supermarketProducts: list.map((p) =>
              p.id === target.id
                ? {
                    ...p,
                    stockQty: roundMoney((Number(p.stockQty) || 0) + qty),
                    costPrice: unitCost > 0 ? unitCost : p.costPrice,
                    expiryDate: restockExpiry || p.expiryDate,
                  }
                : p,
            ),
          },
        };
      },
      "Supermarket Restock",
      `+${qty} ${target.name} (${fmtGHS(intakeEntry.totalCost)})`,
    );

    setRestockQty("");
    setRestockCost("");
    setRestockSupplier("");
    setRestockExpiry("");
    showToast?.(`Restocked +${qty} ${target.name}`);
  };

  // ---------- CASHBOOK / EXPENSES / DEPOSITS ----------
  const [salesSortDesc, setSalesSortDesc] = useState(true);
  const [expCategory, setExpCategory] = useState("Utilities & Fuel");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [depBank, setDepBank] = useState("");
  const [depAmount, setDepAmount] = useState("");
  const [repaySaleId, setRepaySaleId] = useState("");
  const [repayAmount, setRepayAmount] = useState("");
  const [repayMethod, setRepayMethod] = useState("Cash");

  const sortedSales = useMemo(() => {
    const list = [...sales];
    list.sort((a, b) => {
      const tA = Date.parse(a.createdAt || `${a.date || "1970-01-01"}T00:00:00`) || 0;
      const tB = Date.parse(b.createdAt || `${b.date || "1970-01-01"}T00:00:00`) || 0;
      return salesSortDesc ? tB - tA : tA - tB;
    });
    return list;
  }, [sales, salesSortDesc]);

  const openCreditSales = useMemo(() => {
    return sales
      .map((s) => {
        const due = Number(s.balanceDue) || 0;
        if (due <= 0) return null;
        const paid = metrics.paidBySaleId.get(s.id) || 0;
        const remaining = roundMoney(due - paid);
        return remaining > 0 ? { ...s, remaining } : null;
      })
      .filter(Boolean);
  }, [metrics.paidBySaleId, sales]);

  const handleRecordDebtPayment = (e) => {
    e.preventDefault();
    const sale = openCreditSales.find((s) => s.id === repaySaleId);
    const amount = roundMoney(repayAmount);
    if (!sale || amount <= 0 || amount > sale.remaining) {
      showToast?.("Select a credit sale and valid payment amount.", "warn");
      return;
    }
    const entry = {
      id: uid(),
      saleId: sale.id,
      receiptNo: sale.receiptNo,
      customerName: sale.customerName,
      date: todayISO(),
      amount,
      method: repayMethod,
      recordedBy: session?.name || "Staff",
    };
    mutate(
      (prev) => ({ ...prev, debtPayments: [entry, ...(prev?.debtPayments || [])] }),
      "Customer Credit Repayment",
      `${sale.customerName} paid ${fmtGHS(amount)} (${repayMethod})`,
    );
    setRepaySaleId("");
    setRepayAmount("");
    showToast?.("Credit repayment recorded!");
  };

  const handleDeleteSale = (sale) => {
    if (!isOwner) return;
    mutate(
      (prev) => {
        const restoredMap = new Map(
          (sale.items || []).map((i) => [i.productId, Number(i.qty) || 0]),
        );
        const list = Array.isArray(prev?.settings?.supermarketProducts)
          ? prev.settings.supermarketProducts
          : [];
        return {
          ...prev,
          sales: (prev?.sales || []).filter((s) => s.id !== sale.id),
          settings: {
            ...prev?.settings,
            supermarketProducts: list.map((p) =>
              restoredMap.has(p.id)
                ? { ...p, stockQty: roundMoney((Number(p.stockQty) || 0) + restoredMap.get(p.id)) }
                : p,
            ),
          },
        };
      },
      "Voided Supermarket Sale",
      `${sale.receiptNo || sale.id} · Restored stock`,
    );
    showToast?.("Sale voided and stock restored.");
  };

  const handleAddExpense = (e) => {
    e.preventDefault();
    const amount = roundMoney(expAmount);
    if (amount <= 0) {
      showToast?.("Enter a positive expense amount.", "warn");
      return;
    }
    const entry = {
      id: uid(),
      date: todayISO(),
      category: expCategory,
      description: expDesc.trim() || expCategory,
      amount,
      recordedBy: session?.name || "Manager",
    };
    mutate(
      (prev) => ({ ...prev, expenses: [entry, ...(prev?.expenses || [])] }),
      "Supermarket Expense",
      `${entry.category}: ${fmtGHS(amount)}`,
    );
    setExpDesc("");
    setExpAmount("");
    showToast?.("Expense recorded.");
  };

  const handleAddDeposit = (e) => {
    e.preventDefault();
    const amount = roundMoney(depAmount);
    if (amount <= 0 || !depBank.trim()) {
      showToast?.("Bank name and positive deposit amount required.", "warn");
      return;
    }
    const entry = {
      id: uid(),
      date: todayISO(),
      bankName: depBank.trim(),
      amount,
      recordedBy: session?.name || "Manager",
    };
    mutate(
      (prev) => ({ ...prev, bankDeposits: [entry, ...(prev?.bankDeposits || [])] }),
      "Supermarket Bank Deposit",
      `${entry.bankName}: ${fmtGHS(amount)}`,
    );
    setDepBank("");
    setDepAmount("");
    showToast?.("Bank deposit recorded.");
  };

  // ---------- OWNER SETTINGS & TEAM INVITE ----------
  const [bizName, setBizName] = useState(data?.businessDetails?.name || organization?.name || "");
  const [bizPhone, setBizPhone] = useState(data?.businessDetails?.phone || "");
  const [bizAddress, setBizAddress] = useState(data?.businessDetails?.address || "");
  const [bizTin, setBizTin] = useState(data?.businessDetails?.tin || "");
  const [taxInput, setTaxInput] = useState(String(taxRatePercent));
  const [footerInput, setFooterInput] = useState(
    data?.settings?.supermarketReceiptFooter || "Thank you for shopping with us!",
  );
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("cashier");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    setBizName(data?.businessDetails?.name || organization?.name || "");
    setBizPhone(data?.businessDetails?.phone || "");
    setBizAddress(data?.businessDetails?.address || "");
    setBizTin(data?.businessDetails?.tin || "");
    setTaxInput(String(Number(data?.settings?.supermarketTaxRatePercent) || 0));
    setFooterInput(
      data?.settings?.supermarketReceiptFooter || "Thank you for shopping with us!",
    );
  }, [
    data?.businessDetails?.address,
    data?.businessDetails?.name,
    data?.businessDetails?.phone,
    data?.businessDetails?.tin,
    data?.settings?.supermarketReceiptFooter,
    data?.settings?.supermarketTaxRatePercent,
    organization?.name,
  ]);

  const handleSaveStoreSettings = async (e) => {
    e.preventDefault();
    if (!bizName.trim()) {
      showToast?.("Store name is required.", "warn");
      return;
    }
    if (typeof onSaveBusinessDetails === "function") {
      await onSaveBusinessDetails({
        name: bizName.trim(),
        phone: bizPhone.trim(),
        address: bizAddress.trim(),
        tin: bizTin.trim(),
      });
    }
    const cleanTax = Math.min(50, Math.max(0, roundMoney(taxInput)));
    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev?.settings,
          supermarketTaxRatePercent: cleanTax,
          supermarketReceiptFooter: footerInput.trim(),
        },
      }),
      "Updated Supermarket Settings",
      `Tax: ${cleanTax}%`,
    );
  };

  const handleInviteStaff = async (e) => {
    e.preventDefault();
    if (inviteBusy || !organization?.id) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast?.("Enter a valid staff email address.", "warn");
      return;
    }
    setInviteBusy(true);
    setInviteCode("");
    setCopiedInvite(false);
    try {
      const code = await createOrganizationInvite(
        organization.id,
        cleanEmail,
        inviteRole,
      );
      setInviteCode(code || "");
      setInviteEmail("");
      showToast?.("Staff invite created!");
    } catch (error) {
      showToast?.(`Invite failed: ${error?.message || "Unknown error"}`, "warn");
    } finally {
      setInviteBusy(false);
    }
  };

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q) ||
        String(p.category || "").toLowerCase().includes(q),
    );
  }, [invSearch, products]);

  return (
    <div className="space-y-6">
      {/* Header & Module Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <p className="font-display font-extrabold text-2xl text-[#0B3B45] dark:text-gray-100">
            {organization?.name || "Supermarket"} · Retail POS &amp; Inventory
          </p>
          <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
            Live checkout, expiry &amp; stock control, cashbook, and daily profit.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {availableTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? "bg-[#0B3B45] text-white"
                    : "bg-white dark:bg-[#132025] border border-[#DDE3DA] dark:border-[#24363D] text-[#0B3B45] dark:text-gray-200 hover:bg-[#EAF3F1]"
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Low Stock / Expiry Alert Strip */}
      {(metrics.lowStockItems.length > 0 || metrics.expiringItems.length > 0) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700/60 p-3 flex flex-wrap items-center gap-3 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle size={16} className="text-amber-700 shrink-0" />
          {metrics.lowStockItems.length > 0 && (
            <span>
              <strong>{metrics.lowStockItems.length}</strong> product(s) at or below
              reorder level.
            </span>
          )}
          {metrics.expiringItems.length > 0 && (
            <span>
              <strong>{metrics.expiringItems.length}</strong> product(s) expiring
              within 14 days or expired.
            </span>
          )}
        </div>
      )}

      {/* TAB 1: POS CHECKOUT */}
      {activeTab === "pos" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={posSearch}
                  onChange={(e) => setPosSearch(e.target.value)}
                  onKeyDown={handleSearchEnter}
                  placeholder="Scan barcode or search product / SKU (press Enter)..."
                  className="inp pl-8"
                />
              </div>
              <select
                value={posCategory}
                onChange={(e) => setPosCategory(e.target.value)}
                className="inp w-auto"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {filteredPosProducts.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
                {products.length === 0
                  ? "No products added yet. Open Inventory & Expiry to add store items."
                  : "No products match your search."}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
                {filteredPosProducts.map((p) => {
                  const out = (Number(p.stockQty) || 0) <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={out}
                      onClick={() => addToCart(p)}
                      className={`text-left p-3 rounded-xl border transition ${
                        out
                          ? "opacity-50 cursor-not-allowed bg-gray-50 dark:bg-[#0B1417] border-gray-200 dark:border-[#24363D]"
                          : "bg-[#F7F8F5] dark:bg-[#0B1417] border-[#DDE3DA] dark:border-[#24363D] hover:border-[#1C8C9E]"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100 line-clamp-1">
                          {p.name}
                        </p>
                        <span className="font-mono text-xs font-bold text-[#2A6E4A] dark:text-[#6EE7B7] shrink-0">
                          {fmtGHS(p.sellingPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center mt-1.5 text-[11px] text-[#5B6B68] dark:text-[#9BB0AE]">
                        <span>{p.category}</span>
                        <span
                          className={
                            Number(p.stockQty) <= Number(p.reorderLevel || 0)
                              ? "text-amber-700 font-semibold"
                              : ""
                          }
                        >
                          Stock: {fmt(p.stockQty, 2)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Basket & Checkout */}
          <form
            onSubmit={handleCheckout}
            className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 flex flex-col"
          >
            <div className="flex items-center justify-between border-b dark:border-[#24363D] pb-2">
              <p className="font-bold text-[#0B3B45] dark:text-gray-100 flex items-center gap-1.5">
                <ShoppingCart size={16} /> Current Basket ({cart.length})
              </p>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-[#C4472F] font-semibold hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex-1 max-h-60 overflow-y-auto space-y-2">
              {cart.length === 0 ? (
                <p className="text-xs text-center text-gray-400 py-8">
                  Tap items on the left to add them to the receipt.
                </p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.productId}
                    className="p-2 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{item.name}</p>
                      <p className="text-[11px] text-gray-500">
                        {fmtGHS(item.unitPrice)} × {item.qty} ={" "}
                        <strong>{fmtGHS(item.unitPrice * item.qty)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.qty - 1)}
                        className="w-6 h-6 rounded border border-[#DDE3DA] dark:border-[#24363D] flex items-center justify-center"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-6 text-center font-mono font-bold">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, item.qty + 1)}
                        className="w-6 h-6 rounded border border-[#DDE3DA] dark:border-[#24363D] flex items-center justify-center"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t dark:border-[#24363D] pt-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-gray-500">
                    Discount (GH₵)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="0.00"
                    className="inp mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-500">
                    Payment Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="inp mt-0.5"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Split">Split (Cash + MoMo)</option>
                    <option value="Credit">Customer Credit</option>
                  </select>
                </div>
              </div>

              {payMethod === "Split" && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={splitCash}
                    onChange={(e) => setSplitCash(e.target.value)}
                    placeholder="Cash GH₵"
                    className="inp"
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={splitMomo}
                    onChange={(e) => setSplitMomo(e.target.value)}
                    placeholder="MoMo GH₵"
                    className="inp"
                    required
                  />
                </div>
              )}

              {(payMethod === "Credit" || customerName) && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    className="inp"
                    required={payMethod === "Credit"}
                  />
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone (Optional)"
                    className="inp"
                  />
                </div>
              )}

              <div className="rounded-xl bg-[#F7F8F5] dark:bg-[#0B1417] p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{fmtGHS(cartSummary.subtotal)}</span>
                </div>
                {cartSummary.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>VAT / Tax ({taxRatePercent}%)</span>
                    <span>{fmtGHS(cartSummary.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-[#0B3B45] dark:text-gray-100">
                  <span>Total Due</span>
                  <span>{fmtGHS(cartSummary.total)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={cart.length === 0 || isMigrationLocked}
                className="btn-primary w-full py-2.5"
              >
                Complete Sale &amp; Print Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: INVENTORY & EXPIRY */}
      {activeTab === "inventory" && canManageInventory && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <form
              onSubmit={handleAddProduct}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
            >
              <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
                Add New Supermarket Product
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product Name"
                  className="inp"
                  required
                />
                <select
                  value={prodCat}
                  onChange={(e) => setProdCat(e.target.value)}
                  className="inp"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="SKU (auto if blank)"
                  className="inp"
                />
                <input
                  value={prodBarcode}
                  onChange={(e) => setProdBarcode(e.target.value)}
                  placeholder="Barcode (optional)"
                  className="inp"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prodCost}
                  onChange={(e) => setProdCost(e.target.value)}
                  placeholder="Cost Price (GH₵)"
                  className="inp"
                />
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Selling Price (GH₵)"
                  className="inp"
                  required
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prodQty}
                  onChange={(e) => setProdQty(e.target.value)}
                  placeholder="Opening Stock Qty"
                  className="inp"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={prodReorder}
                  onChange={(e) => setProdReorder(e.target.value)}
                  placeholder="Reorder Level"
                  className="inp"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">
                  Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={prodExpiry}
                  onChange={(e) => setProdExpiry(e.target.value)}
                  className="inp mt-0.5"
                />
              </div>
              <button
                type="submit"
                disabled={isMigrationLocked}
                className="btn-primary w-full"
              >
                Add Product to Catalog
              </button>
            </form>

            <form
              onSubmit={handleRestock}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
            >
              <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
                Receive Supplier Stock (Restock)
              </p>
              <select
                value={restockProductId}
                onChange={(e) => setRestockProductId(e.target.value)}
                className="inp"
                required
              >
                <option value="">Select Product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Current: {p.stockQty})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  placeholder="Qty Received"
                  className="inp"
                  required
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  placeholder="Unit Cost (GH₵)"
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
                  className="inp"
                />
              </div>
              <button
                type="submit"
                disabled={isMigrationLocked}
                className="btn-success w-full"
              >
                Record Stock Intake
              </button>

              <div className="pt-2 border-t dark:border-[#24363D] text-xs space-y-1 max-h-36 overflow-y-auto">
                <p className="font-semibold text-[#5B6B68] dark:text-[#9BB0AE]">
                  Recent Restocks ({intake.length})
                </p>
                {intake.slice(0, 5).map((r) => (
                  <div key={r.id} className="flex justify-between">
                    <span>
                      {r.date} · {r.productName} (+{r.qty})
                    </span>
                    <span className="font-mono">{fmtGHS(r.totalCost)}</span>
                  </div>
                ))}
              </div>
            </form>
          </div>

          <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#0B3B45] dark:text-gray-100">
                Inventory Catalog ({filteredInventory.length})
              </p>
              <input
                type="search"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Filter catalog..."
                className="inp w-64"
              />
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
                  <th className="p-2">Product / SKU</th>
                  <th className="p-2">Category</th>
                  <th className="p-2 text-right">Cost</th>
                  <th className="p-2 text-right">Price</th>
                  <th className="p-2 text-right">Stock</th>
                  <th className="p-2">Expiry</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="p-4 text-center text-gray-400">
                      No products recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((p) => {
                    const expDays = daysUntil(p.expiryDate);
                    return (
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
                        <td className="p-2 text-right font-mono font-bold">
                          {fmtGHS(p.sellingPrice)}
                        </td>
                        <td
                          className={`p-2 text-right font-mono font-bold ${
                            Number(p.stockQty) <= Number(p.reorderLevel || 0)
                              ? "text-[#C4472F]"
                              : "text-[#2A6E4A]"
                          }`}
                        >
                          {fmt(p.stockQty, 2)}
                        </td>
                        <td className="p-2 font-mono">
                          {p.expiryDate ? (
                            <span
                              className={
                                expDays !== null && expDays <= 14
                                  ? "text-[#C4472F] font-bold"
                                  : ""
                              }
                            >
                              {p.expiryDate}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SALES, CREDIT & CASHBOOK */}
      {activeTab === "cashbook" && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                Cash on Hand
              </p>
              <p className="text-xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
                {fmtGHS(metrics.cashOnHand)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                MoMo Collections
              </p>
              <p className="text-xl font-extrabold text-[#1C8C9E] mt-1">
                {fmtGHS(metrics.momoSalesTotal)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                Customer Credit Due
              </p>
              <p className="text-xl font-extrabold text-[#C4472F] mt-1">
                {fmtGHS(metrics.totalCreditOutstanding)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
              <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                Store Expenses
              </p>
              <p className="text-xl font-extrabold text-amber-700 mt-1">
                {fmtGHS(metrics.totalExpenses)}
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <form
              onSubmit={handleRecordDebtPayment}
              className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
            >
              <p className="font-bold text-sm flex items-center gap-1.5">
                <Wallet size={15} /> Credit Repayment
              </p>
              <select
                value={repaySaleId}
                onChange={(e) => setRepaySaleId(e.target.value)}
                className="inp"
                required
              >
                <option value="">Select Customer Credit...</option>
                {openCreditSales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.customerName} · {s.receiptNo} (Due {fmtGHS(s.remaining)})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value)}
                  placeholder="Amount GH₵"
                  className="inp"
                  required
                />
                <select
                  value={repayMethod}
                  onChange={(e) => setRepayMethod(e.target.value)}
                  className="inp"
                >
                  <option value="Cash">Cash</option>
                  <option value="Mobile Money">Mobile Money</option>
                </select>
              </div>
              <button type="submit" className="btn-primary w-full">
                Record Payment
              </button>
            </form>

            {canManageInventory && (
              <>
                <form
                  onSubmit={handleAddExpense}
                  className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
                >
                  <p className="font-bold text-sm flex items-center gap-1.5">
                    <Banknote size={15} /> Record Store Expense
                  </p>
                  <input
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    placeholder="Category"
                    className="inp"
                    required
                  />
                  <input
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Description"
                    className="inp"
                  />
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="Amount GH₵"
                    className="inp"
                    required
                  />
                  <button type="submit" className="btn-primary w-full">
                    Save Expense
                  </button>
                </form>

                <form
                  onSubmit={handleAddDeposit}
                  className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2.5"
                >
                  <p className="font-bold text-sm">Record Bank Deposit</p>
                  <input
                    value={depBank}
                    onChange={(e) => setDepBank(e.target.value)}
                    placeholder="Bank Name & Ref"
                    className="inp"
                    required
                  />
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={depAmount}
                    onChange={(e) => setDepAmount(e.target.value)}
                    placeholder="Amount GH₵"
                    className="inp"
                    required
                  />
                  <button type="submit" className="btn-success w-full">
                    Save Deposit
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="bg-white dark:bg-[#132025] p-4 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] overflow-x-auto space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-bold text-[#0B3B45] dark:text-gray-100">
                Sales Ledger ({sortedSales.length})
              </p>
              <button
                type="button"
                onClick={() => setSalesSortDesc((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D]"
              >
                <ArrowUpDown size={13} />
                {salesSortDesc ? "Newest First" : "Oldest First"}
              </button>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left">
                  <th className="p-2">Date / Receipt</th>
                  <th className="p-2">Items</th>
                  <th className="p-2">Method</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2 text-right">Profit</th>
                  <th className="p-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedSales.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="p-4 text-center text-gray-400">
                      No sales recorded yet.
                    </td>
                  </tr>
                ) : (
                  sortedSales.map((s) => (
                    <tr key={s.id} className="border-t dark:border-[#24363D]">
                      <td className="p-2">
                        <p className="font-mono font-semibold">{s.receiptNo || s.id}</p>
                        <p className="text-[10px] text-gray-400">{s.date}</p>
                      </td>
                      <td className="p-2">
                        {(s.items || []).map((i) => `${i.name} (${i.qty})`).join(", ") ||
                          "—"}
                      </td>
                      <td className="p-2">{s.method}</td>
                      <td className="p-2 text-right font-mono font-bold">
                        {fmtGHS(s.totalAmount)}
                      </td>
                      <td className="p-2 text-right font-mono text-[#2A6E4A]">
                        {fmtGHS(s.grossProfit)}
                      </td>
                      <td className="p-2 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setReceiptSale(s)}
                          className="text-[#1C8C9E] font-semibold hover:underline"
                        >
                          Receipt
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSale(s)}
                            className="text-[#C4472F] font-semibold hover:underline inline-flex items-center gap-0.5"
                          >
                            <Trash2 size={12} /> Void
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: OVERVIEW & REPORTS */}
      {activeTab === "reports" && canManageInventory && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              Today&apos;s Revenue
            </p>
            <p className="text-2xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
              {fmtGHS(metrics.todayRevenue)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              Today&apos;s Gross Profit
            </p>
            <p className="text-2xl font-extrabold text-[#2A6E4A] mt-1">
              {fmtGHS(metrics.todayProfit)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              Stock Value (Cost)
            </p>
            <p className="text-2xl font-extrabold text-[#0B3B45] dark:text-gray-100 mt-1">
              {fmtGHS(metrics.stockCostValuation)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D]">
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              Potential Retail Value
            </p>
            <p className="text-2xl font-extrabold text-[#1C8C9E] mt-1">
              {fmtGHS(metrics.stockRetailValuation)}
            </p>
          </div>
        </div>
      )}

      {/* TAB 5: STORE SETTINGS & TEAM INVITES */}
      {activeTab === "settings" && isOwner && (
        <div className="grid md:grid-cols-2 gap-4">
          <form
            onSubmit={handleSaveStoreSettings}
            className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
          >
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
              Store Details &amp; Receipt Preferences
            </p>
            <input
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              placeholder="Supermarket Name"
              className="inp"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={bizPhone}
                onChange={(e) => setBizPhone(e.target.value)}
                placeholder="Phone"
                className="inp"
              />
              <input
                value={bizTin}
                onChange={(e) => setBizTin(e.target.value)}
                placeholder="GRA TIN"
                className="inp"
              />
            </div>
            <input
              value={bizAddress}
              onChange={(e) => setBizAddress(e.target.value)}
              placeholder="Store Location / Address"
              className="inp"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  VAT / Tax Rate (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={taxInput}
                  onChange={(e) => setTaxInput(e.target.value)}
                  className="inp mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Receipt Footer Note
                </label>
                <input
                  value={footerInput}
                  onChange={(e) => setFooterInput(e.target.value)}
                  className="inp mt-1"
                />
              </div>
            </div>
            <button type="submit" className="btn-primary w-full">
              Save Store Settings
            </button>
          </form>

          <form
            onSubmit={handleInviteStaff}
            className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
          >
            <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2 flex items-center gap-1.5">
              <Users size={16} /> Invite Supermarket Staff
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Staff Email"
                className="inp"
                required
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="inp"
              >
                <option value="cashier">Cashier</option>
                <option value="manager">Store Manager</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={inviteBusy}
              className="btn-primary w-full"
            >
              {inviteBusy ? "Creating invite..." : "Create Staff Invite"}
            </button>
            {inviteCode && (
              <div className="flex items-center justify-between gap-2 rounded bg-[#F7F8F5] dark:bg-[#0B1417] p-3 text-xs font-mono">
                <span className="break-all">{inviteCode}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(inviteCode);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DDE3DA] shrink-0"
                >
                  {copiedInvite ? <Check size={13} /> : <Copy size={13} />}
                  {copiedInvite ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      <ReceiptModal
        sale={receiptSale}
        companyName={organization?.name}
        businessDetails={data?.businessDetails}
        receiptFooter={data?.settings?.supermarketReceiptFooter}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
}
