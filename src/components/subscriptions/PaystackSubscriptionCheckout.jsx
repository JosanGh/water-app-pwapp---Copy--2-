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
          ? `Payment request failed (${status}).`
          : "Could not reach the subscription payment function. Confirm it is deployed to this Supabase project and that the app uses the matching project URL.");
    throw new Error(`${message}${referenceNote}`);
  }
  return data;
}

export function PaystackSubscriptionCheckout({
  organizationId,
  productId,
  currentSubscription = null,
  onSubscriptionSuccess,
  showToast,
}) {
  const [pricing, setPricing] = useState(null);
  const [schoolCategoryChoice, setSchoolCategoryChoice] = useState("");
  const [registeredSchoolCategory, setRegisteredSchoolCategory] = useState("");
  const [selectedPlan, setSelectedPlan] = useState("monthly");
  const [loadingPrice, setLoadingPrice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verificationRetry, setVerificationRetry] = useState(0);
  const [branchCount, setBranchCount] = useState(1);
  const [branchPlanType, setBranchPlanType] = useState("monthly");
  const [branchDiscountPercent, setBranchDiscountPercent] = useState(0);
  const verifiedReferenceRef = useRef("");

  const currentPlan = String(currentSubscription?.subscriptionPlan || "")
    .toLowerCase()
    .replaceAll("_", "-");
  const currentStatus = String(currentSubscription?.subscriptionStatus || "")
    .toLowerCase()
    .replaceAll("_", "-");
  const isLifetimeActive =
    ["one-time", "lifetime"].includes(currentPlan) &&
    ["active", "one-time"].includes(currentStatus);
  const currentPeriodEnd = currentSubscription?.currentPeriodEnd
    ? new Date(currentSubscription.currentPeriodEnd)
    : null;
  const hasPaidTimeRemaining =
    !isLifetimeActive &&
    currentStatus === "active" &&
    currentPeriodEnd &&
    Number.isFinite(currentPeriodEnd.getTime()) &&
    currentPeriodEnd.getTime() > Date.now();

  const availablePlans = useMemo(
    () =>
      isLifetimeActive
        ? []
        : PLAN_OPTIONS.filter((option) => Number(pricing?.[option.priceKey]) > 0),
    [isLifetimeActive, pricing],
  );
  const selectedOption = availablePlans.find(
    (option) => option.id === selectedPlan,
  );
  const branchPlanOptions = PLAN_OPTIONS.filter(
    (option) => Number(pricing?.[option.priceKey]) > 0,
  );
  const branchSelectedOption = branchPlanOptions.find(
    (option) => option.id === branchPlanType,
  );
  const branchRegularTotal = branchSelectedOption
    ? Number(pricing?.[branchSelectedOption.priceKey]) * branchCount
    : 0;
  const branchDiscountAmount = branchRegularTotal * branchDiscountPercent / 100;
  const branchDiscountedTotal = branchRegularTotal - branchDiscountAmount;
  const workspaceName = getProduct(productId)?.name || "workspace";
  const schoolCategoryLabel = productId === "school"
    ? getProduct("school")?.categories?.find((category) => category.id === pricing?.school_level_category)?.label
    : null;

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

    const pricingRequest = productId === "school" && schoolCategoryChoice
      ? supabase.rpc("get_school_subscription_category_pricing_for_category", { p_organization_id: organizationId, p_school_level_category: schoolCategoryChoice })
      : productId === "school"
        ? supabase.rpc("get_school_subscription_category_pricing", { p_organization_id: organizationId })
      : supabase.rpc("get_workspace_subscription_pricing", { p_product_id: productId });
    pricingRequest
      .then(({ data, error: pricingError }) => {
        if (pricingError) throw pricingError;
        const row = Array.isArray(data) ? data[0] || null : data;
        if (!active) return;
        setPricing(row);
        if (productId === "school" && !schoolCategoryChoice && row?.school_level_category) {
          setRegisteredSchoolCategory(row.school_level_category);
          setSchoolCategoryChoice(row.school_level_category);
        }
        const nextAvailable = PLAN_OPTIONS.filter(
          (option) => Number(row?.[option.priceKey]) > 0,
        );
        setSelectedPlan((current) =>
          nextAvailable.some((option) => option.id === currentPlan)
            ? currentPlan
            : nextAvailable.some((option) => option.id === current)
              ? current
              : nextAvailable[0]?.id || "monthly",
        );
        setBranchPlanType((current) =>
          nextAvailable.some((option) => option.id === currentPlan)
            ? currentPlan
            : nextAvailable.some((option) => option.id === current)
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
  }, [currentPlan, organizationId, productId, schoolCategoryChoice]);

  useEffect(() => {
    let active = true;
    if (!supabase || !organizationId || !productId) {
      setBranchDiscountPercent(0);
      return undefined;
    }
    supabase.rpc("get_workspace_branch_addon_discount", {
      p_organization_id: organizationId,
      p_product_id: productId,
    }).then(({ data, error: discountError }) => {
      if (discountError) throw discountError;
      if (active) {
        const discount = Number(data);
        setBranchDiscountPercent(Number.isFinite(discount) ? Math.max(0, Math.min(99, discount)) : 0);
      }
    }).catch((discountError) => {
      console.error("Could not load branch add-on discount:", discountError);
      if (active) setBranchDiscountPercent(0);
    });
    return () => { active = false; };
  }, [organizationId, productId]);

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

        const isBranchAddon = params.get("payment_kind") === "branch_addon";
        const isWorkspacePayments = params.get("payment_kind") === "workspace_payments";
        const result = await postPaymentAction(
          isBranchAddon
            ? "verify-branch-addon"
            : isWorkspacePayments
              ? "verify-workspace-payments"
              : "verify",
          { reference },
          session.access_token,
        );
        if (result?.status !== "success" || !result.productId) {
          throw new Error("The payment has not been confirmed.");
        }

        if (isBranchAddon || isWorkspacePayments) {
          if (isWorkspacePayments) showToast?.("Payments access is active for this workspace.");
          else showToast?.(`${result.additionalBranchCount} paid branch slot${result.additionalBranchCount === 1 ? "" : "s"} added.`);
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("subscription_payment");
          cleanUrl.searchParams.delete("payment_kind");
          cleanUrl.searchParams.delete("reference");
          cleanUrl.searchParams.delete("trxref");
          window.history.replaceState({}, "", cleanUrl);
          window.location.reload();
          return;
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
        cleanUrl.searchParams.delete("payment_kind");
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
    if (isLifetimeActive) {
      setError("This workspace already has lifetime access. No additional payment is needed.");
      return;
    }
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
        { organizationId, productId, planType: selectedOption.id, ...(productId === "school" ? { schoolLevelCategory: schoolCategoryChoice } : {}) },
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

  const beginBranchAddonCheckout = async () => {
    if (!organizationId || !branchSelectedOption || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error("Cloud authentication is unavailable.");
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session?.access_token) throw new Error("Sign in again before starting checkout.");
      const result = await postPaymentAction(
        "initialize-branch-addon",
        { organizationId, productId, additionalBranchCount: branchCount, planType: branchSelectedOption.id },
        session.access_token,
      );
      if (typeof result?.authorizationUrl !== "string") {
        throw new Error("Paystack did not provide a checkout link.");
      }
      window.location.assign(result.authorizationUrl);
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Could not start branch add-on checkout.");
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

  const branchAddonCheckout = branchPlanOptions.length > 0 ? (
    <div className="rounded-lg border border-[#1C8C9E]/25 bg-white/70 p-3 dark:border-[#263A42] dark:bg-[#132025]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-xs font-semibold text-[#405652] dark:text-[#C2D2CF]">
          Extra branch slots
          <input type="number" min="1" max="100" step="1" value={branchCount}
            onChange={(event) => setBranchCount(Math.max(1, Math.min(100, Number(event.target.value) || 1)))}
            className="mt-1 block w-24 rounded-lg border border-[#DDE3DA] bg-white px-2 py-2 dark:border-[#263A42] dark:bg-[#18262C]" />
        </label>
        <div className="text-right text-xs text-[#405652] dark:text-[#C2D2CF]">
          <label className="flex items-center justify-end gap-2">Price plan
            <select value={branchPlanType} onChange={(event) => setBranchPlanType(event.target.value)} className="rounded border border-[#DDE3DA] bg-white px-2 py-1 dark:border-[#263A42] dark:bg-[#18262C]">
              {branchPlanOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          {branchDiscountPercent > 0 && <span className="mt-1 block text-[10px] text-emerald-700 dark:text-emerald-300">{branchDiscountPercent}% sub-branch discount</span>}
          {branchDiscountPercent > 0 && <span className="mt-1 block text-[10px] line-through opacity-70">Regular: {formatPrice(branchRegularTotal)}</span>}
          {branchDiscountPercent > 0 && <span className="mt-1 block text-[10px] text-emerald-700 dark:text-emerald-300">You save: {formatPrice(branchDiscountAmount)}</span>}
          <strong className="mt-1 block">Total: {branchSelectedOption ? formatPrice(branchDiscountedTotal) : "Unavailable"}</strong>
        </div>
        <button type="button" onClick={beginBranchAddonCheckout}
          disabled={busy || !branchSelectedOption || !Number.isInteger(branchCount) || branchCount < 1 || branchCount > 100}
          className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs disabled:opacity-50">
          <CreditCard size={14} />
          Buy {branchCount} branch slot{branchCount === 1 ? "" : "s"}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <section className="space-y-3 rounded-xl border border-[#1C8C9E]/25 bg-[#EAF3F1]/70 p-4 text-left dark:border-[#1C8C9E]/40 dark:bg-[#0B1417]/60">
      <div>
          <h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">
          {`Plans and branch add-ons for ${workspaceName}`}
        </h3>
        {schoolCategoryLabel && <p className="mt-1 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200">Category price: {schoolCategoryLabel}</p>}
        {productId === "school" && <label className="mt-2 block max-w-md text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">School category for this subscription<select value={schoolCategoryChoice || pricing?.school_level_category || ""} onChange={(event) => setSchoolCategoryChoice(event.target.value)} className="inp mt-1 w-full" disabled={loadingPrice || busy}>{(getProduct("school")?.categories || []).map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>}
        {productId === "school" && schoolCategoryChoice && registeredSchoolCategory && schoolCategoryChoice !== registeredSchoolCategory && <p className="text-[11px] text-amber-700 dark:text-amber-300">After Paystack confirms payment, this organization will switch to the selected category. Existing school records and history stay with this organization.</p>}
        <p className="mt-1 text-[11px] leading-relaxed text-[#5B6B68] dark:text-[#9BB0AE]">
          Choose a priced plan and pay securely with MoMo / BANK. Monthly and
          yearly plans are one-time charges for their stated term.
        </p>
      </div>

      {loadingPrice ? (
        <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
          Loading workspace prices…
        </p>
      ) : isLifetimeActive ? (
        <>
          <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
            This workspace already has lifetime access. No subscription payment is needed.
          </p>
          {branchAddonCheckout}
        </>
      ) : availablePlans.length === 0 ? (
        <>
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Online subscription checkout is not available for this workspace yet.
          </p>
          {branchAddonCheckout}
        </>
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
          {selectedOption && (
            <p className="rounded-lg border border-[#DDE3DA] bg-white/70 p-3 text-xs leading-relaxed text-[#405652] dark:border-[#263A42] dark:bg-[#132025] dark:text-[#C2D2CF]">
              {hasPaidTimeRemaining && currentPeriodEnd ? (
                <>
                  Payment is charged now. Your {selectedOption.label.toLowerCase()} term starts after your current plan ends on{" "}
                  <strong>{currentPeriodEnd.toLocaleDateString()}</strong>.
                </>
              ) : selectedOption.id === "one-time" ? (
                <>
                  Payment is charged now and lifetime access starts immediately. Any remaining time on your current paid plan is not credited.
                </>
              ) : (
                <>
                  Payment is charged now and your {selectedOption.label.toLowerCase()} term starts immediately.
                </>
              )}
            </p>
          )}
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
          {branchAddonCheckout}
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
