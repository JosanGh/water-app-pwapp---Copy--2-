import React, { memo } from "react";
import { ArrowLeft, FileText } from "lucide-react";

const LAST_UPDATED = "December 20, 2026";

const SERVICE_OPERATOR = {
  businessName: "MANASXPLORER",
  contactEmail: "manasexplor@gmail.com",
  contactPhone: "+233 542 804 240",
  address: "Cape Coast, Ghana",
  jurisdiction: "Republic of Ghana",
};

const policySections = [
  {
    id: "scope",
    title: "1. Scope and Who This Policy Applies To",
    paragraphs: [
      "These Terms of Service and Privacy Notice govern use of this operations platform (the “Service”) by a customer organization—including a company, school, church, pharmacy, or other institution—and its authorized users. The workspace name shown above identifies the active organization. Your employer or the organization that invited you may also enforce workplace policies.",
      "The organization that creates a workspace is responsible for its profile, staff invitations, assigned roles, and records entered into the workspace. If you access the Service as an employee, teacher, student, church member, cashier, manager, or contractor, you may do so only within the authority granted by that organization.",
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
      "A workspace is configured for a product module, which may include Water Factory, Electrical Shop, Supermarket, Pharmacy & Dispensary, School Management, or Church Management. Available screens and roles vary by module and may include owners, managers, cashiers, drivers, teachers, students, and other authorized users. Workspace administrators should assign only the access each user needs.",
      "The Service uses authenticated access and server-side authorization controls for cloud operations. The exact controls depend on the deployed module and database configuration. Do not treat client-side screen visibility, cached data, or local labels as a substitute for server-enforced permissions.",
    ],
  },
  {
    id: "subscriptions",
    title: "4. Subscriptions, Activation Tokens, and Billing",
    paragraphs: [
      "Each workspace may require its own active subscription or grace-period authorization to access live operations. Subscriptions may be activated using valid, non-transferable activation tokens redeemed by an authorized workspace owner.",
      "When a subscription expires or a grace period ends, workspace access may be restricted until renewed. Pricing, renewal cycles, and refund eligibility follow the commercial agreement made with your service provider at the time of token purchase.",
    ],
  },
  {
    id: "information",
    title: "5. Information Collected and How It Is Used",
    paragraphs: [
      "Depending on the workspace and features used, the Service may process account identifiers (such as email, user ID, and display name); organization profile, invitation, and role data; operational records; and technical request, authentication, and error logs used to operate and secure the Service. Operational records may include production, inventory, sales, customer or patient details, credits, payments, expenses, deposits, deliveries, and security or audit records.",
      "School workspaces may contain student and guardian names, contact details, dates of birth, class and admission details, attendance, grades, report-card information, fee records, student portal usernames or access codes, and staff or payroll information. Church workspaces may contain member and household details, branch and ministry membership, attendance, transfers, activities, testimonies or follow-up notes, and financial records. Pharmacy workspaces may contain patient or customer identifiers, prescription and prescriber details, medicine and dispensing records, and related sales information. Some of these records may be sensitive, including information about children, health or prescriptions, and religious affiliation.",
      "The Service uses this information to authenticate users, provide workspace functions, display reports, support authorized operations, maintain local working copies, secure the Service, and synchronize changes with configured cloud services. The customer organization must decide what information is necessary, establish an appropriate lawful basis, provide notices, and obtain any permissions or parent/guardian notices required by applicable law. Do not enter sensitive information that is not needed for the workspace’s legitimate purpose.",
      "The Pharmacy & Dispensary module is an operational inventory, sales, and prescription-recording tool. It is not an emergency service, a diagnostic or treatment system, or a substitute for professional clinical judgment or any legally required health record system.",
    ],
  },
  {
    id: "offline",
    title: "6. Local Storage, Browser Cache, and Offline Access",
    paragraphs: [
      "For continuity and performance, the Service may keep working copies and pending changes in local browser storage. This ordinary browser cache is not the same as the optional encrypted Offline Access vault and may not be encrypted. Anyone with access to the unlocked browser profile or device may be able to access locally available information. Use a device screen lock, a private browser profile, and avoid public or shared devices.",
      "When enabled by a signed-in user, Offline Access stores an encrypted local snapshot using AES-GCM and a key derived with PBKDF2 from a device PIN. The PIN must meet the requirements shown in the Service. Your cloud password is not used as the offline PIN, and biometrics or passkeys are not used for offline unlock.",
      "Offline unlock provides local access only; it is not a cloud sign-in and does not refresh cloud permissions. Some screens or records may not be available offline unless previously cached. Authorized offline edits may be queued on the device and are sent when connectivity and an authenticated session are available. A queued change can still be rejected because of validation, permissions, server rules, or conflicts; check the sync status and resolve any reported issue.",
      "Pending changes and cached records may remain on the device until synchronization succeeds or local data is removed. Clearing browser site data, resetting or losing the device, removing the offline vault, or forgetting its PIN may make local information or unsynchronized changes unrecoverable. Sign in with the same account to resume cloud synchronization, and keep independent backups of critical records.",
    ],
  },
  {
    id: "sync",
    title: "7. Cloud Synchronization, Revisions, and Accuracy",
    paragraphs: [
      "Synchronization behavior depends on the workspace module and operation. The Service may queue changes while offline and retry them after reconnection; server validation, access changes, record conflicts, or network interruptions can delay or prevent a change from being accepted. Review pending, blocked, and conflict notices and resolve them before relying on cloud data. A local change is not a cloud backup until the Service confirms it has been accepted.",
      "A “Synced” indicator confirms that the submitted change was accepted by the cloud service; it does not audit accounting accuracy, stock counts, tax compliance, or legal completeness. Review important records and reports, and keep independent backups where required.",
    ],
  },
  {
    id: "ip",
    title: "8. Intellectual Property and Data Ownership",
    paragraphs: [
      "The customer organization retains its rights to information and records it or its authorized users enter into its workspace.",
      "All software source code, user interface designs, branding, workflows, and documentation remain the intellectual property of the Service provider. Subject to any applicable subscription and compliance with these Terms, the customer organization is granted a limited, non-exclusive, non-transferable license to use the Service for its internal operations.",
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
    id: "data-roles-compliance",
    title: "10. Customer and Service Provider Data Responsibilities",
    paragraphs: [
      "The customer organization generally determines why and how workspace records are used and is responsible for its data-protection obligations, including deciding what information to collect, establishing an appropriate lawful basis, providing required notices, and handling requests from individuals. Depending on the actual relationship and applicable law, the organization may act as a data controller and the Service provider may act as a processor when handling workspace records on its instructions.",
      `${SERVICE_OPERATOR.businessName} may also handle account, subscription, support, and security information for its own service-administration purposes. The parties’ legal roles depend on the facts and applicable law; this notice is not a substitute for a data-processing agreement or legal advice.`,
      "We do not sell or rent workspace operational records or personal data, or use those records for third-party advertising.",
    ],
  },
  {
    id: "infrastructure-transfers-security",
    title: "11. Third-Party Service Providers, Hosting, and Security Incidents",
    paragraphs: [
      "The Service relies on third-party providers for cloud authentication, database, hosting, and related infrastructure. Providers, subprocessors, and processing locations can vary by deployment and may be outside the Republic of Ghana. Workspace owners should review the applicable provider terms and confirm the active deployment and data-region settings.",
      "We use security measures intended to protect information, but no online service, device, or storage system can be guaranteed completely secure. If the Service provider becomes aware of a confirmed personal data breach affecting workspace records, it will notify the affected customer organization as soon as reasonably practicable with information then available to support the organization’s response and any applicable reporting duties.",
    ],
  },
  {
    id: "retention-rights",
    title: "12. Data Retention, Workspace Offboarding, and Individual Rights",
    paragraphs: [
      "Workspace records may be retained while the workspace is active and as needed for service operation, security, backup and recovery, dispute handling, and legal obligations. Retention periods depend on the applicable agreement, deployment, provider backup cycles, and law; this notice does not promise a single deletion deadline. Removing a user’s access does not itself delete workspace records. Local browser caches and offline copies may also remain on devices until removed there.",
      "Workspace owners should export or otherwise preserve records they need before closing a workspace and contact the Service provider to request information about available deletion or offboarding steps. Deletion may be limited by legal obligations, security records, or backup retention, and may not immediately remove every copy.",
      "Individuals may have rights under applicable data-protection law to request access to, correction of, or deletion of their personal data, or to object to certain processing. The availability and scope of these rights depend on the circumstances and applicable law.",
      `Because the customer organization manages its workspace records, individuals should direct requests about those records to the relevant organization first. ${SERVICE_OPERATOR.businessName} will provide reasonable assistance with verified requests where required and appropriate. For platform-account or privacy inquiries, contact ${SERVICE_OPERATOR.businessName} at ${SERVICE_OPERATOR.contactEmail}; individuals may also contact the Data Protection Commission (DPC) of Ghana.`,
    ],
  },
  {
    id: "liability",
    title: "13. Disclaimers and Limitation of Liability",
    paragraphs: [
      "The Service is provided on an “AS IS” and “AS AVAILABLE” basis without warranties of uninterrupted availability, error-free synchronization, or fitness for a specific regulatory filing. Optional encrypted Offline Access does not mean that ordinary browser caches are encrypted, and no web or local storage environment is completely immune to failure or unauthorized access.",
      "To the maximum extent permitted by applicable law, the Service provider is not liable for indirect, incidental, or consequential damages—including lost revenue, stock shrinkage, tax penalties, or unrecoverable offline entries caused by device loss, browser cache clearing, or unverified entries.",
    ],
  },
  {
    id: "termination",
    title: "14. Operator Identity, Suspension, Governing Law, and Updates",
    paragraphs: [
      `This Service is operated by ${SERVICE_OPERATOR.businessName} (${SERVICE_OPERATOR.address}). Access may be suspended or terminated if a workspace violates these Terms, engages in abusive activity, or fails to maintain a required subscription. Workspace owners may revoke individual member access at any time.`,
      "Neither party is liable for delays or interruptions caused by events beyond its reasonable control, including power or internet outages, third-party cloud disruptions, natural disasters, or governmental actions.",
      `These Terms are governed by and construed in accordance with the laws of ${SERVICE_OPERATOR.jurisdiction}, including the Data Protection Act, 2012 (Act 843), without regard to conflict-of-law principles. Before initiating formal legal proceedings, the parties agree to make good-faith efforts to resolve any dispute amicably within 30 days of written notice.`,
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
              Terms of Service & Privacy Notice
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