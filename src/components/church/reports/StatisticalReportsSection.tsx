import { useCallback, useEffect, useMemo, useState } from "react";

import {
  getChurchMembers,
  getChurchBranches,
  type ChurchMember,
  type ChurchBranch,
} from "../services/churchMembers";

import { getChurchSoulsWon } from "../services/churchEvangelism";

import {
  getChurchAttendanceSessions,
  getChurchAttendanceRecords,
} from "../services/churchAttendance";

import {
  getChurchActivities,
  getChurchTestimonies,
} from "../services/churchActivities";
import { createChurchReportArchive } from "../services/churchReportArchives";

import { getChurchRoleMinistries } from "../services/churchRoles";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type DateRange = {
  startDate: string;
  endDate: string;
};

type ReportData = {
  members: ChurchMember[];
  souls: Awaited<ReturnType<typeof getChurchSoulsWon>>;
  sessions: Awaited<ReturnType<typeof getChurchAttendanceSessions>>;
  attendanceRecords: Awaited<ReturnType<typeof getChurchAttendanceRecords>>[];
  activities: Awaited<ReturnType<typeof getChurchActivities>>;
  testimonies: Awaited<ReturnType<typeof getChurchTestimonies>>;
};

type BreakdownItem = {
  name: string;
  count: number;
};

// ------------------------------------------------------
// Helpers
// ------------------------------------------------------

function getLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getStartOfYear(): string {
  const now = new Date();
  return `${now.getFullYear()}-01-01`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function getPercentage(numerator: number, denominator: number): string {
  if (!denominator) return "0.0%";

  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function createBreakdown(
  records: Array<{ branch_id?: string | null; ministry_id?: string | null }>,
  field: "branch_id" | "ministry_id",
  names: Map<string, string>,
): BreakdownItem[] {
  const counts = new Map<string, number>();

  records.forEach((record) => {
    const id = record[field];

    if (!id) return;

    counts.set(id, (counts.get(id) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([id, count]) => ({
      name: names.get(id) ?? "Unknown",
      count,
    }))
    .sort((a, b) => b.count - a.count);
}

// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function StatisticalReportsSection({
  organizationId,
  showToast,
}: Props) {
  const today = getLocalDateString(new Date());

  const [dateRange, setDateRange] = useState<DateRange>({
    startDate: getStartOfYear(),
    endDate: today,
  });

  const [branchId, setBranchId] = useState("all");
  const [ministryId, setMinistryId] = useState("all");

  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<
    Awaited<ReturnType<typeof getChurchRoleMinistries>>
  >([]);

  const [reportData, setReportData] = useState<ReportData>({
    members: [],
    souls: [],
    sessions: [],
    attendanceRecords: [],
    activities: [],
    testimonies: [],
  });

  const [hasGeneratedReport, setHasGeneratedReport] = useState(false);
  const [savingArchive, setSavingArchive] = useState(false);

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState("");

  // ----------------------------------------------------
  // Load branch and ministry options
  // ----------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      if (!organizationId) {
        setLoadingOptions(false);
        return;
      }

      setLoadingOptions(true);

      try {
        const [branchResults, ministryResults] = await Promise.all([
          getChurchBranches(organizationId),
          getChurchRoleMinistries(organizationId),
        ]);

        if (cancelled) return;

        setBranches(branchResults);
        setMinistries(ministryResults);
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error
            ? err.message
            : "Unable to load reporting filters.";

        setError(message);
        showToast?.(message, "error");
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }

    loadOptions();

    return () => {
      cancelled = true;
    };
  }, [organizationId, showToast]);

  // ----------------------------------------------------
  // Load report data
  // ----------------------------------------------------

  const loadReport = useCallback(async () => {
    if (!organizationId) {
      setError("A Church organization is required.");
      return;
    }

    if (!dateRange.startDate || !dateRange.endDate) {
      setError("Select both a start date and an end date.");
      return;
    }

    if (dateRange.startDate > dateRange.endDate) {
      setError("The start date cannot be later than the end date.");
      return;
    }

    setLoadingReport(true);
    setError("");
    setHasGeneratedReport(false);

    try {
      const filters = {
        branchId: branchId === "all" ? undefined : branchId,
        ministryId: ministryId === "all" ? undefined : ministryId,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      };

      const [
        members,
        allSouls,
        sessions,
        activities,
        testimonies,
      ] = await Promise.all([
        getChurchMembers(organizationId),
        getChurchSoulsWon(organizationId),
        getChurchAttendanceSessions(organizationId, {
          ...filters,
          status: "completed",
        }),
        getChurchActivities(organizationId, filters),
        getChurchTestimonies(organizationId, filters),
      ]);

      const attendanceRecords = await Promise.all(
        sessions.map((session) =>
          getChurchAttendanceRecords(organizationId, session.id),
        ),
      );

      const filteredSouls = allSouls.filter((soul) => {
        const matchesDate =
          soul.won_on >= dateRange.startDate &&
          soul.won_on <= dateRange.endDate;

        const matchesBranch =
          branchId === "all" || soul.branch_id === branchId;

        const matchesMinistry =
          ministryId === "all" || soul.ministry_id === ministryId;

        return matchesDate && matchesBranch && matchesMinistry;
      });

      if (branchId !== "all") {
        // Membership records use their current branch assignment.
        // Historical branch assignment at registration is not available here.
      }

      setReportData({
        members,
        souls: filteredSouls,
        sessions,
        attendanceRecords,
        activities,
        testimonies,
      });
      setHasGeneratedReport(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to generate statistical reports.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoadingReport(false);
    }
  }, [
    organizationId,
    dateRange,
    branchId,
    ministryId,
    showToast,
  ]);

  useEffect(() => {
    if (organizationId && !loadingOptions) {
      loadReport();
    }
  }, [organizationId, loadingOptions, loadReport]);

  // ----------------------------------------------------
  // Filter membership records
  // ----------------------------------------------------

  const filteredMembers = useMemo(() => {
    return reportData.members.filter((member) => {
      return branchId === "all" || member.branch_id === branchId;
    });
  }, [reportData.members, branchId]);

  const currentMembership = useMemo(() => {
    return {
      total: filteredMembers.length,
      active: filteredMembers.filter(
        (member) => member.membership_status === "active",
      ).length,
      inactive: filteredMembers.filter(
        (member) => member.membership_status === "inactive",
      ).length,
      deceased: filteredMembers.filter(
        (member) => member.membership_status === "deceased",
      ).length,
      registrations: filteredMembers.filter(
        (member) =>
          member.joined_on >= dateRange.startDate &&
          member.joined_on <= dateRange.endDate,
      ).length,
    };
  }, [filteredMembers, dateRange]);

  // ----------------------------------------------------
  // Attendance statistics
  // ----------------------------------------------------

  const attendance = useMemo(() => {
    const records = reportData.attendanceRecords.flat();

    const present = records.filter(
      (record) => record.attendance_status === "present",
    ).length;

    const late = records.filter(
      (record) => record.attendance_status === "late",
    ).length;

    const absent = records.filter(
      (record) => record.attendance_status === "absent",
    ).length;

    const excused = records.filter(
      (record) => record.attendance_status === "excused",
    ).length;

    const recorded = present + late + absent + excused;
    const attended = present + late;

    return {
      sessions: reportData.sessions.length,
      present,
      late,
      absent,
      excused,
      recorded,
      attended,
      rate: getPercentage(attended, recorded),
    };
  }, [reportData]);

  // ----------------------------------------------------
  // Activity statistics
  // ----------------------------------------------------

  const activityStats = useMemo(() => {
    return {
      total: reportData.activities.length,
      completed: reportData.activities.filter(
        (activity) => activity.status === "completed",
      ).length,
      planned: reportData.activities.filter(
        (activity) => activity.status === "planned",
      ).length,
      cancelled: reportData.activities.filter(
        (activity) => activity.status === "cancelled",
      ).length,
    };
  }, [reportData.activities]);

  // ----------------------------------------------------
  // Branch and ministry breakdowns
  // ----------------------------------------------------

  const branchNames = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );

  const ministryNames = useMemo(
    () => new Map(ministries.map((ministry) => [ministry.id, ministry.name])),
    [ministries],
  );

  const soulsByBranch = useMemo(
    () => createBreakdown(reportData.souls, "branch_id", branchNames),
    [reportData.souls, branchNames],
  );

  const soulsByMinistry = useMemo(
    () => createBreakdown(reportData.souls, "ministry_id", ministryNames),
    [reportData.souls, ministryNames],
  );

  const activitiesByBranch = useMemo(
    () => createBreakdown(reportData.activities, "branch_id", branchNames),
    [reportData.activities, branchNames],
  );

  const activitiesByMinistry = useMemo(
    () => createBreakdown(reportData.activities, "ministry_id", ministryNames),
    [reportData.activities, ministryNames],
  );

  const testimoniesByBranch = useMemo(
    () => createBreakdown(reportData.testimonies, "branch_id", branchNames),
    [reportData.testimonies, branchNames],
  );

  const testimoniesByMinistry = useMemo(
    () => createBreakdown(reportData.testimonies, "ministry_id", ministryNames),
    [reportData.testimonies, ministryNames],
  );

    // ----------------------------------------------------
  // Save statistical report to archive
  // ----------------------------------------------------

  const saveReportToArchive = useCallback(async () => {
    if (!organizationId) {
      setError("A Church organization is required.");
      return;
    }

    if (!hasGeneratedReport) {
      setError("Generate a report before saving it to the archive.");
      return;
    }

    // Ministry-level archives must have a selected branch.
    if (ministryId !== "all" && branchId === "all") {
      setError(
        "Select a branch before archiving a ministry-specific report.",
      );
      return;
    }

    setSavingArchive(true);
    setError("");

    const selectedBranchName =
      branchId === "all"
        ? "All Branches"
        : branchNames.get(branchId) ?? "Selected Branch";

    const selectedMinistryName =
      ministryId === "all"
        ? "All Ministries"
        : ministryNames.get(ministryId) ?? "Selected Ministry";

    try {
      await createChurchReportArchive(organizationId, {
        branchId: branchId === "all" ? null : branchId,
        ministryId: ministryId === "all" ? null : ministryId,
        reportType: "statistical",
        title: "Church Statistical Report",
        reportingStartDate: dateRange.startDate,
        reportingEndDate: dateRange.endDate,

        reportContent: {
          title: "Church Statistical Report",
          reportType: "statistical",

          reportingPeriod: {
            startDate: dateRange.startDate,
            endDate: dateRange.endDate,
          },

          scope: {
            branchId: branchId === "all" ? null : branchId,
            branchName: selectedBranchName,
            ministryId: ministryId === "all" ? null : ministryId,
            ministryName: selectedMinistryName,
          },

          membership: currentMembership,

          soulsWon: {
            total: reportData.souls.length,
            byBranch: soulsByBranch,
            byMinistry: soulsByMinistry,
          },

          attendance,

          activities: {
            ...activityStats,
            byBranch: activitiesByBranch,
            byMinistry: activitiesByMinistry,
          },

          testimonies: {
            total: reportData.testimonies.length,
            byBranch: testimoniesByBranch,
            byMinistry: testimoniesByMinistry,
          },

          notes: [
            "Membership status represents current records, not a historical snapshot.",
            "Branch membership figures use current branch assignments.",
            "Ministry membership totals are unavailable because member-to-ministry relationships are not present in the current membership data.",
            "Attendance rate uses recorded attendance statuses only.",
            "Draft attendance sessions are excluded.",
          ],
        },

        metadata: {
          source: "statistical_reports",
          branchName: selectedBranchName,
          ministryName: selectedMinistryName,
          membershipCount: currentMembership.total,
          soulsWonCount: reportData.souls.length,
          attendanceSessionCount: attendance.sessions,
          activityCount: activityStats.total,
          testimonyCount: reportData.testimonies.length,
          savedAt: new Date().toISOString(),
        },
      });

      showToast?.(
        "Statistical report saved to archives successfully.",
        "success",
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save the statistical report to archives.";

      setError(message);
      showToast?.(message, "error");
    } finally {
      setSavingArchive(false);
    }
  }, [
    organizationId,
    hasGeneratedReport,
    branchId,
    ministryId,
    dateRange,
    branchNames,
    ministryNames,
    currentMembership,
    reportData,
    soulsByBranch,
    soulsByMinistry,
    attendance,
    activityStats,
    activitiesByBranch,
    activitiesByMinistry,
    testimoniesByBranch,
    testimoniesByMinistry,
    showToast,
  ]);

  // ----------------------------------------------------
  // UI helpers
  // ----------------------------------------------------

  function updateDateRange(field: keyof DateRange, value: string) {
    setDateRange((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function StatCard({
    title,
    value,
    description,
  }: {
    title: string;
    value: number | string;
    description?: string;
  }) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <p className="mt-2 text-2xl font-bold text-gray-900">
          {typeof value === "number" ? formatNumber(value) : value}
        </p>
        {description && (
          <p className="mt-1 text-xs text-gray-500">{description}</p>
        )}
      </div>
    );
  }

  function BreakdownTable({
    title,
    items,
  }: {
    title: string;
    items: BreakdownItem[];
  }) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <h4 className="mb-3 text-sm font-semibold text-gray-800">{title}</h4>

        {items.length === 0 ? (
          <p className="text-sm text-gray-500">No records to display.</p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-3 border-b border-gray-100 pb-2 last:border-0"
              >
                <span className="text-sm text-gray-700">{item.name}</span>
                <span className="text-sm font-semibold text-gray-900">
                  {formatNumber(item.count)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to generate statistical reports.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}

      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Statistical Reports
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Review membership, evangelism, attendance, activities and testimonies.
        </p>
      </div>

      {/* Filters */}

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-4">
          <h3 className="font-semibold text-gray-900">Report Filters</h3>
          <p className="mt-1 text-xs text-gray-500">
            Select the reporting period and organizational scope.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Start Date
            </label>
            <input
              type="date"
              value={dateRange.startDate}
              max={dateRange.endDate}
              onChange={(event) =>
                updateDateRange("startDate", event.target.value)
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              End Date
            </label>
            <input
              type="date"
              value={dateRange.endDate}
              min={dateRange.startDate}
              max={today}
              onChange={(event) =>
                updateDateRange("endDate", event.target.value)
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Branch
            </label>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Ministry
            </label>
            <select
              value={ministryId}
              onChange={(event) => setMinistryId(event.target.value)}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Ministries</option>
              {ministries.map((ministry) => (
                <option key={ministry.id} value={ministry.id}>
                  {ministry.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={loadReport}
            disabled={loadingReport}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingReport ? "Generating..." : "Generate Report"}
          </button>

          <button
            type="button"
            onClick={() => {
              setDateRange({
                startDate: getStartOfYear(),
                endDate: today,
              });
              setBranchId("all");
              setMinistryId("all");
            }}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loadingReport && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-sm text-gray-500">
            Generating statistical reports...
          </p>
        </div>
      )}

      {!loadingReport && (
        <>
          {/* Membership */}

          <section className="space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Membership</h3>
              <p className="text-xs text-gray-500">
                Current membership status and registrations within the selected period.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <StatCard title="Total Members" value={currentMembership.total} />
              <StatCard title="Active Members" value={currentMembership.active} />
              <StatCard title="Inactive Members" value={currentMembership.inactive} />
              <StatCard title="Deceased Members" value={currentMembership.deceased} />
              <StatCard
                title="New Registrations"
                value={currentMembership.registrations}
                description="Based on joined date"
              />
            </div>

            <p className="text-xs text-gray-500">
              Membership status represents the current status, not a historical
              snapshot at the end of the selected period. Branch-filtered
              membership and registration figures use each member's current
              branch assignment. Ministry membership totals are not included
              because no member-to-ministry relationship is available in the
              current membership data.
            </p>
          </section>

          {/* Souls Won */}

          <section className="space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Souls Won</h3>
              <p className="text-xs text-gray-500">
                Records counted by the date each soul was won.
              </p>
            </div>

            <StatCard title="Souls Won" value={reportData.souls.length} />

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BreakdownTable
                title="Souls Won by Branch"
                items={soulsByBranch}
              />
              <BreakdownTable
                title="Souls Won by Ministry"
                items={soulsByMinistry}
              />
            </div>
          </section>

          {/* Attendance */}

          <section className="space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Attendance</h3>
              <p className="text-xs text-gray-500">
                Completed attendance sessions within the selected period.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard title="Completed Sessions" value={attendance.sessions} />
              <StatCard title="Present" value={attendance.present} />
              <StatCard title="Late" value={attendance.late} />
              <StatCard title="Absent" value={attendance.absent} />
              <StatCard title="Excused" value={attendance.excused} />
              <StatCard title="Total Recorded" value={attendance.recorded} />
              <StatCard title="Attended" value={attendance.attended} />
              <StatCard
                title="Attendance Rate"
                value={attendance.rate}
                description="Present and late ÷ recorded statuses"
              />
            </div>

            <p className="text-xs text-gray-500">
              Attendance rate is calculated from recorded attendance statuses
              only. It does not use total church membership as its denominator.
              Draft sessions are excluded.
            </p>
          </section>

          {/* Activities */}

          <section className="space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Church Activities</h3>
              <p className="text-xs text-gray-500">
                Activities recorded within the selected period.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard title="Total Activities" value={activityStats.total} />
              <StatCard title="Completed" value={activityStats.completed} />
              <StatCard title="Planned" value={activityStats.planned} />
              <StatCard title="Cancelled" value={activityStats.cancelled} />
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BreakdownTable
                title="Activities by Branch"
                items={activitiesByBranch}
              />
              <BreakdownTable
                title="Activities by Ministry"
                items={activitiesByMinistry}
              />
            </div>
          </section>

          {/* Testimonies */}

          <section className="space-y-3">
            <div>
              <h3 className="font-semibold text-gray-900">Testimonies</h3>
              <p className="text-xs text-gray-500">
                Testimonies recorded within the selected period.
              </p>
            </div>

            <StatCard
              title="Total Testimonies"
              value={reportData.testimonies.length}
            />

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <BreakdownTable
                title="Testimonies by Branch"
                items={testimoniesByBranch}
              />
              <BreakdownTable
                title="Testimonies by Ministry"
                items={testimoniesByMinistry}
              />
            </div>
          </section>

          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
            Report period: {dateRange.startDate} to {dateRange.endDate}
            {" · "}
            Branch:{" "}
            {branchId === "all"
              ? "All Branches"
              : branchNames.get(branchId) ?? "Selected Branch"}
            {" · "}
            Ministry:{" "}
            {ministryId === "all"
              ? "All Ministries"
              : ministryNames.get(ministryId) ?? "Selected Ministry"}
          </div>
          {hasGeneratedReport && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={saveReportToArchive}
                disabled={savingArchive}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingArchive ? "Saving to Archive..." : "Save to Archive"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
