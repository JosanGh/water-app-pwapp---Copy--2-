import React, { useCallback, useState, useEffect } from "react";
import { PRODUCT_OPTIONS, getProduct } from "../../config/products";

export function SubscriptionAdminPortal({ supabase, showToast }) {
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState("monthly");
  const [issuedToken, setIssuedToken] = useState("");
  const [issuedValidUntil, setIssuedValidUntil] = useState(null);
  const [busyOrgId, setBusyOrgId] = useState(null);
  const [confirmTerminateId, setConfirmTerminateId] = useState(null);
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

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  useEffect(() => {
    fetchPricing();
  }, [fetchPricing]);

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
    setBusyOrgId(orgId);
    try {
      const { error } = await supabase.rpc("admin_terminate_subscription", {
        p_organization_id: orgId,
      });
      if (error) throw error;
      notify("Subscription terminated successfully.");
      setIssuedToken("");
      setIssuedValidUntil(null);
      setConfirmTerminateId(null);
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
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyOrgId)}
                            onClick={() => terminateSubscription(org.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
                          >
                            Confirm Terminate
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyOrgId)}
                            onClick={() => setConfirmTerminateId(null)}
                            className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(busyOrgId)}
                          onClick={() => setConfirmTerminateId(org.id)}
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
