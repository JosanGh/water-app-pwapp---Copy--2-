import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Landmark,
  Link2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

export interface PaystackSubaccountSetupProps {
  organizationId: string;
  productId: string;
  businessNameDefault: string;
  userRole: string;
  /** Connected subaccount summary from `workspace_paystack_subaccounts` */
  existingSubaccount?: {
    subaccount_code: string;
    business_name: string;
    account_number_masked: string;
    verified_account_name: string;
    settlement_bank_name?: string | null;
  } | null;
  /** Authenticated invoke helper calling your Edge Function `paystack-subaccounts` */
  invokeEdge: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onConnected?: () => void;
}

export default function PaystackSubaccountSetup({
  organizationId,
  productId,
  businessNameDefault,
  userRole,
  existingSubaccount,
  invokeEdge,
  onConnected,
}: PaystackSubaccountSetupProps) {
  const isOwner = userRole === "owner";

  const [businessName, setBusinessName] = useState(businessNameDefault);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([]);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Payment link generator state
  const [collectEmail, setCollectEmail] = useState("");
  const [collectAmount, setCollectAmount] = useState("");
  const [collectDesc, setCollectDesc] = useState("Invoice / Fee Payment");
  const [collectPin, setCollectPin] = useState("");
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);

  const loadBanks = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await invokeEdge({
        action: "list_banks",
        organizationId,
        productId,
      });
      const list = Array.isArray(res.data)
        ? (res.data as Array<{ code: string; name: string }>)
        : [];
      setBanks(list);
      if (list.length > 0 && !bankCode) setBankCode(list[0].code);
    } catch (e) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Failed to load banks" });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAccount = async () => {
    setLoading(true);
    setVerifiedName(null);
    setFeedback(null);
    try {
      const res = await invokeEdge({
        action: "resolve_account",
        organizationId,
        productId,
        bankCode,
        accountNumber,
      });
      const data = res.data as { account_name?: string } | undefined;
      if (data?.account_name) {
        setVerifiedName(data.account_name);
        setFeedback({ type: "ok", text: `Verified: ${data.account_name}` });
      } else {
        setFeedback({ type: "err", text: "Could not verify account details." });
      }
    } catch (e) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Verification failed" });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubaccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedName) {
      setFeedback({ type: "err", text: "Please verify the account name first." });
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const bankName = banks.find((b) => b.code === bankCode)?.name ?? "";
      await invokeEdge({
        action: "create_subaccount",
        organizationId,
        productId,
        businessName,
        bankCode,
        bankName,
        accountNumber,
        verifiedAccountName: verifiedName,
      });
      setFeedback({
        type: "ok",
        text: "Settlement account connected! Customer payments now settle directly to your bank.",
      });
      onConnected?.();
    } catch (e) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Connection failed" });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSplitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPaymentUrl(null);
    setFeedback(null);
    try {
      const res = await invokeEdge({
        action: "initialize_split_payment",
        organizationId,
        productId,
        customerEmail: collectEmail,
        amountGhs: Number(collectAmount),
        description: collectDesc,
        pin: collectPin,
      });
      if (typeof res.authorization_url === "string") {
        setPaymentUrl(res.authorization_url);
        setFeedback({ type: "ok", text: `Payment link ready (Ref: ${String(res.reference)})` });
      }
      setCollectPin("");
    } catch (e) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Link creation failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-br from-[#0B3B45] via-[#0E515E] to-[#136978] p-5 text-white shadow-md">
        <div className="flex items-start gap-3">
          <ShieldCheck size={24} className="shrink-0 text-emerald-300" />
          <div>
            <h2 className="text-lg font-extrabold">Direct Bank Settlement (Paystack Subaccounts)</h2>
            <p className="mt-0.5 text-xs text-cyan-100/85">
              Payments settle directly to your business bank account through Paystack—zero pooled wallet risk.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Existing Subaccount Status */}
      {existingSubaccount ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 size={15} /> Settlement Account Connected
          </div>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">Account Name</span>
              <div className="font-bold">{existingSubaccount.verified_account_name}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Bank & Account</span>
              <div className="font-semibold">
                {existingSubaccount.settlement_bank_name || "Ghana Bank"} ·{" "}
                {existingSubaccount.account_number_masked}
              </div>
            </div>
          </div>
        </div>
      ) : isOwner ? (
        <form
          onSubmit={handleCreateSubaccount}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Landmark size={16} /> Connect Settlement Bank Account
            </h3>
            <button
              type="button"
              onClick={loadBanks}
              disabled={loading}
              className="rounded-lg border px-3 py-1 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
            >
              {banks.length > 0 ? "Reload Banks" : "Load Ghana Banks"}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Business / School Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
                setVerifiedName(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {banks.length === 0 && <option value="">Click "Load Ghana Banks" first</option>}
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
                setVerifiedName(null);
              }}
              placeholder="Account Number"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={handleVerifyAccount}
              disabled={loading || !bankCode || !accountNumber}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              Verify Account Name
            </button>
          </div>

          {verifiedName && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-3 text-sm dark:bg-emerald-950/40">
              <span>
                Resolved holder: <strong>{verifiedName}</strong>
              </span>
              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-[#0B3B45] px-4 py-2 text-xs font-bold text-white hover:bg-[#12505c]"
              >
                Confirm & Save Subaccount
              </button>
            </div>
          )}
        </form>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Ask the organization owner to connect a settlement bank account first.
        </p>
      )}

      {/* Split Payment Link Generator */}
      {existingSubaccount && (
        <form
          onSubmit={handleCreateSplitLink}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Link2 size={16} /> Generate Split Payment Link
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="email"
              required
              value={collectEmail}
              onChange={(e) => setCollectEmail(e.target.value)}
              placeholder="Customer email"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              required
              value={collectPin}
              onChange={(e) => setCollectPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Initiator PIN"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="number"
              min="1"
              max="100000"
              step="0.01"
              required
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
              placeholder="Amount (GHS)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={collectDesc}
              onChange={(e) => setCollectDesc(e.target.value)}
              placeholder="Description"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            disabled={loading || collectPin.length < 4}
            className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            Create Checkout Link
          </button>

          {paymentUrl && (
            <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-xs dark:border-cyan-900 dark:bg-cyan-950/40">
              <span className="font-semibold">Checkout URL: </span>
              <a
                href={paymentUrl}
                target="_blank"
                rel="noreferrer"
                className="break-all font-mono text-cyan-800 underline dark:text-cyan-300"
              >
                {paymentUrl}
              </a>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
