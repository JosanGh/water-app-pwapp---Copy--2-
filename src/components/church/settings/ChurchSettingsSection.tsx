
import { useState } from "react";
import ChurchProfileSection from "./ChurchProfileSection";
import type { ChurchProfile } from "../services/churchSettings";
import ChurchGeneralPreferencesSection from "./ChurchGeneralPreferencesSection";
import ChurchMembershipSettingsSection from "./ChurchMembershipSettingsSection";
import ChurchStructureSettingsSection from "./ChurchStructureSettingsSection";
import ChurchAttendanceSettingsSection from "./ChurchAttendanceSettingsSection";
import ChurchEvangelismSettingsSection from "./ChurchEvangelismSettingsSection";
import ChurchActivitySettingsSection from "./ChurchActivitySettingsSection";
import ChurchReportingSettingsSection from "./ChurchReportingSettingsSection";
import ChurchRolesSettingsSection from "./ChurchRolesSettingsSection";
import ChurchInvitationsSettingsSection from "./ChurchInvitationsSettingsSection";
import ChurchSecuritySettingsSection from "./ChurchSecuritySettingsSection";
import { canAccessChurchGlobalSettings } from "../../../config/roles";

type Props = {
  organizationId?: string;
  organizationName?: string;
  onProfileUpdated?: (profile: ChurchProfile) => void;
  churchRoleContext?: {
    globalRole?: string;
    churchRoles?: Array<
      | string
      | {
          role?: string;
          scope_type?: string;
          scope_id?: string | null;
        }
    >;
  };
  showToast?: (message: string, type?: string) => void;
};

const SETTINGS_SECTIONS = [
  {
    id: "profile",
    title: "Church Profile",
    description: "Church name, logo, address, contact details and website.",
    icon: "🏛️",
  },
  {
    id: "general",
    title: "General Preferences",
    description: "Timezone, date format, regional and default preferences.",
    icon: "⚙️",
  },
  {
    id: "membership",
    title: "Membership Settings",
    description: "Member numbering, registration defaults and membership statuses.",
    icon: "👥",
  },
  {
    id: "structure",
    title: "Branch & Ministry Settings",
    description: "Configure church structure and organizational defaults.",
    icon: "🏢",
  },
  {
    id: "attendance",
    title: "Attendance & Services",
    description: "Service types, schedules, attendance rules and reporting.",
    icon: "📅",
  },
  {
    id: "evangelism",
    title: "Evangelism & Follow-up",
    description: "Souls Won statuses, follow-up defaults and assignments.",
    icon: "🤝",
  },
  {
    id: "activities",
    title: "Activities & Events",
    description: "Event categories, testimonies and documentation preferences.",
    icon: "🎉",
  },
  {
    id: "reports",
    title: "Reporting & Printing",
    description: "Report defaults, financial year and printing preferences.",
    icon: "📊",
  },
  {
    id: "roles",
    title: "Roles & Permissions",
    description: "Church roles, scoped permissions and access management.",
    icon: "🔐",
  },
  {
    id: "invitations",
    title: "Invitations & Member Access",
    description:
      "Invite Church administrators, review role requests and track invitation history.",
    icon: "✉️",
  },
  {
    id: "security",
    title: "Security & Administration",
    description: "Administrative controls and configuration history.",
    icon: "🛡️",
  },
] as const;

export default function ChurchSettingsSection({
  organizationId,
  organizationName,
  onProfileUpdated,
  churchRoleContext,
  showToast,
}: Props) {
  const [activeSection, setActiveSection] = useState("profile");

  const canManageSettings = canAccessChurchGlobalSettings(churchRoleContext);

  if (!canManageSettings) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
        You do not have permission to access Church Settings.
      </div>
    );
  }

  const selectedSection = SETTINGS_SECTIONS.find(
    (section) => section.id === activeSection,
  );

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
        No Church organization is selected.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Church Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your church information, operations, access and administration.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Settings Categories
          </h2>

          <nav className="space-y-1">
            {SETTINGS_SECTIONS.map((section) => {
              const selected = activeSection === section.id;

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className={`flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition ${
                    selected
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                      : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="text-lg" aria-hidden="true">
                    {section.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {section.title}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      {section.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex items-start gap-3 border-b border-slate-200 pb-5 dark:border-slate-800">
            <span className="text-2xl" aria-hidden="true">
              {selectedSection?.icon}
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {selectedSection?.title}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {selectedSection?.description}
              </p>
            </div>
          </div>

          <div className="py-8">
          {activeSection === "profile" ? (
            <ChurchProfileSection
              organizationId={organizationId}
              organizationName={organizationName}
              onProfileUpdated={onProfileUpdated}
              showToast={showToast}
            />
          ) : activeSection === "general" ? (
            <ChurchGeneralPreferencesSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "membership" ? (
            <ChurchMembershipSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "structure" ? (
            <ChurchStructureSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "attendance" ? (
            <ChurchAttendanceSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "evangelism" ? (
            <ChurchEvangelismSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "activities" ? (
            <ChurchActivitySettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "reports" ? (
            <ChurchReportingSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "roles" ? (
            <ChurchRolesSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "invitations" ? (
            <ChurchInvitationsSettingsSection
              organizationId={organizationId}
              showToast={showToast}
            />
          ) : activeSection === "security" ? (
            <ChurchSecuritySettingsSection
              organizationName={organizationName}
              onNavigate={(section) => setActiveSection(section)}
            />
          ) : null}
        </div>
        </section>
      </div>
    </div>
  );
}
