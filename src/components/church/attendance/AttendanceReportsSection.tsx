
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  getChurchAttendanceRecords,
  getChurchAttendanceSessions,
  type ChurchAttendanceRecord,
  type ChurchAttendanceSession,
  type ChurchAttendanceSessionFilters,
} from "../services/churchAttendance";

import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

import {
  getChurchRoleMinistries,
  type ChurchRoleMinistry,
} from "../services/churchRoles";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

interface SessionReport {
  session: ChurchAttendanceSession;
  records: ChurchAttendanceRecord[];
  present: number;
  late: number;
  absent: number;
  excused: number;
  recorded: number;
  attended: number;
  attendanceRate: number;
}

type ReportStatus = "all" | "draft" | "completed";

function getLocalDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getYearStart() {
  return `${new Date().getFullYear()}-01-01`;
}

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function formatPercentage(value: number) {
  return `${value.toFixed(1)}%`;
}

function sessionTypeLabel(value: string) {
  const labels: Record<string, string> = {
    sunday_service: "Sunday Service",
    midweek_service: "Midweek Service",
    special_service: "Special Service",
    prayer_meeting: "Prayer Meeting",
    ministry_meeting: "Ministry Meeting",
    conference: "Conference",
    other: "Other",
  };

  return labels[value] || value;
}

function buildSessionReport(
  session: ChurchAttendanceSession,
  records: ChurchAttendanceRecord[],
): SessionReport {
  const summary = {
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
  };

  records.forEach((record) => {
    summary[record.attendance_status] += 1;
  });

  const recorded = records.length;
  const attended = summary.present + summary.late;

  return {
    session,
    records,
    ...summary,
    recorded,
    attended,
    attendanceRate: recorded > 0 ? (attended / recorded) * 100 : 0,
  };
}

