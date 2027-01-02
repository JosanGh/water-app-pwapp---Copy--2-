
import { useEffect, useMemo, useState } from "react";
import { Church } from "lucide-react";

import ChurchOverview from "./overview/ChurchOverview";
import ChurchMembers from "./ChurchMembers";
import TransferSection from "./members/TransfersSection";
import ChurchMemberPortal from "./members/ChurchMemberPortal";
import LeadersSection from "./structure/LeadersSection";
import SoulsWonSection from "./evangelism/SoulsWonSection";
import FollowUpsSection from "./evangelism/FollowUpsSection";
import BranchesSection from "./structure/BranchesSection";
import MinistriesSection from "./structure/MinistriesSection";
import BackslidersSection from "./evangelism/BackslidersSection";
import WonBackSection from "./evangelism/WonBackSection";
import ActivitiesSection from "./activities/ActivitiesSection";
import SpecialEventsSection from "./activities/SpecialEventsSection";
import TestimoniesSection from "./activities/TestimoniesSection";
import AttendanceEntrySection from "./attendance/AttendanceEntrySection";
import AttendanceReportsSection from "./attendance/AttendanceReportsSection";
import StatisticalReportsSection from "./reports/StatisticalReportsSection";
import ComprehensiveReportsSection from "./reports/ComprehensiveReportsSection";
import CustomReportsSection from "./reports/CustomReportsSection";
import ReportArchivesSection from "./reports/ReportArchivesSection";
import FinanceDashboard from "./finance/FinanceDashboard";
import FinanceSettingsSection from "./finance/FinanceSettingsSection";
import FinanceAccountsSection from "./finance/FinanceAccountsSection";
import FinanceTransactionsSection from "./finance/FinanceTransactionsSection";
import FinanceCategoriesFundsSection from "./finance/FinanceCategoriesFundsSection";
import FinanceTransfersSection from "./finance/FinanceTransfersSection";
import FinancialReportsSection from "./finance/FinancialReportsSection";
import ChurchSettingsSection from "./settings/ChurchSettingsSection";

import {
  getChurchBranches,
  type ChurchBranch,
} from "./services/churchMembers";

import {
  getChurchDashboardCounts,
  type ChurchDashboardCounts,
} from "./services/churchDashboard";
import { loadChurchProfile, type ChurchProfile } from "./services/churchSettings";

import { createDefaultChurchState } from "./engine";
import type { ChurchState } from "./types";
import {
  getUpcomingChurchActivities,
  type UpcomingChurchActivity,
} from "./services/churchActivities";

interface Props {
  activePage: string;
  session?: {
    role?: string;
    [key: string]: unknown;
  };
  organization?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  };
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
  onNavigate: (page: string) => void;
  showToast?: (message: string, type?: string) => void;
}

