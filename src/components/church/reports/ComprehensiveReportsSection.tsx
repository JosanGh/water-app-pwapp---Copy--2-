import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  getChurchMembers,
  getChurchBranches,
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
  members: Awaited<ReturnType<typeof getChurchMembers>>;
  souls: Awaited<ReturnType<typeof getChurchSoulsWon>>;
  sessions: Awaited<ReturnType<typeof getChurchAttendanceSessions>>;
  attendanceRecords: Awaited<ReturnType<typeof getChurchAttendanceRecords>>[];
  activities: Awaited<ReturnType<typeof getChurchActivities>>;
  testimonies: Awaited<ReturnType<typeof getChurchTestimonies>>;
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
  return `${new Date().getFullYear()}-01-01`;
}

function formatDate(value?: string | null): string {
  if (!value) return "Not recorded";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function cleanText(value?: string | null): string {
  return value?.trim() ?? "";
}

function getAttendanceRate(attended: number, recorded: number): string {
  if (!recorded) return "0.0%";

  return `${((attended / recorded) * 100).toFixed(1)}%`;
}

// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function ComprehensiveReportsSection({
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

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState("");
  const [hasGenerated, setHasGenerated] = useState(false);
  const [savingArchive, setSavingArchive] = useState(false);

  // ----------------------------------------------------
  // Load filters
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
            : "Unable to load report filters.";

        setError(message);
        showToast?.(message, "error");
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }

    void loadOptions();

    return () => {
      cancelled = true;
    };
  }, [organizationId, showToast]);

  // ----------------------------------------------------
  // Generate report
  // ----------------------------------------------------

  const generateReport = useCallback(async () => {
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
    setHasGenerated(false);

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

      const souls = allSouls.filter((soul) => {
        const matchesDate =
          soul.won_on >= dateRange.startDate &&
          soul.won_on <= dateRange.endDate;

        const matchesBranch =
          branchId === "all" || soul.branch_id === branchId;

        const matchesMinistry =
          ministryId === "all" || soul.ministry_id === ministryId;

        return matchesDate && matchesBranch && matchesMinistry;
      });

      setReportData({
        members,
        souls,
        sessions,
        attendanceRecords,
        activities,
        testimonies,
      });

      setHasGenerated(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to generate the comprehensive report.";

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
      void generateReport();
    }
  }, [organizationId, loadingOptions, generateReport]);

  // ----------------------------------------------------
  // Names and report scope
  // ----------------------------------------------------

  const branchNames = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );

  const ministryNames = useMemo(
    () =>
      new Map(ministries.map((ministry) => [ministry.id, ministry.name])),
    [ministries],
  );

  const selectedBranchName =
    branchId === "all"
      ? "All Branches"
      : branchNames.get(branchId) ?? "Selected Branch";

  const selectedMinistryName =
    ministryId === "all"
      ? "All Ministries"
      : ministryNames.get(ministryId) ?? "Selected Ministry";

  // ----------------------------------------------------
  // Membership summary
  // ----------------------------------------------------

  const membership = useMemo(() => {
    const filtered = reportData.members.filter((member) => {
      return branchId === "all" || member.branch_id === branchId;
    });

    const registrations = filtered.filter(
      (member) =>
        member.joined_on >= dateRange.startDate &&
        member.joined_on <= dateRange.endDate,
    );

    return {
      total: filtered.length,
      active: filtered.filter(
        (member) => member.membership_status === "active",
      ).length,
      inactive: filtered.filter(
        (member) => member.membership_status === "inactive",
      ).length,
      deceased: filtered.filter(
        (member) => member.membership_status === "deceased",
      ).length,
      registrations: registrations.length,
    };
  }, [reportData.members, branchId, dateRange]);

  // ----------------------------------------------------
  // Attendance summary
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
      rate: getAttendanceRate(attended, recorded),
    };
  }, [reportData]);

  // ----------------------------------------------------
  // Activity summary
  // ----------------------------------------------------

  const activitySummary = useMemo(() => {
    const activities = reportData.activities;

    return {
      total: activities.length,
      completed: activities.filter(
        (activity) => activity.status === "completed",
      ).length,
      planned: activities.filter(
        (activity) => activity.status === "planned",
      ).length,
      cancelled: activities.filter(
        (activity) => activity.status === "cancelled",
      ).length,
    };
  }, [reportData.activities]);

  // ----------------------------------------------------
  // Narrative generation
  // ----------------------------------------------------

  const narrative = useMemo(() => {
    const activities = reportData.activities;
    const completedActivities = activities.filter(
      (activity) => activity.status === "completed",
    );

    const challenges = activities
      .map((activity) => ({
        title: activity.title,
        date: activity.activity_date,
        text: cleanText(activity.challenges),
      }))
      .filter((item) => item.text);

    const outcomes = activities
      .map((activity) => ({
        title: activity.title,
        date: activity.activity_date,
        text: cleanText(activity.outcomes),
      }))
      .filter((item) => item.text);

    const recommendations = activities
      .map((activity) => ({
        title: activity.title,
        date: activity.activity_date,
        text: cleanText(activity.recommendations),
      }))
      .filter((item) => item.text);

    const objectives = activities
      .map((activity) => ({
        title: activity.title,
        date: activity.activity_date,
        text: cleanText(activity.objectives),
      }))
      .filter((item) => item.text);

    const completedTitles = completedActivities.map(
      (activity) => activity.title,
    );

    const branchNamesInReport = new Set(
      activities
        .map((activity) => activity.branch_id)
        .filter((id): id is string => Boolean(id))
        .map((id) => branchNames.get(id) ?? "Unknown branch"),
    );

    const ministryNamesInReport = new Set(
      activities
        .map((activity) => activity.ministry_id)
        .filter((id): id is string => Boolean(id))
        .map((id) => ministryNames.get(id) ?? "Unknown ministry"),
    );

    let opening =
      `This report covers the period from ${formatDate(dateRange.startDate)} ` +
      `to ${formatDate(dateRange.endDate)}. The reporting scope is ` +
      `${selectedBranchName} and ${selectedMinistryName}.`;

    const membershipText =
      `The current membership records within the selected branch scope show ` +
      `${formatNumber(membership.total)} members: ` +
      `${formatNumber(membership.active)} active, ` +
      `${formatNumber(membership.inactive)} inactive and ` +
      `${formatNumber(membership.deceased)} deceased. ` +
      `${formatNumber(membership.registrations)} new registrations were ` +
      `recorded during the selected period.`;

    const evangelismText =
      `${formatNumber(reportData.souls.length)} souls were recorded as won ` +
      `during the reporting period.`;

    const attendanceText =
      `${formatNumber(attendance.sessions)} completed attendance sessions ` +
      `were recorded. These contained ${formatNumber(attendance.recorded)} ` +
      `attendance entries, comprising ${formatNumber(attendance.present)} ` +
      `present, ${formatNumber(attendance.late)} late, ` +
      `${formatNumber(attendance.absent)} absent and ` +
      `${formatNumber(attendance.excused)} excused entries. ` +
      `${formatNumber(attendance.attended)} people were recorded as present ` +
      `or late, giving an attendance rate of ${attendance.rate} based on ` +
      `recorded attendance statuses.`;

    const activityText =
      `${formatNumber(activitySummary.total)} activities were recorded ` +
      `during the period. Of these, ` +
      `${formatNumber(activitySummary.completed)} were completed, ` +
      `${formatNumber(activitySummary.planned)} were planned and ` +
      `${formatNumber(activitySummary.cancelled)} were cancelled.`;

    const testimonyText =
      `${formatNumber(reportData.testimonies.length)} testimonies were ` +
      `recorded during the reporting period.`;

    const coverageText =
      activities.length > 0
        ? `The activity records cover ${formatNumber(branchNamesInReport.size)} ` +
          `branches and ${formatNumber(ministryNamesInReport.size)} ministries.`
        : "No church activities were recorded for the selected filters and period.";

    return {
      opening,
      membershipText,
      evangelismText,
      attendanceText,
      activityText,
      testimonyText,
      coverageText,
      completedTitles,
      challenges,
      outcomes,
      recommendations,
      objectives,
    };
  }, [
    reportData,
    dateRange,
    selectedBranchName,
    selectedMinistryName,
    membership,
    attendance,
    activitySummary,
    branchNames,
    ministryNames,
  ]);
    // ----------------------------------------------------
    // Save report to archive
    // ----------------------------------------------------

    const saveReportToArchive = useCallback(async () => {
      if (!organizationId) {
        showToast?.("A Church organization is required.", "error");
        return;
      }

      if (!hasGenerated || loadingReport) {
        showToast?.("Generate a report before saving it.", "error");
        return;
      }

      if (!dateRange.startDate || !dateRange.endDate) {
        showToast?.("The reporting period is incomplete.", "error");
        return;
      }

      if (ministryId !== "all" && branchId === "all") {
        showToast?.(
          "Select a branch when saving a ministry-specific report.",
          "error",
        );
        return;
      }

      setSavingArchive(true);

      try {
        const sharedTestimonies = reportData.testimonies
          .filter((testimony) => testimony.consent_to_share)
          .map((testimony) => ({
            title: testimony.testimony_title,
            date: testimony.testimony_date,
            content: testimony.testimony,
          }));

        const savedReport = {
          title: "Comprehensive Church Report",
          reportType: "comprehensive",
          reportingPeriod: {
            startDate: dateRange.startDate,
            endDate: dateRange.endDate,
            formattedStartDate: formatDate(dateRange.startDate),
            formattedEndDate: formatDate(dateRange.endDate),
          },
          scope: {
            branchId: branchId === "all" ? null : branchId,
            branchName: selectedBranchName,
            ministryId: ministryId === "all" ? null : ministryId,
            ministryName: selectedMinistryName,
          },
          executiveOverview: {
            opening: narrative.opening,
            coverage: narrative.coverageText,
            membership: narrative.membershipText,
            evangelism: narrative.evangelismText,
            activities: narrative.activityText,
            attendance: narrative.attendanceText,
            testimonies: narrative.testimonyText,
          },
          membership: {
            total: membership.total,
            active: membership.active,
            inactive: membership.inactive,
            deceased: membership.deceased,
            registrations: membership.registrations,
            limitations: [
              "Current membership status is not a historical snapshot.",
              "Branch membership figures use current branch assignments.",
              "Membership figures are not ministry-filtered.",
            ],
          },
          evangelism: {
            totalSoulsWon: reportData.souls.length,
            records: reportData.souls.map((soul) => ({
              name: [
                soul.first_name,
                soul.other_names,
                soul.last_name,
              ]
                .filter(Boolean)
                .join(" "),
              date: soul.won_on,
            })),
          },
          attendance: {
            sessions: attendance.sessions,
            present: attendance.present,
            late: attendance.late,
            absent: attendance.absent,
            excused: attendance.excused,
            recorded: attendance.recorded,
            attended: attendance.attended,
            rate: attendance.rate,
            limitation:
              "Attendance rate is based on recorded statuses. Draft sessions are excluded.",
          },
          activities: {
            total: activitySummary.total,
            completed: activitySummary.completed,
            planned: activitySummary.planned,
            cancelled: activitySummary.cancelled,
            completedTitles: narrative.completedTitles,
          },
          recordedObjectives: narrative.objectives,
          recordedOutcomes: narrative.outcomes,
          recordedChallenges: narrative.challenges,
          recordedRecommendations: narrative.recommendations,
          testimonies: {
            totalRecorded: reportData.testimonies.length,
            shared: sharedTestimonies,
            note:
              "Only testimonies with recorded permission to share are included.",
          },
          conclusion: [
            "This report summarises the church records available for the selected period and organizational scope.",
            "Challenges, outcomes and recommendations are included only where documented in activity reports.",
          ],
          reportingNotes: [
            "Current membership status is not a historical snapshot.",
            "Branch membership figures use current branch assignments.",
            "Ministry membership totals are not available from the current membership data.",
            "Attendance rates use recorded statuses, not total membership.",
            "Testimony content is included only where consent to share has been recorded.",
            "The narrative does not infer unrecorded achievements, challenges or recommendations.",
          ],
        };

        await createChurchReportArchive(organizationId, {
          branchId: branchId === "all" ? null : branchId,
          ministryId: ministryId === "all" ? null : ministryId,
          reportType: "comprehensive",
          title: "Comprehensive Church Report",
          reportingStartDate: dateRange.startDate,
          reportingEndDate: dateRange.endDate,
          reportContent: savedReport,
          metadata: {
            source: "ComprehensiveReportsSection",
            branchName: selectedBranchName,
            ministryName: selectedMinistryName,
            membershipCount: membership.total,
            soulsWonCount: reportData.souls.length,
            attendanceSessionCount: attendance.sessions,
            activityCount: activitySummary.total,
            testimonyCount: reportData.testimonies.length,
            sharedTestimonyCount: sharedTestimonies.length,
            savedAt: new Date().toISOString(),
          },
        });

        showToast?.("Comprehensive report saved to archives.", "success");
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to save the comprehensive report.";

        showToast?.(message, "error");
      } finally {
        setSavingArchive(false);
      }
    }, [
      organizationId,
      hasGenerated,
      loadingReport,
      dateRange,
      branchId,
      ministryId,
      reportData,
      narrative,
      membership,
      attendance,
      activitySummary,
      selectedBranchName,
      selectedMinistryName,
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

  function NarrativeSection({
    title,
    children,
  }: {
    title: string;
    children: React.ReactNode;
  }) {
    return (
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>
        <div className="text-sm leading-7 text-gray-700">{children}</div>
      </section>
    );
  }

  function RecordedDetails({
    title,
    items,
  }: {
    title: string;
    items: Array<{
      title: string;
      date: string;
      text: string;
    }>;
  }) {
    return (
      <NarrativeSection title={title}>
        {items.length === 0 ? (
          <p className="text-gray-500">
            No information was recorded in this category during the selected
            period.
          </p>
        ) : (
          <div className="space-y-4">
            {items.map((item, index) => (
              <div
                key={`${item.title}-${item.date}-${index}`}
                className="border-b border-gray-100 pb-3 last:border-0 last:pb-0"
              >
                <p className="font-medium text-gray-900">{item.title}</p>
                <p className="mb-1 text-xs text-gray-500">
                  {formatDate(item.date)}
                </p>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        )}
      </NarrativeSection>
    );
  }

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to generate comprehensive reports.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}

      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Comprehensive Reports
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Generate a detailed narrative report from recorded church activities
          and statistics.
        </p>
      </div>

      {/* Filters */}

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <h3 className="mb-1 font-semibold text-gray-900">Report Filters</h3>
        <p className="mb-4 text-xs text-gray-500">
          Select the reporting period, branch and ministry.
        </p>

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

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={generateReport}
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
            Preparing comprehensive report...
          </p>
        </div>
      )}

      {!loadingReport && hasGenerated && (
        <div className="space-y-5">
          {/* Report heading */}

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Church Management Report
            </p>

            <h3 className="mt-2 text-xl font-bold text-gray-900">
              Comprehensive Church Report
            </h3>

            <p className="mt-2 text-sm text-gray-600">
              {formatDate(dateRange.startDate)} – {formatDate(dateRange.endDate)}
            </p>

            <p className="mt-1 text-sm text-gray-600">
              {selectedBranchName} · {selectedMinistryName}
            </p>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveReportToArchive}
              disabled={savingArchive || loadingReport}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingArchive ? "Saving..." : "Save to Archive"}
            </button>
          </div>

          {/* Executive overview */}

          <NarrativeSection title="1. Executive Overview">
            <p>{narrative.opening}</p>
            <p className="mt-3">{narrative.coverageText}</p>
            <p className="mt-3">
              {narrative.membershipText}
            </p>
            <p className="mt-3">
              {narrative.evangelismText}
            </p>
            <p className="mt-3">
              {narrative.activityText}
            </p>
            <p className="mt-3">
              {narrative.attendanceText}
            </p>
            <p className="mt-3">
              {narrative.testimonyText}
            </p>
          </NarrativeSection>

          {/* Membership */}

          <NarrativeSection title="2. Membership Developments">
            <p>{narrative.membershipText}</p>
            <p className="mt-3">
              Current membership status is reported using the latest member
              records. It is not a historical membership snapshot for the end
              of the reporting period.
            </p>
            <p className="mt-3">
              {ministryId !== "all"
                ? "Membership figures are not ministry-filtered because the current membership records do not provide a member-to-ministry relationship."
                : "Membership figures are grouped by the current branch assignment where a branch filter is selected."}
            </p>
          </NarrativeSection>

          {/* Evangelism */}

          <NarrativeSection title="3. Evangelism and Souls Won">
            <p>{narrative.evangelismText}</p>

            {reportData.souls.length > 0 ? (
              <ul className="mt-3 list-disc space-y-1 pl-5">
                {reportData.souls.slice(0, 30).map((soul) => (
                  <li key={soul.id}>
                    {[
                      soul.first_name,
                      soul.other_names,
                      soul.last_name,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    {" — "}
                    {formatDate(soul.won_on)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-gray-500">
                No Souls Won records were found for this reporting scope.
              </p>
            )}

            {reportData.souls.length > 30 && (
              <p className="mt-2 text-xs text-gray-500">
                Showing the first 30 records in this narrative section.
              </p>
            )}
          </NarrativeSection>

          {/* Attendance */}

          <NarrativeSection title="4. Church Attendance">
            <p>{narrative.attendanceText}</p>
            <p className="mt-3">
              The attendance rate is based on recorded attendance statuses
              only. Draft sessions are excluded from this report.
            </p>
          </NarrativeSection>

          {/* Activities */}

          <NarrativeSection title="5. Church Activities and Programmes">
            <p>{narrative.activityText}</p>

            {narrative.completedTitles.length > 0 ? (
              <>
                <p className="mt-3 font-medium text-gray-900">
                  Completed activities
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {narrative.completedTitles.map((title, index) => (
                    <li key={`${title}-${index}`}>{title}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-gray-500">
                No completed activities were recorded in this period.
              </p>
            )}
          </NarrativeSection>

          {/* Objectives */}

          <RecordedDetails
            title="6. Recorded Objectives"
            items={narrative.objectives}
          />

          {/* Outcomes */}

          <RecordedDetails
            title="7. Recorded Outcomes and Achievements"
            items={narrative.outcomes}
          />

          {/* Challenges */}

          <RecordedDetails
            title="8. Challenges and Difficulties"
            items={narrative.challenges}
          />

          {/* Recommendations */}

          <RecordedDetails
            title="9. Recorded Recommendations"
            items={narrative.recommendations}
          />

          {/* Testimonies */}

          <NarrativeSection title="10. Testimonies and Significant Developments">
            <p>{narrative.testimonyText}</p>

            {reportData.testimonies.filter(
              (testimony) => testimony.consent_to_share,
            ).length > 0 ? (
              <div className="mt-3 space-y-4">
                {reportData.testimonies
                  .filter((testimony) => testimony.consent_to_share)
                  .map((testimony) => (
                    <div
                      key={testimony.id}
                      className="border-b border-gray-100 pb-3 last:border-0"
                    >
                      <p className="font-medium text-gray-900">
                        {testimony.testimony_title}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatDate(testimony.testimony_date)}
                      </p>
                      <p className="mt-2">
                        {testimony.testimony}
                      </p>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="mt-3 text-gray-500">
                No testimonies with permission to share were recorded in this
                reporting scope.
              </p>
            )}
          </NarrativeSection>

          {/* Closing */}

          <NarrativeSection title="11. Report Conclusion">
            <p>
              This report summarises the church records available for the
              selected period and organizational scope. Its observations are
              based on recorded membership, evangelism, attendance, activity
              and testimony information.
            </p>
            <p className="mt-3">
              Challenges, outcomes and recommendations are included only where
              they were documented in activity reports. Additional
              developments should be recorded by the relevant branch or
              ministry to improve the completeness of future reports.
            </p>
          </NarrativeSection>

          {/* Data limitations */}

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
            <p className="font-semibold">Reporting notes</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Current membership status is not a historical snapshot.
              </li>
              <li>
                Branch membership figures use current branch assignments.
              </li>
              <li>
                Ministry membership totals are not available from the current
                membership data.
              </li>
              <li>
                Attendance rates use recorded statuses, not total membership.
              </li>
              <li>
                Testimony content is displayed only where consent to share has
                been recorded.
              </li>
              <li>
                The narrative does not infer unrecorded achievements,
                challenges or recommendations.
              </li>
            </ul>
          </div>
        </div>
      )}

      {!loadingReport && !hasGenerated && !error && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-sm text-gray-500">
            Generate a report to view the comprehensive church narrative.
          </p>
        </div>
      )}
    </div>
  );
}