export default function AttendanceReportsSection({
  organizationId,
  showToast,
}: Props) {
  const today = getLocalDateString(new Date());

  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<ChurchRoleMinistry[]>([]);
  const [reports, setReports] = useState<SessionReport[]>([]);

  const [startDate, setStartDate] = useState(getYearStart());
  const [endDate, setEndDate] = useState(today);
  const [branchId, setBranchId] = useState("");
  const [ministryId, setMinistryId] = useState("");
  const [sessionStatus, setSessionStatus] =
    useState<ReportStatus>("completed");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  const branchName = useCallback(
    (id: string) =>
      branches.find((branch) => branch.id === id)?.name || "Branch",
    [branches],
  );

  const ministryName = useCallback(
    (id: string | null) =>
      id
        ? ministries.find((ministry) => ministry.id === id)?.name ||
          "Ministry"
        : "All ministries",
    [ministries],
  );

  const loadReports = useCallback(async () => {
    if (!organizationId) {
      setError("No organization is selected.");
      setLoading(false);
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      setError("The start date cannot be after the end date.");
      setReports([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const filters: ChurchAttendanceSessionFilters = {
        ...(branchId ? { branchId } : {}),
        ...(ministryId ? { ministryId } : {}),
        ...(sessionStatus !== "all" ? { status: sessionStatus } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      };

      const sessions = await getChurchAttendanceSessions(
        organizationId,
        filters,
      );

      const sessionReports = await Promise.all(
        sessions.map(async (session) => {
          const records = await getChurchAttendanceRecords(
            organizationId,
            session.id,
          );

          return buildSessionReport(session, records);
        }),
      );

      setReports(sessionReports);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load attendance reports.";

      setError(message);
      setReports([]);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }, [
    organizationId,
    startDate,
    endDate,
    branchId,
    ministryId,
    sessionStatus,
    notify,
  ]);

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      if (!organizationId) {
        setError("No organization is selected.");
        setLoading(false);
        return;
      }

      try {
        const [branchRows, ministryRows] = await Promise.all([
          getChurchBranches(organizationId),
          getChurchRoleMinistries(organizationId),
        ]);

        if (!active) return;

        setBranches(branchRows);
        setMinistries(ministryRows);
      } catch (err) {
        if (!active) return;

        const message =
          err instanceof Error
            ? err.message
            : "Unable to load report filters.";

        setError(message);
        setLoading(false);
      }
    }

    void loadOptions();

    return () => {
      active = false;
    };
  }, [organizationId]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const summary = useMemo(() => {
    const result = {
      sessions: reports.length,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      recorded: 0,
      attended: 0,
    };

    reports.forEach((report) => {
      result.present += report.present;
      result.late += report.late;
      result.absent += report.absent;
      result.excused += report.excused;
      result.recorded += report.recorded;
      result.attended += report.attended;
    });

    return {
      ...result,
      attendanceRate:
        result.recorded > 0
          ? (result.attended / result.recorded) * 100
          : 0,
    };
  }, [reports]);

  const handleReset = () => {
    setStartDate(getYearStart());
    setEndDate(getLocalDateString(new Date()));
    setBranchId("");
    setMinistryId("");
    setSessionStatus("completed");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Attendance Reports
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review attendance statistics and session summaries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReports()}
          disabled={loading}
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {loading ? "Refreshing..." : "Refresh report"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
        <h3 className="mb-4 font-semibold text-slate-900 dark:text-white">
          Report filters
        </h3>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Start date
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            End date
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Branch
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Ministry
            <select
              value={ministryId}
              onChange={(event) => setMinistryId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="">All ministries</option>
              {ministries.map((ministry) => (
                <option key={ministry.id} value={ministry.id}>
                  {ministry.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Session status
            <select
              value={sessionStatus}
              onChange={(event) =>
                setSessionStatus(event.target.value as ReportStatus)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="completed">Completed sessions</option>
              <option value="draft">Draft sessions</option>
              <option value="all">All sessions</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
          >
            Reset filters
          </button>

          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Apply filters
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Sessions", value: summary.sessions },
          { label: "Present", value: summary.present },
          { label: "Late", value: summary.late },
          { label: "Absent", value: summary.absent },
          { label: "Excused", value: summary.excused },
          { label: "Recorded", value: summary.recorded },
          { label: "Attended", value: summary.attended },
          {
            label: "Attendance rate",
            value: formatPercentage(summary.attendanceRate),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
          >
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {item.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Session-by-session breakdown
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Attendance rate is calculated from recorded statuses only.
            Present and late members count as attended.
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading attendance reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-medium text-slate-700 dark:text-slate-300">
              No attendance sessions found.
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try changing the date range or report filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Session</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Ministry</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Late</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">Excused</th>
                  <th className="px-4 py-3">Recorded</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {reports.map((report) => (
                  <tr key={report.session.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(report.session.session_date)}
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {report.session.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {sessionTypeLabel(report.session.session_type)}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {branchName(report.session.branch_id)}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {ministryName(report.session.ministry_id)}
                    </td>

                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {report.present}
                    </td>

                    <td className="px-4 py-3">{report.late}</td>
                    <td className="px-4 py-3">{report.absent}</td>
                    <td className="px-4 py-3">{report.excused}</td>
                    <td className="px-4 py-3">{report.recorded}</td>

                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {formatPercentage(report.attendanceRate)}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          report.session.status === "completed"
                            ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {report.session.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot className="bg-slate-50 font-semibold text-slate-900 dark:bg-slate-900 dark:text-white">
                <tr>
                  <td className="px-4 py-3" colSpan={4}>
                    Combined totals
                  </td>
                  <td className="px-4 py-3">{summary.present}</td>
                  <td className="px-4 py-3">{summary.late}</td>
                  <td className="px-4 py-3">{summary.absent}</td>
                  <td className="px-4 py-3">{summary.excused}</td>
                  <td className="px-4 py-3">{summary.recorded}</td>
                  <td className="px-4 py-3">
                    {formatPercentage(summary.attendanceRate)}
                  </td>
                  <td className="px-4 py-3">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Report period: {startDate ? displayDate(startDate) : "All dates"} to{" "}
        {endDate ? displayDate(endDate) : "All dates"}. Combined totals count
        attendance records across sessions; a member attending multiple
        sessions is counted once per session.
      </p>
    </div>
  );
}
