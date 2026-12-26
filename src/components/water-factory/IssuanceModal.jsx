import React, { useState, useMemo, useEffect } from "react";
import { X, Droplets, CheckCircle2, ShieldCheck } from "lucide-react";
import { computeFinishedGoods, fmt, fmtGHS } from "../../lib/helpers";

const SUBORDINATE_ROLES = new Set(["driver", "cashier", "worker"]);

export function IssuanceModal({
  isOpen,
  onClose,
  data = {},
  mutate,
  showToast,
  session = {},
  defaultRecipientRole = "all",
}) {
  const subordinates = useMemo(() => {
    const users = Array.isArray(data?.users) ? data.users : [];
    return users.filter((u) => {
      const role = String(u?.role || "").toLowerCase();
      if (!SUBORDINATE_ROLES.has(role)) return false;
      if (defaultRecipientRole === "all") return true;
      return role === defaultRecipientRole;
    });
  }, [data?.users, defaultRecipientRole]);

  const finished = useMemo(() => computeFinishedGoods(data), [data]);
  const availableBags = Math.max(0, Number(finished?.availableForSale || 0));
  const pricePerBag = Number(data?.settings?.pricePerBag ?? 0);

  const [recipientUserId, setRecipientUserId] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [bagsIssued, setBagsIssued] = useState("");
  const [distributionType, setDistributionType] = useState("handover_sale"); // 'handover_sale' | 'credit_handover' | 'free'
  const [notes, setNotes] = useState("");
  const [confirmDraft, setConfirmDraft] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDraft(null);
      return;
    }
    if (!recipientUserId && subordinates.length > 0) {
      const first = subordinates[0];
      setRecipientUserId(String(first.id || first.userId || ""));
      setRecipientName(first.name || "");
    }
  }, [isOpen, subordinates, recipientUserId]);

  if (!isOpen) return null;

  const handleRecipientSelect = (nextId) => {
    setRecipientUserId(nextId);
    const match = subordinates.find(
      (u) => String(u.id || u.userId) === String(nextId),
    );
    if (match?.name) {
      setRecipientName(match.name);
    }
  };

  const handlePrepareIssuance = (e) => {
    e.preventDefault();
    const parsedBags = Number(bagsIssued) || 0;
    if (parsedBags <= 0) {
      return showToast("Enter a valid bag quantity greater than zero.", "warn");
    }
    if (availableBags <= 0) {
      return showToast("No produced sachet bags available to issue.", "warn");
    }
    if (parsedBags > availableBags) {
      return showToast(
        `Only ${fmt(availableBags, 0)} produced sachet bags available.`,
        "warn",
      );
    }

    const matchedSub = subordinates.find(
      (u) => String(u.id || u.userId) === String(recipientUserId),
    );
    const finalName = (recipientName || matchedSub?.name || "").trim();
    if (!finalName) {
      return showToast(
        "Select a cashier/driver or enter a recipient name.",
        "warn",
      );
    }

    setConfirmDraft({
      recipientUserId: matchedSub
        ? String(matchedSub.id || matchedSub.userId)
        : null,
      recipientRole: matchedSub?.role || "subordinate",
      recipientName: finalName,
      bags: parsedBags,
      distributionType,
      notes: notes.trim(),
      estimatedValue:
        distributionType === "free" ? 0 : parsedBags * pricePerBag,
    });
  };

  const handleConfirmIssuance = async () => {
    if (!confirmDraft || busy) return;
    setBusy(true);
    try {
      const timestampISO = new Date().toISOString();
      const issuanceId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `sachet-iss-${Date.now()}`;

      const isCredit = confirmDraft.distributionType === "credit_handover";
      const isFree = confirmDraft.distributionType === "free";
      const totalAmount = isFree ? 0 : confirmDraft.bags * pricePerBag;

      // Also mirrors into `sales` as a non-cash/pending handover when issued for sale/credit
      // so `computeFinishedGoods` deducts the produced sachet bags immediately.
      const issuanceEntry = {
        id: issuanceId,
        kind: "sachet_issuance",
        accountType:
          confirmDraft.recipientRole === "driver"
            ? "driver_handover"
            : "worker_partner",
        date: timestampISO.split("T")[0],
        timestamp: timestampISO,
        driverId:
          confirmDraft.recipientRole === "driver"
            ? confirmDraft.recipientUserId
            : null,
        sourceUserId: confirmDraft.recipientUserId,
        sourceName: confirmDraft.recipientName,
        broughtByUserId: confirmDraft.recipientUserId,
        broughtByRole: confirmDraft.recipientRole,
        broughtByName: confirmDraft.recipientName,
        recipientUserId: confirmDraft.recipientUserId,
        recipientRole: confirmDraft.recipientRole,
        recipientName: confirmDraft.recipientName,
        distributionType: confirmDraft.distributionType,
        bagsIssued: confirmDraft.bags,
        bagsSold: 0,
        creditBags: isCredit ? confirmDraft.bags : 0,
        freeBags: isFree ? confirmDraft.bags : 0,
        leakageBags: 0,
        pricePerBag,
        totalAmount,
        amountPaid: 0,
        amountDue: isCredit ? totalAmount : 0,
        method: "handover",
        notes: confirmDraft.notes,
        status: "ISSUED_OUT",
        issuedBy: session?.name || "Manager",
        issuedByUserId: session?.id || null,
        recordedBy: session?.name || "Manager",
        recordedByUserId: session?.id || null,
      };

      const result = mutate?.(
        (prev) => ({
          ...prev,
          sachetIssuance: [issuanceEntry, ...(prev?.sachetIssuance || [])],
          sales: isFree
            ? [issuanceEntry, ...(prev?.sales || [])]
            : prev?.sales || [],
        }),
        "Issued Produced Sachet Bags",
        `${confirmDraft.bags} bags issued to ${confirmDraft.recipientName} (${confirmDraft.recipientRole}, ${confirmDraft.distributionType})`,
      );

      if (result && typeof result.then === "function") {
        const ok = await result;
        if (ok === false) return;
      }

      showToast(
        `Issued ${confirmDraft.bags} sachet bags to ${confirmDraft.recipientName}.`,
      );
      setConfirmDraft(null);
      setRecipientName("");
      setBagsIssued("");
      setNotes("");
      onClose();
    } catch (err) {
      showToast(err?.message || "Failed to issue sachet bags.", "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-[#F2F4EF] dark:bg-[#132025] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative border border-[#DDE3DA] dark:border-[#24363D]">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-[#5B6B68] dark:text-[#9BB0AE] hover:text-[#0B3B45]"
          aria-label="Close sachet issuance modal"
        >
          <X size={20} />
        </button>

        <div className="flex items-center justify-between gap-2 mb-4 pr-6">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-[#1C8C9E] flex items-center justify-center text-white">
              <Droplets size={18} />
            </div>
            <div>
              <h2 className="font-bold text-[#0B3B45] dark:text-gray-100 text-lg">
                Issue Produced Sachet Bags
              </h2>
              <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
                Assign finished bags to a cashier, driver, or worker
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold bg-emerald-100 text-emerald-900 px-2.5 py-1 rounded-lg">
            Avail: {fmt(availableBags, 0)} bags
          </span>
        </div>

        <form onSubmit={handlePrepareIssuance} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE] uppercase">
              Cashier / Driver Account
              <select
                value={recipientUserId}
                onChange={(e) => handleRecipientSelect(e.target.value)}
                className="inp mt-1 w-full"
              >
                <option value="">-- Manual / Custom Name --</option>
                {subordinates.map((u) => {
                  const uidVal = u.id || u.userId;
                  return (
                    <option key={uidVal} value={uidVal}>
                      {u.name} ({u.role})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE] uppercase">
              Account Name on Record
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Subordinate name"
                className="inp mt-1 w-full"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE] uppercase">
              Bags to Issue
              <input
                type="number"
                min="1"
                max={availableBags || undefined}
                value={bagsIssued}
                onChange={(e) => setBagsIssued(e.target.value)}
                placeholder="e.g. 50"
                className="inp mt-1 w-full font-mono"
                required
              />
            </label>

            <label className="block text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE] uppercase">
              Handover Type
              <select
                value={distributionType}
                onChange={(e) => setDistributionType(e.target.value)}
                className="inp mt-1 w-full"
              >
                <option value="handover_sale">For Sales Handover</option>
                <option value="credit_handover">Credit Balance</option>
                <option value="free">Free / Promo Issue</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#5B6B68] dark:text-[#9BB0AE] uppercase">
            Notes / Trip Ref (Optional)
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Truck number, shift, or dispatch note..."
              className="inp mt-1 w-full h-20 resize-none"
            />
          </label>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-1/2 py-2.5 rounded-xl border border-[#DDE3DA] dark:border-[#24363D] text-[#5B6B68] dark:text-[#9BB0AE] font-semibold text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || availableBags <= 0}
              className="w-1/2 btn-primary py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 size={16} /> Review Issuance
            </button>
          </div>
        </form>

        {confirmDraft && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          >
            <div className="bg-white dark:bg-[#0B1417] rounded-2xl max-w-sm w-full p-5 border border-[#DDE3DA] dark:border-[#24363D] space-y-3 shadow-2xl">
              <div className="flex items-center gap-2 text-[#0B3B45] dark:text-gray-100 font-bold">
                <ShieldCheck size={18} className="text-[#1C8C9E]" />
                <span>Confirm Sachet Issuance</span>
              </div>
              <div className="text-xs space-y-1.5 bg-[#F7F8F5] dark:bg-[#132025] p-3 rounded-xl border border-[#DDE3DA] dark:border-[#24363D]">
                <p>
                  <strong>Issued To:</strong> {confirmDraft.recipientName} (
                  {confirmDraft.recipientRole})
                </p>
                <p>
                  <strong>Quantity:</strong> {fmt(confirmDraft.bags, 0)} sachet
                  bags
                </p>
                <p>
                  <strong>Type:</strong> {confirmDraft.distributionType}
                </p>
                <p>
                  <strong>Value @ {fmtGHS(pricePerBag)}:</strong>{" "}
                  {fmtGHS(confirmDraft.estimatedValue)}
                </p>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDraft(null)}
                  className="flex-1 py-2 rounded-xl border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmIssuance()}
                  className="flex-1 btn-primary py-2 text-xs font-semibold"
                >
                  {busy ? "Issuing..." : "Confirm & Issue"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
