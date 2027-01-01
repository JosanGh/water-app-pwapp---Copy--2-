

import {
  Users,
  Building2,
  Heart,
  CalendarDays,
  HandHeart,
  Church,
  MapPin,
  ArrowRight,
  Clock3,
} from "lucide-react";

import ChurchSummaryCard from "../shared/ChurchSummaryCard";
import type { ChurchSummary } from "../types";
import type { ChurchBranch } from "../services/churchMembers";
import type { UpcomingChurchActivity } from "../services/churchActivities";

interface Props {
  summary: ChurchSummary;
  branches: ChurchBranch[];
  branchesLoading: boolean;
  branchesError: string;
  summaryLoading: boolean;
  summaryError: string;
  upcomingActivities: UpcomingChurchActivity[];
  upcomingActivityCount: number;
  activitiesLoading: boolean;
  activitiesError: string;
  onNavigate: (page: string) => void;
}

export default function ChurchOverview({
  summary,
  branches,
  branchesLoading,
  branchesError,
  summaryLoading,
  summaryError,
  upcomingActivities,
  upcomingActivityCount,
  activitiesLoading,
  activitiesError,
  onNavigate,
}: Props) {
  const cards = [
    {
      title: "Total Members",
      value: summaryLoading
        ? "..."
        : summaryError
          ? "—"
          : summary.totalMembers,
      description: "Registered members visible to your Church access",
      icon: <Users className="h-5 w-5" />,
    },
    {
      title: "Active Members",
      value: summaryLoading
        ? "..."
        : summaryError
          ? "—"
          : summary.activeMembers,
      description: "Currently active members",
      icon: <Heart className="h-5 w-5" />,
    },
    {
      title: "Branches",
      value: branchesLoading
        ? "..."
        : branchesError
          ? "—"
          : branches.length,
      description: "Accessible registered branches",
      icon: <Church className="h-5 w-5" />,
    },
    {
      title: "Ministries",
      value: summaryLoading
        ? "..."
        : summaryError
          ? "—"
          : summary.totalMinistries,
      description: "Active Church ministries",
      icon: <Building2 className="h-5 w-5" />,
    },
    {
      title: "Souls Won",
      value: summaryLoading
        ? "..."
        : summaryError
          ? "—"
          : summary.soulsWon,
      description: "Recorded evangelism",
      icon: <HandHeart className="h-5 w-5" />,
    },
    {
      title: "Upcoming Activities",
      value: activitiesLoading ? "..." : activitiesError ? "—" : upcomingActivityCount,
      description: "Planned for the next 30 days",
      icon: <CalendarDays className="h-5 w-5" />,
    },
  ];

  return (
    <>
      {summaryError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        >
          Unable to load dashboard statistics: {summaryError}
        </div>
      )}
      <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
          Church Overview
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          A summary of your church's activities and membership.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <ChurchSummaryCard key={card.title} {...card} />
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-emerald-900/10 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">Next 30 days</p>
            <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">Upcoming activities</h3>
          </div>
          <button type="button" onClick={() => onNavigate("church:activities")} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-200 dark:hover:bg-emerald-950/50">
            All activities <ArrowRight size={15} />
          </button>
        </div>
        {activitiesLoading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading upcoming activities">
            {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}
          </div>
        ) : activitiesError ? (
          <p role="alert" className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Upcoming activities could not be loaded: {activitiesError}</p>
        ) : upcomingActivities.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <CalendarDays className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">No activities scheduled soon</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Planned activities for the next 30 days will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {upcomingActivities.map((activity) => {
              const branchName = branches.find((branch) => branch.id === activity.branch_id)?.name || "Church branch";
              const activityType = activity.activity_type.replaceAll("_", " ");
              return <button key={activity.id} type="button" onClick={() => onNavigate("church:activities")} className="group rounded-xl border border-slate-200 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-700 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/20">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{activity.title}</p>
                    <p className="mt-1 truncate text-xs capitalize text-slate-500 dark:text-slate-400">{activityType} · {branchName}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Planned</span>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Clock3 size={13} className="text-emerald-700 dark:text-emerald-300" />
                  {new Date(`${activity.activity_date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                  {activity.location ? <span className="truncate">· {activity.location}</span> : null}
                </div>
              </button>;
            })}
          </div>
        )}
      </section>

      {/* Branch overview */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Church Branches
            </h3>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Branches available within your assigned Church access.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("church:branches")}
            className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950"
          >
            Manage Branches
          </button>
        </div>

        {branchesLoading ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Loading branches...
          </div>
        ) : branchesError ? (
          <div
            role="alert"
            className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
          >
            Unable to load branches: {branchesError}
          </div>
        ) : branches.length === 0 ? (
          <div className="p-6 text-center">
            <Church className="mx-auto mb-3 h-8 w-8 text-slate-400" />

            <p className="font-medium text-slate-700 dark:text-slate-200">
              No accessible branches found
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Create a branch or check your Church branch assignment.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      {branch.name}
                    </h4>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {branch.code || "No branch code"}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                    {branch.status}
                  </span>
                </div>

                {branch.address && (
                  <p className="mt-3 flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{branch.address}</span>
                  </p>
                )}

                {(branch.phone || branch.email) && (
                  <p className="mt-2 break-words text-xs text-slate-500 dark:text-slate-400">
                    {[branch.phone, branch.email]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate("church:members")}
          className="rounded-xl border bg-white p-5 text-left transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <Users className="mb-3 h-6 w-6 text-blue-600" />

          <h3 className="font-semibold dark:text-white">
            Membership Management
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Register members and manage church membership.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("church:statistical-reports")}
          className="rounded-xl border bg-white p-5 text-left transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <CalendarDays className="mb-3 h-6 w-6 text-blue-600" />

          <h3 className="font-semibold dark:text-white">
            Statistical Reports
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Compare church growth and recorded activities.
          </p>
        </button>
      </div>
    </div>
    </>
  );
}
