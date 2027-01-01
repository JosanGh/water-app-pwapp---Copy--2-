import { useState } from "react";
import type { FormEvent } from "react";
import type { AppData, PaymentMethod } from "../../lib/types";
import {
  uid,
  todayISO,
  fmtGHS,
  computeFinishedGoods,
  computeManagerAcceptedRolls,
  computeManagerAcceptedBags,
  computeCashBreakdown,
} from "../../lib/helpers";
import { X, Droplet, ShoppingCart, Building } from "lucide-react";

type ToastTone = "ok" | "warn" | "info";
type AppMutation = (
  updater: (prev: AppData) => AppData,
  title: string,
  details: string,
) => void | boolean | Promise<void | boolean>;

interface QuickActionModalsProps {
  modalType: "production" | "sale" | "deposit" | null;
  onClose: () => void;
  mutate: AppMutation;
  showToast: (msg: string, type?: ToastTone) => void;
  sessionName?: string;
  sessionId?: string;
  sessionRole?: string;
  cashAvailable?: number;
}

interface ModalFormProps {
  onClose: () => void;
  mutate: AppMutation;
  showToast: (msg: string, type?: ToastTone) => void;
  sessionName: string;
  sessionId?: string;
  sessionRole: string;
  cashAvailable?: number;
}

function canManageFloor(role: string) {
  return ["owner", "admin", "manager"].includes(role.toLowerCase());
}

async function saveQuickAction(
  save: () => void | boolean | Promise<void | boolean>,
  showToast: (msg: string, type?: ToastTone) => void,
) {
  try {
    return (await save()) !== false;
  } catch (error) {
    showToast(
      error instanceof Error ? error.message : "The record could not be saved.",
      "warn",
    );
    return false;
  }
}

export function QuickActionModals({
  modalType,
  onClose,
  mutate,
  showToast,
  sessionName = "User",
  sessionId,
  sessionRole = "",
  cashAvailable = 0,
}: QuickActionModalsProps) {
  if (!modalType) return null;

  const role = sessionRole.toLowerCase();
  if (
    (modalType === "production" && !canManageFloor(role)) ||
    (modalType === "sale" && !["owner", "admin", "manager", "cashier"].includes(role)) ||
    (modalType === "deposit" && !canManageFloor(role))
  ) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#121E23] rounded-2xl max-w-lg w-full border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden">
        {modalType === "production" && (
          <ProductionRunModal
            onClose={onClose}
            mutate={mutate}
            showToast={showToast}
            sessionName={sessionName}
            sessionId={sessionId}
            sessionRole={role}
          />
        )}
        {modalType === "sale" && (
          <SaleModal
            onClose={onClose}
            mutate={mutate}
            showToast={showToast}
            sessionName={sessionName}
            sessionId={sessionId}
            sessionRole={role}
          />
        )}
        {modalType === "deposit" && (
          <DepositModal
            onClose={onClose}
            mutate={mutate}
            showToast={showToast}
            sessionName={sessionName}
            sessionId={sessionId}
            sessionRole={role}
            cashAvailable={cashAvailable}
          />
        )}
      </div>
    </div>
  );
}

