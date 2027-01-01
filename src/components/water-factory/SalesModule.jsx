import React, { useEffect, useState, useMemo } from "react";
import { Printer, Plus, Trash2, CheckCircle2, AlertTriangle } from "lucide-react";
import { ReceiptModal } from "./ReceiptModal";
import { IssuanceModal } from "./IssuanceModal";
import PaystackMomoTender from "../payout/PaystackMomoTender";
import { useWorkspacePaymentsAccess } from "../payout/useWorkspacePaymentsAccess";
import {
  uid,
  todayISO,
  fmt,
  fmtGHS,
  computeFinishedGoodsWithIssuance,
  computeCashBreakdown,
} from "../../lib/helpers";
import {
  SortableHeader,
} from "../common/SortableTable";
import {
  nextSortConfig,
  sortRows,
} from "../common/SortableTableUtils";

function computeManagerProductionBags(data, session) {
  const runs = Array.isArray(data?.productionRuns) ? data.productionRuns : [];
  return runs.reduce((sum, run) => {
    const actorMatch =
      !session?.id ||
      !run?.recordedByUserId ||
      run.recordedByUserId === session.id;
    if (!actorMatch) return sum;
    const bags = Number(
      run?.bagsProduced ?? run?.packedBags ?? run?.quantity ?? 0,
    );
    return sum + (Number.isFinite(bags) ? bags : 0);
  }, 0);
}

const createEmptyLine = (method = "cash") => ({
  id: uid(),
  bagsSold: "",
  creditBags: "0",
  freeBags: "0",
  leakageBags: "0",
  method,
  note: "",
});

