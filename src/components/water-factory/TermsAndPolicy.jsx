import React, { memo } from "react";
import { ArrowLeft, FileText } from "lucide-react";

const LAST_UPDATED = "January 2, 2027 (revised)";
const COPYRIGHT_YEAR = "2027";

export const POLICY_VERSION = LAST_UPDATED;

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
      "A workspace is configured for a single product module—such as Water Factory, Electrical Shop, Supermarket, Pharmacy & Dispensary, School Management, or Church Management—and operates with its own independent subscription. Available screens and roles vary by module and may include owners, managers, cashiers, drivers, teachers, students, and other authorized users. Workspace administrators should assign only the access each user needs.",
      "The Service uses authenticated access and server-side authorization controls for cloud operations. The exact controls depend on the deployed module and database configuration. Do not treat client-side screen visibility, cached data, or local labels as a substitute for server-enforced permissions.",
      "Electrical Shop branch features can separate stock, activity, and reports by location and allow authorized owners to record stock transfers between branches. The workspace owner is responsible for confirming the selected location, verifying physical stock movements, and reviewing report inputs and results. A recorded transfer or report does not independently verify physical delivery, inventory counts, or accounting accuracy.",
    ],
  },
  {
    id: "subscriptions",
    title: "4. Subscriptions, Multi-Branch Limits, SMS Credits, and Billing",
    paragraphs: [
      "Each registered organization may register one (1) active sub-branch under its workspace subscription. Every additional active sub-branch requires a separately paid branch add-on that has been applied to the organization, or an Enterprise Institutional agreement. Standard operational capacity limits (such as up to 500 active member records per church branch) continue to apply.",
      "For large schools, multi-branch pharmacy chains, or institutional churches requiring expanded capacity, bulk data migration, or dedicated support, separate written commercial schedules issued by MANASXPLORER will supplement these Terms.",
      "Subscriptions (Monthly, Termly, Yearly, or One-Time) are activated using valid, non-transferable activation tokens redeemed by an authorized workspace owner. One-Time activation tokens grant perpetual access to the licensed module version, subject to fair-use cloud storage limits and any optional annual cloud-hosting or maintenance renewal disclosed at the time of purchase.",
      "Optional usage-based features—including School SMS and WhatsApp credits, mobile data bundles, and third-party payment gateway fees—are billed separately from workspace subscriptions. The platform administrator sets available package prices; the price shown at checkout applies to that purchase. SMS and WhatsApp credits belong to the purchasing workspace, are not cash, and cannot be transferred to another organization. Purchased credits are non-refundable once credited. Credits reserved for a scheduled message are returned to the workspace balance when that schedule is cancelled before delivery. When the Service records a definite provider rejection or failure, the related credits are restored to the extent recorded; an uncertain result may retain credits to avoid duplicate sends.",
      "School data bundles are ordered for the phone number entered by an authorized workspace user and charged to the School Wallet. The service provider and mobile network determine fulfillment and timing. An order may remain pending while status is confirmed; a definite failed order is refunded to the wallet when the provider result is recorded. Wallet balances and transaction statuses are not a guarantee of a successful bank, mobile-money, or telecom transaction until the relevant provider confirms it.",
      "Except where required by applicable law, subscription fees and redeemed activation tokens are non-refundable. When a subscription expires, the workspace enters a limited grace period (up to 7 days) during which cloud write operations may be restricted until renewed. Users remain responsible for exporting needed records before expiration.",
    ],
  },
  {
    id: "school-communications",
    title: "4.1. School Messaging, WhatsApp, and Scheduled Delivery",
    paragraphs: [
      "School owners and managers may use workspace credits to send SMS or WhatsApp messages to selected parent, guardian, or student numbers, and may schedule messages for automatic delivery in the workspace-configured time zone. SMS usage is charged by message segment per recipient; WhatsApp usage is charged per recipient. A message accepted by a provider is not proof that a recipient's device received, displayed, or read it. Telecom filtering, invalid numbers, connectivity, provider outages, account restrictions, and recipient settings can delay or prevent delivery.",
      "The registered organization name is included in the message content as described in the interface; for WhatsApp approved templates, it is supplied as the first template parameter. SMS sender labels and delivery presentation are controlled by the SMS provider and mobile networks and may not identify the organization as a unique sender number. WhatsApp messages are sent through the WhatsApp Business number connected by that organization, subject to Meta's onboarding, verification, messaging-window, approved-template, and business-messaging requirements. The organization must maintain access to its number and account, use templates approved for its intended content, and comply with provider terms.",
      "The organization is responsible for the accuracy and authorization of recipient numbers, message content, timing, and audience selection. Obtain and maintain all permissions or lawful bases required to contact recipients, including parents or guardians where appropriate. Do not use bulk messaging for unlawful, deceptive, harassing, or unsolicited content. SMS and WhatsApp scheduling is not an emergency-alert guarantee and must not be the sole channel for urgent, safety-critical, or time-sensitive notices.",
      "Scheduled delivery depends on the Service, provider credentials, and third-party provider availability. Credits are reserved when a message is scheduled. Cancelling a scheduled message before it is sent returns those reserved credits to the workspace balance. A provider timeout or uncertain status may mean a message was accepted even when the Service cannot confirm the result; check activity and provider status before retrying, as retries can create duplicate messages.",
    ],
  },
  {
    id: "information",
    title: "5. Privacy Notice: Information Collected and How It Is Used",
    paragraphs: [
      "Depending on the workspace and features used, the Service may process account identifiers (such as email, user ID, and display name); organization profile, branch, invitation, and role data; operational records; and technical request, authentication, and error logs used to operate and secure the Service. Operational records may include production, inventory, sales, customer or patient details, credits, payments, expenses, deposits, deliveries, SMS logs, and security or audit records.",
      "School workspaces may contain student and guardian names, contact details, dates of birth, class and admission details, attendance, grades, report-card information, fee records, student portal usernames or access codes, lifecycle outcomes such as promotion, successful completion, withdrawal or external transfer-out, and staff or payroll information. When messaging is used, the Service may also store message content or template details, recipient phone-number snapshots, sender information, schedule and delivery status, and credit usage in message history. Church workspaces may contain member and household details, branch and ministry membership, attendance, transfers, activities, testimonies or follow-up notes, and financial records. Pharmacy workspaces may contain patient or customer identifiers, prescription and prescriber details, medicine and dispensing records, and related sales information. Some of these records may be sensitive, including information about children, health or prescriptions, and religious affiliation.",
      "The Service uses this information to authenticate users, provide workspace functions, display reports, support authorized operations, maintain local working copies, secure the Service, and synchronize changes with configured cloud services. The customer organization must decide what information is necessary, establish an appropriate lawful basis, provide privacy notices, and obtain any consent or other authorization required by applicable law, including requirements that apply to children’s or other sensitive personal data. Do not enter sensitive information that is not needed for the workspace’s legitimate purpose.",
      "The Pharmacy & Dispensary module is an operational inventory, sales, and prescription-recording tool. It is not an emergency service, a diagnostic or treatment system, or a substitute for professional clinical judgment, licensed pharmacist oversight, or any statutory registers required by the Pharmacy Council or Food and Drugs Authority (FDA) of Ghana.",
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
      "A “Synced” indicator confirms that the submitted change was accepted by the cloud service; it does not audit accounting accuracy, stock counts, Ghana Revenue Authority (GRA) tax compliance, or legal completeness. Review important records and reports, and keep independent backups where required.",
    ],
  },
  {
    id: "ip",
    title: "8. Copyright, Trade Secrets, and Data Ownership",
    paragraphs: [
      "The customer organization retains all ownership rights to information and records it or its authorized users enter into its workspace.",
      `© ${COPYRIGHT_YEAR} ${SERVICE_OPERATOR.businessName}. All rights reserved. All software source code, offline-sync engines, database schemas, user interface designs, branding, trademarks, workflows, pricing structures, and documentation constitute proprietary trade secrets and intellectual property protected by copyright and intellectual property laws of the ${SERVICE_OPERATOR.jurisdiction} and international treaties, and remain the exclusive property of ${SERVICE_OPERATOR.businessName}.`,
      "Subject to an active subscription and compliance with these Terms, the customer organization is granted a limited, revocable, non-exclusive, non-transferable license to use the Service strictly for its internal operations. You must not copy, modify, reverse-engineer, decompile, resell, sublicense, share non-public system screens with third-party developers, or build a competing product using any part of the Service.",
    ],
  },
  {
    id: "acceptable-use",
    title: "9. Acceptable Use and Anti-Abuse Rules",
    paragraphs: [
      "You may use the Service only for lawful, authorized business purposes. You must not attempt to access another organization’s tenant data, probe or bypass security policies, upload malicious payloads, impersonate another user, scrape data automatically, create multiple workspaces to circumvent the one-free-sub-branch or branch-capacity limits, or disrupt platform availability.",
      "If you use SMS or WhatsApp features, you must comply with applicable privacy, consumer, telecom, anti-spam, and provider rules, including National Communications Authority (NCA) requirements and Meta's WhatsApp Business policies. You are responsible for recipient consent or another valid legal basis, honoring opt-outs, limiting messages to appropriate recipients, and the accuracy of the content. Obtain prior written consent before sending direct marketing where applicable law requires it. We may restrict messaging or suspend workspace access in response to suspected spam, fraud, unlawful messaging, or provider requirements.",
    ],
  },
  {
    id: "data-roles-compliance",
    title: "10. Customer and Service Provider Data Responsibilities",
    paragraphs: [
      "The customer organization generally determines why and how workspace records are used and is responsible for its data-protection obligations, including deciding what information to collect, establishing an appropriate lawful basis, providing required notices, and handling requests from individuals. Depending on the actual relationship and applicable law, the organization acts as a data controller and the Service provider acts as a data processor when handling workspace records on its instructions.",
      `${SERVICE_OPERATOR.businessName} may also handle account, subscription, billing, support, and security information for its own service-administration purposes. The parties’ legal roles depend on the facts and applicable law; this notice is not a substitute for a formal data-processing agreement or legal advice.`,
      "For School student records, the organization is responsible for keeping lifecycle statuses accurate and verifying information supplied for newly admitted or transferring-in students; the Service does not automatically obtain records from a prior school. Promotion to another class is distinct from successfully completing the final level of a school category. Recording completion, withdrawal, or external transfer-out disables the student's portal access in the Service and retains the student's academic and fee history in the workspace; it does not automatically send records to a receiving school or determine how long the organization must retain them. The organization must handle any lawful record export, disclosure, correction, retention, or deletion request.",
      "We do not sell, rent, or monetize workspace operational records or personal data, or use those records for third-party advertising or AI model training.",
    ],
  },
  {
    id: "infrastructure-transfers-security",
    title: "11. Third-Party Service Providers, Hosting, and Security Incidents",
    paragraphs: [
      "The Service relies on third-party providers for cloud authentication, database, hosting, SMS delivery, and related infrastructure. Data is encrypted in transit (TLS/HTTPS) and protected by tenant-level access controls. Providers, subprocessors, and processing locations can vary by deployment and may be outside the Republic of Ghana. By using the Service, the customer organization acknowledges and authorizes cross-border cloud processing subject to appropriate technical and organizational safeguards.",
      "Depending on the feature, external providers may include SMS gateways and mobile networks, Meta and WhatsApp Business services, mobile-data bundle providers, and payment processors. These providers may receive the information needed to fulfill a message, bundle, payment, or withdrawal and may process it under their own terms and privacy notices. The Service cannot control their independent systems, delivery decisions, or retention.",
      "We use security measures intended to protect information, but no online service, device, or storage system can be guaranteed completely secure. If we become aware of unauthorized access to or acquisition of workspace personal data, we will notify the affected customer organization as soon as reasonably practicable with information then available so it can assess and meet its notification and response duties under applicable law.",
    ],
  },
  {
    id: "retention-rights",
    title: "12. Data Retention, Workspace Offboarding, and Individual Rights",
    paragraphs: [
      "Workspace records are retained while the workspace is active. Following subscription expiration or workspace closure, cloud records may be retained for up to ninety (90) days to allow renewal or data export, after which they may be permanently deleted from active systems, subject to backup rotation cycles, dispute handling, and legal obligations. Removing a user’s access does not itself delete workspace records. Local browser caches and offline copies also remain on devices until removed there.",
      "Message-history records for completed SMS and WhatsApp jobs are automatically deleted after ninety (90) days unless an authorized owner or manager selected the keep-longer option for that message. Owners and managers may manually delete completed message history earlier. A scheduled message may be cancelled and deleted before delivery; a message that is currently being sent cannot be deleted until its provider result is recorded. Deleting Service history does not recall a delivered message or remove copies already held by recipients, telecom or messaging providers, or device caches.",
      "Workspace owners should export or otherwise preserve records they need (such as CSV/PDF reports) before closing a workspace or letting a subscription lapse, and contact the Service provider for available offboarding steps. Deletion may be limited by legal obligations, security logs, or encrypted backup retention.",
      "Individuals may have rights under the Data Protection Act, 2012 (Act 843) to request access to, correction of, or deletion of their personal data, or to object to certain processing. The availability and scope of these rights depend on the circumstances and applicable law.",
      `Because the customer organization manages its workspace records, individuals should direct requests about those records to the relevant organization first. ${SERVICE_OPERATOR.businessName} will provide reasonable assistance with verified requests where required and appropriate. For platform-account or privacy inquiries, contact ${SERVICE_OPERATOR.businessName} at ${SERVICE_OPERATOR.contactEmail}; individuals may also contact the Data Protection Commission (DPC) of Ghana.`,
    ],
  },
  {
    id: "liability",
    title: "13. Disclaimers and Limitation of Liability",
    paragraphs: [
      "The Service is provided on an “AS IS” and “AS AVAILABLE” basis without warranties of uninterrupted availability, error-free synchronization, or fitness for a specific regulatory filing. Optional encrypted Offline Access does not mean that ordinary browser caches are encrypted, and no web or local storage environment is completely immune to failure or unauthorized access.",
      `To the maximum extent permitted by applicable law, ${SERVICE_OPERATOR.businessName} is not liable for indirect, incidental, or consequential damages—including lost revenue, stock shrinkage, SMS or WhatsApp provider delays or non-delivery, missed or duplicate scheduled messages, failed data-bundle fulfillment, tax penalties, or unrecoverable offline entries caused by device loss, browser cache clearing, or unverified entries. Our total aggregate liability for any claim arising out of or relating to the Service shall not exceed the total subscription fees paid by the customer organization for the affected workspace during the twelve (12) months immediately preceding the event giving rise to the claim.`,
    ],
  },
  {
    id: "termination",
    title: "14. Operator Identity, Suspension, Governing Law, and Updates",
    paragraphs: [
      `This Service is operated by ${SERVICE_OPERATOR.businessName} (${SERVICE_OPERATOR.address}). Access may be suspended or terminated if a workspace violates these Terms, engages in abusive activity, or fails to maintain a required subscription. Workspace owners may revoke individual member access at any time.`,
      "Neither party is liable for delays or interruptions caused by events beyond its reasonable control, including power or internet outages, third-party cloud or telecom disruptions, natural disasters, or governmental actions.",
      `These Terms are governed by and construed in accordance with the laws of ${SERVICE_OPERATOR.jurisdiction}, including the Data Protection Act, 2012 (Act 843), without regard to conflict-of-law principles. Before initiating formal legal proceedings, the parties agree to make good-faith efforts to resolve any dispute amicably within 30 days of written notice.`,
      `We may revise this notice as features or legal requirements evolve; the effective date appears at the top of this page. For legal notices, privacy/data requests, billing inquiries, or security reports, contact ${SERVICE_OPERATOR.businessName} at ${SERVICE_OPERATOR.contactEmail} or ${SERVICE_OPERATOR.contactPhone}.`,
    ],
  },
];

