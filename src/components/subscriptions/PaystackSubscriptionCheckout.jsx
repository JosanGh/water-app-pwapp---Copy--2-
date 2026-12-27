import React, { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, ShieldCheck } from "lucide-react";
import { getProduct } from "../../config/products";
import { supabase } from "../../lib/supabaseClient";

const PLAN_OPTIONS = [
  { id: "monthly", label: "Monthly", priceKey: "monthly_price" },
  { id: "yearly", label: "Yearly", priceKey: "yearly_price" },
  { id: "one-time", label: "Lifetime", priceKey: "one_time_price" },
];

async function postPaymentAction(action, payload, accessToken) {
  const { data, error: invocationError } = await supabase.functions.invoke(
    "subscription-payment",
    {
      body: { action, ...payload },
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (invocationError) {
    let result = null;
    try {
      result = await invocationError.context?.json();
    } catch {
      // The function may return an empty response for gateway-level errors.
    }
    const status = invocationError.context?.status;
    const referenceNote = result?.reference
      ? ` Payment reference: ${result.reference}.`
      : "";
    const message =
      result?.error ||
        (status
          ? `Subscription payment request failed (${status}).`
          : "Could not reach the subscription payment function. Confirm it is deployed to this Supabase project and that the app uses the matching project URL.");
    throw new Error(`${message}${referenceNote}`);
  }
  return data;
}

export function PaystackSubscriptionCheckout({
  organizationId,
  productId,
  onSubscriptionSuccess,
  showToast,
}) {
  const [pricing, setPricing] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState("monthly");
  const [loadingPrice, setLoadingPrice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verificationRetry, setVerificationRetry] = useState(0);
  const verifiedReferenceRef = useRef("");

  const availablePlans = useMemo(
    () =>
      PLAN_OPTIONS.filter(
        (option) => Number(pricing?.[option.priceKey]) > 0,
      ),
    [pricing],
  );
  const selectedOption = availablePlans.find(
    (option) => option.id === selectedPlan,
  );
  const workspaceName = getProduct(productId)?.name || "workspace";

  useEffect(() => {
    let active = true;
    setLoadingPrice(true);
    setError("");

    if (!supabase || !productId) {
      setPricing(null);
      setError("Subscription pricing is currently unavailable.");
      setLoadingPrice(false);
      return undefined;
    }

    supabase
      .rpc("get_workspace_subscription_pricing", {
        p_product_id: productId,
      })
      .then(({ data, error: pricingError }) => {
        if (pricingError) throw pricingError;
        const row = Array.isArray(data) ? data[0] || null : data;
        if (!active) return;
        setPricing(row);
        const nextAvailable = PLAN_OPTIONS.filter(
          (option) => Number(row?.[option.priceKey]) > 0,
        );
        setSelectedPlan((current) =>
          nextAvailable.some((option) => option.id === current)
            ? current
            : nextAvailable[0]?.id || "monthly",
        );
      })
      .catch((pricingError) => {
        if (active) {
          setPricing(null);
          setError(
            pricingError instanceof Error
              ? pricingError.message
              : "Could not load subscription pricing.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingPrice(false);
      });

    return () => {
      active = false;
    };
  }, [productId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref") || "";
    if (
      params.get("subscription_payment") === "1" &&
      !reference &&
      !verifiedReferenceRef.current
    ) {
      setError("The payment return did not include a verification reference.");
      return;
    }
    if (
      !reference ||
      params.get("subscription_payment") !== "1" ||
      verifiedReferenceRef.current === reference
    ) {
      return;
    }
    verifiedReferenceRef.current = reference;

    const verifyPayment = async () => {
      setBusy(true);
      setError("");
      try {
        if (!supabase) {
          throw new Error("Cloud authentication is unavailable.");
        }
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session?.access_token) {
          throw new Error("Sign in again to verify your subscription payment.");
        }

        const result = await postPaymentAction(
          "verify",
          { reference },
          session.access_token,
        );
        if (result?.status !== "success" || !result.productId) {
          throw new Error("The subscription payment has not been confirmed.");
        }

        const callbackResult = await onSubscriptionSuccess?.(
          result.productId,
          result.organizationId,
        );
        if (callbackResult === false) {
          throw new Error("Payment was verified, but workspace activation did not complete.");
        }

        showToast?.("Payment verified. Opening your active workspace.");
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("subscription_payment");
        cleanUrl.searchParams.delete("reference");
        cleanUrl.searchParams.delete("trxref");
        window.history.replaceState({}, "", cleanUrl);
        window.location.reload();
      } catch (verificationError) {
        verifiedReferenceRef.current = "";
        setError(
          verificationError instanceof Error
            ? verificationError.message
            : "Could not verify the subscription payment.",
        );
      } finally {
        setBusy(false);
      }
    };

    verifyPayment();
  }, [onSubscriptionSuccess, showToast, verificationRetry]);

  const beginCheckout = async () => {
    if (!organizationId || !selectedOption || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!supabase) {
        throw new Error("Cloud authentication is unavailable.");
      }
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.access_token) {
        throw new Error("Sign in again before starting checkout.");
      }

      const result = await postPaymentAction(
        "initialize",
        { organizationId, productId, planType: selectedOption.id },
        session.access_token,
      );
      if (typeof result?.authorizationUrl !== "string") {
        throw new Error("Paystack did not provide a checkout link.");
      }
      window.location.assign(result.authorizationUrl);
    } catch (checkoutError) {
      setError(
        checkoutError instanceof Error
          ? checkoutError.message
          : "Could not start Paystack checkout.",
      );
      setBusy(false);
    }
  };

  const formatPrice = (value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || !pricing?.currency) return "Unavailable";
    return `${pricing.currency} ${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <section className="space-y-3 rounded-xl border border-[#1C8C9E]/25 bg-[#EAF3F1]/70 p-4 text-left dark:border-[#1C8C9E]/40 dark:bg-[#0B1417]/60">
      <div>
        <h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">
          Subscribe to {workspaceName}
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-[#5B6B68] dark:text-[#9BB0AE]">
          Choose a priced plan and pay securely with MoMo / BANK. Monthly and
          yearly plans are one-time charges for their stated term.
        </p>
      </div>

      {loadingPrice ? (
        <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
          Loading workspace prices…
        </p>
      ) : availablePlans.length === 0 ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Online checkout is not available for this workspace yet. Contact the
          platform administrator or use a manual activation token.
        </p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {availablePlans.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setSelectedPlan(option.id)}
                aria-pressed={selectedPlan === option.id}
                className={`rounded-xl border p-3 text-left transition ${
                  selectedPlan === option.id
                    ? "border-[#0B3B45] bg-white shadow-sm dark:border-cyan-700 dark:bg-[#18262C]"
                    : "border-[#DDE3DA] bg-white/60 hover:border-[#1C8C9E] dark:border-[#263A42] dark:bg-[#132025]"
                }`}
              >
                <span className="block text-[11px] font-semibold text-[#5B6B68] dark:text-[#9BB0AE]">
                  {option.label}
                </span>
                <span className="mt-1 block font-mono text-sm font-bold text-[#0B3B45] dark:text-white">
                  {formatPrice(pricing[option.priceKey])}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={beginCheckout}
            disabled={busy || !selectedOption}
            className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-50"
          >
            {busy ? (
              "Processing payment…"
            ) : (
              <>
                <CreditCard size={14} />
                Pay {selectedOption ? formatPrice(pricing[selectedOption.priceKey]) : ""}
              </>
            )}
          </button>
        </>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {error}
          {window.location.search.includes("subscription_payment=1") && (
            <button
              type="button"
              onClick={() => setVerificationRetry((attempt) => attempt + 1)}
              className="ml-2 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
            >
              <ShieldCheck size={12} /> Retry verification
            </button>
          )}
        </p>
      )}
    </section>
  );
}