export function SalesModule({ data, mutate, session, showToast, organizationId }) {
  const staffSources = useMemo(
    () =>
      (data?.users || []).filter(
        (u) =>
          u.role === "driver" || u.role === "cashier" || u.role === "worker",
      ),
    [data?.users],
  );
  const driversList = useMemo(
    () => staffSources.filter((u) => u.role === "driver"),
    [staffSources],
  );

  const role = String(session?.role || "").toLowerCase();
  const canVerifySales = role === "owner" || role === "manager";
  const initialVerificationStatus = canVerifySales ? "verified" : "pending";

  const finished = useMemo(() => computeFinishedGoodsWithIssuance(data), [data]);
  const cashBreakdown = useMemo(() => computeCashBreakdown(data), [data]);
  const verifiedCashAvailable = cashBreakdown.verifiedCashOnHand;
  const pendingCashAmount = cashBreakdown.pendingCash;

  const managerProductionBags = useMemo(
    () => computeManagerProductionBags(data, session),
    [data, session],
  );

  const pricePerBag = Number(data?.settings?.pricePerBag ?? 0);

  // Direct / worker-picked sale state
  const [accountType, setAccountType] = useState("factory_direct");
  const [broughtByUserId, setBroughtByUserId] = useState("");
  const [broughtByName, setBroughtByName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [bagsSold, setBagsSold] = useState("");
  const [creditBagsGiven, setCreditBagsGiven] = useState("0");
  const [freeBagsGiven, setFreeBagsGiven] = useState("0");
  const [leakageBagsGiven, setLeakageBagsGiven] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [channelRef, setChannelRef] = useState("");
  const [paystackMomoReference, setPaystackMomoReference] = useState("");
  const { active: paymentsActive } = useWorkspacePaymentsAccess(organizationId, "water");
  const paystackSaleAmount = (Number(bagsSold) || 0) * pricePerBag;
  useEffect(() => { setPaystackMomoReference(""); }, [paystackSaleAmount]);
  useEffect(() => { if (paymentMethod !== "paystack_momo") setPaystackMomoReference(""); }, [paymentMethod]);

  // Multi-customer bulk sales brought by one person
  const [bulkBroughtByUserId, setBulkBroughtByUserId] = useState("");
  const [bulkBroughtByName, setBulkBroughtByName] = useState("");
  const [bulkBatchRef, setBulkBatchRef] = useState("");
  const [bulkChannelRef, setBulkChannelRef] = useState("");
  const [bagsReceived, setBagsReceived] = useState("");
  const [customerLines, setCustomerLines] = useState([createEmptyLine("cash")]);

  // Credit payback state
  const openCreditSales = useMemo(
    () =>
      (data?.sales || []).filter(
        (s) =>
          Number(
            s.amountDue ??
              Math.max(0, (s.totalAmount || 0) - (s.amountPaid || 0)),
          ) > 0,
      ),
    [data?.sales],
  );
  const [selectedCreditSaleId, setSelectedCreditSaleId] = useState("");
  const [paybackAmount, setPaybackAmount] = useState("");
  const [paybackMethod, setPaybackMethod] = useState("cash");
  const [paybackChannelRef, setPaybackChannelRef] = useState("");

  // Bank deposit state
  const [depositAmount, setDepositAmount] = useState("");
  const [bankName, setBankName] = useState("");

  const [activeReceiptSale, setActiveReceiptSale] = useState(null);
  const [issuanceOpen, setIssuanceOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(null);

  // Table sort state (newest first by default)
  const [salesSort, setSalesSort] = useState({ key: "date", direction: "desc" });

  const handleSalesSort = (key) => {
    setSalesSort((prev) => nextSortConfig(prev, key, "desc"));
  };

  const sortedSales = useMemo(
    () =>
      sortRows(data?.sales || [], salesSort, (s, key) => {
        switch (key) {
          case "date":
            return s.date || "";
          case "broughtBy": {
            const matched = staffSources.find(
              (dr) =>
                dr.id ===
                (s.broughtByUserId || s.sourceUserId || s.driverId),
            );
            return (
              matched?.name ||
              s.broughtByName ||
              s.sourceName ||
              "Factory Direct"
            );
          }
          case "type":
            return s.kind === "bulk_handover"
              ? s.batchRef || "Bulk"
              : s.accountType || "factory_direct";
          case "received":
            return s.bagsReceived == null ? -1 : Number(s.bagsReceived);
          case "bagsSold":
            return Number(s.bagsSold || 0);
          case "creditBags":
            return Number(s.creditBags || 0);
          case "freeBags":
            return Number(s.freeBags || 0);
          case "leakageBags":
            return Number(s.leakageBags || 0);
          case "due":
            return Number(
              s.amountDue ??
                Math.max(
                  0,
                  Number(s.totalAmount || 0) - Number(s.amountPaid || 0),
                ),
            );
          case "totalAmount":
            return Number(s.totalAmount || 0);
          case "method":
            return s.method || s.paymentMethod || "cash";
          case "status":
            return s.verificationStatus || "verified";
          default:
            return s[key];
        }
      }),
    [data?.sales, salesSort, staffSources],
  );

  const bulkTotals = useMemo(() => {
    return customerLines.reduce(
      (acc, line) => {
        const sold = Number(line.bagsSold || 0);
        const credit = Number(line.creditBags || 0);
        const free = Number(line.freeBags || 0);
        const leakage = Number(line.leakageBags || 0);
        acc.sold += Number.isFinite(sold) ? sold : 0;
        acc.credit += Number.isFinite(credit) ? credit : 0;
        acc.free += Number.isFinite(free) ? free : 0;
        acc.leakage += Number.isFinite(leakage) ? leakage : 0;
        return acc;
      },
      { sold: 0, credit: 0, free: 0, leakage: 0 },
    );
  }, [customerLines]);

  const bulkReceivedNum = Number(bagsReceived || 0);
  const bulkAccountedBags =
    bulkTotals.sold + bulkTotals.credit + bulkTotals.free + bulkTotals.leakage;
  const bulkVarianceBags = bulkReceivedNum - bulkAccountedBags;
  const bulkPaidAmount = bulkTotals.sold * pricePerBag;
  const bulkCreditAmount = bulkTotals.credit * pricePerBag;

  const totalBulkHandedOver = useMemo(
    () =>
      (data?.sales || [])
        .filter((s) => s.kind === "bulk_handover")
        .reduce((sum, s) => sum + Number(s.bagsReceived || s.bagsSold || 0), 0),
    [data?.sales],
  );

  const resolveBroughtBy = (userId, manualName, fallbackLabel) => {
    const matched = staffSources.find((u) => u.id === userId);
    const name =
      String(manualName || "").trim() || matched?.name || fallbackLabel;
    return {
      broughtByUserId: matched?.id || null,
      broughtByRole:
        matched?.role ||
        (accountType === "worker_partner" ? "worker" : "direct"),
      broughtByName: name,
    };
  };

  const handleVerifySale = async (sale, nextStatus) => {
    if (!canVerifySales) {
      showToast("Only a manager or owner can verify sales.", "warn");
      return;
    }
    if (busyAction) return;
    setBusyAction(`verify-${sale.id}`);
    try {
      const verifiedAt = new Date().toISOString();
      const verifiedAmount =
        nextStatus === "verified"
          ? Number(sale.amountPaid ?? sale.totalAmount ?? 0)
          : 0;

      const ok = await mutate(
        (prev) => ({
          ...prev,
          sales: (prev.sales || []).map((row) =>
            row.id === sale.id
              ? {
                  ...row,
                  verificationStatus: nextStatus,
                  verifiedBy: session?.name || role,
                  verifiedByUserId: session?.id || null,
                  verifiedAt,
                  verifiedAmount,
                }
              : row,
          ),
        }),
        nextStatus === "verified" ? "Verified Sale" : "Disputed Sale",
        `${sale.id} marked ${nextStatus} by ${session?.name || role}`,
      );

      if (ok !== false) {
        showToast(
          nextStatus === "verified"
            ? "Sale verified and reconciled to cash."
            : "Sale flagged as disputed.",
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const updateCustomerLine = (id, patch) => {
    setCustomerLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  };

  const removeCustomerLine = (id) => {
    setCustomerLines((prev) =>
      prev.length > 1 ? prev.filter((line) => line.id !== id) : prev,
    );
  };

  const handleSale = async (e, shouldPrintReceipt = true, verifiedPaystackReference = "") => {
    if (e) e.preventDefault();
    if (busyAction) return;

    const soldNum = Number(bagsSold || 0);
    const creditNum = Number(creditBagsGiven || 0);
    const freeNum = Number(freeBagsGiven || 0);
    const leakageNum = Number(leakageBagsGiven || 0);
    const totalBagsDeducted = soldNum + creditNum + freeNum + leakageNum;

    if (finished.availableForSale <= 0) {
      showToast(
        "SALES DISALLOWED: Zero sachet bags available in inventory!",
        "warn",
      );
      return;
    }

    if (
      [soldNum, creditNum, freeNum, leakageNum].some(
        (n) => !Number.isFinite(n) || n < 0,
      ) ||
      totalBagsDeducted <= 0
    ) {
      showToast(
        "Enter a valid quantity of sold, credit, free, or leakage bags!",
        "warn",
      );
      return;
    }

    if (totalBagsDeducted > finished.availableForSale) {
      showToast(
        `Cannot deduct more bags than available in stock (${finished.availableForSale} bags)`,
        "warn",
      );
      return;
    }

    const actor = resolveBroughtBy(
      broughtByUserId,
      broughtByName,
      accountType === "worker_partner"
        ? "Factory Worker / Co-Partner"
        : "Factory Direct",
    );
    const paidAmount = soldNum * pricePerBag;
    const creditAmount = creditNum * pricePerBag;
    const totalAmount = paidAmount + creditAmount;
    const trimmedCustomer = customerName.trim();
    const nowISO = new Date().toISOString();

    const confirmedMomoReference = verifiedPaystackReference || paystackMomoReference;
    if (paymentMethod === "paystack_momo" && !confirmedMomoReference) {
      showToast("Verify the Paystack MoMo payment before recording this sale.", "warn");
      return;
    }

    const newSale = {
      id: uid(),
      kind: "direct_sale",
      accountType,
      date: todayISO(),
      timestamp: nowISO,
      ...(trimmedCustomer
        ? { customer: trimmedCustomer, customerName: trimmedCustomer }
        : {}),
      driverId: actor.broughtByRole === "driver" ? actor.broughtByUserId : null,
      sourceUserId: actor.broughtByUserId,
      sourceName: actor.broughtByName,
      broughtByUserId: actor.broughtByUserId,
      broughtByRole: actor.broughtByRole,
      broughtByName: actor.broughtByName,
      bagsSold: soldNum,
      creditBags: creditNum,
      freeBags: freeNum,
      leakageBags: leakageNum,
      pricePerBag,
      totalAmount,
      amountPaid: paidAmount,
      amountDue: creditAmount,
      method: paymentMethod === "paystack_momo" ? "momo" : paymentMethod,
      channelRef: paymentMethod === "paystack_momo" ? confirmedMomoReference : channelRef.trim(),
      verificationStatus: initialVerificationStatus,
      verifiedBy: canVerifySales ? session?.name || "Manager" : null,
      verifiedByUserId: canVerifySales ? session?.id || null : null,
      verifiedAt: canVerifySales ? nowISO : null,
      verifiedAmount: canVerifySales ? paidAmount : null,
      requiresReview: Boolean(freeNum > 0 || leakageNum > 0 || creditNum > 0),
      recordedBy: session?.name || "Staff",
      recordedByUserId: session?.id || null,
    };

    setBusyAction("direct");
    try {
      const ok = await mutate(
        (prev) => ({
          ...prev,
          sales: [newSale, ...(prev.sales || [])],
        }),
        "Recorded Sale",
        `Brought by ${actor.broughtByName}: ${soldNum} paid, ${creditNum} credit, ${freeNum} free, ${leakageNum} leakage (${initialVerificationStatus})`,
      );

      if (ok === false) return;

      setBagsSold("");
      setCreditBagsGiven("0");
      setFreeBagsGiven("0");
      setLeakageBagsGiven("0");
      setBroughtByName("");
      setCustomerName("");
      setChannelRef("");
      setPaystackMomoReference("");
      showToast(
        canVerifySales
          ? "Sale Recorded & Verified!"
          : "Sale submitted for Manager Verification.",
      );

      if (shouldPrintReceipt) {
        setActiveReceiptSale(newSale);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkHandoverSale = async (e) => {
    e.preventDefault();
    if (busyAction) return;

    const normalizedLines = customerLines.map((line, index) => {
      const sold = Number(line.bagsSold || 0);
      const credit = Number(line.creditBags || 0);
      const free = Number(line.freeBags || 0);
      const leakage = Number(line.leakageBags || 0);
      return {
        id: line.id,
        lineNumber: index + 1,
        bagsSold: sold,
        creditBags: credit,
        freeBags: free,
        leakageBags: leakage,
        method: line.method || "cash",
        note: String(line.note || "").trim(),
        amountPaid: sold * pricePerBag,
        amountDue: credit * pricePerBag,
        totalAmount: (sold + credit) * pricePerBag,
      };
    });

    if (
      [
        bulkReceivedNum,
        ...normalizedLines.flatMap((l) => [
          l.bagsSold,
          l.creditBags,
          l.freeBags,
          l.leakageBags,
        ]),
      ].some((n) => !Number.isFinite(n) || n < 0)
    ) {
      showToast("Quantities must be zero or greater.", "warn");
      return;
    }

    if (bulkReceivedNum <= 0 && bulkAccountedBags <= 0) {
      showToast("Enter bags received or at least one sub-sale line.", "warn");
      return;
    }

    if (bulkAccountedBags > finished.availableForSale) {
      showToast(
        `Accounted bags (${bulkAccountedBags}) exceed available stock (${finished.availableForSale}).`,
        "warn",
      );
      return;
    }

    const actor = resolveBroughtBy(
      bulkBroughtByUserId,
      bulkBroughtByName,
      "Bulk Collector",
    );
    const totalAmount = bulkPaidAmount + bulkCreditAmount;
    const primaryMethod = normalizedLines[0]?.method || "cash";
    const nowISO = new Date().toISOString();

    const bulkSale = {
      id: uid(),
      kind: "bulk_handover",
      accountType: "bulk_collection",
      date: todayISO(),
      timestamp: nowISO,
      driverId: actor.broughtByRole === "driver" ? actor.broughtByUserId : null,
      sourceUserId: actor.broughtByUserId,
      sourceName: actor.broughtByName,
      broughtByUserId: actor.broughtByUserId,
      broughtByRole: actor.broughtByRole,
      broughtByName: actor.broughtByName,
      batchRef: bulkBatchRef.trim() || `BATCH-${normalizedLines.length}L`,
      customerLines: normalizedLines,
      customerCount: normalizedLines.length,
      bagsReceived: bulkReceivedNum,
      bagsSold: bulkTotals.sold,
      creditBags: bulkTotals.credit,
      freeBags: bulkTotals.free,
      leakageBags: bulkTotals.leakage,
      varianceBags: bulkVarianceBags,
      pricePerBag,
      totalAmount,
      amountPaid: bulkPaidAmount,
      amountDue: bulkCreditAmount,
      method: primaryMethod,
      channelRef: bulkChannelRef.trim(),
      verificationStatus: initialVerificationStatus,
      verifiedBy: canVerifySales ? session?.name || "Manager" : null,
      verifiedByUserId: canVerifySales ? session?.id || null : null,
      verifiedAt: canVerifySales ? nowISO : null,
      verifiedAmount: canVerifySales ? bulkPaidAmount : null,
      requiresReview: Boolean(
        bulkTotals.free > 0 ||
          bulkTotals.leakage > 0 ||
          bulkTotals.credit > 0 ||
          bulkVarianceBags !== 0,
      ),
      recordedBy: session?.name || "Staff",
      recordedByUserId: session?.id || null,
    };

    setBusyAction("bulk");
    try {
      const ok = await mutate(
        (prev) => ({
          ...prev,
          sales: [bulkSale, ...(prev.sales || [])],
        }),
        "Recorded Bulk Handover",
        `${actor.broughtByName} (${normalizedLines.length} sub-sales): recv ${bulkReceivedNum}, sold ${bulkTotals.sold}, credit ${bulkTotals.credit}, var ${bulkVarianceBags}`,
      );

      if (ok === false) return;

      setBagsReceived("");
      setBulkBroughtByName("");
      setBulkBatchRef("");
      setBulkChannelRef("");
      setCustomerLines([createEmptyLine("cash")]);
      showToast(
        canVerifySales
          ? "Multi-customer bulk handover & reconciliation saved."
          : "Bulk handover submitted for Manager Verification.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreditPayback = async (e) => {
    e.preventDefault();
    if (busyAction) return;

    const targetSale = openCreditSales.find(
      (s) => s.id === selectedCreditSaleId,
    );
    const payVal = Number(paybackAmount);

    if (!targetSale) {
      showToast("Select an open credit balance to record payback.", "warn");
      return;
    }
    if (!Number.isFinite(payVal) || payVal <= 0) {
      showToast("Enter a valid payback amount.", "warn");
      return;
    }

    const currentDue = Number(
      targetSale.amountDue ??
        Math.max(0, (targetSale.totalAmount || 0) - (targetSale.amountPaid || 0)),
    );

    if (payVal > currentDue) {
      showToast(
        `Payback (${fmtGHS(payVal)}) exceeds remaining credit (${fmtGHS(currentDue)}).`,
        "warn",
      );
      return;
    }

    const broughtByLabel =
      targetSale.broughtByName || targetSale.sourceName || "Factory Account";
    const nowISO = new Date().toISOString();

    const paybackEntry = {
      id: uid(),
      saleId: targetSale.id,
      date: todayISO(),
      timestamp: nowISO,
      broughtByUserId:
        targetSale.broughtByUserId ||
        targetSale.sourceUserId ||
        targetSale.driverId ||
        null,
      broughtByName: broughtByLabel,
      sourceUserId: targetSale.sourceUserId || targetSale.driverId || null,
      amount: payVal,
      method: paybackMethod,
      channelRef: paybackChannelRef.trim(),
      verificationStatus: initialVerificationStatus,
      verifiedBy: canVerifySales ? session?.name || "Manager" : null,
      verifiedByUserId: canVerifySales ? session?.id || null : null,
      verifiedAt: canVerifySales ? nowISO : null,
      verifiedAmount: canVerifySales ? payVal : null,
      recordedBy: session?.name || "Staff",
      recordedByUserId: session?.id || null,
    };

    setBusyAction("payback");
    try {
      const ok = await mutate(
        (prev) => ({
          ...prev,
          sales: (prev.sales || []).map((s) => {
            if (s.id !== targetSale.id) return s;
            const nextPaid = Number(s.amountPaid || 0) + payVal;
            const nextDue = Math.max(0, Number(s.totalAmount || 0) - nextPaid);
            return {
              ...s,
              amountPaid: nextPaid,
              amountDue: nextDue,
            };
          }),
          creditPaybacks: [paybackEntry, ...(prev.creditPaybacks || [])],
        }),
        "Recorded Credit Payback",
        `${fmtGHS(payVal)} payback brought by ${broughtByLabel} via ${paybackMethod}`,
      );

      if (ok === false) return;

      setPaybackAmount("");
      setSelectedCreditSaleId("");
      setPaybackChannelRef("");
      showToast(
        canVerifySales
          ? "Credit payback recorded."
          : "Credit payback submitted for Manager Verification.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleBankDeposit = async (e) => {
    e.preventDefault();
    if (busyAction) return;

    const depVal = Number(depositAmount);
    if (!Number.isFinite(depVal) || depVal <= 0) {
      return showToast("Invalid deposit amount!", "warn");
    }

    if (depVal > verifiedCashAvailable) {
      showToast(
        `DEPOSIT REJECTED: Deposit (${fmtGHS(depVal)}) exceeds verified cash on hand (${fmtGHS(verifiedCashAvailable)})!`,
        "warn",
      );
      return;
    }

    setBusyAction("deposit");
    try {
      const ok = await mutate(
        (prev) => ({
          ...prev,
          bankDeposits: [
            {
              id: uid(),
              date: todayISO(),
              amount: depVal,
              bankName: bankName.trim(),
              recordedBy: session?.name || "Staff",
              depositedBy: session?.name || "Staff",
              depositedByUserId: session?.id || null,
            },
            ...(prev.bankDeposits || []),
          ],
        }),
        "Bank Deposit Made",
        `${fmtGHS(depVal)} deposited to ${bankName.trim()}`,
      );

      if (ok === false) return;

      setDepositAmount("");
      setBankName("");
      showToast("Bank Deposit Reconciled!");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display font-800 text-2xl text-[#0B3B45]">
            Sales, Handovers & Cash
          </p>
          <p className="text-sm text-[#5B6B68]">
            Track factory-direct picks, subordinate stock issuance,
            multi-customer bulk handovers, verification, and cash deposits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono font-bold bg-emerald-100 text-emerald-900 px-2.5 py-1.5 rounded-lg">
            Verified Cash: {fmtGHS(verifiedCashAvailable)}
          </span>
          <span className="text-xs font-mono font-bold bg-amber-100 text-amber-900 px-2.5 py-1.5 rounded-lg">
            Pending Cash: {fmtGHS(pendingCashAmount)}
          </span>
          {canVerifySales && (
            <button
              type="button"
              onClick={() => setIssuanceOpen(true)}
              className="btn-primary py-2 px-3.5 text-xs shrink-0"
            >
              Issue Sachet Bags
            </button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Direct / Worker-Picked Sale Card */}
        <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4">
          <div className="flex justify-between items-center border-b pb-2">
            <p className="font-bold text-[#0B3B45]">
              Record Direct / Worker-Picked Sale
            </p>
            <span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded">
              Stock: {fmt(finished.availableForSale, 0)} bags
            </span>
          </div>

          {finished.availableForSale <= 0 ? (
            <div className="bg-[#FBEAE5] text-[#C4472F] p-3 rounded-lg text-xs font-semibold">
              Sales locked! Zero sachet bags available in inventory.
            </div>
          ) : (
            <form onSubmit={(e) => e.preventDefault()} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Accounting Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="inp"
                  >
                    <option value="factory_direct">Factory Direct Pick</option>
                    <option value="worker_partner">Worker / Co-Partner</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Staff Account (Optional)
                  </label>
                  <select
                    value={broughtByUserId}
                    onChange={(e) => setBroughtByUserId(e.target.value)}
                    className="inp"
                  >
                    <option value="">Direct / Manual Entry</option>
                    {staffSources.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Brought By (Worker / Collector)
                  </label>
                  <input
                    value={broughtByName}
                    onChange={(e) => setBroughtByName(e.target.value)}
                    placeholder="e.g. Kwame Mensah"
                    className="inp"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Customer Name (For Direct Receipt)
                  </label>
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Optional walk-in / buyer"
                    className="inp"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Paid Bags
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={bagsSold}
                    onChange={(e) => setBagsSold(e.target.value)}
                    placeholder="100"
                    className="inp"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-blue-900">
                    Credit Bags
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={creditBagsGiven}
                    onChange={(e) => setCreditBagsGiven(e.target.value)}
                    placeholder="0"
                    className="inp"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-amber-700">
                    Free Bags
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={freeBagsGiven}
                    onChange={(e) => setFreeBagsGiven(e.target.value)}
                    placeholder="0"
                    className="inp"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-red-700">
                    Leakage
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={leakageBagsGiven}
                    onChange={(e) => setLeakageBagsGiven(e.target.value)}
                    placeholder="0"
                    className="inp"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Unit Price
                  </label>
                  <input value={fmtGHS(pricePerBag)} disabled className="inp" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    Payment Channel
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="inp"
                  >
                    <option value="cash">Cash Received</option>
                    <option value="momo">MTN Mobile Money / Telecel</option>
                    {paymentsActive && <option value="paystack_momo">Paystack MoMo checkout</option>}
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                {paymentMethod === "paystack_momo" && <PaystackMomoTender key={paystackSaleAmount} active={paymentsActive} organizationId={organizationId || ""} productId="water" amountGhs={paystackSaleAmount} description="Water factory sale" onVerified={(reference) => { setPaystackMomoReference(reference); window.setTimeout(() => void handleSale(null, true, reference), 0); }} />}
                <div>
                  <label className="text-xs font-semibold text-gray-500">
                    MoMo / Bank Ref (Optional)
                  </label>
                  <input
                    value={channelRef}
                    onChange={(e) => setChannelRef(e.target.value)}
                    placeholder="e.g. TXN-94821"
                    className="inp"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={(e) => void handleSale(e, true)}
                  className="btn-primary flex-1 py-2.5 disabled:opacity-50"
                >
                  <Printer size={15} /> Save & Print Receipt
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={(e) => void handleSale(e, false)}
                  className="btn-success flex-1 py-2.5 disabled:opacity-50"
                >
                  Save Sale Only
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Bank Cash Deposit Card */}
        <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4">
          <div className="flex justify-between items-center border-b pb-2">
            <p className="font-bold text-[#0B3B45]">
              Reconcile Bank Cash Deposit
            </p>
            <span className="text-xs font-bold text-blue-900 bg-blue-100 px-2 py-0.5 rounded">
              Verified Cash: {fmtGHS(verifiedCashAvailable)}
            </span>
          </div>

          <form onSubmit={(e) => void handleBankDeposit(e)} className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Bank / Account Details
              </label>
              <input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. GCB Bank / EcoBank Branch"
                className="inp"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Deposit Amount (GH₵)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="e.g. 1000"
                className="inp"
                required
              />
            </div>
            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className="btn-primary w-full py-2.5 disabled:opacity-50"
            >
              Record Cash Bank Deposit
            </button>
          </form>
        </div>
      </div>

      {/* Bulk Multi-Customer Handover + Credit Payback */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2">
            <p className="font-bold text-[#0B3B45]">
              Bulk Multi-Customer Sales Handover
            </p>
            <span className="text-xs font-mono bg-[#F7F8F5] text-[#0B3B45] px-2.5 py-1 rounded border">
              Prod: {fmt(managerProductionBags, 0)} · Handed Over:{" "}
              {fmt(totalBulkHandedOver, 0)}
            </span>
          </div>

          <form
            onSubmit={(e) => void handleBulkHandoverSale(e)}
            className="space-y-3"
          >
            <div className="grid sm:grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Brought By (Staff)
                </label>
                <select
                  value={bulkBroughtByUserId}
                  onChange={(e) => setBulkBroughtByUserId(e.target.value)}
                  className="inp"
                >
                  <option value="">Manual / External</option>
                  {staffSources.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Collector / Partner Name
                </label>
                <input
                  value={bulkBroughtByName}
                  onChange={(e) => setBulkBroughtByName(e.target.value)}
                  placeholder="Person who brought sales"
                  className="inp"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Batch / Trip Ref
                </label>
                <input
                  value={bulkBatchRef}
                  onChange={(e) => setBulkBatchRef(e.target.value)}
                  placeholder="e.g. Morning Route"
                  className="inp"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold text-[#0B3B45]">
                  Total Bags Received
                </label>
                <input
                  type="number"
                  min="0"
                  value={bagsReceived}
                  onChange={(e) => setBagsReceived(e.target.value)}
                  placeholder="0"
                  className="inp"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Batch Ref / Txn ID
                </label>
                <input
                  value={bulkChannelRef}
                  onChange={(e) => setBulkChannelRef(e.target.value)}
                  placeholder="Optional ref"
                  className="inp"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    setCustomerLines((prev) => [
                      ...prev,
                      createEmptyLine("cash"),
                    ])
                  }
                  className="btn-primary w-full py-2 text-xs"
                >
                  <Plus size={14} /> Add Buyer Line
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[26rem] overflow-y-auto pr-1">
              {customerLines.map((line, idx) => {
                const linePaid = Number(line.bagsSold || 0);
                const lineCredit = Number(line.creditBags || 0);
                const lineSubtotal =
                  ((Number.isFinite(linePaid) ? linePaid : 0) +
                    (Number.isFinite(lineCredit) ? lineCredit : 0)) *
                  pricePerBag;

                return (
                  <div
                    key={line.id}
                    className="p-3 rounded-xl bg-[#F7F8F5] border border-[#DDE3DA] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0B3B45]">
                          Sub-Sale #{idx + 1}
                        </span>
                        <span className="font-mono text-[11px] text-[#5B6B68]">
                          Subtotal: {fmtGHS(lineSubtotal)}
                        </span>
                      </div>
                      {customerLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCustomerLine(line.id)}
                          className="text-red-700 hover:underline inline-flex items-center gap-1 font-semibold"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                          Paid Bags
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.bagsSold}
                          onChange={(e) =>
                            updateCustomerLine(line.id, {
                              bagsSold: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="inp font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                          Credit Bags
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.creditBags}
                          onChange={(e) =>
                            updateCustomerLine(line.id, {
                              creditBags: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="inp font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-amber-700 mb-1">
                          Free Bags
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.freeBags}
                          onChange={(e) =>
                            updateCustomerLine(line.id, {
                              freeBags: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="inp font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-red-700 mb-1">
                          Leakage
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={line.leakageBags}
                          onChange={(e) =>
                            updateCustomerLine(line.id, {
                              leakageBags: e.target.value,
                            })
                          }
                          placeholder="0"
                          className="inp font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                          Channel
                        </label>
                        <select
                          value={line.method}
                          onChange={(e) =>
                            updateCustomerLine(line.id, {
                              method: e.target.value,
                            })
                          }
                          className="inp"
                        >
                          <option value="cash">Cash</option>
                          <option value="momo">MoMo</option>
                          <option value="bank">Bank</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                          Stop / Tag
                        </label>
                        <input
                          value={line.note}
                          onChange={(e) =>
                            updateCustomerLine(line.id, { note: e.target.value })
                          }
                          placeholder="e.g. East Legon kiosk"
                          className="inp"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F7F8F5] px-3 py-2 rounded-lg border">
              <span>
                Buyers: <strong>{customerLines.length}</strong> · Paid:{" "}
                <strong>{fmtGHS(bulkPaidAmount)}</strong> · Credit:{" "}
                <strong>{fmtGHS(bulkCreditAmount)}</strong>
              </span>
              <span
                className={
                  bulkVarianceBags === 0
                    ? "text-green-700 font-semibold"
                    : "text-amber-800 font-semibold"
                }
              >
                Variance:{" "}
                {bulkVarianceBags > 0
                  ? `+${bulkVarianceBags}`
                  : bulkVarianceBags}{" "}
                bags
              </span>
            </div>

            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className="btn-success w-full py-2.5 disabled:opacity-50"
            >
              Save Bulk Handover & Reconcile
            </button>
          </form>
        </div>

        {/* Credit Payback Card */}
        <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] space-y-4">
          <div className="flex justify-between items-center border-b pb-2">
            <p className="font-bold text-[#0B3B45]">Record Credit Payback</p>
            <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
              Open Credits: {openCreditSales.length}
            </span>
          </div>

          <form
            onSubmit={(e) => void handleCreditPayback(e)}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-semibold text-gray-500">
                Open Credit Account (Brought By)
              </label>
              <select
                value={selectedCreditSaleId}
                onChange={(e) => setSelectedCreditSaleId(e.target.value)}
                className="inp"
                required
              >
                <option value="">Select open credit balance</option>
                {openCreditSales.map((s) => {
                  const due = Number(
                    s.amountDue ??
                      Math.max(0, (s.totalAmount || 0) - (s.amountPaid || 0)),
                  );
                  const who =
                    s.broughtByName || s.sourceName || "Factory Account";
                  return (
                    <option key={s.id} value={s.id}>
                      {s.date} · {who} ({s.batchRef || s.kind}) — Due{" "}
                      {fmtGHS(due)}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid sm:grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Payback Amount (GH₵)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paybackAmount}
                  onChange={(e) => setPaybackAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="inp"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Payment Channel
                </label>
                <select
                  value={paybackMethod}
                  onChange={(e) => setPaybackMethod(e.target.value)}
                  className="inp"
                >
                  <option value="cash">Cash Received</option>
                  <option value="momo">MTN Mobile Money / Telecel</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">
                  Txn Ref (Optional)
                </label>
                <input
                  value={paybackChannelRef}
                  onChange={(e) => setPaybackChannelRef(e.target.value)}
                  placeholder="Optional ref"
                  className="inp"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={Boolean(busyAction)}
              className="btn-primary w-full py-2.5 disabled:opacity-50"
            >
              Record Credit Payback
            </button>
          </form>
        </div>
      </div>

      {/* Sales & Receipts Log */}
      <div className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-[#0B3B45]">
            Sales & Handover Receipts Log
          </p>
          <span className="text-[11px] text-[#5B6B68]">
            Sorted by {salesSort.key} (
            {salesSort.direction === "asc" ? "ascending" : "descending"})
          </span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <SortableHeader
                label="Date"
                sortKey="date"
                sortConfig={salesSort}
                onSort={handleSalesSort}
              />
              <SortableHeader
                label="Brought By"
                sortKey="broughtBy"
                sortConfig={salesSort}
                onSort={handleSalesSort}
              />
              <SortableHeader
                label="Type / Batch"
                sortKey="type"
                sortConfig={salesSort}
                onSort={handleSalesSort}
              />
              <SortableHeader
                label="Recv"
                sortKey="received"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Paid Bags"
                sortKey="bagsSold"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Credit"
                sortKey="creditBags"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Free"
                sortKey="freeBags"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Leakages"
                sortKey="leakageBags"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Due (GH₵)"
                sortKey="due"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Total Amount"
                sortKey="totalAmount"
                sortConfig={salesSort}
                onSort={handleSalesSort}
                align="right"
              />
              <SortableHeader
                label="Method"
                sortKey="method"
                sortConfig={salesSort}
                onSort={handleSalesSort}
              />
              <SortableHeader
                label="Status"
                sortKey="status"
                sortConfig={salesSort}
                onSort={handleSalesSort}
              />
              <th className="p-2 text-center">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {sortedSales.map((s) => {
              const d = staffSources.find(
                (dr) =>
                  dr.id ===
                  (s.broughtByUserId || s.sourceUserId || s.driverId),
              );
              const due = Number(
                s.amountDue ??
                  Math.max(0, (s.totalAmount || 0) - (s.amountPaid || 0)),
              );
              const broughtBy =
                d?.name || s.broughtByName || s.sourceName || "Factory Direct";
              const typeLabel =
                s.kind === "bulk_handover"
                  ? `${s.customerCount || s.customerLines?.length || 1} buyers · ${s.batchRef || "Bulk"}`
                  : s.accountType === "worker_partner"
                    ? "Worker / Co-Partner"
                    : "Factory Direct";
              const status = String(
                s.verificationStatus || "verified",
              ).toLowerCase();
              const flagged = Boolean(
                s.requiresReview ||
                  Number(s.freeBags) > 0 ||
                  Number(s.leakageBags) > 0 ||
                  Number(s.creditBags) > 0,
              );

              return (
                <tr key={s.id} className="border-t">
                  <td className="p-2 font-mono">{s.date}</td>
                  <td className="p-2 font-semibold text-[#0B3B45]">
                    {broughtBy}
                  </td>
                  <td className="p-2 text-gray-600">{typeLabel}</td>
                  <td className="p-2 text-right font-mono">
                    {s.bagsReceived ?? "—"}
                  </td>
                  <td className="p-2 text-right font-mono font-bold">
                    {s.bagsSold}
                  </td>
                  <td className="p-2 text-right font-mono text-blue-900">
                    {s.creditBags || 0}
                  </td>
                  <td className="p-2 text-right font-mono text-amber-700">
                    {s.freeBags || 0}
                  </td>
                  <td className="p-2 text-right font-mono text-red-700">
                    {s.leakageBags || 0}
                  </td>
                  <td className="p-2 text-right font-mono text-amber-800">
                    {fmtGHS(due)}
                  </td>
                  <td className="p-2 text-right font-mono font-bold text-green-700">
                    {fmtGHS(s.totalAmount)}
                  </td>
                  <td className="p-2 uppercase font-semibold text-blue-900">
                    {s.method || s.paymentMethod || "cash"}
                    {s.channelRef ? ` · ${s.channelRef}` : ""}
                  </td>
                  <td className="p-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold uppercase text-[10px] ${
                          status === "verified"
                            ? "bg-emerald-100 text-emerald-800"
                            : status === "disputed"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {status}
                      </span>
                      {flagged && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          Review
                        </span>
                      )}
                      {canVerifySales && status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              void handleVerifySale(s, "verified")
                            }
                            className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-semibold inline-flex items-center gap-0.5 hover:bg-emerald-800"
                          >
                            <CheckCircle2 size={10} /> Verify
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              void handleVerifySale(s, "disputed")
                            }
                            className="px-1.5 py-0.5 rounded bg-red-700 text-white text-[10px] font-semibold inline-flex items-center gap-0.5 hover:bg-red-800"
                          >
                            <AlertTriangle size={10} /> Dispute
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="p-2 text-center">
                    <button
                      type="button"
                      onClick={() => setActiveReceiptSale(s)}
                      className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-[#0B3B45]"
                      aria-label="Open receipt"
                    >
                      <Printer size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {activeReceiptSale && (
        <ReceiptModal
          sale={activeReceiptSale}
          companyName={data?.settings?.companyName}
          driversList={driversList}
          onClose={() => setActiveReceiptSale(null)}
        />
      )}

      <IssuanceModal
        isOpen={issuanceOpen}
        onClose={() => setIssuanceOpen(false)}
        data={data}
        mutate={mutate}
        showToast={showToast}
        session={session}
      />
    </div>
  );
}