export default function ChurchDashboard({
  activePage,
  session,
  organization,
  churchRoleContext,
  onNavigate,
  showToast,
}: Props) {
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchesError, setBranchesError] = useState("");

  const [dashboardCounts, setDashboardCounts] =
    useState<ChurchDashboardCounts | null>(null);

  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [upcomingActivities, setUpcomingActivities] = useState<UpcomingChurchActivity[]>([]);
  const [upcomingActivityCount, setUpcomingActivityCount] = useState(0);
  const [activitiesLoading, setActivitiesLoading] = useState(true);
  const [activitiesError, setActivitiesError] = useState("");
  const [churchProfile, setChurchProfile] = useState<ChurchProfile | null>(null);
  const churchLogoUrl = churchProfile?.logo_url || null;

  const churchState: ChurchState = useMemo(
    () => createDefaultChurchState(),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setChurchProfile(null);

    if (!organization?.id) return () => { cancelled = true; };

    void loadChurchProfile(organization.id)
      .then((profile) => {
        if (!cancelled) setChurchProfile(profile);
      })
      .catch((error: unknown) => {
        console.error("Unable to load the Church logo:", error);
      });

    return () => { cancelled = true; };
  }, [organization?.id]);

  // Load accessible Church branches.
  useEffect(() => {
    let cancelled = false;

    const loadBranches = async () => {
      if (!organization?.id) {
        setBranches([]);
        setBranchesError("No Church organization is selected.");
        setBranchesLoading(false);
        return;
      }

      setBranchesLoading(true);
      setBranchesError("");

      try {
        const data = await getChurchBranches(organization.id);

        if (!cancelled) {
          setBranches(data);
        }
      } catch (error) {
        console.error(
          "Unable to load Church Overview branches:",
          error,
        );

        if (!cancelled) {
          setBranches([]);
          setBranchesError(
            error instanceof Error
              ? error.message
              : "Unable to load Church branches.",
          );
        }
      } finally {
        if (!cancelled) {
          setBranchesLoading(false);
        }
      }
    };

    void loadBranches();

    return () => {
      cancelled = true;
    };
  }, [organization?.id]);

  useEffect(() => {
    let cancelled = false;
    const loadUpcomingActivities = async () => {
      if (!organization?.id) {
        setUpcomingActivities([]);
        setUpcomingActivityCount(0);
        setActivitiesError("No Church organization is selected.");
        setActivitiesLoading(false);
        return;
      }
      setActivitiesLoading(true);
      setActivitiesError("");
      try {
        const result = await getUpcomingChurchActivities(organization.id, 5);
        if (cancelled) return;
        setUpcomingActivities(result.activities);
        setUpcomingActivityCount(result.totalCount);
      } catch (error) {
        if (cancelled) return;
        setUpcomingActivities([]);
        setUpcomingActivityCount(0);
        setActivitiesError(error instanceof Error ? error.message : "Unable to load planned Church activities.");
      } finally {
        if (!cancelled) setActivitiesLoading(false);
      }
    };
    void loadUpcomingActivities();
    return () => { cancelled = true; };
  }, [organization?.id]);

  // Load actual dashboard statistics.
  useEffect(() => {
    let cancelled = false;

    const loadDashboardCounts = async () => {
      if (!organization?.id) {
        setDashboardCounts(null);
        setSummaryError("No Church organization is selected.");
        setSummaryLoading(false);
        return;
      }

      setDashboardCounts(null);
      setSummaryLoading(true);
      setSummaryError("");

      try {
        const counts = await getChurchDashboardCounts(
          organization.id,
        );

        if (!cancelled) {
          setDashboardCounts(counts);
        }
      } catch (error) {
        console.error(
          "Unable to load Church dashboard statistics:",
          error,
        );

        if (!cancelled) {
          setDashboardCounts(null);
          setSummaryError(
            error instanceof Error
              ? error.message
              : "Unable to load Church dashboard statistics.",
          );
        }
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    };

    void loadDashboardCounts();

    return () => {
      cancelled = true;
    };
  }, [organization?.id]);

  const overviewSummary = useMemo(
    () => ({
      ...churchState.summary,
      ...(dashboardCounts ?? {}),
      totalBranches: branches.length,
    }),
    [churchState.summary, dashboardCounts, branches.length],
  );

  const page = activePage;
  const sectionName = page
    .replace("church:", "")
    .replaceAll("-", " ");

  const renderPage = () => {
    switch (page) {
      case "church:overview":
        return (
          <ChurchOverview
            summary={overviewSummary}
            branches={branches}
            branchesLoading={branchesLoading}
            branchesError={branchesError}
            summaryLoading={summaryLoading}
            summaryError={summaryError}
            upcomingActivities={upcomingActivities}
            upcomingActivityCount={upcomingActivityCount}
            activitiesLoading={activitiesLoading}
            activitiesError={activitiesError}
            onNavigate={onNavigate}
          />
        );

      case "church:members":
      case "church:registrations":
        return (
          <ChurchMembers
            key={page}
            organizationId={organization?.id}
            showToast={showToast}
            initialCreate={page === "church:registrations"}
          />
        );
      case "church:member-portal":
        return (
          <ChurchMemberPortal
            organizationId={organization?.id}
            isOrganizationOwner={session?.role === "owner"}
            showToast={showToast}
          />
        );
      case "church:transfers":
        return (
          <TransferSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:branches":
        return (
          <BranchesSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:ministries":
        return (
          <MinistriesSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:leaders":
        return (
          <LeadersSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:souls-won":
        return (
          <SoulsWonSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:follow-ups":
        return (
          <FollowUpsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:backsliders":
        return (
          <BackslidersSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:won-back":
        return (
          <WonBackSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:activities":
        return (
          <ActivitiesSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:special-events":
        return (
          <SpecialEventsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:testimonies":
        return (
          <TestimoniesSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:attendance-entry":
        return (
          <AttendanceEntrySection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:attendance-reports":
        return (
          <AttendanceReportsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:statistical-reports":
        return (
          <StatisticalReportsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:comprehensive-reports":
        return (
          <ComprehensiveReportsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:custom-reports":
        return (
          <CustomReportsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
      case "church:report-archives":
        return (
          <ReportArchivesSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );
            case "church:finance-dashboard":
        return (
          <FinanceDashboard
            organizationId={organization?.id}
            onNavigate={onNavigate}
            showToast={showToast}
          />
        );

      case "church:finance-settings":
        return (
          <FinanceSettingsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:finance-accounts":
        return (
          <FinanceAccountsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:income":
        return (
          <FinanceTransactionsSection
            organizationId={organization?.id}
            transactionType="income"
            showToast={showToast}
          />
        );

      case "church:expenses":
        return (
          <FinanceTransactionsSection
            organizationId={organization?.id}
            transactionType="expense"
            showToast={showToast}
          />
        );

      case "church:finance-categories":
        return (
          <FinanceCategoriesFundsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:finance-transfers":
        return (
          <FinanceTransfersSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:financial-reports":
        return (
          <FinancialReportsSection
            organizationId={organization?.id}
            showToast={showToast}
          />
        );

      case "church:settings":
        return (
          <ChurchSettingsSection
            organizationId={organization?.id}
            organizationName={organization?.name}
            onProfileUpdated={setChurchProfile}
            churchRoleContext={churchRoleContext}
            showToast={showToast}
          />
        );

      default:
        return (
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-xl font-semibold capitalize text-slate-900 dark:text-white">
              {page.replace("church:", "").replaceAll("-", " ")}
            </h2>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              This Church Management section is being prepared.
            </p>
          </div>
        );
    }
  };

  return (
    <div className="min-w-0 w-full space-y-5">
      <header className="flex flex-col gap-4 rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-[#123E32] via-[#17634B] to-[#25816A] p-5 text-white shadow-lg shadow-emerald-950/10 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            {churchLogoUrl ? (
              <img
                src={churchLogoUrl}
                alt={`${organization?.name || "Church"} logo`}
                className="h-full w-full rounded-2xl bg-white p-1 object-contain"
                onError={() => setChurchProfile((current) =>
                  current?.logo_url === churchLogoUrl
                    ? { ...current, logo_url: null }
                    : current,
                )}
              />
            ) : (
              <Church className="h-6 w-6 text-emerald-100" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100/75">
              Church management
            </p>
            <h1 className="mt-0.5 truncate font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              {churchProfile?.name || organization?.name || "Church workspace"}
            </h1>
          </div>
        </div>
        <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold capitalize text-emerald-50">
          {sectionName}
        </span>
      </header>
      {renderPage()}
    </div>
  );
}
