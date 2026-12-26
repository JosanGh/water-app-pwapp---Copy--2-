import { useState, useMemo } from "react";
import {
  Printer,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Truck,
  Calendar,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { fmt, fmtGHS, todayISO } from "../../lib/helpers";

function parseLocalDate(dateValue) {
  if (!dateValue) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateValue));
  if (isoMatch) {
    return new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      12,
      0,
      0,
    );
  }
  const parsed = new Date(dateValue);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getVerificationStatus(sale) {
  const raw = String(sale?.verificationStatus || "").trim().toLowerCase();
  if (raw === "pending" || raw === "disputed" || raw === "verified") {
    return raw;
  }
  // Backward-compatible default for legacy/owner/manager entries without a status flag
  return "verified";
}

function getSaleAmount(sale) {
  const status = getVerificationStatus(sale);
  if (
    status === "verified" &&
    sale?.verifiedAmount != null &&
    sale?.verifiedAmount !== ""
  ) {
    return Number(sale.verifiedAmount) || 0;
  }
  return Number(sale?.totalAmount ?? sale?.amountPaid ?? sale?.amount ?? 0) || 0;
}

function getPersonIds(person = {}) {
  return new Set(
    [person.id, person.userId, person.driverId, person.cashierId]
      .filter(Boolean)
      .map(String),
  );
}

function recordMatchesPerson(sale, person, idsSet) {
  if (!idsSet || idsSet.size === 0) return false;
  const candidates = [
    sale?.driverId,
    sale?.cashierId,
    sale?.broughtByUserId,
    sale?.recordedByUserId,
  ]
    .filter(Boolean)
    .map(String);

  if (candidates.some((id) => idsSet.has(id))) return true;

  const personName = String(person?.name || "").trim().toLowerCase();
  if (!personName) return false;
  const saleNames = [
    sale?.driverName,
    sale?.cashierName,
    sale?.broughtByName,
    sale?.recordedBy,
  ]
    .filter(Boolean)
    .map((n) => String(n).trim().toLowerCase());
  return saleNames.includes(personName);
}

function VerificationBadge({ status }) {
  const normalized = String(status || "verified").toLowerCase();
  if (normalized === "pending") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
        Pending
      </span>
    );
  }
  if (normalized === "disputed") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
        Disputed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
      Verified
    </span>
  );
}