function renderParagraphWithLinks(text) {
  const emailRegex = new RegExp(`(${SERVICE_OPERATOR.contactEmail.replace(".", "\\.")})`, "g");
  const phoneRegex = new RegExp(`(${SERVICE_OPERATOR.contactPhone.replace("+", "\\+")})`, "g");

  return text.split(emailRegex).map((part, i) => {
    if (part === SERVICE_OPERATOR.contactEmail) {
      return (
        <a
          key={`email-${i}`}
          href={`mailto:${SERVICE_OPERATOR.contactEmail}`}
          className="font-semibold text-[#0B3B45] dark:text-cyan-300 underline hover:opacity-80"
        >
          {part}
        </a>
      );
    }
    return part.split(phoneRegex).map((subPart, j) => {
      if (subPart === SERVICE_OPERATOR.contactPhone) {
        return (
          <a
            key={`phone-${i}-${j}`}
            href={`tel:${SERVICE_OPERATOR.contactPhone.replace(/\s+/g, "")}`}
            className="font-semibold text-[#0B3B45] dark:text-cyan-300 underline hover:opacity-80"
          >
            {subPart}
          </a>
        );
      }
      return subPart;
    });
  });
}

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
      <div className="w-full max-w-none">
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
                  {renderParagraphWithLinks(paragraph)}
                </p>
              ))}
            </section>
          ))}

          <footer className="pt-4 border-t border-[#DDE3DA] dark:border-[#263A42] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#5B6B68] dark:text-[#9BB0AD]">
            <span>
              © {COPYRIGHT_YEAR} {SERVICE_OPERATOR.businessName}. All rights reserved.
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <a
                href={`mailto:${SERVICE_OPERATOR.contactEmail}`}
                className="text-[#0B3B45] dark:text-cyan-300 hover:underline"
              >
                {SERVICE_OPERATOR.contactEmail}
              </a>
              <span>·</span>
              <span>{SERVICE_OPERATOR.address}</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
});
