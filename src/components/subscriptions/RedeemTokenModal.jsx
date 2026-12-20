import React, { useState } from "react";
import { Key, ShieldCheck, X, MessageSquare, Phone } from "lucide-react";

const TOKEN_REGEX = /^SUB-[A-F0-9]{12}$/;

export function RedeemTokenModal({
  isOpen,
  onClose,
  organizationId,
  schoolCategoryLabel = "",
  supabase,
  showToast,
  onSuccess,
}) {
  const [tokenInput, setTokenInput] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const notify = (msg, tone) => {
    if (typeof showToast === "function") {
      showToast(msg, tone);
    }
  };

  const handleRedeem = async (e) => {
    e.preventDefault();
    if (busy) return;

    setFormError("");
    const cleanToken = tokenInput.trim().toUpperCase();

    if (!organizationId) {
      const msg = "Sign in to the company before redeeming a token.";
      setFormError(msg);
      return notify(msg, "warn");
    }
    if (!supabase) {
      const msg = "Cloud authentication is unavailable.";
      setFormError(msg);
      return notify(msg, "warn");
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const msg = "Connect to the internet to redeem a subscription token.";
      setFormError(msg);
      return notify(msg, "warn");
    }
    if (!TOKEN_REGEX.test(cleanToken)) {
      const msg = "Enter a valid token in the format SUB-XXXXXXXXXXXX (12 hex characters).";
      setFormError(msg);
      return notify(msg, "warn");
    }

    setBusy(true);
    try {
      const { error } = await supabase.rpc(
        "redeem_organization_subscription",
        {
          p_organization_id: organizationId,
          p_token: cleanToken,
        },
      );
      if (error) throw error;

      notify("Workspace subscription activated successfully!");
      setTokenInput("");
      setFormError("");
      onClose?.();
      if (onSuccess) await onSuccess();
    } catch (err) {
      const msg = err.message || "Failed to redeem token.";
      setFormError(msg);
      notify(msg, "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-[#F2F4EF] dark:bg-[#18262C] rounded-2xl w-full max-w-md p-6 shadow-2xl relative border border-[#DDE3DA] dark:border-[#263A42] space-y-5">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close modal"
          className="absolute top-4 right-4 text-[#5B6B68] hover:text-[#0B3B45] dark:text-gray-400 dark:hover:text-white disabled:opacity-50"
        >
          <X size={20} />
        </button>

        {/* Header & Logo Icon */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-xl bg-[#1C8C9E] flex items-center justify-center shadow-md text-white">
            <Key size={26} />
          </div>
          <h2 className="font-bold text-[#0B3B45] dark:text-cyan-200 text-lg">
            Activate Workspace Subscription
          </h2>
          <p className="text-xs text-[#5B6B68] dark:text-gray-400">
            Enter your activation token to unlock this workspace
            {schoolCategoryLabel ? ` for ${schoolCategoryLabel} only` : ""}.
          </p>
        </div>

        {/* Redemption Form */}
        <form onSubmit={handleRedeem} className="space-y-4">
          <label className="block text-xs font-semibold text-[#5B6B68] dark:text-gray-400 uppercase">
            Subscription Token
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => {
                setTokenInput(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="e.g. SUB-A1B2C3D4E5F6"
              className="inp mt-1 w-full font-mono uppercase tracking-wider text-center text-sm py-3"
              required
            />
          </label>

          {formError && (
            <p
              role="alert"
              className="text-xs font-semibold text-[#C4472F] dark:text-rose-400 text-center"
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full py-3 text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
          >
            <ShieldCheck size={16} />{" "}
            {busy ? "Verifying Token..." : "Redeem & Activate"}
          </button>
        </form>

        {/* Support Contact Section (WhatsApp / Call) */}
        <div className="pt-4 border-t border-[#DDE3DA] dark:border-[#263A42] text-center space-y-3">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Need a subscription token? Reach out to support:
          </p>
          <div className="flex gap-2">
            <a
              href="https://wa.me/233542804240?text=Hello,%20I%20need%20a%20subscription%20token%20for%20my%20workspace."
              target="_blank"
              rel="noopener noreferrer"
              className="w-1/2 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <MessageSquare size={14} /> WhatsApp
            </a>
            <a
              href="tel:+233542804240"
              className="w-1/2 py-2 rounded-xl border border-[#DDE3DA] dark:border-[#263A42] text-[#0B3B45] dark:text-cyan-300 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-[#1C2C33] transition-colors"
            >
              <Phone size={14} /> Call Support
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}