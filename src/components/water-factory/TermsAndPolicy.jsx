import React, { memo } from "react";
import { ArrowLeft, FileText } from "lucide-react";

const LAST_UPDATED = "December 2026";

const SERVICE_OPERATOR = {
  businessName: "MANASXPLORER",
  contactEmail: "manasexplore@gmail.com",
  contactPhone: "+233 542 804 240",
  address: "Cape Coast, Ghana",
  jurisdiction: "Republic of Ghana",
};

const policySections = [
  {
    id: "scope",
    title: "1. Scope and Who This Policy Applies To",
    paragraphs: [
      "These Terms of Service and Privacy Notice govern the use of this business operations platform (the “Service”) by a company workspace and its authorized users. The workspace name shown above identifies the active company context. Your employer or the business that invited you may also enforce workplace policies.",
      "The organization that creates a workspace is responsible for its business details, staff invitations, assigned roles, and operational records. If you access the Service as an employee, manager, cashier, driver, or contractor, you may do so only within the authority granted by that organization.",
    ],
  },
  {
    id: "accounts",
    title: "2. Accounts, Invitations, and Security",
    paragraphs: [
      "A verified cloud account is required for registration and online sign-in. You are responsible for keeping your password confidential, using a strong unique password, locking your device, and signing out on shared hardware. Never share login credentials or allow another person to act under your account.",
      "Workspace invitations are restricted to the invited email address and may expire. Workspace owners and administrators should promptly revoke access for departing staff and review member roles periodically. Notify your workspace owner immediately if you suspect unauthorized access.",
    ],
  },
  {
    id: "roles",
    title: "3. Workspaces, Products, and Role-Based Access",
    paragraphs: [
      "Each company workspace operates for a single configured product module (such as Water Factory, Electrical Shop, or Supermarket) and presents views tailored to member roles (Owner, Manager, Cashier, or Driver). Owners must assign the minimum access required for each role.",
      "Cloud records are isolated by organization and product using server-side authentication and row-level membership policies. Do not treat client-side screen visibility or local labels as a substitute for server-enforced permissions.",
    ],
  },
  {
    id: "subscriptions",
    title: "4. Subscriptions, Activation Tokens, and Billing",
    paragraphs: [
      "Each company workspace requires its own active subscription or grace-period authorization to access live operations. Subscriptions may be activated using valid, non-transferable activation tokens redeemed by an authorized company owner.",
      "When a subscription expires or a grace period ends, workspace access may be restricted until renewed. Pricing, renewal cycles, and refund eligibility follow the commercial agreement made with your service provider at the time of token purchase.",
    ],
  },
  {
    id: "information",
    title: "5. Information Collected and How It Is Used",
    paragraphs: [
      "Depending on workspace usage, the Service processes account identifiers (email, user ID, display name), company profile and membership role data, operational records (production, inventory, packaging, sales, customer credits, debt payments, bank deposits, expenses, deliveries, and audit logs), and technical logs required to authenticate and sync requests.",
      "This information is used solely to authenticate users, operate the company workspace, generate operational reports, maintain encrypted/working local copies for continuity, and synchronize authorized updates with the configured cloud backend. Do not store unnecessary sensitive personal data unless legally permitted and required for business operations.",
    ],
  },
  {
    id: "offline",
    title: "6. Local Storage, Browser Cache, and Offline Access",
    paragraphs: [
      "To keep operations responsive during poor connectivity, the Service stores a working copy of company data in browser storage (IndexedDB). While signed in on an unlocked browser profile, locally cached working data may be accessible to anyone with physical or administrative access to that browser profile. Always use device screen locks and avoid public computers.",
      "When enabled by a signed-in user, Offline Access stores an AES-GCM encrypted snapshot unlocked by a PBKDF2-derived device PIN (6 alphanumeric characters without obvious repeated/sequential patterns, or legacy 8–12 digit PINs). Your cloud password is never stored as the PIN, and device biometrics/passkeys are not used for offline unlock.",
      "Offline unlock provides local access only and is not a cloud sign-in. Offline edits remain on the device until you reconnect and sign in with the same account. Clearing browser site data, resetting the browser, losing the device, or forgetting the PIN can permanently destroy unsynchronized local changes. Maintain independent backups for critical records.",
    ],
  },
  {
    id: "sync",
    title: "7. Cloud Synchronization, Revisions, and Accuracy",
    paragraphs: [
      "When online, the Service synchronizes individual operational records with the configured cloud database using timestamp-checked optimistic concurrency controls. If another team member modified the same record on the server, synchronization stops with a conflict alert so local changes are preserved rather than silently overwritten.",
      "A “Synced” indicator confirms that the cloud server stored the submitted write; it does not audit accounting accuracy, tax compliance, or legal completeness. Review totals, stock counts, cash reconciliations, and financial statements regularly.",
    ],
  },
  {
    id: "ip",
    title: "8. Intellectual Property and Data Ownership",
    paragraphs: [
      "The Company retains full ownership and rights to all business, inventory, customer, and financial data entered into its workspace.",
      "All software source code, user interface designs, branding, workflows, and documentation remain the intellectual property of the Service provider. Subject to an active subscription and compliance with these Terms, the Company is granted a limited, non-exclusive, non-transferable license to use the Service for its internal business operations.",
    ],
  },
  {
    id: "acceptable-use",
    title: "9. Acceptable Use",
    paragraphs: [
      "You may use the Service only for lawful, authorized business purposes. You must not attempt to access another company’s tenant data, probe or bypass security policies, upload malicious payloads, impersonate another user, scrape data automatically, or disrupt platform availability.",
    ],
  },
  {
    id: "privacy-retention",
    title: "10. Third-Party Infrastructure, Data Retention, and Rights",
    paragraphs: [
      "The deployed Service relies on configured cloud database/authentication and web-hosting providers to deliver and store workspace operations under their respective security and privacy terms. The deploying business operator should publish its legal entity details and applicable local privacy disclosures when offering the Service publicly.",
      "Companies determine what records to retain and for how long to meet tax, employment, and accounting laws. Staff requests for data access, correction, export, or deletion should be directed to the Company Owner or administrator, as deleting local browser data does not erase cloud records or infrastructure backups.",
    ],
  },
  {
    id: "liability",
    title: "11. Disclaimers and Limitation of Liability",
    paragraphs: [
      "The Service is provided on an “AS IS” and “AS AVAILABLE” basis without warranties of uninterrupted availability, error-free synchronization, or fitness for a specific regulatory filing. While authenticated access, tenant isolation, and encrypted offline vaults are implemented, no web or local storage environment is completely immune to failure or unauthorized access.",
      "To the maximum extent permitted by applicable law, the Service provider is not liable for indirect, incidental, or consequential damages—including lost revenue, stock shrinkage, tax penalties, or unrecoverable offline entries caused by device loss, browser cache clearing, or unverified entries.",
    ],
  },
  {
    id: "termination",
    title: "12. Operator Identity, Suspension, Governing Law, and Updates",
    paragraphs: [
      `This Service is operated by ${SERVICE_OPERATOR.businessName} (${SERVICE_OPERATOR.address}). Access may be suspended or terminated if a workspace violates these Terms, engages in abusive activity, or fails to maintain a valid subscription. Workspace owners may revoke individual member access at any time.`,
      `These Terms are governed by and construed in accordance with the laws of ${SERVICE_OPERATOR.jurisdiction}, without regard to conflict-of-law principles.`,
      `We may revise this notice as features or legal requirements evolve; the effective date appears at the top of this page. For legal notices, privacy/data requests, billing inquiries, or security reports, contact ${SERVICE_OPERATOR.businessName} at ${SERVICE_OPERATOR.contactEmail} or ${SERVICE_OPERATOR.contactPhone}.`,
    ],
  },
];