export function ReportsModule({ data = {}, session = {} }) {
  const currentRoleId = String(session?.role || "").toLowerCase();
  const currentUserId = String(
    session?.id || session?.userId || session?.driverId || session?.cashierId || "",
  );

  const isAdmin = currentRoleId === "owner" || currentRoleId === "admin";
  const isDriver = currentRoleId === "driver";
  const isCashier = currentRoleId === "cashier";
  const isRestrictedStaff = isDriver || isCashier;

  const [activeTab, setActiveTab] = useState("drivers");

  const driversList = useMemo(() => {
    return (data?.users || []).filter(
      (u) => String(u?.role || "").toLowerCase() === "driver",
    );
  }, [data?.users]);

  const cashiersList = useMemo(() => {
    return (data?.users || []).filter(
      (u) => String(u?.role || "").toLowerCase() === "cashier",
    );
  }, [data?.users]);

  const staffList = useMemo(() => {
    const combined = [
      ...driversList.map((d) => ({ ...d, _role: "driver" })),
      ...cashiersList.map((c) => ({ ...c, _role: "cashier" })),
    ];
    const seen = new Set();
    return combined.filter((person) => {
      const key = String(person.id || person.userId || person.name || "");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [driversList, cashiersList]);

  const [roleFilter, setRoleFilter] = useState("all"); // all | driver | cashier
  const [filterPerson, setFilterPerson] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedDate, setSelectedDate] = useState("all");

  const selectablePeople = useMemo(() => {
    if (roleFilter === "driver") return driversList;
    if (roleFilter === "cashier") return cashiersList;
    return staffList;
  }, [roleFilter, driversList, cashiersList, staffList]);

  const salesFiltered = useMemo(() => {
    const allSales = Array.isArray(data?.sales) ? data.sales : [];

    let scoped = allSales;
    if (isRestrictedStaff) {
      const selfIds = new Set(
        [
          currentUserId,
          session?.id,
          session?.userId,
          session?.driverId,
          session?.cashierId,
        ]
          .filter(Boolean)
          .map(String),
      );
      scoped = allSales.filter((s) =>
        recordMatchesPerson(s, { name: session?.name }, selfIds),
      );
    } else {
      if (roleFilter === "driver") {
        scoped = scoped.filter((s) => {
          const r = String(
            s?.role || s?.recordedByRole || s?.broughtByRole || "",
          ).toLowerCase();
          return Boolean(s?.driverId) || r === "driver";
        });
      } else if (roleFilter === "cashier") {
        scoped = scoped.filter((s) => {
          const r = String(
            s?.role || s?.recordedByRole || s?.broughtByRole || "",
          ).toLowerCase();
          return (
            Boolean(s?.cashierId) ||
            r === "cashier" ||
            (!s?.driverId && Boolean(s?.recordedByUserId))
          );
        });
      }

      if (filterPerson && filterPerson !== "all") {
        const matched = staffList.find(
          (p) =>
            String(p.id) === String(filterPerson) ||
            String(p.userId) === String(filterPerson),
        );
        const validIds = new Set(
          [filterPerson, ...Array.from(getPersonIds(matched || {}))],
        );
        scoped = scoped.filter((s) =>
          recordMatchesPerson(s, matched || {}, validIds),
        );
      }
    }

    if (statusFilter === "all") return scoped;
    return scoped.filter((s) => getVerificationStatus(s) === statusFilter);
  }, [
    data?.sales,
    isRestrictedStaff,
    currentUserId,
    session,
    roleFilter,
    filterPerson,
    statusFilter,
    staffList,
  ]);

  const metrics = useMemo(() => {
    const todayStr = todayISO();
    const todayNoon = parseLocalDate(todayStr);

    let daily = 0;
    let weekly = 0;
    let monthly = 0;
    let annual = 0;
    let pendingTotal = 0;
    let disputedTotal = 0;

    salesFiltered.forEach((s) => {
      const status = getVerificationStatus(s);
      const amount = getSaleAmount(s);

      if (status === "pending") {
        pendingTotal += amount;
        return;
      }
      if (status === "disputed") {
        disputedTotal += amount;
        return;
      }

      const d = parseLocalDate(s.date || s.timestamp);
      if (!d || !todayNoon) return;

      const dateStr = String(s.date || "").slice(0, 10);
      const diffDays = (todayNoon.getTime() - d.getTime()) / (1000 * 3600 * 24);

      if (dateStr === todayStr) daily += amount;
      if (diffDays >= 0 && diffDays < 7) weekly += amount;
      if (
        d.getMonth() === todayNoon.getMonth() &&
        d.getFullYear() === todayNoon.getFullYear()
      ) {
        monthly += amount;
      }
      if (d.getFullYear() === todayNoon.getFullYear()) annual += amount;
    });

    return {
      daily,
      weekly,
      monthly,
      annual,
      pendingTotal,
      disputedTotal,
    };
  }, [salesFiltered]);

  const staffStats = useMemo(() => {
    const todayStr = todayISO();
    const allSales = Array.isArray(data?.sales) ? data.sales : [];
    const issuanceRows = Array.isArray(data?.sachetIssuance)
      ? data.sachetIssuance
      : [];

    let visiblePeople = staffList;
    if (isRestrictedStaff) {
      visiblePeople = staffList.filter((p) => {
        const ids = getPersonIds(p);
        return currentUserId && ids.has(currentUserId);
      });
      if (visiblePeople.length === 0 && session?.name) {
        visiblePeople = [
          {
            id: currentUserId,
            userId: currentUserId,
            name: session.name,
            role: currentRoleId,
            _role: currentRoleId,
            truckNo: session.truckNo || "Assigned Unit",
          },
        ];
      }
    } else if (roleFilter === "driver") {
      visiblePeople = staffList.filter((p) => p._role === "driver");
    } else if (roleFilter === "cashier") {
      visiblePeople = staffList.filter((p) => p._role === "cashier");
    }

    return visiblePeople.map((person) => {
      const personIds = getPersonIds(person);
      const personSales = allSales.filter((s) =>
        recordMatchesPerson(s, person, personIds),
      );

      const verifiedSales = personSales.filter(
        (s) => getVerificationStatus(s) === "verified",
      );
      const pendingSales = personSales.filter(
        (s) => getVerificationStatus(s) === "pending",
      );
      const disputedSales = personSales.filter(
        (s) => getVerificationStatus(s) === "disputed",
      );

      const totalBags = verifiedSales.reduce(
        (acc, s) => acc + (Number(s.bagsSold ?? s.qty ?? 0) || 0),
        0,
      );
      const totalRevenue = verifiedSales.reduce(
        (acc, s) => acc + getSaleAmount(s),
        0,
      );
      const pendingRevenue = pendingSales.reduce(
        (acc, s) => acc + getSaleAmount(s),
        0,
      );
      const disputedRevenue = disputedSales.reduce(
        (acc, s) => acc + getSaleAmount(s),
        0,
      );
      const todayBags = verifiedSales
        .filter((s) => String(s.date || "").slice(0, 10) === todayStr)
        .reduce((acc, s) => acc + (Number(s.bagsSold ?? s.qty ?? 0) || 0), 0);

      const openHandoverBags = issuanceRows
        .filter((row) => {
          const reconciled =
            row?.reconciled ||
            String(row?.status || "").toUpperCase() === "RECONCILED";
          if (reconciled || row?.distributionType === "free") return false;
          const issuedToId = String(row?.issuedToUserId || "");
          const issuedToName = String(row?.issuedToName || "")
            .trim()
            .toLowerCase();
          return (
            (issuedToId && personIds.has(issuedToId)) ||
            (issuedToName &&
              issuedToName === String(person.name || "").trim().toLowerCase())
          );
        })
        .reduce(
          (acc, row) => acc + (Number(row?.bagsIssued ?? row?.qty ?? 0) || 0),
          0,
        );

      return {
        ...person,
        roleLabel: person._role === "cashier" ? "Cashier" : "Driver",
        totalSalesCount: personSales.length,
        pendingCount: pendingSales.length,
        disputedCount: disputedSales.length,
        totalBags,
        totalRevenue,
        pendingRevenue,
        disputedRevenue,
        todayBags,
        openHandoverBags,
      };
    });
  }, [
    staffList,
    data?.sales,
    data?.sachetIssuance,
    isRestrictedStaff,
    roleFilter,
    currentUserId,
    currentRoleId,
    session,
  ]);

  // Aggregate daily transactions matching intake and issuance by date
  const dailyAuditData = useMemo(() => {
    const intakeByDate = {};
    const issuanceByDate = {};

    (data?.intake || []).forEach((i) => {
      const d = String(i.date || "").slice(0, 10);
      if (!d) return;
      if (!intakeByDate[d]) intakeByDate[d] = { rolls: 0, bags: 0 };
      intakeByDate[d].rolls += Number(i.qty || 0) || 0;
    });

    (data?.bagIntake || []).forEach((bi) => {
      const d = String(bi.date || "").slice(0, 10);
      if (!d) return;
      if (!intakeByDate[d]) intakeByDate[d] = { rolls: 0, bags: 0 };
      intakeByDate[d].bags += Number(bi.qty || 0) || 0;
    });

    (data?.issuance || []).forEach((iss) => {
      const d = String(iss.date || "").slice(0, 10);
      if (!d) return;
      if (!issuanceByDate[d]) issuanceByDate[d] = { rolls: 0, bags: 0 };
      issuanceByDate[d].rolls += Number(iss.qty || 0) || 0;
    });

    (data?.bagIssuance || []).forEach((biss) => {
      const d = String(biss.date || "").slice(0, 10);
      if (!d) return;
      if (!issuanceByDate[d]) issuanceByDate[d] = { rolls: 0, bags: 0 };
      issuanceByDate[d].bags += Number(biss.qty || 0) || 0;
    });

    const allDates = Array.from(
      new Set([...Object.keys(intakeByDate), ...Object.keys(issuanceByDate)]),
    ).sort((a, b) => b.localeCompare(a));

    return allDates.map((date) => {
      const rIntake = intakeByDate[date]?.rolls || 0;
      const bIntake = intakeByDate[date]?.bags || 0;
      const rIssued = issuanceByDate[date]?.rolls || 0;
      const bIssued = issuanceByDate[date]?.bags || 0;

      return {
        date,
        rollsIntake: rIntake,
        bagsIntake: bIntake,
        rollsIssued: rIssued,
        bagsIssued: bIssued,
        balanceRolls: rIntake - rIssued,
        balanceBags: bIntake - bIssued,
      };
    });
  }, [data?.intake, data?.bagIntake, data?.issuance, data?.bagIssuance]);

  const uniqueDates = useMemo(
    () => dailyAuditData.map((d) => d.date),
    [dailyAuditData],
  );

  const filteredData = useMemo(() => {
    if (selectedDate === "all") return dailyAuditData;
    return dailyAuditData.filter((row) => row.date === selectedDate);
  }, [dailyAuditData, selectedDate]);

  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, r) => ({
        rollsIntake: acc.rollsIntake + r.rollsIntake,
        bagsIntake: acc.bagsIntake + r.bagsIntake,
        rollsIssued: acc.rollsIssued + r.rollsIssued,
        bagsIssued: acc.bagsIssued + r.bagsIssued,
        balanceRolls: acc.balanceRolls + r.balanceRolls,
        balanceBags: acc.balanceBags + r.balanceBags,
      }),
      {
        rollsIntake: 0,
        bagsIntake: 0,
        rollsIssued: 0,
        bagsIssued: 0,
        balanceRolls: 0,
        balanceBags: 0,
      },
    );
  }, [filteredData]);

  const handleGeneratePdf = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-display font-800 text-2xl text-[#0B3B45]">
            {isDriver
              ? "Driver Delivery Portal"
              : isCashier
                ? "Cashier Sales Portal"
                : "Reports, Drivers & Cashiers"}
          </p>
          <p className="text-sm text-[#5B6B68]">
            Driver and cashier performance, verification status, handovers, and periodic revenue analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleGeneratePdf}
            className="btn-primary py-1.5 px-3 text-xs bg-[#1C8C9E] flex items-center gap-1.5"
          >
            <Printer size={14} /> Generate PDF Report
          </button>

          <div className="flex gap-1 bg-white rounded-xl border border-[#DDE3DA] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("drivers")}
              className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                activeTab === "drivers"
                  ? "bg-[#0B3B45] text-white"
                  : "text-gray-600"
              }`}
            >
              Staff Dashboard
            </button>

            {!isRestrictedStaff && (
              <button
                type="button"
                onClick={() => setActiveTab("ledger")}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  activeTab === "ledger"
                    ? "bg-[#0B3B45] text-white"
                    : "text-gray-600"
                }`}
              >
                Periodic Sales Ledger
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab("stock")}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  activeTab === "stock"
                    ? "bg-[#0B3B45] text-white"
                    : "text-gray-600"
                }`}
              >
                All Rolls & Packing
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Printable Area */}
      <div id="printable-area" className="space-y-5">
        {activeTab === "drivers" && (
          <div className="space-y-5">
            {!isRestrictedStaff && (
              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter("all");
                    setFilterPerson("all");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    roleFilter === "all"
                      ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                      : "bg-white text-[#0B3B45] border-[#DDE3DA]"
                  }`}
                >
                  All Staff ({staffList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter("driver");
                    setFilterPerson("all");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    roleFilter === "driver"
                      ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                      : "bg-white text-[#0B3B45] border-[#DDE3DA]"
                  }`}
                >
                  Drivers ({driversList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter("cashier");
                    setFilterPerson("all");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    roleFilter === "cashier"
                      ? "bg-[#0B3B45] text-white border-[#0B3B45]"
                      : "bg-white text-[#0B3B45] border-[#DDE3DA]"
                  }`}
                >
                  Cashiers ({cashiersList.length})
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {staffStats.length === 0 ? (
                <div className="col-span-full bg-white p-8 rounded-2xl border border-[#DDE3DA] text-center text-gray-500">
                  No active driver or cashier profile found for this session.
                </div>
              ) : (
                staffStats.map((person) => (
                  <div
                    key={`${person._role}-${person.id || person.userId || person.name}`}
                    className="bg-white p-5 rounded-2xl border border-[#DDE3DA] shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[#EDEFEA] pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#0B3B45] flex items-center justify-center text-white">
                          {person._role === "cashier" ? (
                            <Wallet size={18} />
                          ) : (
                            <Truck size={18} />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-[#0B3B45] text-sm">
                            {person.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#5B6B68]">
                            {person._role === "cashier"
                              ? "POS / Counter Desk"
                              : `Reg: ${person.truckNo || "N/A"}`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          person._role === "cashier"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {person.roleLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-[#F7F8F5] p-2.5 rounded-lg">
                        <p className="text-gray-500 font-semibold text-[10px]">
                          Today Verified Bags
                        </p>
                        <p className="font-mono font-bold text-sm text-[#0B3B45]">
                          {fmt(person.todayBags, 0)} bags
                        </p>
                      </div>
                      <div className="bg-[#F7F8F5] p-2.5 rounded-lg">
                        <p className="text-gray-500 font-semibold text-[10px]">
                          Verified Sold Volume
                        </p>
                        <p className="font-mono font-bold text-sm text-[#1C8C9E]">
                          {fmt(person.totalBags, 0)} bags
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="bg-amber-50/70 border border-amber-200 px-2.5 py-2 rounded-lg">
                        <p className="text-amber-800 font-semibold">
                          Pending ({person.pendingCount})
                        </p>
                        <p className="font-mono font-bold text-amber-950">
                          {fmtGHS(person.pendingRevenue)}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 px-2.5 py-2 rounded-lg">
                        <p className="text-slate-700 font-semibold">
                          Open Handover
                        </p>
                        <p className="font-mono font-bold text-slate-900">
                          {fmt(person.openHandoverBags, 0)} bags
                        </p>
                      </div>
                    </div>

                    {person.disputedCount > 0 && (
                      <div className="bg-red-50 border border-red-200 px-3 py-2 rounded-xl flex justify-between items-center text-xs">
                        <span className="font-semibold text-red-800">
                          Disputed ({person.disputedCount})
                        </span>
                        <span className="font-mono font-bold text-red-900">
                          {fmtGHS(person.disputedRevenue)}
                        </span>
                      </div>
                    )}

                    <div className="bg-[#EAF3F1] p-3 rounded-xl border border-[#BFDCD6] flex justify-between items-center">
                      <span className="text-xs font-semibold text-[#0B3B45]">
                        Verified Lifetime Revenue
                      </span>
                      <span className="font-mono font-extrabold text-sm text-[#2A6E4A]">
                        {fmtGHS(person.totalRevenue)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === "ledger" && !isRestrictedStaff && (
          <div className="space-y-5">
            <div className="flex flex-wrap justify-between items-center gap-3 no-print">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#0B3B45]">Role:</span>
                <select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setFilterPerson("all");
                  }}
                  className="inp w-36"
                >
                  <option value="all">All Staff</option>
                  <option value="driver">Drivers</option>
                  <option value="cashier">Cashiers</option>
                </select>

                <span className="text-xs font-bold text-[#0B3B45] ml-2">
                  Staff:
                </span>
                <select
                  value={filterPerson}
                  onChange={(e) => setFilterPerson(e.target.value)}
                  className="inp w-56"
                >
                  <option value="all">All Drivers & Cashiers</option>
                  {selectablePeople.map((p) => (
                    <option key={p.id || p.userId} value={p.id || p.userId}>
                      {p.name} ({String(p.role || p._role || "").toLowerCase()})
                    </option>
                  ))}
                </select>

                <span className="text-xs font-bold text-[#0B3B45] ml-2">
                  Status:
                </span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="inp w-40"
                >
                  <option value="all">All Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="disputed">Disputed</option>
                </select>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-amber-800">
                  Pending: {fmtGHS(metrics.pendingTotal)}
                </span>
                <span className="text-red-700">
                  Disputed: {fmtGHS(metrics.disputedTotal)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                icon={Truck}
                label="Verified Daily Sales"
                value={fmtGHS(metrics.daily)}
                accent="#1C8C9E"
              />
              <StatCard
                icon={Calendar}
                label="Verified Weekly (7-Day)"
                value={fmtGHS(metrics.weekly)}
                accent="#2A6E4A"
              />
              <StatCard
                icon={TrendingUp}
                label="Verified Monthly Sales"
                value={fmtGHS(metrics.monthly)}
                accent="#E8A23D"
              />
              <StatCard
                icon={Wallet}
                label="Verified Annual Sales"
                value={fmtGHS(metrics.annual)}
                accent="#0B3B45"
              />
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
              <p className="font-bold text-[#0B3B45] mb-3">
                Sales Ledger by Driver & Cashier
              </p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F7F8F5] text-left">
                    <th className="p-2">Date</th>
                    <th className="p-2">Staff</th>
                    <th className="p-2">Role</th>
                    <th className="p-2">Customer</th>
                    <th className="p-2">Channel Ref</th>
                    <th className="p-2">Status</th>
                    <th className="p-2 text-right">Bags Sold</th>
                    <th className="p-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {salesFiltered.map((s, idx) => {
                    const matchedStaff = staffList.find((p) =>
                      recordMatchesPerson(s, p, getPersonIds(p)),
                    );
                    const status = getVerificationStatus(s);
                    const amount = getSaleAmount(s);
                    const roleText = matchedStaff
                      ? matchedStaff._role === "cashier"
                        ? "Cashier"
                        : "Driver"
                      : s?.cashierId
                        ? "Cashier"
                        : s?.driverId
                          ? "Driver"
                          : "Direct";
                    return (
                      <tr key={s.id || idx} className="border-t">
                        <td className="p-2 font-mono">{s.date || "—"}</td>
                        <td className="p-2 font-semibold text-blue-900">
                          {matchedStaff?.name ||
                            s.cashierName ||
                            s.driverName ||
                            s.broughtByName ||
                            s.recordedBy ||
                            "Direct Factory Sale"}
                        </td>
                        <td className="p-2 text-gray-600">{roleText}</td>
                        <td className="p-2">
                          {s.customer ?? s.customerName ?? "—"}
                        </td>
                        <td className="p-2 font-mono text-gray-600">
                          {s.channelRef || "—"}
                        </td>
                        <td className="p-2">
                          <VerificationBadge status={status} />
                        </td>
                        <td className="p-2 text-right font-mono">
                          {s.bagsSold ?? s.qty ?? 0}
                        </td>
                        <td
                          className={`p-2 text-right font-mono font-bold ${
                            status === "verified"
                              ? "text-green-800"
                              : status === "pending"
                                ? "text-amber-800"
                                : "text-red-700"
                          }`}
                        >
                          {fmtGHS(amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "stock" && isAdmin && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EDEFEA] pb-3">
              <div>
                <h3 className="font-bold text-lg text-[#0B3B45]">
                  Warehouse Rolls & Packing Bags Audit
                </h3>
                <p className="text-xs text-[#5B6B68]">
                  Date-matched intake, issuances to plant manager, and remaining
                  balances.
                </p>
              </div>

              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="inp text-xs w-48 no-print"
              >
                <option value="all">All Date Entries</option>
                {uniqueDates.map((dateStr) => (
                  <option key={dateStr} value={dateStr}>
                    {dateStr}
                  </option>
                ))}
              </select>
            </div>

            {/* Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-[#DDE3DA] shadow-sm flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
                  <ArrowDownLeft size={20} />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-gray-500 uppercase">
                    Warehouse Intake
                  </p>
                  <p className="font-mono font-extrabold text-sm text-[#0B3B45]">
                    {fmt(totals.rollsIntake, 0)} Rolls /{" "}
                    {fmt(totals.bagsIntake, 0)} Bags
                  </p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-[#DDE3DA] shadow-sm flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <ArrowUpRight size={20} />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-gray-500 uppercase">
                    Issued to Manager
                  </p>
                  <p className="font-mono font-extrabold text-sm text-[#0B3B45]">
                    {fmt(totals.rollsIssued, 0)} Rolls /{" "}
                    {fmt(totals.bagsIssued, 0)} Bags
                  </p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-[#DDE3DA] shadow-sm flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <Scale size={20} />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-gray-500 uppercase">
                    Net Stock Balance
                  </p>
                  <p className="font-mono font-extrabold text-sm text-[#2A6E4A]">
                    {fmt(totals.balanceRolls, 0)} Rolls /{" "}
                    {fmt(totals.balanceBags, 0)} Bags
                  </p>
                </div>
              </div>
            </div>

            {/* Date Matching Table */}
            <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
              <div className="flex items-center justify-between mb-3">
                <p className="font-bold text-[#0B3B45]">
                  Daily Intake vs Issuance Balance Summary
                </p>
                <span className="text-xs text-gray-400 font-mono">
                  Entries: {filteredData.length}
                </span>
              </div>

              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F7F8F5] text-left border-b border-[#DDE3DA]">
                    <th className="p-2.5 font-bold text-[#0B3B45]">Date</th>
                    <th className="p-2.5 text-center bg-blue-50/50" colSpan={2}>
                      Warehouse Intake
                    </th>
                    <th
                      className="p-2.5 text-center bg-amber-50/50"
                      colSpan={2}
                    >
                      Issued to Manager
                    </th>
                    <th
                      className="p-2.5 text-center bg-emerald-50/50"
                      colSpan={2}
                    >
                      Closing Balance
                    </th>
                  </tr>
                  <tr className="bg-[#F7F8F5] text-left border-b border-[#DDE3DA] text-[11px] text-gray-500">
                    <th className="p-2">YYYY-MM-DD</th>
                    <th className="p-2 text-right bg-blue-50/30">Rolls</th>
                    <th className="p-2 text-right bg-blue-50/30">
                      Packing Bags
                    </th>
                    <th className="p-2 text-right bg-amber-50/30">Rolls</th>
                    <th className="p-2 text-right bg-amber-50/30">
                      Packing Bags
                    </th>
                    <th className="p-2 text-right bg-emerald-50/30">Rolls</th>
                    <th className="p-2 text-right bg-emerald-50/30">
                      Packing Bags
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredData.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-4 text-center text-gray-400 italic"
                      >
                        No matching intake or issuance records found.
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((row) => (
                      <tr
                        key={row.date}
                        className="border-t border-[#EDEFEA] hover:bg-[#F9FAF8]"
                      >
                        <td className="p-2 font-mono font-bold text-[#0B3B45]">
                          <div className="flex items-center gap-1.5">
                            <Calendar size={13} className="text-[#1C8C9E]" />
                            {row.date}
                          </div>
                        </td>

                        <td className="p-2 text-right font-mono text-blue-900 bg-blue-50/10">
                          {fmt(row.rollsIntake, 0)}
                        </td>
                        <td className="p-2 text-right font-mono text-blue-900 bg-blue-50/10">
                          {fmt(row.bagsIntake, 0)}
                        </td>

                        <td className="p-2 text-right font-mono text-amber-900 bg-amber-50/10">
                          {fmt(row.rollsIssued, 0)}
                        </td>
                        <td className="p-2 text-right font-mono text-amber-900 bg-amber-50/10">
                          {fmt(row.bagsIssued, 0)}
                        </td>

                        <td
                          className={`p-2 text-right font-mono font-bold bg-emerald-50/10 ${row.balanceRolls < 0 ? "text-red-600" : "text-emerald-800"}`}
                        >
                          {fmt(row.balanceRolls, 0)}
                        </td>
                        <td
                          className={`p-2 text-right font-mono font-bold bg-emerald-50/10 ${row.balanceBags < 0 ? "text-red-600" : "text-emerald-800"}`}
                        >
                          {fmt(row.balanceBags, 0)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {filteredData.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-[#0B3B45] bg-[#F7F8F5] font-bold">
                      <td className="p-2.5 text-[#0B3B45]">Total Sum</td>
                      <td className="p-2.5 text-right font-mono text-blue-900">
                        {fmt(totals.rollsIntake, 0)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-blue-900">
                        {fmt(totals.bagsIntake, 0)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-amber-900">
                        {fmt(totals.rollsIssued, 0)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-amber-900">
                        {fmt(totals.bagsIssued, 0)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-emerald-800">
                        {fmt(totals.balanceRolls, 0)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-emerald-800">
                        {fmt(totals.balanceBags, 0)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-[#DDE3DA] shadow-sm flex items-center gap-3">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
        style={{ backgroundColor: accent || "#0B3B45" }}
      >
        <Icon size={20} />
      </div>
      <div>
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
          {label}
        </p>
        <p className="font-mono font-extrabold text-base text-[#0B3B45]">
          {value}
        </p>
      </div>
    </div>
  );
}
