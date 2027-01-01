import { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Printer,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Search,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import { fmtGHS } from "../../lib/helpers";
import {
  SortableHeader,
} from "../common/SortableTable";
import {
  nextSortConfig,
  sortRows,
} from "../common/SortableTableUtils";

const REPORT_STYLE = `
  .overall-report { color: #172321; }
  .overall-report-card { background: #fff; border: 1px solid #d7e0dc; border-radius: 0.75rem; }
  .overall-report table { width: 100%; border-collapse: collapse; color: #172321; font-size: 0.75rem; }
  .overall-report.density-compact table { font-size: 0.7rem; }
  .overall-report th { background: #eaf1ee; color: #173c3c; font-weight: 700; text-align: left; position: sticky; top: 0; z-index: 1; }
  .overall-report th, .overall-report td { border: 1px solid #d8e0dd; padding: 0.45rem 0.55rem; vertical-align: top; }
  .overall-report.density-compact th, .overall-report.density-compact td { padding: 0.28rem 0.42rem; }
  .overall-report td { overflow-wrap: anywhere; }
  .overall-report .report-muted { color: #465652; }
  .overall-report .report-table-scroll { max-height: 28rem; overflow: auto; }

  /* Explicit search & select controls so text/options are always legible */
  .overall-report .report-search-wrap {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 2rem;
    min-width: 11.5rem;
    padding: 0 0.625rem;
    background-color: #ffffff;
    color: #172321;
    border: 1px solid #8ea39d;
    border-radius: 0.5rem;
  }
  .overall-report .report-search-wrap:focus-within {
    border-color: #12636a;
    box-shadow: 0 0 0 2px rgba(18, 99, 106, 0.18);
  }
  .overall-report .report-search-input {
    width: 100%;
    min-width: 0;
    border: 0 !important;
    outline: none !important;
    background: transparent !important;
    color: #172321 !important;
    font-size: 0.75rem;
    line-height: 1.2;
    padding: 0 !important;
  }
  .overall-report .report-search-input::placeholder {
    color: #5b6d68;
    opacity: 1;
  }
  .overall-report select.report-select {
    appearance: none;
    -webkit-appearance: none;
    height: 2rem;
    min-width: 8.5rem;
    padding: 0.25rem 2rem 0.25rem 0.65rem;
    background-color: #ffffff;
    color: #172321;
    border: 1px solid #8ea39d;
    border-radius: 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    line-height: 1.2;
    cursor: pointer;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23173c3c' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.55rem center;
    background-size: 0.875rem;
  }
  .overall-report select.report-select:focus {
    outline: none;
    border-color: #12636a;
    box-shadow: 0 0 0 2px rgba(18, 99, 106, 0.18);
  }
  .overall-report select.report-select option {
    background-color: #ffffff;
    color: #172321;
  }

  @media (prefers-color-scheme: dark) {
    .overall-report { color: #f2f7f5; }
    .overall-report-card { background: #14242a; border-color: #385058; }
    .overall-report table { color: #f2f7f5; }
    .overall-report th { background: #20383e; color: #e5fbf5; }
    .overall-report td { border-color: #385058; }
    .overall-report .report-muted { color: #c1d0cc; }
    .overall-report label { color: #e5f1ed !important; }
    .overall-report .report-search-wrap {
      background-color: #20383e;
      border-color: #527078;
      color: #ffffff;
    }
    .overall-report .report-search-input {
      color: #ffffff !important;
    }
    .overall-report .report-search-input::placeholder {
      color: #b7cbc5;
    }
    .overall-report select.report-select {
      background-color: #20383e;
      border-color: #527078;
      color: #ffffff;
      color-scheme: dark;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23e5fbf5' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    }
    .overall-report select.report-select option {
      background-color: #20383e;
      color: #ffffff;
    }
    .overall-report input.inp[type="date"] {
      background: #20383e !important;
      border-color: #527078 !important;
      color: #fff !important;
      color-scheme: dark;
    }
    .overall-report button:not(.btn-primary) { border-color: #88aaa3 !important; color: #f2f7f5 !important; }
  }
  @page { size: landscape; margin: 12mm; }
  @media print {
    .no-print { display: none !important; }
    .overall-report { color: #111 !important; background: #fff !important; font-size: 9pt; }
    .overall-report-card { background: #fff !important; border-color: #777 !important; }
    .overall-report h1, .overall-report h2, .overall-report h3,
    .overall-report p, .overall-report span { color: #111 !important; }
    .overall-report label { color: #111 !important; }
    .overall-report table { color: #111 !important; font-size: 8pt; }
    .overall-report th { background: #e8ecea !important; color: #111 !important; position: static !important; }
    .overall-report td, .overall-report th { border-color: #888 !important; padding: 0.35rem 0.45rem !important; }
    .overall-report .report-muted { color: #333 !important; }
    .overall-report .report-table-scroll { max-height: none !important; overflow: visible !important; }
    .overall-report .report-body-collapsed { display: block !important; }
    .overall-report tr { break-inside: avoid; }
    .overall-report thead { display: table-header-group; }
    .overall-report .report-section { break-before: auto; }
  }
`;

const entries = (data, key) => (Array.isArray(data?.[key]) ? data[key] : []);
const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const text = (value) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const dateOf = (record) =>
  String(record?.date || record?.ts || record?.timestamp || "").slice(0, 10);
const money = (value) => fmtGHS(number(value));
const paymentMethod = (record) =>
  String(record?.paymentMethod || record?.method || "").toLowerCase();

function verificationStatus(record) {
  const raw = String(record?.verificationStatus || "")
    .trim()
    .toLowerCase();
  if (raw === "pending" || raw === "disputed" || raw === "verified") {
    return raw;
  }
  return "verified";
}

function saleAmount(sale) {
  const status = verificationStatus(sale);
  if (
    status === "verified" &&
    sale?.verifiedAmount != null &&
    sale?.verifiedAmount !== ""
  ) {
    return number(sale.verifiedAmount);
  }
  return number(sale?.totalAmount ?? sale?.amountPaid ?? sale?.amount);
}

function paymentAmounts(sale) {
  const total = saleAmount(sale);
  const method = paymentMethod(sale);
  return {
    cash:
      sale.cashAmount != null
        ? number(sale.cashAmount)
        : method === "cash"
          ? total
          : 0,
    mobileMoney:
      sale.momoAmount != null
        ? number(sale.momoAmount)
        : method === "momo" || method === "mobile money"
          ? total
          : 0,
    bank:
      sale.bankAmount != null
        ? number(sale.bankAmount)
        : method === "bank" || method === "bank deposit"
          ? total
          : 0,
  };
}

function staffRoleLabel(sale) {
  const raw = String(
    sale?.role || sale?.recordedByRole || sale?.broughtByRole || "",
  )
    .trim()
    .toLowerCase();
  if (raw === "cashier" || sale?.cashierId) return "Cashier";
  if (raw === "driver" || sale?.driverId) return "Driver";
  if (raw === "manager") return "Manager";
  if (raw === "owner") return "Owner";
  return "Direct";
}

function staffDisplayName(sale, users = []) {
  const directName = [sale?.cashierName, sale?.driverName].find(
    (name) => typeof name === "string" && name.trim(),
  );
  if (directName) return directName.trim();

  const ids = [sale?.cashierId, sale?.driverId, sale?.recordedByUserId]
    .filter(Boolean)
    .map(String);
  const matchedUser = users.find((user) =>
    [user?.id, user?.userId, user?.driverId, user?.cashierId]
      .filter(Boolean)
      .some((id) => ids.includes(String(id))),
  );
  const matchedName = matchedUser?.name || matchedUser?.fullName || matchedUser?.displayName;
  if (matchedName) return matchedName;

  return sale?.recordedBy || sale?.broughtByName || sale?.sourceName || "";
}

function ReportSection({
  id,
  title,
  count,
  columns,
  rows,
  emptyMessage,
  defaultSortKey = null,
  defaultDirection = "desc",
  defaultCollapsed = false,
  collapseSignal = 0,
  defaultPageSize = 15,
}) {
  const initialKey =
    defaultSortKey ||
    columns[0]?.sortKey ||
    columns[0]?.key ||
    columns[0]?.label ||
    null;

  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({
    key: initialKey,
    direction: defaultDirection,
  });

  useEffect(() => {
    if (collapseSignal > 0) {
      setCollapsed(collapseSignal % 2 === 1);
    }
  }, [collapseSignal]);

  useEffect(() => {
    setPage(1);
  }, [query, pageSize, rows.length, sortConfig.key, sortConfig.direction]);

  const handleSort = (key) => {
    setSortConfig((prev) => nextSortConfig(prev, key, defaultDirection));
  };

  const searchedRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        const val = col.sortValue
          ? col.sortValue(row)
          : col.key
            ? row[col.key]
            : col.render
              ? col.render(row)
              : "";
        return String(val ?? "").toLowerCase().includes(q);
      }),
    );
  }, [rows, columns, query]);

  const sortedRows = useMemo(() => {
    if (!sortConfig?.key) return searchedRows;
    const col = columns.find(
      (c) => (c.sortKey || c.key || c.label) === sortConfig.key,
    );
    return sortRows(
      searchedRows,
      sortConfig,
      (row) => {
        if (col?.sortValue) return col.sortValue(row);
        if (col?.key) return row[col.key];
        return col?.render ? col.render(row) : "";
      },
      (row) =>
        row?.timestamp || row?.ts || row?.recordUpdatedAt || row?.id || "",
    );
  }, [searchedRows, columns, sortConfig]);

  const totalPages =
    pageSize === "all" ? 1 : Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    if (pageSize === "all") return sortedRows;
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, pageSize, safePage]);

  return (
    <section
      id={id}
      className="report-section overall-report-card scroll-mt-4 overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d7e0dc] px-4 py-3">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex items-center gap-2 text-left text-base font-bold text-[#123b3d]"
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <ChevronRight size={18} className="shrink-0" />
          ) : (
            <ChevronDown size={18} className="shrink-0" />
          )}
          <span>{title}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!collapsed && rows.length > 0 && (
            <div className="no-print flex flex-wrap items-center gap-2">
              <div className="report-search-wrap">
                <Search
                  size={14}
                  className="shrink-0 text-[#465652]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter rows..."
                  aria-label={`Filter ${title}`}
                  className="report-search-input"
                />
              </div>
              <select
                value={String(pageSize)}
                onChange={(e) =>
                  setPageSize(
                    e.target.value === "all" ? "all" : Number(e.target.value),
                  )
                }
                aria-label={`Rows per page for ${title}`}
                className="report-select"
              >
                <option value="10">10 / page</option>
                <option value="15">15 / page</option>
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
                <option value="all">All ({rows.length})</option>
              </select>
            </div>
          )}
          {sortConfig?.key && rows.length > 1 && (
            <span className="report-muted hidden text-[11px] sm:inline">
              {sortConfig.key} ({sortConfig.direction === "asc" ? "asc" : "desc"})
            </span>
          )}
          <span className="report-muted text-xs font-semibold">
            {searchedRows.length === count
              ? `${count.toLocaleString()} ${count === 1 ? "entry" : "entries"}`
              : `${searchedRows.length.toLocaleString()} / ${count.toLocaleString()}`}
          </span>
        </div>
      </div>

      <div className={collapsed ? "report-body-collapsed hidden" : ""}>
        {sortedRows.length === 0 ? (
          <p className="report-muted px-4 py-5 text-sm">
            {query.trim() ? "No matching rows in this section." : emptyMessage}
          </p>
        ) : (
          <>
            <div className="report-table-scroll">
              <table>
                <thead>
                  <tr>
                    {columns.map((column) => {
                      const key = column.sortKey || column.key || column.label;
                      return (
                        <SortableHeader
                          key={column.label}
                          label={column.label}
                          sortKey={key}
                          sortConfig={sortConfig}
                          onSort={handleSort}
                          align={column.align || "left"}
                        />
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((row, index) => (
                    <tr key={row.id || `${title}-${index}`}>
                      {columns.map((column) => (
                        <td
                          key={column.label}
                          className={
                            column.align === "right" ? "text-right" : ""
                          }
                        >
                          {column.render
                            ? column.render(row)
                            : text(row[column.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pageSize !== "all" && totalPages > 1 && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-[#d7e0dc] px-4 py-2 text-xs">
                <span className="report-muted">
                  Showing {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, sortedRows.length)} of{" "}
                  {sortedRows.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-[#48615b] px-2.5 py-1 font-semibold disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="px-2 font-semibold">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded border border-[#48615b] px-2.5 py-1 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function OverallGeneralReportView({
  data = {},
  organization = {},
  session = {},
}) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dateError, setDateError] = useState("");
  const [compact, setCompact] = useState(true);
  // Odd = collapse all, Even = expand all
  const [collapseSignal, setCollapseSignal] = useState(0);

  const isOwner = String(session?.role || "").toLowerCase() === "owner";

  const filtered = useMemo(() => {
    const inPeriod = (row) => {
      const date = dateOf(row);
      if (!fromDate && !toDate) return true;
      if (!date) return false;
      return (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
    };
    return {
      sales: entries(data, "sales").filter(inPeriod),
      debtPayments: entries(data, "debtPayments").filter(inPeriod),
      expenses: entries(data, "expenses").filter(inPeriod),
      adminExpenses: entries(data, "adminExpenses").filter(inPeriod),
      bankDeposits: entries(data, "bankDeposits").filter(inPeriod),
      adminbankDeposits: entries(data, "adminbankDeposits").filter(inPeriod),
      productionRuns: entries(data, "productionRuns").filter(inPeriod),
      intake: entries(data, "intake").filter(inPeriod),
      issuance: entries(data, "issuance").filter(inPeriod),
      bagIntake: entries(data, "bagIntake").filter(inPeriod),
      bagIssuance: entries(data, "bagIssuance").filter(inPeriod),
      bagUsage: entries(data, "bagUsage").filter(inPeriod),
      waterDepotMovements: entries(data, "waterDepotMovements").filter(inPeriod),
    };
  }, [data, fromDate, toDate]);

  const totals = useMemo(() => {
    let salesAmount = 0;
    let pendingAmount = 0;
    let pendingCount = 0;
    let disputedAmount = 0;
    let disputedCount = 0;
    let bagsSold = 0;

    const payments = filtered.sales.reduce(
      (sum, row) => {
        const status = verificationStatus(row);
        const amt = saleAmount(row);
        if (status === "pending") {
          pendingAmount += amt;
          pendingCount += 1;
          return sum;
        }
        if (status === "disputed") {
          disputedAmount += amt;
          disputedCount += 1;
          return sum;
        }
        salesAmount += amt;
        bagsSold += number(row.bagsSold ?? row.qty);
        const amount = paymentAmounts(row);
        sum.cash += amount.cash;
        sum.mobileMoney += amount.mobileMoney;
        sum.bank += amount.bank;
        return sum;
      },
      { cash: 0, mobileMoney: 0, bank: 0 },
    );

    const debtReceipts = filtered.debtPayments.reduce(
      (sum, row) => sum + number(row.amount),
      0,
    );
    const debtCash = filtered.debtPayments.reduce((sum, row) => {
      const method = paymentMethod(row);
      return !method || method === "cash" ? sum + number(row.amount) : sum;
    }, 0);
    const expenses = [...filtered.expenses, ...filtered.adminExpenses].reduce(
      (sum, row) => sum + number(row.amount),
      0,
    );
    const deposits = [
      ...filtered.bankDeposits,
      ...filtered.adminbankDeposits,
    ].reduce((sum, row) => sum + number(row.amount), 0);
    const production = filtered.productionRuns.reduce(
      (sum, row) => {
        if (!row.isInitialBalance) {
          sum.rolls += number(
            row.rollsUsedCount ?? row.rollsUsed ?? row.rollsCount,
          );
          sum.kg += number(row.weightUsedKg ?? row.weightKg ?? row.weightUsed);
          sum.bags += number(
            row.netAvailableBags ?? row.bagsProduced ?? row.actualBags,
          );
          sum.leakages += number(row.leakageBags);
          sum.giveaways += number(row.freeBags);
        }
        return sum;
      },
      { rolls: 0, kg: 0, bags: 0, leakages: 0, giveaways: 0 },
    );
    return {
      salesAmount,
      pendingAmount,
      pendingCount,
      disputedAmount,
      disputedCount,
      payments,
      debtReceipts,
      expenses,
      deposits,
      netCashMovement: payments.cash + debtCash - expenses - deposits,
      production,
      bagsSold,
    };
  }, [filtered]);

  const rollName = (id) =>
    entries(data, "rollTypes").find((item) => item.id === id)?.name || id;
  const bagName = (id) =>
    entries(data, "bagTypes").find((item) => item.id === id)?.name || id;
  const depotName = (id) =>
    id === "main" || !id
      ? "Main Factory"
      : data.settings?.waterDepots?.find((depot) => depot.id === id)?.name || id;

  const datedColumns = [
    {
      label: "Date",
      sortKey: "date",
      sortValue: (row) => dateOf(row),
      render: (row) => text(dateOf(row)),
    },
  ];

  const salesColumns = [
    ...datedColumns,
    { label: "Time", key: "time", render: (row) => text(row.time) },
    {
      label: "Brought by",
      sortKey: "broughtBy",
      sortValue: (row) =>
        row.broughtByName ??
        row.sourceName ??
        row.customer ??
        row.customerName ??
        "",
      render: (row) =>
        text(
          row.broughtByName ??
            row.sourceName ??
            row.customer ??
            row.customerName,
        ),
    },
    {
      label: "Type / batch",
      sortKey: "type",
      sortValue: (row) =>
        row.kind === "bulk_handover"
          ? row.batchRef || "Bulk"
          : row.accountType || "factory_direct",
      render: (row) =>
        text(
          row.kind === "bulk_handover"
            ? `${row.customerCount || row.customerLines?.length || 1} lines · ${row.batchRef || "Bulk"}`
            : row.accountType === "worker_partner"
              ? "Worker / Co-Partner"
              : "Factory Direct",
        ),
    },
    {
      label: "Driver / cashier",
      sortKey: "staff",
      sortValue: (row) => staffDisplayName(row, entries(data, "users")),
      render: (row) => text(staffDisplayName(row, entries(data, "users"))),
    },
    {
      label: "Role",
      sortKey: "role",
      sortValue: (row) => staffRoleLabel(row),
      render: (row) => staffRoleLabel(row),
    },
    {
      label: "Channel ref",
      sortKey: "channelRef",
      sortValue: (row) => row.channelRef ?? "",
      render: (row) => text(row.channelRef),
    },
    {
      label: "Verification",
      sortKey: "verificationStatus",
      sortValue: (row) => verificationStatus(row),
      render: (row) => verificationStatus(row),
    },
    {
      label: "Bags sold",
      sortKey: "bagsSold",
      align: "right",
      sortValue: (row) => number(row.bagsSold ?? row.qty),
      render: (row) => number(row.bagsSold ?? row.qty).toLocaleString(),
    },
    {
      label: "Credit bags",
      sortKey: "creditBags",
      align: "right",
      sortValue: (row) => number(row.creditBags),
      render: (row) => number(row.creditBags).toLocaleString(),
    },
    {
      label: "Free bags",
      sortKey: "freeBags",
      align: "right",
      sortValue: (row) => number(row.freeBags),
      render: (row) => number(row.freeBags).toLocaleString(),
    },
    {
      label: "Leakages",
      sortKey: "leakageBags",
      align: "right",
      sortValue: (row) => number(row.leakageBags),
      render: (row) => number(row.leakageBags).toLocaleString(),
    },
    {
      label: "Unit price",
      sortKey: "unitPrice",
      align: "right",
      sortValue: (row) => number(row.unitPrice ?? row.pricePerBag),
      render: (row) => money(row.unitPrice ?? row.pricePerBag),
    },
    {
      label: "Total",
      sortKey: "total",
      align: "right",
      sortValue: (row) => saleAmount(row),
      render: (row) => money(saleAmount(row)),
    },
    {
      label: "Balance due",
      sortKey: "balanceDue",
      align: "right",
      sortValue: (row) =>
        number(
          row.amountDue ??
            Math.max(0, number(row.totalAmount) - number(row.amountPaid)),
        ),
      render: (row) =>
        money(
          row.amountDue ??
            Math.max(0, number(row.totalAmount) - number(row.amountPaid)),
        ),
    },
    {
      label: "Cash",
      sortKey: "cash",
      align: "right",
      sortValue: (row) => paymentAmounts(row).cash,
      render: (row) => money(paymentAmounts(row).cash),
    },
    {
      label: "Mobile money",
      sortKey: "mobileMoney",
      align: "right",
      sortValue: (row) => paymentAmounts(row).mobileMoney,
      render: (row) => money(paymentAmounts(row).mobileMoney),
    },
    {
      label: "Bank",
      sortKey: "bank",
      align: "right",
      sortValue: (row) => paymentAmounts(row).bank,
      render: (row) => money(paymentAmounts(row).bank),
    },
    {
      label: "Method",
      sortKey: "method",
      sortValue: (row) => row.paymentMethod ?? row.method ?? "",
      render: (row) => text(row.paymentMethod ?? row.method),
    },
    {
      label: "Recorded by",
      key: "recordedBy",
      render: (row) => text(row.recordedBy),
    },
  ];

  const expenseColumns = [
    ...datedColumns,
    { label: "Category", key: "category", render: (row) => text(row.category) },
    {
      label: "Description",
      key: "description",
      render: (row) => text(row.description),
    },
    {
      label: "Amount",
      sortKey: "amount",
      align: "right",
      sortValue: (row) => number(row.amount),
      render: (row) => money(row.amount),
    },
    {
      label: "Recorded by",
      key: "recordedBy",
      render: (row) => text(row.recordedBy),
    },
  ];

  const allExpenses = useMemo(
    () =>
      [
        ...filtered.expenses.map((row) => ({
          ...row,
          accountSource: "Operations",
        })),
        ...filtered.adminExpenses.map((row) => ({
          ...row,
          accountSource: "Administration",
        })),
      ].sort((a, b) => dateOf(b).localeCompare(dateOf(a))),
    [filtered.expenses, filtered.adminExpenses],
  );

  const deposits = useMemo(
    () =>
      [
        ...filtered.bankDeposits.map((row) => ({
          ...row,
          accountSource: "Operations",
        })),
        ...filtered.adminbankDeposits.map((row) => ({
          ...row,
          accountSource: "Administration",
        })),
      ].sort((a, b) => dateOf(b).localeCompare(dateOf(a))),
    [filtered.bankDeposits, filtered.adminbankDeposits],
  );

  const sections = [
    { id: "sec-sales", label: "Sales", count: filtered.sales.length },
    {
      id: "sec-debts",
      label: "Debt payments",
      count: filtered.debtPayments.length,
    },
    { id: "sec-expenses", label: "Expenses", count: allExpenses.length },
    { id: "sec-deposits", label: "Deposits", count: deposits.length },
    {
      id: "sec-production",
      label: "Production",
      count: filtered.productionRuns.length,
    },
    { id: "sec-intake", label: "Roll receipts", count: filtered.intake.length },
    {
      id: "sec-issuance",
      label: "Roll transfers",
      count: filtered.issuance.length,
    },
    {
      id: "sec-bag-intake",
      label: "Bag receipts",
      count: filtered.bagIntake.length,
    },
    {
      id: "sec-bag-issuance",
      label: "Bag transfers",
      count: filtered.bagIssuance.length,
    },
    { id: "sec-bag-usage", label: "Bag usage", count: filtered.bagUsage.length },
    {
      id: "sec-water-depot",
      label: "Finished goods depot",
      count: filtered.waterDepotMovements.length,
    },
  ];

  if (!isOwner) {
    return (
      <section
        role="alert"
        className="rounded-xl border border-red-300 bg-red-50 p-5 text-red-950"
      >
        <h1 className="font-bold">Access restricted</h1>
        <p className="mt-1 text-sm">
          The overall accounting report is available to the business owner only.
        </p>
      </section>
    );
  }

  const handlePrint = () => {
    if (fromDate && toDate && fromDate > toDate) {
      setDateError("The start date must be on or before the end date.");
      return;
    }
    setDateError("");
    document.body.classList.add("printing-overall-report");
    window.addEventListener(
      "afterprint",
      () => document.body.classList.remove("printing-overall-report"),
      { once: true },
    );
    window.print();
  };

  const handleDateChange = (setter) => (event) => {
    setter(event.target.value);
    setDateError("");
  };

  const allCollapsed = collapseSignal > 0 && collapseSignal % 2 === 1;

  return (
    <div
      id="printable-area"
      className={`overall-report space-y-4 rounded-xl bg-[#f5f8f6] p-3 sm:p-5 ${
        compact ? "density-compact" : ""
      }`}
    >
      <style>{REPORT_STYLE}</style>
      <header className="overall-report-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText
                aria-hidden="true"
                size={22}
                className="shrink-0 text-[#12636a]"
              />
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#365651]">
                Owner accounting statement
              </p>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-[#123b3d] sm:text-3xl">
              {text(
                organization.name || data.businessDetails?.name || "Company",
              )}
            </h1>
            <p className="report-muted mt-1 text-sm">
              Overall General Report · Generated {new Date().toLocaleString()}
            </p>
            <p className="report-muted mt-1 text-sm">
              Period: {fromDate || "Earliest available"} through{" "}
              {toDate || "Latest available"}
            </p>
          </div>
          <div className="no-print flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="min-w-36 text-sm font-semibold text-[#213c39]">
              From date
              <input
                className="inp mt-1"
                type="date"
                value={fromDate}
                onChange={handleDateChange(setFromDate)}
                aria-label="Report start date"
              />
            </label>
            <label className="min-w-36 text-sm font-semibold text-[#213c39]">
              To date
              <input
                className="inp mt-1"
                type="date"
                value={toDate}
                onChange={handleDateChange(setToDate)}
                aria-label="Report end date"
              />
            </label>
            <button
              type="button"
              className="btn-primary min-h-10 whitespace-nowrap"
              onClick={handlePrint}
            >
              <Printer size={16} aria-hidden="true" />
              Print report
            </button>
            <button
              type="button"
              className="min-h-10 rounded-lg border border-[#48615b] px-3 py-2 text-sm font-semibold text-[#203d38] hover:bg-[#eaf1ee]"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setDateError("");
              }}
            >
              <RotateCcw className="mr-1 inline" size={14} aria-hidden="true" />
              Clear dates
            </button>
          </div>
        </div>
        {dateError && (
          <p
            role="alert"
            className="no-print mt-3 rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-900"
          >
            {dateError}
          </p>
        )}

        {/* Quick Jump Nav & View Controls */}
        <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#d7e0dc] pt-3">
          <nav
            aria-label="Jump to report section"
            className="flex flex-wrap gap-1.5"
          >
            {sections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="rounded-full border border-[#c7d4cf] bg-[#f5f8f6] px-2.5 py-1 text-xs font-semibold text-[#123b3d] hover:bg-[#eaf1ee]"
              >
                {sec.label}{" "}
                <span className="report-muted font-mono">({sec.count})</span>
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompact((c) => !c)}
              className="rounded-lg border border-[#48615b] px-2.5 py-1 text-xs font-semibold text-[#203d38] hover:bg-[#eaf1ee]"
            >
              Density: {compact ? "Compact" : "Comfortable"}
            </button>
            <button
              type="button"
              onClick={() => setCollapseSignal((s) => s + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#48615b] px-2.5 py-1 text-xs font-semibold text-[#203d38] hover:bg-[#eaf1ee]"
            >
              {allCollapsed ? (
                <>
                  <ChevronsUpDown size={13} /> Expand all
                </>
              ) : (
                <>
                  <ChevronsDownUp size={13} /> Collapse all
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Accounting summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        {[
          [
            "Verified sales recorded",
            money(totals.salesAmount),
            `${totals.bagsSold.toLocaleString()} bags sold`,
          ],
          [
            "Pending verification",
            money(totals.pendingAmount),
            `${totals.pendingCount.toLocaleString()} sales awaiting review`,
          ],
          [
            "Disputed sales",
            money(totals.disputedAmount),
            `${totals.disputedCount.toLocaleString()} sales flagged`,
          ],
          [
            "Cash received",
            money(totals.payments.cash),
            "Verified sales paid in cash",
          ],
          [
            "Mobile money",
            money(totals.payments.mobileMoney),
            "Verified sales paid by mobile money",
          ],
          [
            "Bank payments on sales",
            money(totals.payments.bank),
            "Verified sales paid directly to bank",
          ],
          [
            "Debt payments received",
            money(totals.debtReceipts),
            `${filtered.debtPayments.length} payments`,
          ],
          [
            "Expenses",
            money(totals.expenses),
            `${filtered.expenses.length + filtered.adminExpenses.length} entries`,
          ],
          [
            "Bank deposits",
            money(totals.deposits),
            `${deposits.length} deposits`,
          ],
          [
            "Net cash movement",
            money(totals.netCashMovement),
            "Verified cash sales + debt receipts − expenses − deposits",
          ],
          [
            "Roll material used",
            `${totals.production.rolls.toLocaleString()} rolls`,
            `${totals.production.kg.toLocaleString()} kg`,
          ],
          [
            "Finished bags produced",
            totals.production.bags.toLocaleString(),
            `${totals.production.leakages.toLocaleString()} leakages · ${totals.production.giveaways.toLocaleString()} giveaways`,
          ],
          [
            "Entries in period",
            Object.values(filtered)
              .reduce((sum, list) => sum + list.length, 0)
              .toLocaleString(),
            "Across all report sections",
          ],
        ].map(([label, value, detail]) => (
          <article key={label} className="overall-report-card min-w-0 p-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[#365651]">
              {label}
            </h2>
            <p className="mt-1.5 break-words text-lg font-extrabold text-[#123b3d]">
              {value}
            </p>
            <p className="report-muted mt-0.5 text-xs">{detail}</p>
          </article>
        ))}
      </section>

      <ReportSection
        id="sec-sales"
        title="Sales and payment allocation"
        count={filtered.sales.length}
        rows={filtered.sales}
        columns={salesColumns}
        defaultPageSize={15}
        emptyMessage="No sales entries were recorded in this date range."
      />
      <ReportSection
        id="sec-debts"
        title="Debt payments received"
        count={filtered.debtPayments.length}
        rows={filtered.debtPayments}
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Customer",
            sortKey: "customer",
            sortValue: (row) => row.customerName ?? row.customer ?? "",
            render: (row) => text(row.customerName ?? row.customer),
          },
          {
            label: "Amount received",
            sortKey: "amount",
            align: "right",
            sortValue: (row) => number(row.amount),
            render: (row) => money(row.amount),
          },
          {
            label: "Payment method",
            sortKey: "method",
            sortValue: (row) => row.paymentMethod ?? row.method ?? "",
            render: (row) => text(row.paymentMethod ?? row.method),
          },
          {
            label: "Reference / note",
            sortKey: "reference",
            sortValue: (row) => row.reference ?? row.notes ?? "",
            render: (row) => text(row.reference ?? row.notes),
          },
          {
            label: "Recorded by",
            key: "recordedBy",
            render: (row) => text(row.recordedBy),
          },
        ]}
        emptyMessage="No debt payments were recorded in this date range."
      />
      <ReportSection
        id="sec-expenses"
        title="Manager and owner expenses"
        count={allExpenses.length}
        rows={allExpenses}
        defaultPageSize={15}
        columns={[
          ...datedColumns,
          {
            label: "Account",
            key: "accountSource",
            render: (row) => row.accountSource,
          },
          ...expenseColumns.slice(1),
        ]}
        emptyMessage="No expenses were recorded in this date range."
      />
      <ReportSection
        id="sec-deposits"
        title="Bank deposits"
        count={deposits.length}
        rows={deposits}
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Account",
            key: "accountSource",
            render: (row) => row.accountSource,
          },
          {
            label: "Bank",
            key: "bankName",
            render: (row) => text(row.bankName),
          },
          {
            label: "Reference",
            key: "reference",
            render: (row) => text(row.reference),
          },
          {
            label: "Amount",
            sortKey: "amount",
            align: "right",
            sortValue: (row) => number(row.amount),
            render: (row) => money(row.amount),
          },
          {
            label: "Deposited by",
            sortKey: "depositedBy",
            sortValue: (row) => row.depositedBy ?? row.recordedBy ?? "",
            render: (row) => text(row.depositedBy ?? row.recordedBy),
          },
        ]}
        emptyMessage="No bank deposits were recorded in this date range."
      />
      <ReportSection
        id="sec-production"
        title="Production runs"
        count={filtered.productionRuns.length}
        rows={filtered.productionRuns}
        defaultPageSize={15}
        columns={[
          ...datedColumns,
          {
            label: "Machine / shift",
            sortKey: "machineShift",
            sortValue: (row) => `${row.machineUnit || ""} ${row.shift || ""}`,
            render: (row) => `${text(row.machineUnit)} / ${text(row.shift)}`,
          },
          {
            label: "Operator",
            sortKey: "operator",
            sortValue: (row) => row.operatorName ?? row.operator ?? "",
            render: (row) => text(row.operatorName ?? row.operator),
          },
          {
            label: "Rolls used",
            sortKey: "rollsUsed",
            align: "right",
            sortValue: (row) =>
              number(row.rollsUsedCount ?? row.rollsUsed ?? row.rollsCount),
            render: (row) =>
              number(
                row.rollsUsedCount ?? row.rollsUsed ?? row.rollsCount,
              ).toLocaleString(),
          },
          {
            label: "Material kg",
            sortKey: "kg",
            align: "right",
            sortValue: (row) =>
              number(row.weightUsedKg ?? row.weightKg ?? row.weightUsed),
            render: (row) =>
              number(
                row.weightUsedKg ?? row.weightKg ?? row.weightUsed,
              ).toLocaleString(),
          },
          {
            label: "Packing bags used",
            sortKey: "bagsUsed",
            align: "right",
            sortValue: (row) =>
              number(row.bagsUsedQty ?? row.packingBagsUsed),
            render: (row) =>
              number(row.bagsUsedQty ?? row.packingBagsUsed).toLocaleString(),
          },
          {
            label: "Bags produced",
            sortKey: "bagsProduced",
            align: "right",
            sortValue: (row) =>
              number(
                row.netAvailableBags ?? row.bagsProduced ?? row.actualBags,
              ),
            render: (row) =>
              number(
                row.netAvailableBags ?? row.bagsProduced ?? row.actualBags,
              ).toLocaleString(),
          },
          {
            label: "Leakages",
            sortKey: "leakages",
            align: "right",
            sortValue: (row) => number(row.leakageBags),
            render: (row) => number(row.leakageBags).toLocaleString(),
          },
          {
            label: "Giveaways",
            sortKey: "giveaways",
            align: "right",
            sortValue: (row) => number(row.freeBags),
            render: (row) => number(row.freeBags).toLocaleString(),
          },
          {
            label: "Recorded by",
            key: "recordedBy",
            render: (row) => text(row.recordedBy),
          },
          { label: "Notes", key: "notes", render: (row) => text(row.notes) },
        ]}
        emptyMessage="No production runs were recorded in this date range."
      />
      <ReportSection
        id="sec-intake"
        title="Film roll receipts"
        count={filtered.intake.length}
        rows={filtered.intake}
        defaultCollapsed
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Roll type",
            sortKey: "rollType",
            sortValue: (row) => rollName(row.rollTypeId),
            render: (row) => text(rollName(row.rollTypeId)),
          },
          {
            label: "Supplier",
            key: "supplier",
            render: (row) => text(row.supplier),
          },
          {
            label: "Rolls received",
            sortKey: "qty",
            align: "right",
            sortValue: (row) => number(row.qty ?? row.rollsCount),
            render: (row) => number(row.qty ?? row.rollsCount).toLocaleString(),
          },
          {
            label: "Weight kg",
            sortKey: "weightKg",
            align: "right",
            sortValue: (row) => number(row.weightKg),
            render: (row) => number(row.weightKg).toLocaleString(),
          },
          {
            label: "Batch / reference",
            sortKey: "batch",
            sortValue: (row) => row.batchNo ?? row.reference ?? "",
            render: (row) => text(row.batchNo ?? row.reference),
          },
          {
            label: "Recorded by",
            key: "recordedBy",
            render: (row) => text(row.recordedBy),
          },
        ]}
        emptyMessage="No film roll receipts were recorded in this date range."
      />
      <ReportSection
        id="sec-issuance"
        title="Film roll transfers to managers"
        count={filtered.issuance.length}
        rows={filtered.issuance}
        defaultCollapsed
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Roll type",
            sortKey: "rollType",
            sortValue: (row) => rollName(row.rollTypeId),
            render: (row) => text(rollName(row.rollTypeId)),
          },
          {
            label: "Rolls issued",
            sortKey: "qty",
            align: "right",
            sortValue: (row) => number(row.qty ?? row.rollsCount),
            render: (row) => number(row.qty ?? row.rollsCount).toLocaleString(),
          },
          {
            label: "Weight kg",
            sortKey: "weightKg",
            align: "right",
            sortValue: (row) => number(row.weightKg),
            render: (row) => number(row.weightKg).toLocaleString(),
          },
          {
            label: "Acceptance",
            sortKey: "status",
            sortValue: (row) =>
              row.status ?? (row.accepted ? "Accepted" : "Pending"),
            render: (row) =>
              text(row.status ?? (row.accepted ? "Accepted" : "Pending")),
          },
          {
            label: "Physical count",
            sortKey: "physicalCount",
            align: "right",
            sortValue: (row) => number(row.physicalCount),
            render: (row) => text(row.physicalCount),
          },
          {
            label: "Confirmed by",
            key: "confirmedBy",
            render: (row) => text(row.confirmedBy),
          },
          {
            label: "Issued by",
            sortKey: "issuedBy",
            sortValue: (row) => row.issuedBy ?? row.recordedBy ?? "",
            render: (row) => text(row.issuedBy ?? row.recordedBy),
          },
        ]}
        emptyMessage="No film roll transfers were recorded in this date range."
      />
      <ReportSection
        id="sec-bag-intake"
        title="Packing bag receipts"
        count={filtered.bagIntake.length}
        rows={filtered.bagIntake}
        defaultCollapsed
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Bag type",
            sortKey: "bagType",
            sortValue: (row) => bagName(row.bagTypeId),
            render: (row) => text(bagName(row.bagTypeId)),
          },
          {
            label: "Supplier",
            key: "supplier",
            render: (row) => text(row.supplier),
          },
          {
            label: "Quantity received",
            sortKey: "qty",
            align: "right",
            sortValue: (row) => number(row.qty),
            render: (row) => number(row.qty).toLocaleString(),
          },
          {
            label: "Recorded by",
            key: "recordedBy",
            render: (row) => text(row.recordedBy),
          },
        ]}
        emptyMessage="No packing bag receipts were recorded in this date range."
      />
      <ReportSection
        id="sec-bag-issuance"
        title="Packing bag transfers"
        count={filtered.bagIssuance.length}
        rows={filtered.bagIssuance}
        defaultCollapsed
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Bag type",
            sortKey: "bagType",
            sortValue: (row) => bagName(row.bagTypeId),
            render: (row) => text(bagName(row.bagTypeId)),
          },
          {
            label: "Quantity issued",
            sortKey: "qty",
            align: "right",
            sortValue: (row) => number(row.qty),
            render: (row) => number(row.qty).toLocaleString(),
          },
          {
            label: "Acceptance",
            sortKey: "status",
            sortValue: (row) =>
              row.status ?? (row.accepted ? "Accepted" : "Pending"),
            render: (row) =>
              text(row.status ?? (row.accepted ? "Accepted" : "Pending")),
          },
          {
            label: "Physical count",
            sortKey: "physicalCount",
            align: "right",
            sortValue: (row) => number(row.physicalCount),
            render: (row) => text(row.physicalCount),
          },
          {
            label: "Confirmed by",
            key: "confirmedBy",
            render: (row) => text(row.confirmedBy),
          },
          {
            label: "Issued by",
            sortKey: "issuedBy",
            sortValue: (row) => row.issuedBy ?? row.recordedBy ?? "",
            render: (row) => text(row.issuedBy ?? row.recordedBy),
          },
        ]}
        emptyMessage="No packing bag transfers were recorded in this date range."
      />
      <ReportSection
        id="sec-bag-usage"
        title="Packing bag usage"
        count={filtered.bagUsage.length}
        rows={filtered.bagUsage}
        defaultCollapsed
        defaultPageSize={10}
        columns={[
          ...datedColumns,
          {
            label: "Quantity used",
            sortKey: "qty",
            align: "right",
            sortValue: (row) =>
              number(row.qty ?? row.usedQty ?? row.packingBagsUsed),
            render: (row) =>
              number(
                row.qty ?? row.usedQty ?? row.packingBagsUsed,
              ).toLocaleString(),
          },
          { label: "Reason", key: "reason", render: (row) => text(row.reason) },
          {
            label: "Used by",
            sortKey: "usedBy",
            sortValue: (row) => row.usedBy ?? row.recordedBy ?? "",
            render: (row) => text(row.usedBy ?? row.recordedBy),
          },
        ]}
        emptyMessage="No packing bag usage was recorded in this date range."
      />
      <ReportSection
        id="sec-water-depot"
        title="Finished goods depot movements"
        count={filtered.waterDepotMovements.length}
        rows={filtered.waterDepotMovements}
        defaultCollapsed
        columns={[
          ...datedColumns,
          {
            label: "Movement",
            sortKey: "direction",
            sortValue: (row) => row.direction || "in",
            render: (row) => (row.direction === "out" ? "Outgoing" : "Incoming"),
          },
          {
            label: "Depot",
            sortKey: "depotId",
            sortValue: (row) => row.depotName || depotName(row.depotId || row.warehouseId),
            render: (row) => text(row.depotName || depotName(row.depotId || row.warehouseId)),
          },
          {
            label: "Finished bags",
            sortKey: "quantity",
            align: "right",
            sortValue: (row) => number(row.quantity),
            render: (row) => number(row.quantity).toLocaleString(),
          },
          {
            label: "From / to",
            sortKey: "counterparty",
            sortValue: (row) => row.counterparty || "",
            render: (row) => text(row.counterparty),
          },
          { label: "Reference / notes", key: "notes", render: (row) => text(row.notes) },
          {
            label: "Recorded by",
            sortKey: "recordedBy",
            sortValue: (row) => row.recordedBy || "",
            render: (row) => text(row.recordedBy),
          },
        ]}
        emptyMessage="No finished goods depot movements were recorded in this date range."
      />
    </div>
  );
}
