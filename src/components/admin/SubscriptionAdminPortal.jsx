import React, { useCallback, useState, useEffect } from "react";
import { PRODUCT_OPTIONS, getProduct } from "../../config/products";
import { SchoolCommunicationsPricing } from "./SchoolCommunicationsPricing";

const SCHOOL_CATEGORIES = getProduct("school")?.categories ?? [];

export function SubscriptionAdminPortal({ supabase, showToast }) {
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState("monthly");
  const [issuedToken, setIssuedToken] = useState("");
  const [issuedValidUntil, setIssuedValidUntil] = useState(null);
  const [busyOrgId, setBusyOrgId] = useState(null);
  const [confirmTerminateId, setConfirmTerminateId] = useState(null);
  const [terminationDraft, setTerminationDraft] = useState({
    mode: "standard",
    reason: "",
    allowExport: false,
  });
  const [pricingRows, setPricingRows] = useState([]);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingBusy, setPricingBusy] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(
    PRODUCT_OPTIONS[0]?.id || "",
  );
  const [priceDraft, setPriceDraft] = useState({
    monthly: "",
    yearly: "",
    oneTime: "",
  });
  const [schoolCategoryRows, setSchoolCategoryRows] = useState([]);
  const [selectedSchoolCategory, setSelectedSchoolCategory] = useState("");
  const [schoolCategoryDraft, setSchoolCategoryDraft] = useState({ monthly: "0", yearly: "0", oneTime: "0" });
  const [schoolCategoryLoading, setSchoolCategoryLoading] = useState(false);
  const [schoolCategoryBusy, setSchoolCategoryBusy] = useState(false);
  const [branchEntitlements, setBranchEntitlements] = useState([]);
  const [branchEntitlementsLoading, setBranchEntitlementsLoading] = useState(true);
  const [branchGrantTarget, setBranchGrantTarget] = useState("");
  const [branchGrantCount, setBranchGrantCount] = useState("1");
  const [branchPaymentReference, setBranchPaymentReference] = useState("");
  const [branchGrantBusy, setBranchGrantBusy] = useState(false);
  const [branchDiscountDraft, setBranchDiscountDraft] = useState("0");
  const [branchDiscountBusy, setBranchDiscountBusy] = useState(false);
  const [branchDiscountLoading, setBranchDiscountLoading] = useState(false);
  const [paymentsAddonRows, setPaymentsAddonRows] = useState([]);
  const [paymentsAddonDraft, setPaymentsAddonDraft] = useState({ monthly: "0", yearly: "0", oneTime: "0" });
  const [paymentsAddonLoading, setPaymentsAddonLoading] = useState(false);
  const [paymentsAddonBusy, setPaymentsAddonBusy] = useState(false);

  const notify = useCallback(
    (msg, tone) => {
      if (typeof showToast === "function") {
        showToast(msg, tone);
      }
    },
    [showToast],
  );

  const fetchTenants = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc(
        "admin_list_subscription_organizations",
      );
      if (error) throw error;
      setOrganizations(data || []);
    } catch (error) {
      notify(error.message || "Failed to load company subscriptions.", "warn");
    } finally {
      setLoading(false);
    }
  }, [notify, supabase]);

  const fetchPricing = useCallback(async () => {
    setPricingLoading(true);
    try {
      const { data, error } = await supabase.rpc(
        "admin_list_workspace_subscription_pricing",
      );
      if (error) throw error;
      setPricingRows(data || []);
    } catch (error) {
      notify(error.message || "Failed to load workspace pricing.", "warn");
    } finally {
      setPricingLoading(false);
    }
  }, [notify, supabase]);

  const fetchBranchEntitlements = useCallback(async () => {
    setBranchEntitlementsLoading(true);
    try {
      const { data, error } = await supabase.rpc(
        "admin_list_workspace_branch_entitlements",
      );
      if (error) throw error;
      setBranchEntitlements(data || []);
    } catch (error) {
      notify(error.message || "Failed to load branch add-on entitlements.", "warn");
    } finally {
      setBranchEntitlementsLoading(false);
    }
  }, [notify, supabase]);

  const fetchPaymentsAddonPricing = useCallback(async () => {
    setPaymentsAddonLoading(true);
    try {
      const { data, error } = await supabase.rpc("admin_list_workspace_payments_addon_pricing");
      if (error) throw error;
      setPaymentsAddonRows(data || []);
    } catch (error) {
      notify(error.message || "Could not load Payments add-on pricing.", "warn");
    } finally { setPaymentsAddonLoading(false); }
  }, [notify, supabase]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  useEffect(() => { fetchPaymentsAddonPricing(); }, [fetchPaymentsAddonPricing]);

  useEffect(() => {
    const row = paymentsAddonRows.find((item) => item.product_id === selectedProductId);
    setPaymentsAddonDraft({ monthly: String(row?.monthly_price ?? 0), yearly: String(row?.yearly_price ?? 0), oneTime: String(row?.one_time_price ?? 0) });
  }, [paymentsAddonRows, selectedProductId]);

  const savePaymentsAddonPricing = async (event) => {
    event.preventDefault();
    const prices = [paymentsAddonDraft.monthly, paymentsAddonDraft.yearly, paymentsAddonDraft.oneTime].map(Number);
    if (!selectedProductId || prices.some((value) => !Number.isFinite(value) || value < 0)) {
      notify("Enter valid non-negative Payments add-on prices.", "warn"); return;
    }
    setPaymentsAddonBusy(true);
    try {
      const { error } = await supabase.rpc("admin_save_workspace_payments_addon_pricing", {
        p_product_id: selectedProductId, p_monthly_price: prices[0], p_yearly_price: prices[1], p_one_time_price: prices[2],
      });
      if (error) throw error;
      await fetchPaymentsAddonPricing();
      notify(`Payments access pricing saved for ${getProduct(selectedProductId)?.name || selectedProductId}.`);
    } catch (error) { notify(error.message || "Could not save Payments add-on pricing.", "warn"); }
    finally { setPaymentsAddonBusy(false); }
  };

  useEffect(() => {
    fetchPricing();
  }, [fetchPricing]);

  useEffect(() => {
    fetchBranchEntitlements();
  }, [fetchBranchEntitlements]);

  useEffect(() => {
    const row = pricingRows.find(
      (pricing) => pricing.product_id === selectedProductId,
    );
    setPriceDraft({
      monthly: row ? String(row.monthly_price ?? 0) : "0",
      yearly: row ? String(row.yearly_price ?? 0) : "0",
      oneTime: row ? String(row.one_time_price ?? 0) : "0",
    });
  }, [pricingRows, selectedProductId]);

  useEffect(() => {
    if (!selectedSchoolCategory && SCHOOL_CATEGORIES[0]) setSelectedSchoolCategory(SCHOOL_CATEGORIES[0].id);
  }, [selectedSchoolCategory]);
  const fetchSchoolCategoryPrices = useCallback(async () => {
    if (selectedProductId !== "school") return;
    setSchoolCategoryLoading(true);
    try {
      const { data, error } = await supabase.rpc("admin_list_school_subscription_category_pricing");
      if (error) throw error;
      setSchoolCategoryRows(data || []);
    } catch (error) {
      notify(error.message || "Could not load School category prices.", "warn");
    } finally { setSchoolCategoryLoading(false); }
  }, [notify, selectedProductId, supabase]);
  useEffect(() => { fetchSchoolCategoryPrices(); }, [fetchSchoolCategoryPrices]);
  useEffect(() => {
    const row = schoolCategoryRows.find((item) => item.school_level_category === selectedSchoolCategory);
    setSchoolCategoryDraft({ monthly: String(row?.monthly_price ?? ""), yearly: String(row?.yearly_price ?? ""), oneTime: String(row?.one_time_price ?? "") });
  }, [schoolCategoryRows, selectedSchoolCategory]);
  const saveSchoolCategoryPrice = async (event) => {
    event.preventDefault();
    const prices = [schoolCategoryDraft.monthly, schoolCategoryDraft.yearly, schoolCategoryDraft.oneTime].map(Number);
    if (prices.some((price) => !Number.isFinite(price) || price < 0) || !selectedSchoolCategory) {
      notify("Enter valid non-negative category prices.", "warn"); return;
    }
    setSchoolCategoryBusy(true);
    try {
      const { error } = await supabase.rpc("admin_save_school_subscription_category_pricing", {
        p_school_level_category: selectedSchoolCategory,
        p_monthly_price: prices[0], p_yearly_price: prices[1], p_one_time_price: prices[2],
      });
      if (error) throw error;
      notify("School category prices saved.");
      await fetchSchoolCategoryPrices();
    } catch (error) { notify(error.message || "Could not save School category prices.", "warn"); }
    finally { setSchoolCategoryBusy(false); }
  };

  useEffect(() => {
    let active = true;
    if (!selectedProductId) return undefined;
    setBranchDiscountLoading(true);
    supabase.rpc("admin_get_workspace_branch_addon_discount", {
      p_product_id: selectedProductId,
    }).then(({ data, error }) => {
      if (error) throw error;
      if (active) setBranchDiscountDraft(String(data ?? 0));
    }).catch((error) => {
      if (active) notify(error.message || "Could not load branch discount.", "warn");
    }).finally(() => {
      if (active) setBranchDiscountLoading(false);
    });
    return () => { active = false; };
  }, [notify, selectedProductId, supabase]);

  const savePricing = async (event) => {
    event.preventDefault();
    if (pricingBusy || !selectedProductId) return;

    const monthly = Number(priceDraft.monthly);
    const yearly = Number(priceDraft.yearly);
    const oneTime = Number(priceDraft.oneTime);
    if (
      [monthly, yearly, oneTime].some(
        (price) => !Number.isFinite(price) || price < 0,
      )
    ) {
      notify("Prices must be valid non-negative amounts.", "warn");
      return;
    }

    setPricingBusy(true);
    try {
      const { error } = await supabase.rpc(
        "admin_save_workspace_subscription_pricing",
        {
          p_product_id: selectedProductId,
          p_monthly_price: monthly,
          p_yearly_price: yearly,
          p_one_time_price: oneTime,
        },
      );
      if (error) throw error;
      notify("Workspace subscription pricing saved.");
      await fetchPricing();
    } catch (error) {
      notify(error.message || "Could not save workspace pricing.", "warn");
    } finally {
      setPricingBusy(false);
    }
  };

  const grantBranchAddons = async (event) => {
    event.preventDefault();
    if (branchGrantBusy) return;
    const [organizationId, productId] = branchGrantTarget.split("::");
    const count = Number(branchGrantCount);
    const paymentReference = branchPaymentReference.trim();
    if (!organizationId || !productId || !Number.isInteger(count) || count < 1 || count > 100) {
      notify("Choose a workspace and enter 1 to 100 additional branches.", "warn");
      return;
    }
    if (paymentReference.length < 4) {
      notify("Enter the verified payment or receipt reference.", "warn");
      return;
    }

    setBranchGrantBusy(true);
    try {
      const { data, error } = await supabase.rpc(
        "admin_grant_workspace_branch_addons",
        {
          p_organization_id: organizationId,
          p_product_id: productId,
          p_additional_branch_count: count,
          p_payment_reference: paymentReference,
        },
      );
      if (error) throw error;
      notify(`Paid branch add-on applied. This workspace now allows ${data} active sub-branches.`);
      setBranchPaymentReference("");
      await fetchBranchEntitlements();
    } catch (error) {
      notify(error.message || "Could not apply the branch add-on.", "warn");
    } finally {
      setBranchGrantBusy(false);
    }
  };

  const saveBranchDiscount = async (event) => {
    event.preventDefault();
    const discount = Number(branchDiscountDraft);
    if (!Number.isFinite(discount) || discount < 0 || discount > 99) {
      notify("Branch add-on discount must be between 0% and 99%.", "warn");
      return;
    }
    setBranchDiscountBusy(true);
    try {
      const { error } = await supabase.rpc("admin_save_workspace_branch_addon_discount", {
        p_product_id: selectedProductId,
        p_discount_percent: discount,
      });
      if (error) throw error;
      notify(`Branch add-on discount saved at ${discount}%.`);
    } catch (error) {
      notify(error.message || "Could not save branch add-on discount.", "warn");
    } finally {
      setBranchDiscountBusy(false);
    }
  };

  const generateToken = async (orgId) => {
    if (busyOrgId) return;
    setBusyOrgId(orgId);
    setConfirmTerminateId(null);
    try {
      if (!globalThis.crypto?.getRandomValues) {
        throw new Error(
          "Secure token generation is unavailable in this browser.",
        );
      }
      // 6 bytes = 12 hex characters to match SQL check: ^SUB-[A-Fa-f0-9]{12}$
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(6));
      const token = `SUB-${Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, "0"),
      )
        .join("")
        .toUpperCase()}`;

      const { data: validUntil, error } = await supabase.rpc(
        "admin_issue_subscription_token",
        {
          p_organization_id: orgId,
          p_plan_type: selectedPlan,
          p_token: token,
        },
      );
      if (error) throw error;

      setIssuedToken(token);
      setIssuedValidUntil(validUntil || null);
      notify(
        "Subscription token created. Copy it now; it will not be shown again.",
      );
      await fetchTenants();
    } catch (error) {
      notify(
        error.message || "Failed to generate subscription token.",
        "warn",
      );
    } finally {
      setBusyOrgId(null);
    }
  };

  const terminateSubscription = async (orgId) => {
    if (busyOrgId) return;
    if (terminationDraft.reason.trim().length < 10) {
      notify("Enter a termination reason of at least 10 characters.", "warn");
      return;
    }
    setBusyOrgId(orgId);
    try {
      const { error } = await supabase.rpc("admin_terminate_subscription", {
        p_organization_id: orgId,
        p_reason: terminationDraft.reason.trim(),
        p_termination_mode: terminationDraft.mode,
        p_allow_export: terminationDraft.mode === "standard" || terminationDraft.allowExport,
      });
      if (error) throw error;
      notify(
        terminationDraft.mode === "standard"
          ? "Workspace access terminated. Owner and admins can export data for 30 days."
          : terminationDraft.allowExport
            ? "Workspace locked immediately. Export was explicitly permitted for 30 days."
            : "Workspace locked immediately with no data export access.",
      );
      setIssuedToken("");
      setIssuedValidUntil(null);
      setConfirmTerminateId(null);
      setTerminationDraft({ mode: "standard", reason: "", allowExport: false });
      await fetchTenants();
    } catch (error) {
      notify(error.message || "Failed to terminate subscription.", "warn");
    } finally {
      setBusyOrgId(null);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-3 bg-white dark:bg-[#18262C] p-5 rounded-2xl shadow-sm border border-[#EDEFEA] dark:border-[#263A42]">
        <div>
          <h2 className="text-lg font-bold text-[#0B3B45] dark:text-cyan-200">
            Tenant Subscription Management
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Issue one-time activation tokens and manage subscription access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedPlan}
            onChange={(e) => setSelectedPlan(e.target.value)}
            className="inp text-xs py-2"
          >
            <option value="monthly">Monthly Subscription</option>
            <option value="yearly">Yearly Subscription</option>
            <option value="one-time">One-Time / Lifetime</option>
          </select>
        </div>
      </div>

      <form
        onSubmit={savePricing}
        className="space-y-4 rounded-2xl border border-[#EDEFEA] bg-white p-5 shadow-sm dark:border-[#263A42] dark:bg-[#18262C]"
      >
        <div>
          <h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">
            Workspace Subscription Pricing
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Set the public one-time fee for each workspace plan. A price of GH₵ 0
            hides that option from checkout.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">
            Workspace
            <select
              value={selectedProductId}
              onChange={(event) => setSelectedProductId(event.target.value)}
              className="inp mt-1 w-full"
              disabled={pricingLoading || pricingBusy}
            >
              {PRODUCT_OPTIONS.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          {[
            ["monthly", "Monthly · GHS"],
            ["yearly", "Yearly · GHS"],
            ["oneTime", "Lifetime · GHS"],
          ].map(([key, label]) => (
            <label
              key={key}
              className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300"
            >
              {label}
              <input
                type="number"
                min="0"
                step="0.01"
                value={priceDraft[key]}
                onChange={(event) =>
                  setPriceDraft((previous) => ({
                    ...previous,
                    [key]: event.target.value,
                  }))
                }
                className="inp mt-1 w-full"
                disabled={pricingLoading || pricingBusy}
                required
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {pricingLoading
              ? "Loading assigned prices…"
              : `Pricing for ${getProduct(selectedProductId)?.name || selectedProductId}`}
          </p>
          <button
            type="submit"
            disabled={pricingLoading || pricingBusy || !selectedProductId}
            className="rounded-lg bg-[#0B3B45] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#12505C] disabled:opacity-50"
          >
            {pricingBusy ? "Saving…" : "Save Workspace Prices"}
          </button>
        </div>
      </form>

      {selectedProductId === "school" && <form onSubmit={saveSchoolCategoryPrice} className="space-y-4 rounded-2xl border border-[#EDEFEA] bg-white p-5 shadow-sm dark:border-[#263A42] dark:bg-[#18262C]">
        <div><h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">School category subscription pricing</h3><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Set a different monthly, yearly or lifetime amount for each school category. Categories without an override use the School workspace base price.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">School category<select value={selectedSchoolCategory} onChange={(event) => setSelectedSchoolCategory(event.target.value)} className="inp mt-1 w-full" disabled={schoolCategoryLoading || schoolCategoryBusy}>{schoolCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
          {[["monthly", "Monthly · GHS"], ["yearly", "Yearly · GHS"], ["oneTime", "Lifetime · GHS"]].map(([key, label]) => <label key={key} className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">{label}<input type="number" min="0" step="0.01" value={schoolCategoryDraft[key]} onChange={(event) => setSchoolCategoryDraft((previous) => ({ ...previous, [key]: event.target.value }))} className="inp mt-1 w-full" disabled={schoolCategoryLoading || schoolCategoryBusy} required /></label>)}
        </div>
        <div className="flex justify-end"><button type="submit" disabled={schoolCategoryLoading || schoolCategoryBusy || !selectedSchoolCategory} className="rounded-lg bg-[#0B3B45] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{schoolCategoryBusy ? "Saving…" : "Save Category Prices"}</button></div>
      </form>}

      <form onSubmit={savePaymentsAddonPricing} className="space-y-4 rounded-2xl border border-cyan-200 bg-cyan-50/50 p-5 shadow-sm dark:border-cyan-900 dark:bg-cyan-950/20">
        <div><h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">Payments & Collections feature pricing</h3><p className="mt-1 text-xs text-gray-600 dark:text-gray-400">Set separate access prices for this workspace’s Paystack Payments page. A zero price hides that plan. Access is granted only after server verification of Paystack payment.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">Workspace<select value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)} className="inp mt-1 w-full" disabled={paymentsAddonLoading || paymentsAddonBusy}>{PRODUCT_OPTIONS.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
          {[["monthly", "Monthly · GHS"], ["yearly", "Yearly · GHS"], ["oneTime", "Lifetime · GHS"]].map(([key, label]) => <label key={key} className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">{label}<input type="number" min="0" step="0.01" required value={paymentsAddonDraft[key]} onChange={(event) => setPaymentsAddonDraft((previous) => ({ ...previous, [key]: event.target.value }))} className="inp mt-1 w-full" disabled={paymentsAddonLoading || paymentsAddonBusy}/></label>)}
        </div>
        <div className="flex justify-end"><button type="submit" disabled={paymentsAddonLoading || paymentsAddonBusy || !selectedProductId} className="rounded-lg bg-cyan-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{paymentsAddonBusy ? "Saving…" : "Save Payments access prices"}</button></div>
      </form>

      <SchoolCommunicationsPricing supabase={supabase} showToast={showToast} />

      <form
        onSubmit={saveBranchDiscount}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#EDEFEA] bg-white p-5 shadow-sm dark:border-[#263A42] dark:bg-[#18262C]"
      >
        <div className="min-w-52 flex-1">
          <h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">Sub-branch add-on discount</h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Applies to each additional branch slot for {getProduct(selectedProductId)?.name || selectedProductId}. Set 0% to remove the discount.
          </p>
        </div>
        <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">
          Discount (%)
          <input
            type="number"
            min="0"
            max="99"
            step="0.01"
            value={branchDiscountDraft}
            onChange={(event) => setBranchDiscountDraft(event.target.value)}
            className="inp mt-1 w-full sm:w-32"
            disabled={branchDiscountLoading || branchDiscountBusy}
            required
          />
        </label>
        <button
          type="submit"
          disabled={branchDiscountLoading || branchDiscountBusy || !selectedProductId}
          className="rounded-lg bg-[#0B3B45] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {branchDiscountBusy ? "Saving…" : "Save branch discount"}
        </button>
      </form>

      <section className="space-y-4 rounded-2xl border border-[#EDEFEA] bg-white p-5 shadow-sm dark:border-[#263A42] dark:bg-[#18262C]">
        <div>
          <h3 className="text-sm font-bold text-[#0B3B45] dark:text-cyan-200">
            Paid Branch Add-ons
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Each workspace includes one active sub-branch. Verify the extra payment before applying an add-on here.
          </p>
        </div>
        <form onSubmit={grantBranchAddons} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">
            Workspace
            <select value={branchGrantTarget} onChange={(event) => setBranchGrantTarget(event.target.value)} className="inp mt-1 w-full" disabled={branchEntitlementsLoading || branchGrantBusy} required>
              <option value="">Select workspace</option>
              {branchEntitlements.map((row) => (
                <option key={`${row.organization_id}::${row.product_id}`} value={`${row.organization_id}::${row.product_id}`}>
                  {row.organization_name} · {getProduct(row.product_id)?.name || row.product_id} ({row.branch_limit} allowed)
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">
            Additional branches
            <input type="number" min="1" max="100" step="1" value={branchGrantCount} onChange={(event) => setBranchGrantCount(event.target.value)} className="inp mt-1 w-full" required disabled={branchGrantBusy} />
          </label>
          <label className="text-[11px] font-semibold text-[#5B6B68] dark:text-gray-300">
            Verified payment reference
            <input value={branchPaymentReference} onChange={(event) => setBranchPaymentReference(event.target.value)} maxLength={160} minLength={4} placeholder="Receipt / transaction reference" className="inp mt-1 w-full" required disabled={branchGrantBusy} />
          </label>
          <button type="submit" disabled={branchGrantBusy || branchEntitlementsLoading || !branchGrantTarget} className="rounded-lg bg-[#0B3B45] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
            {branchGrantBusy ? "Applying…" : "Apply paid add-on"}
          </button>
        </form>
      </section>

      {issuedToken && (
        <section className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-amber-950 dark:text-amber-100">
          <p className="text-sm font-semibold">
            Copy this token now. It is shown only once and{" "}
            {issuedValidUntil
              ? `expires on ${new Date(issuedValidUntil).toLocaleDateString()}.`
              : "expires in 15 days."}
          </p>
          <code className="mt-2 block break-all rounded-lg bg-white dark:bg-[#121E23] text-[#16211F] dark:text-amber-200 p-3 font-mono text-sm border border-amber-200 dark:border-amber-800">
            {issuedToken}
          </code>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(issuedToken);
                notify("Token copied.");
              } catch (error) {
                notify(`Could not copy token: ${error.message}`, "warn");
              }
            }}
            className="mt-3 rounded-lg border border-amber-700 dark:border-amber-500 px-3 py-2 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
          >
            Copy token
          </button>
        </section>
      )}

      <div className="bg-white dark:bg-[#18262C] rounded-2xl shadow-sm border border-[#EDEFEA] dark:border-[#263A42] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#121E23] text-gray-500 uppercase border-b border-[#EDEFEA] dark:border-[#263A42]">
              <th className="p-4">Workspace Name</th>
              <th className="p-4">Status</th>
              <th className="p-4">Plan</th>
              <th className="p-4">Expires At</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDEFEA] dark:divide-[#263A42]">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  Loading subscriptions…
                </td>
              </tr>
            ) : organizations.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  No company workspaces found.
                </td>
              </tr>
            ) : (
              organizations.map((org) => {
                const isBusy = busyOrgId === org.id;
                const isConfirming = confirmTerminateId === org.id;

                return (
                  <tr
                    key={org.id}
                    className="hover:bg-gray-50 dark:hover:bg-[#1C2C33]/40"
                  >
                    <td className="p-4 font-bold text-[#0B3B45] dark:text-cyan-300">
                      {org.name}
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase ${
                          org.subscription_status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : org.subscription_status === "grace_period"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {org.subscription_status}
                      </span>
                    </td>
                    <td className="p-4 uppercase font-mono">
                      {org.subscription_plan || "N/A"}
                    </td>
                    <td className="p-4 font-mono">
                      {org.subscription_plan === "one-time"
                        ? "Lifetime"
                        : org.expires_at
                          ? new Date(org.expires_at).toLocaleDateString()
                          : "—"}
                    </td>
                    <td className="p-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={Boolean(busyOrgId)}
                        onClick={() => generateToken(org.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#1C8C9E] text-white font-semibold hover:bg-[#156d7a] transition-colors disabled:opacity-50"
                      >
                        {isBusy ? "Working…" : "Generate Token"}
                      </button>
                      {isConfirming ? (
                        <div className="min-w-64 space-y-2 text-left">
                          <label className="block text-[11px] font-semibold">
                            Termination type
                            <select
                              value={terminationDraft.mode}
                              onChange={(event) =>
                                setTerminationDraft((draft) => ({
                                  ...draft,
                                  mode: event.target.value,
                                  allowExport: false,
                                }))
                              }
                              className="inp mt-1 w-full"
                              disabled={Boolean(busyOrgId)}
                            >
                              <option value="standard">Policy or subscription termination</option>
                              <option value="legal">Legal restriction</option>
                              <option value="fraud">Fraudulent activity</option>
                            </select>
                          </label>
                          <label className="block text-[11px] font-semibold">
                            Required reason
                            <textarea
                              value={terminationDraft.reason}
                              onChange={(event) =>
                                setTerminationDraft((draft) => ({ ...draft, reason: event.target.value }))
                              }
                              minLength={10}
                              maxLength={1000}
                              rows={3}
                              placeholder="Describe the policy breach, legal requirement, or fraud concern."
                              className="inp mt-1 w-full"
                              disabled={Boolean(busyOrgId)}
                            />
                          </label>
                          {terminationDraft.mode === "standard" ? (
                            <p className="text-[10px] text-gray-500">
                              All pages lock immediately. Owner/admin export remains available for 30 days.
                            </p>
                          ) : (
                            <label className="flex items-start gap-2 text-[10px] font-medium">
                              <input
                                type="checkbox"
                                checked={terminationDraft.allowExport}
                                onChange={(event) =>
                                  setTerminationDraft((draft) => ({ ...draft, allowExport: event.target.checked }))
                                }
                                className="mt-0.5"
                                disabled={Boolean(busyOrgId)}
                              />
                              Permit owner/admin export for 30 days
                            </label>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(busyOrgId) || terminationDraft.reason.trim().length < 10}
                            onClick={() => terminateSubscription(org.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
                          >
                            Confirm Terminate
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyOrgId)}
                            onClick={() => {
                              setConfirmTerminateId(null);
                              setTerminationDraft({ mode: "standard", reason: "", allowExport: false });
                            }}
                            className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(busyOrgId)}
                          onClick={() => {
                            setTerminationDraft({ mode: "standard", reason: "", allowExport: false });
                            setConfirmTerminateId(org.id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition-colors disabled:opacity-50"
                        >
                          Terminate
                        </button>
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
  );
}