export const TermsAndPolicy = memo(function TermsAndPolicy({
  onBack,
  standalone = false,
  companyName = "",
}) {
  const displayCompany =
    typeof companyName === "string" && companyName.trim()
      ? companyName.trim()
      : "Company workspace";

  return (
    <div
      className={
        standalone
          ? "min-h-screen bg-[#F2F4EF] dark:bg-[#0F1B20] p-4 sm:p-8"
          : "space-y-6"
      }
    >
      <div className={standalone ? "max-w-3xl mx-auto" : "max-w-3xl"}>
        <div className="flex items-center gap-3 mb-5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-lg border border-[#DDE3DA] dark:border-[#263A42] bg-white dark:bg-[#18262C] flex items-center justify-center text-[#0B3B45] dark:text-cyan-200 hover:bg-[#F7F9F6] dark:hover:bg-[#1F3138] transition-colors"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="w-10 h-10 rounded-lg bg-[#DCEEE4] dark:bg-[#1C3B3E] flex items-center justify-center shrink-0">
            <FileText size={20} className="text-[#0B3B45] dark:text-cyan-200" />
          </div>
          <div>
            <h1 className="font-display font-extrabold text-2xl text-[#0B3B45] dark:text-white leading-tight">
              Terms of Service &amp; Privacy Policy
            </h1>
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AD]">
              {displayCompany} · Last updated {LAST_UPDATED}
            </p>
          </div>
        </div>

        <nav
          aria-label="Policy sections"
          className="bg-[#F7F9F6] dark:bg-[#142228] p-3.5 rounded-xl border border-[#DDE3DA] dark:border-[#263A42] mb-4"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B68] dark:text-[#9BB0AD] mb-2">
            Contents
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            {policySections.map((section) => (
              <a
                key={section.id}
                href={`#policy-${section.id}`}
                className="text-xs text-[#0B3B45] dark:text-cyan-300 hover:underline"
              >
                {section.title}
              </a>
            ))}
          </div>
        </nav>

        <div className="bg-white dark:bg-[#18262C] p-5 sm:p-7 rounded-2xl border border-[#DDE3DA] dark:border-[#263A42] space-y-6 text-sm leading-relaxed text-[#344542] dark:text-[#D1DDD9]">
          {policySections.map((section) => (
            <section
              key={section.id}
              id={`policy-${section.id}`}
              className="scroll-mt-4 [content-visibility:auto] [contain-intrinsic-size:auto_140px]"
            >
              <h2 className="font-bold text-[#0B3B45] dark:text-cyan-200 text-base mb-2">
                {section.title}
              </h2>
              {section.paragraphs.map((paragraph, idx) => (
                <p key={`${section.id}-${idx}`} className="mb-2 last:mb-0">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
});