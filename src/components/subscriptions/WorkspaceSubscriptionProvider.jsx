import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { getOrganizationSubscriptionAccessEnd } from "../../lib/supabaseClient";
import { PaystackSubscriptionCheckout } from "./PaystackSubscriptionCheckout";
import { WorkspaceDataExportButton } from "./WorkspaceDataExportButton";

const WorkspaceSubscriptionContext = createContext(null);

export function WorkspaceSubscriptionProvider({
  organization,
  session,
  onSubscriptionSuccess,
  showToast,
  ready = true,
  children,
}) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const isPaymentReturn =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("subscription_payment") ===
      "1";
  const isOwner =
    String(organization?.role || session?.role || "").toLowerCase() ===
    "owner";

  useEffect(() => {
    if (ready && isPaymentReturn) setCheckoutOpen(true);
  }, [isPaymentReturn, ready]);

  const value = useMemo(
    () => ({
      organization,
      session,
      isOwner,
      showToast,
      openCheckout: () => setCheckoutOpen(true),
    }),
    [isOwner, organization, session, showToast],
  );

  return (
    <WorkspaceSubscriptionContext.Provider value={value}>
      {children}
      {ready && checkoutOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace subscription checkout"
        >
          {!isPaymentReturn && (
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              aria-label="Close subscription checkout"
              className="absolute right-4 top-4 rounded-full bg-white p-2 text-[#0B3B45] shadow-lg dark:bg-[#18262C] dark:text-white"
            >
              <X size={18} />
            </button>
          )}
          <div className="w-full max-w-xl">
            <PaystackSubscriptionCheckout
              organizationId={organization?.id}
              productId={organization?.productId}
              currentSubscription={organization?.productSubscription || organization}
              onSubscriptionSuccess={onSubscriptionSuccess}
              showToast={showToast}
            />
          </div>
        </div>
      )}
    </WorkspaceSubscriptionContext.Provider>
  );
}

export function WorkspaceSubscriptionLink({
  label = "Subscribe or renew this workspace",
  className = "",
}) {
  const context = useContext(WorkspaceSubscriptionContext);
  if (!context?.organization?.id) return null;

  if (!context.isOwner) {
    return (
      <p className={`text-xs text-[#5B6B68] dark:text-[#9BB0AE] ${className}`}>
        Ask the workspace owner to subscribe or renew this workspace.
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={context.openCheckout}
      className={`inline-flex items-center justify-center rounded-lg bg-[#0B3B45] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12505C] ${className}`}
    >
      {label}
    </button>
  );
}

export function WorkspaceSubscriptionSettings() {
  const context = useContext(WorkspaceSubscriptionContext);
  const organization = context?.organization;
  if (!organization?.id) return null;

  const status = String(
    organization.productSubscription?.subscriptionStatus ||
      organization.subscriptionStatus ||
      "not subscribed",
  ).replaceAll("_", " ");

  return (
    <section className="space-y-3 rounded-2xl border border-[#1C8C9E]/25 bg-[#EAF3F1]/70 p-5 dark:border-[#1C8C9E]/40 dark:bg-[#0B1417]/60">
      <div>
        <h2 className="text-base font-bold text-[#0B3B45] dark:text-cyan-200">
          Workspace subscription
        </h2>
        <p className="mt-1 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          {organization.name} subscription status: {status}.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <WorkspaceSubscriptionLink />
        <WorkspaceDataExportButton
          organization={organization}
          role={organization.role || context.session?.role}
          terminationStatus={organization.terminationStatus}
          showToast={context.showToast}
        />
      </div>
    </section>
  );
}

export function WorkspaceSubscriptionReminder() {
  const context = useContext(WorkspaceSubscriptionContext);
  const organization = context?.organization;
  const session = context?.session;
  if (!organization?.id || !session) return null;

  const subscription = organization.productSubscription || organization;
  const status = String(subscription.subscriptionStatus || "").toLowerCase();
  const plan = String(subscription.subscriptionPlan || "").toLowerCase();
  if (status === "one_time" || plan === "one-time" || plan === "one_time") {
    return null;
  }

  let message = "";
  if (status === "trialing") {
    const trialEnd = new Date(subscription.trialEndsAt || "").getTime();
    const daysRemaining = Math.ceil((trialEnd - Date.now()) / 86_400_000);
    if (!Number.isFinite(trialEnd) || daysRemaining < 0 || daysRemaining > 14) {
      return null;
    }
    message =
      daysRemaining === 0
        ? `${organization.name} trial ends today.`
        : `${organization.name} trial ends in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"} (${new Date(trialEnd).toLocaleDateString()}).`;
  } else if (["active", "grace_period", "expired"].includes(status)) {
    const expiresAt = new Date(subscription.expiresAt || "").getTime();
    const accessEnd = getOrganizationSubscriptionAccessEnd(organization);
    const now = Date.now();
    if (accessEnd === null || accessEnd < now) return null;

    if (Number.isFinite(expiresAt) && expiresAt < now) {
      const daysRemaining = Math.max(
        1,
        Math.ceil((accessEnd - now) / 86_400_000),
      );
      message = `${organization.name} subscription has expired. ${daysRemaining} grace day${daysRemaining === 1 ? "" : "s"} remain; access ends ${new Date(accessEnd).toLocaleDateString()}.`;
    } else {
      const daysRemaining = Math.ceil((expiresAt - now) / 86_400_000);
      if (!Number.isFinite(expiresAt) || daysRemaining > 14) return null;
      message =
        daysRemaining === 0
          ? `${organization.name} subscription expires today. Seven days of grace will follow.`
          : `${organization.name} subscription expires in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"} (${new Date(expiresAt).toLocaleDateString()}). Seven days of grace will follow.`;
    }
  } else {
    message = `${organization.name} does not currently have an active subscription.`;
  }

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p>{message} The workspace owner can subscribe or renew to avoid interruption.</p>
      <WorkspaceSubscriptionLink
        label="Subscribe or renew"
        className="px-3 py-1.5 text-xs"
      />
    </div>
  );
}