function ProductionRunModal({
  onClose,
  mutate,
  showToast,
  sessionName,
  sessionId,
  sessionRole,
}: ModalFormProps) {
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [rollsUsed, setRollsUsed] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [packingBagsUsed, setPackingBagsUsed] = useState("");
  const [bagsProduced, setBagsProduced] = useState("");
  const [leakageBags, setLeakageBags] = useState("0");
  const [freeBags, setFreeBags] = useState("0");
  const [operator, setOperator] = useState(sessionName || "User");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if (!canManageFloor(sessionRole)) {
      showToast("Only a manager or owner can record production.", "warn");
      return;
    }
    const rolls = Number(rollsUsed);
    const kg = Number(weightKg);
    const bagsUsed = Number(packingBagsUsed);
    const produced = Number(bagsProduced);
    const leak = Number(leakageBags);
    const free = Number(freeBags);

    if (
      !Number.isFinite(rolls) ||
      !Number.isFinite(kg) ||
      !Number.isFinite(bagsUsed) ||
      !Number.isFinite(produced) ||
      !Number.isFinite(leak) ||
      !Number.isFinite(free) ||
      ![rolls, bagsUsed, produced, leak, free].every(Number.isInteger) ||
      rolls <= 0 ||
      kg <= 0 ||
      bagsUsed <= 0 ||
      produced <= 0 ||
      leak < 0 ||
      free < 0 ||
      leak + free > produced
    ) {
      showToast("Please enter valid roll and bag production numbers", "warn");
      return;
    }

    setBusy(true);
    const saved = await saveQuickAction(() => mutate(
      (prev: AppData) => ({
        ...prev,
        ...(() => {
          const availableRolls = computeManagerAcceptedRolls(prev);
          const availableBags = computeManagerAcceptedBags(prev);
          if (rolls > availableRolls.rollsCount) {
            throw new Error(`Cannot use more rolls than available (${availableRolls.rollsCount}).`);
          }
          if (bagsUsed > availableBags.remainingBags) {
            throw new Error(`Cannot use more packing bags than available (${availableBags.remainingBags}).`);
          }
          return {};
        })(),
        productionRuns: [
          {
            id: uid(),
            date,
            time: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            rollsUsedCount: rolls,
            weightUsedKg: kg,
            bagsUsedQty: bagsUsed,
            actualBags: produced,
            netAvailableBags: produced - leak - free,
            rollsUsed: rolls,
            weightKg: kg,
            packingBagsUsed: bagsUsed,
            bagsProduced: produced - leak - free,
            leakageBags: leak,
            freeBags: free,
            operator,
            shift: "Day",
            recordedBy: sessionName || "User",
            recordedByUserId: sessionId,
          },
          ...(prev.productionRuns || []),
        ],
        bagUsage: [
          {
            id: uid(),
            date,
            qty: bagsUsed,
            reason: `Production Run - Quick Log (${operator})`,
            usedBy: sessionName || operator,
            recordedByUserId: sessionId,
          },
          ...(prev.bagUsage || []),
        ],
      }),
      "Logged Production Run",
      `${produced} bags produced using ${rolls} rolls (${kg} kg)`,
    ), showToast);

    setBusy(false);
    if (saved) {
      showToast(`Production run recorded: ${produced - leak - free} sellable bags produced!`);
      onClose();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-5 space-y-4 text-gray-800 dark:text-gray-100"
    >
      <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
        <div className="flex items-center gap-2 text-[#0B3B45] dark:text-cyan-400">
          <Droplet size={20} />
          <h3 className="font-bold text-base">Record Floor Production Run</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        >
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Run Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Machine Operator
          </label>
          <input
            type="text"
            value={operator}
            onChange={(e) => setOperator(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Rolls Used (Count)
          </label>
          <input
            type="number"
            min="1"
            value={rollsUsed}
            onChange={(e) => {
              setRollsUsed(e.target.value);
              setWeightKg(String(Number(e.target.value) * 30));
            }}
            className="inp mt-1"
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Material Weight Used (Kg)
          </label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Packing Bags Used
          </label>
          <input
            type="number"
            min="1"
            value={packingBagsUsed}
            onChange={(e) => setPackingBagsUsed(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
        <div>
          <label className="font-semibold text-emerald-700 dark:text-emerald-400 font-bold">
            Gross Bags Produced
          </label>
          <input
            type="number"
            min="1"
            value={bagsProduced}
            onChange={(e) => setBagsProduced(e.target.value)}
            className="inp mt-1 font-bold"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-rose-600 dark:text-rose-400">
            Leakages (Bags)
          </label>
          <input
            type="number"
            min="0"
            value={leakageBags}
            onChange={(e) => setLeakageBags(e.target.value)}
            className="inp mt-1"
          />
        </div>
        <div>
          <label className="font-semibold text-amber-600 dark:text-amber-400">
            Giveaways / Promo Bags
          </label>
          <input
            type="number"
            min="0"
            value={freeBags}
            onChange={(e) => setFreeBags(e.target.value)}
            className="inp mt-1"
          />
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
        <button
          type="button"
          onClick={onClose}
          className="btn-secondary flex-1"
        >
          Cancel
        </button>
        <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
          {busy ? "Saving..." : "Save Production Run"}
        </button>
      </div>
    </form>
  );
}

function SaleModal({
  onClose,
  mutate,
  showToast,
  sessionName,
  sessionId,
  sessionRole,
}: ModalFormProps) {
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [customerName, setCustomerName] = useState("");
  const [bagsSold, setBagsSold] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [leakageBags, setLeakageBags] = useState("0");
  const [freeBags, setFreeBags] = useState("0");

  const bags = Number(bagsSold) || 0;
  const price = Number(unitPrice) || 0;
  const totalAmount = bags * price;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const role = sessionRole.toLowerCase();
    const canVerify = role === "owner" || role === "manager";
    if (!["owner", "admin", "manager", "cashier"].includes(role)) {
      showToast("Your role cannot record sales.", "warn");
      return;
    }
    const leakage = Number(leakageBags);
    const free = Number(freeBags);
    if (
      !Number.isInteger(bags) ||
      !Number.isFinite(price) ||
      !Number.isInteger(leakage) ||
      !Number.isInteger(free) ||
      bags <= 0 ||
      price <= 0 ||
      leakage < 0 ||
      free < 0 ||
      !customerName.trim()
    ) {
      showToast("Enter valid customer name and bags sold", "warn");
      return;
    }

    const cashAmount = paymentMethod === "Cash" ? totalAmount : 0;
    const momoAmount = paymentMethod === "Mobile Money" ? totalAmount : 0;
    const bankAmount = paymentMethod === "Bank Deposit" ? totalAmount : 0;

    setBusy(true);
    const now = new Date().toISOString();
    const saved = await saveQuickAction(() => mutate(
      (prev: AppData) => ({
        ...prev,
        ...(() => {
          const available = computeFinishedGoods(prev).availableForSale;
          const totalDeducted = bags + leakage + free;
          if (totalDeducted > available) {
            throw new Error(`Cannot deduct more bags than available in stock (${available} bags).`);
          }
          return {};
        })(),
        sales: [
          {
            id: uid(),
            date,
            time: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            customerName: customerName.trim(),
            bagsSold: bags,
            unitPrice: price,
            totalAmount,
            amountPaid: totalAmount,
            amountDue: 0,
            paymentMethod,
            cashAmount,
            momoAmount,
            bankAmount,
            leakageBags: leakage,
            freeBags: free,
            verificationStatus: canVerify ? "verified" : "pending",
            verifiedBy: canVerify ? sessionName || "Manager" : null,
            verifiedByUserId: canVerify ? sessionId || null : null,
            verifiedAt: canVerify ? now : null,
            verifiedAmount: canVerify ? totalAmount : null,
            recordedBy: sessionName || "User",
            recordedByUserId: sessionId,
          },
          ...(prev.sales || []),
        ],
      }),
      "Logged Sachet Sale",
      `${bags} bags sold to ${customerName} for ${fmtGHS(totalAmount)} via ${paymentMethod}`,
    ), showToast);

    setBusy(false);
    if (saved) {
      showToast(canVerify
        ? `Sale recorded and verified: ${bags} bags for ${fmtGHS(totalAmount)}!`
        : `Sale submitted for manager verification: ${bags} bags for ${fmtGHS(totalAmount)}!`);
      onClose();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-5 space-y-4 text-gray-800 dark:text-gray-100"
    >
      <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
          <ShoppingCart size={20} />
          <h3 className="font-bold text-base">Record Sachet Water Sale</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        >
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Sale Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Customer / Depot
          </label>
          <input
            type="text"
            placeholder="e.g. Madina Retail Outlet"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Bags Sold
          </label>
          <input
            type="number"
            min="1"
            value={bagsSold}
            onChange={(e) => setBagsSold(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Unit Price (GH₵ / bag)
          </label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            className="inp mt-1"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Payment Channel
          </label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            className="inp mt-1"
          >
            <option value="Cash">Cash (Direct Handover)</option>
            <option value="Mobile Money">
              Mobile Money (MTN / Telecel / AT)
            </option>
            <option value="Bank Deposit">Bank Transfer / Deposit</option>
          </select>
        </div>
        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl">
          <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-300">
            Calculated Total
          </span>
          <p className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400 mt-0.5">
            {fmtGHS(totalAmount)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-rose-600 dark:text-rose-400">
            Leakages During Supply
          </label>
          <input
            type="number"
            min="0"
            value={leakageBags}
            onChange={(e) => setLeakageBags(e.target.value)}
            className="inp mt-1"
          />
        </div>
        <div>
          <label className="font-semibold text-amber-600 dark:text-amber-400">
            Free Bags Given
          </label>
          <input
            type="number"
            min="0"
            value={freeBags}
            onChange={(e) => setFreeBags(e.target.value)}
            className="inp mt-1"
          />
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
        <button
          type="button"
          onClick={onClose}
          className="btn-secondary flex-1"
        >
          Cancel
        </button>
        <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
          {busy ? "Saving..." : "Record Sale"}
        </button>
      </div>
    </form>
  );
}

function DepositModal({
  onClose,
  mutate,
  showToast,
  sessionName,
  sessionId,
  cashAvailable = 0,
  sessionRole,
}: ModalFormProps) {
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [reference, setReference] = useState("");

  const hasCash = Math.round(cashAvailable * 100) > 0;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if (!canManageFloor(sessionRole)) {
      showToast("Only a manager or owner can record bank deposits.", "warn");
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || !bankName.trim()) {
      showToast("Enter a positive deposit amount", "warn");
      return;
    }

    if (!hasCash || Math.round(amt * 100) > Math.round(cashAvailable * 100)) {
      showToast(
        `DEPOSIT REJECTED: Deposit (${fmtGHS(amt)}) exceeds cash on hand (${fmtGHS(cashAvailable)})!`,
        "warn",
      );
      return;
    }

    setBusy(true);
    const saved = await saveQuickAction(() => mutate(
      (prev: AppData) => ({
        ...prev,
        ...(() => {
          const available = computeCashBreakdown(prev).verifiedCashOnHand;
          if (amt > available) {
            throw new Error(`Deposit (${fmtGHS(amt)}) exceeds verified cash on hand (${fmtGHS(available)}).`);
          }
          return {};
        })(),
        bankDeposits: [
          {
            id: uid(),
            date,
            amount: amt,
            bankName,
            reference,
            depositedBy: sessionName || "User",
            depositedByUserId: sessionId,
            source: "Manager",
          },
          ...(prev.bankDeposits || []),
        ],
      }),
      "Logged Bank Deposit",
      `${fmtGHS(amt)} deposited into ${bankName} (Ref: ${reference})`,
    ), showToast);

    setBusy(false);
    if (saved) {
      showToast(`Bank deposit of ${fmtGHS(amt)} recorded!`);
      onClose();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-5 space-y-4 text-gray-800 dark:text-gray-100"
    >
      <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
        <div className="flex items-center gap-2 text-sky-700 dark:text-sky-400">
          <Building size={20} />
          <h3 className="font-bold text-base">Record Bank Deposit</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-blue-900 dark:text-cyan-300 bg-blue-100 dark:bg-cyan-950/60 px-2 py-0.5 rounded">
            Cash on Hand: {fmtGHS(cashAvailable)}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {!hasCash && (
        <div className="bg-[#FBEAE5] dark:bg-[#2D1619] text-[#C4472F] dark:text-rose-300 p-3 rounded-lg text-xs font-semibold">
          Bank deposit locked! No cash on hand available. Record cash sales first.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Deposit Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="inp mt-1"
            disabled={!hasCash}
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Deposit Amount (GH₵)
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={hasCash ? cashAvailable : undefined}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="inp mt-1"
            disabled={!hasCash}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Bank Name
          </label>
          <input
            type="text"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className="inp mt-1"
            disabled={!hasCash}
            required
          />
        </div>
        <div>
          <label className="font-semibold text-gray-600 dark:text-gray-300">
            Slip / Ref Number
          </label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="inp mt-1"
            disabled={!hasCash}
            required
          />
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
        <button
          type="button"
          onClick={onClose}
          className="btn-secondary flex-1"
        >
          Cancel
        </button>
        <button type="submit" disabled={!hasCash || busy} className="btn-primary flex-1 disabled:opacity-50">
          {busy ? "Saving..." : "Record Bank Deposit"}
        </button>
      </div>
    </form>
  );
}
