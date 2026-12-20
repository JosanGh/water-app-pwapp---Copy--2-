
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

import { getChurchRoleMinistries } from "../services/churchRoles";
import { createChurchReportArchive } from "../services/churchReportArchives";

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

type ReportSection =
  | "membership"
  | "souls"
  | "attendance"
  | "activities"
  | "testimonies";

type ReportData = {
  members: ChurchMember[];
  souls: Awaited<ReturnType<typeof getChurchSoulsWon>>;
  sessions: Awaited<ReturnType<typeof getChurchAttendanceSessions>>;
  attendanceRecords: Awaited<ReturnType<typeof getChurchAttendanceRecords>>[];
  activities: Awaited<ReturnType<typeof getChurchActivities>>;
  testimonies: Awaited<ReturnType<typeof getChurchTestimonies>>;
};

type GeneratedSection = {
  title: string;
  content: string[];
};

// ------------------------------------------------------
// Constants
// ------------------------------------------------------

const REPORT_SECTIONS: {
  id: ReportSection;
  label: string;
  description: string;
}[] = [
  {
    id: "membership",
    label: "Membership",
    description: "Current membership status and new registrations.",
  },
  {
    id: "souls",
    label: "Souls Won",
    description: "Evangelism results within the selected period.",
  },
  {
    id: "attendance",
    label: "Attendance",
    description: "Completed sessions and recorded attendance.",
  },
  {
    id: "activities",
    label: "Church Activities",
    description: "Completed, planned and cancelled activities.",
  },
  {
    id: "testimonies",
    label: "Testimonies",
    description: "Recorded testimonies and consented testimony details.",
  },
];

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

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function formatPercentage(numerator: number, denominator: number): string {
  if (!denominator) return "0.0%";

  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function formatReportDate(value: string): string {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function CustomReportsSection({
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

  const [selectedSections, setSelectedSections] = useState<ReportSection[]>([
    "membership",
    "souls",
    "attendance",
    "activities",
    "testimonies",
  ]);

  const [reportTitle, setReportTitle] = useState("Church Custom Report");
  const [savingArchive, setSavingArchive] = useState(false);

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
  const [hasGeneratedReport, setHasGeneratedReport] = useState(false);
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
  // Generate report data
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

    if (selectedSections.length === 0) {
      setError("Select at least one report section.");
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

      setReportData({
        members,
        souls: filteredSouls,
        sessions,
        attendanceRecords,
        activities,
        testimonies,
      });

      setHasGeneratedReport(true);
      showToast?.("Custom report generated successfully.", "success");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to generate the custom report.";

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
    selectedSections,
    showToast,
  ]);

  // ----------------------------------------------------
  // Report calculations
  // ----------------------------------------------------

  const filteredMembers = useMemo(
    () =>
      reportData.members.filter(
        (member) => branchId === "all" || member.branch_id === branchId,
      ),
    [reportData.members, branchId],
  );

  const membership = useMemo(() => {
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

    return {
      sessions: reportData.sessions.length,
      present,
      late,
      absent,
      excused,
      recorded,
      attended: present + late,
      rate: formatPercentage(present + late, recorded),
    };
  }, [reportData]);

  const activityStats = useMemo(
    () => ({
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
    }),
    [reportData.activities],
  );

  const consentedTestimonies = useMemo(
    () =>
      reportData.testimonies.filter(
        (testimony) => testimony.consent_to_share,
      ),
    [reportData.testimonies],
  );

  // ----------------------------------------------------
  // Organizational labels
  // ----------------------------------------------------

  const branchName = useMemo(
    () =>
      branchId === "all"
        ? "All Branches"
        : branches.find((branch) => branch.id === branchId)?.name ??
          "Selected Branch",
    [branchId, branches],
  );

  const ministryName = useMemo(
    () =>
      ministryId === "all"
        ? "All Ministries"
        : ministries.find((ministry) => ministry.id === ministryId)?.name ??
          "Selected Ministry",
    [ministryId, ministries],
  );

  // ----------------------------------------------------
  // Build written report
  // ----------------------------------------------------

  const generatedSections = useMemo<GeneratedSection[]>(() => {
    const sections: GeneratedSection[] = [];

    if (selectedSections.includes("membership")) {
      sections.push({
        title: "Membership",
        content: [
          `Current total membership: ${formatNumber(membership.total)}.`,
          `Active members: ${formatNumber(membership.active)}.`,
          `Inactive members: ${formatNumber(membership.inactive)}.`,
          `Deceased members: ${formatNumber(membership.deceased)}.`,
          `New registrations during the reporting period: ${formatNumber(membership.registrations)}.`,
          "Membership status reflects the current records, not a historical snapshot at the end of the reporting period.",
          "Branch figures use each member's current branch assignment. Ministry membership totals are unavailable because the current membership data does not provide a member-to-ministry relationship.",
        ],
      });
    }

    if (selectedSections.includes("souls")) {
      sections.push({
        title: "Evangelism and Souls Won",
        content: [
          `Total souls won during the reporting period: ${formatNumber(reportData.souls.length)}.`,
          `Records assigned to a branch: ${formatNumber(reportData.souls.filter((soul) => soul.branch_id).length)}.`,
          `Records assigned to a ministry: ${formatNumber(reportData.souls.filter((soul) => soul.ministry_id).length)}.`,
        ],
      });
    }

    if (selectedSections.includes("attendance")) {
      sections.push({
        title: "Church Attendance",
        content: [
          `Completed attendance sessions: ${formatNumber(attendance.sessions)}.`,
          `Present: ${formatNumber(attendance.present)}.`,
          `Late: ${formatNumber(attendance.late)}.`,
          `Absent: ${formatNumber(attendance.absent)}.`,
          `Excused: ${formatNumber(attendance.excused)}.`,
          `Total recorded attendance statuses: ${formatNumber(attendance.recorded)}.`,
          `Present and late combined: ${formatNumber(attendance.attended)}.`,
          `Attendance rate: ${attendance.rate}.`,
          "Attendance rate is calculated using recorded attendance statuses only. Draft sessions are excluded.",
        ],
      });
    }

    if (selectedSections.includes("activities")) {
      sections.push({
        title: "Church Activities and Programmes",
        content: [
          `Total activities recorded: ${formatNumber(activityStats.total)}.`,
          `Completed activities: ${formatNumber(activityStats.completed)}.`,
          `Planned activities: ${formatNumber(activityStats.planned)}.`,
          `Cancelled activities: ${formatNumber(activityStats.cancelled)}.`,
        ],
      });

      const completedActivities = reportData.activities.filter(
        (activity) => activity.status === "completed",
      );

      completedActivities.forEach((activity) => {
        const details = [
          activity.objectives
            ? `Objectives: ${activity.objectives}`
            : "",
          activity.activities_carried_out
            ? `Activities carried out: ${activity.activities_carried_out}`
            : "",
          activity.outcomes ? `Outcomes: ${activity.outcomes}` : "",
          activity.challenges ? `Challenges: ${activity.challenges}` : "",
          activity.recommendations
            ? `Recommendations: ${activity.recommendations}`
            : "",
          activity.additional_notes
            ? `Additional notes: ${activity.additional_notes}`
            : "",
        ].filter(Boolean);

        if (details.length > 0) {
          sections.push({
            title: activity.title,
            content: [
              `Activity date: ${formatReportDate(activity.activity_date)}.`,
              ...details,
            ],
          });
        }
      });
    }

    if (selectedSections.includes("testimonies")) {
      sections.push({
        title: "Testimonies",
        content: [
          `Total testimonies recorded: ${formatNumber(reportData.testimonies.length)}.`,
          `Testimonies with consent to share: ${formatNumber(consentedTestimonies.length)}.`,
          "Only testimonies for which consent to share has been given are included below.",
        ],
      });

      consentedTestimonies.forEach((testimony) => {
        sections.push({
          title: testimony.testimony_title,
          content: [
            `Date: ${formatReportDate(testimony.testimony_date)}.`,
            testimony.person_name
              ? `Person: ${testimony.person_name}.`
              : "",
            testimony.testimony,
          ].filter(Boolean),
        });
      });
    }

    return sections;
  }, [
    selectedSections,
    membership,
    reportData,
    attendance,
    activityStats,
    consentedTestimonies,
  ]);

    // ----------------------------------------------------
    // Save generated report to archive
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

      if (!reportTitle.trim()) {
        setError("Enter a report title before saving.");
        return;
      }

      // The archive schema requires a branch for ministry-level reports.
      if (ministryId !== "all" && branchId === "all") {
        setError(
          "Select a branch before archiving a ministry-specific report.",
        );
        return;
      }

      setSavingArchive(true);
      setError("");

      try {
        await createChurchReportArchive(organizationId, {
          branchId: branchId === "all" ? null : branchId,
          ministryId: ministryId === "all" ? null : ministryId,
          reportType: "custom",
          title: reportTitle.trim(),
          reportingStartDate: dateRange.startDate,
          reportingEndDate: dateRange.endDate,

          reportContent: {
            title: reportTitle.trim(),
            reportType: "custom",
            reportingPeriod: {
              startDate: dateRange.startDate,
              endDate: dateRange.endDate,
              formattedStartDate: formatReportDate(dateRange.startDate),
              formattedEndDate: formatReportDate(dateRange.endDate),
            },
            scope: {
              branchId: branchId === "all" ? null : branchId,
              branchName,
              ministryId: ministryId === "all" ? null : ministryId,
              ministryName,
            },
            selectedSections,
            generatedSections,
            disclaimer:
              "This report is generated from records available in the Church Management System. It does not infer missing information or represent unavailable historical data as fact.",
          },

          metadata: {
            source: "custom_reports",
            branchName,
            ministryName,
            selectedSections,
            sectionCount: selectedSections.length,
            generatedSectionCount: generatedSections.length,
            savedAt: new Date().toISOString(),
          },
        });

        showToast?.("Custom report saved to archives successfully.", "success");
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to save the report to archives.";

        setError(message);
        showToast?.(message, "error");
      } finally {
        setSavingArchive(false);
      }
    }, [
      organizationId,
      hasGeneratedReport,
      reportTitle,
      ministryId,
      branchId,
      dateRange,
      branchName,
      ministryName,
      selectedSections,
      generatedSections,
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
    setHasGeneratedReport(false);
  }

  function toggleSection(section: ReportSection, checked: boolean) {
    setSelectedSections((current) =>
      checked
        ? [...current, section]
        : current.filter((item) => item !== section),
    );
    setHasGeneratedReport(false);
  }

  function resetFilters() {
    setDateRange({
      startDate: getStartOfYear(),
      endDate: today,
    });
    setBranchId("all");
    setMinistryId("all");
    setSelectedSections(REPORT_SECTIONS.map((section) => section.id));
    setReportTitle("Church Custom Report");
    setHasGeneratedReport(false);
    setError("");
  }

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to generate custom reports.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}

      <div>
        <h2 className="text-xl font-bold text-gray-900">Custom Reports</h2>
        <p className="mt-1 text-sm text-gray-500">
          Build a church report by selecting the reporting period,
          organizational scope and report sections.
        </p>
      </div>

      {/* Report configuration */}

      <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="font-semibold text-gray-900">
            Report Configuration
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            Configure the information to include in your report.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Report Title
          </label>
          <input
            type="text"
            value={reportTitle}
            onChange={(event) => {
              setReportTitle(event.target.value);
              setHasGeneratedReport(false);
            }}
            maxLength={120}
            placeholder="Enter a report title"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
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
              onChange={(event) => {
                setBranchId(event.target.value);
                setHasGeneratedReport(false);
              }}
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
              onChange={(event) => {
                setMinistryId(event.target.value);
                setHasGeneratedReport(false);
              }}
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

        {/* Select report sections */}

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                Report Sections
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Select the sections to include in the report.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedSections(
                  REPORT_SECTIONS.map((section) => section.id),
                );
                setHasGeneratedReport(false);
              }}
              className="text-xs font-medium text-blue-600 hover:text-blue-800"
            >
              Select All
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {REPORT_SECTIONS.map((section) => (
              <label
                key={section.id}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selectedSections.includes(section.id)}
                  onChange={(event) =>
                    toggleSection(section.id, event.target.checked)
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600"
                />

                <span>
                  <span className="block text-sm font-medium text-gray-800">
                    {section.label}
                  </span>
                  <span className="mt-1 block text-xs text-gray-500">
                    {section.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={generateReport}
            disabled={loadingReport || loadingOptions}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingReport ? "Generating..." : "Generate Custom Report"}
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Reset
          </button>

          <span className="text-xs text-gray-500">
            {selectedSections.length} of {REPORT_SECTIONS.length} sections
            selected
          </span>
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
            Preparing your custom report...
          </p>
        </div>
      )}

      {/* Generated report preview */}

      {!loadingReport && hasGeneratedReport && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="border-b border-gray-200 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Church Management Report
            </p>

            <h3 className="mt-2 text-xl font-bold text-gray-900">
              {reportTitle.trim() || "Church Custom Report"}
            </h3>

            <div className="mt-3 space-y-1 text-sm text-gray-600">
              <p>
                <strong>Reporting period:</strong>{" "}
                {formatReportDate(dateRange.startDate)} to{" "}
                {formatReportDate(dateRange.endDate)}
              </p>
              <p>
                <strong>Branch:</strong> {branchName}
              </p>
              <p>
                <strong>Ministry:</strong> {ministryName}
              </p>
              <p>
                <strong>Sections:</strong> {selectedSections.length}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-6">
            {generatedSections.map((section, index) => (
              <section
                key={`${section.title}-${index}`}
                className="space-y-2"
              >
                <h4 className="border-b border-gray-100 pb-2 font-semibold text-gray-900">
                  {section.title}
                </h4>

                <ul className="list-disc space-y-2 pl-5">
                  {section.content.map((line, lineIndex) => (
                    <li
                      key={`${section.title}-${lineIndex}`}
                      className="text-sm leading-6 text-gray-700"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-gray-200 pt-4">
            <button
              type="button"
              onClick={saveReportToArchive}
              disabled={savingArchive}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingArchive ? "Saving to Archive..." : "Save to Archive"}
            </button>
          </div>

          <div className="mt-6 border-t border-gray-200 pt-4 text-xs text-gray-500">
            This report is generated from records available in the Church
            Management System. It does not infer missing information or
            represent unavailable historical data as fact.
          </div>
        </div>
      )}

      {!loadingReport && !hasGeneratedReport && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <h3 className="font-semibold text-gray-800">
            Your report preview will appear here
          </h3>
          <p className="mt-2 text-sm text-gray-500">
            Configure your report sections and filters, then select Generate
            Custom Report.
          </p>
        </div>
      )}
    </div>
  );
}
