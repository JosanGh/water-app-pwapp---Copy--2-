
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  completeChurchAttendanceSession,
  createChurchAttendanceRecord,
  createChurchAttendanceSession,
  deleteChurchAttendanceRecord,
  getChurchAttendanceRecords,
  getChurchAttendanceSessions,
  getEligibleChurchAttendanceMembers,
  updateChurchAttendanceRecord,
  updateChurchAttendanceSession,
  type ChurchAttendanceRecord,
  type ChurchAttendanceSession,
  type ChurchAttendanceSessionType,
  type ChurchAttendanceStatus,
} from "../services/churchAttendance";

import {
  getChurchBranches,
  type ChurchBranch,
  type ChurchMember,
} from "../services/churchMembers";

import {
  getChurchRoleMinistries,
  type ChurchRoleMinistry,
} from "../services/churchRoles";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

const SESSION_TYPES: {
  value: ChurchAttendanceSessionType;
  label: string;
}[] = [
  { value: "sunday_service", label: "Sunday Service" },
  { value: "midweek_service", label: "Midweek Service" },
  { value: "special_service", label: "Special Service" },
  { value: "prayer_meeting", label: "Prayer Meeting" },
  { value: "ministry_meeting", label: "Ministry Meeting" },
  { value: "conference", label: "Conference" },
  { value: "other", label: "Other" },
];

const ATTENDANCE_STATUSES: {
  value: ChurchAttendanceStatus;
  label: string;
}[] = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

const EMPTY_FORM = {
  branch_id: "",
  ministry_id: "",
  session_date: new Date().toISOString().slice(0, 10),
  session_type: "sunday_service" as ChurchAttendanceSessionType,
  title: "",
  description: "",
  notes: "",
};

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function memberName(member: ChurchMember) {
  return [
    member.first_name,
    member.other_names,
    member.last_name,
  ]
    .filter(Boolean)
    .join(" ");
}

export default function AttendanceEntrySection({
  organizationId,
  showToast,
}: Props) {
  const [sessions, setSessions] = useState<ChurchAttendanceSession[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<ChurchRoleMinistry[]>([]);
  const [members, setMembers] = useState<ChurchMember[]>([]);
  const [records, setRecords] = useState<ChurchAttendanceRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState("");

  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sessionFilter, setSessionFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  const selectedSession = useMemo(
    () => sessions.find((session) => session.id === selectedSessionId) || null,
    [sessions, selectedSessionId],
  );

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setError("No organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [sessionRows, branchRows, ministryRows] = await Promise.all([
        getChurchAttendanceSessions(organizationId),
        getChurchBranches(organizationId),
        getChurchRoleMinistries(organizationId),
      ]);

      setSessions(sessionRows);
      setBranches(branchRows);
      setMinistries(ministryRows);

      setSelectedSessionId((current) => {
        if (current && sessionRows.some((row) => row.id === current)) {
          return current;
        }

        return sessionRows[0]?.id || "";
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load attendance data.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const loadSessionDetails = useCallback(
    async (session: ChurchAttendanceSession) => {
      if (!organizationId) return;

      setLoadingMembers(true);
      setError("");

      try {
        const [memberRows, recordRows] = await Promise.all([
          getEligibleChurchAttendanceMembers(
            organizationId,
            session.branch_id,
            session.session_date,
          ),
          getChurchAttendanceRecords(organizationId, session.id),
        ]);

        setMembers(memberRows);
        setRecords(recordRows);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to load session attendance.";

        setError(message);
        setMembers([]);
        setRecords([]);
      } finally {
        setLoadingMembers(false);
      }
    },
    [organizationId],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (selectedSession) {
      void loadSessionDetails(selectedSession);
    } else {
      setMembers([]);
      setRecords([]);
    }
  }, [selectedSession, loadSessionDetails]);

  const updateField = (
    field: keyof typeof EMPTY_FORM,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleCreateSession = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) return;

    if (!form.branch_id) {
      setError("Please select a branch.");
      return;
    }

    if (!form.title.trim()) {
      setError("Session title is required.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const created = await createChurchAttendanceSession(
        organizationId,
        {
          branchId: form.branch_id,
          ministryId: form.ministry_id || null,
          sessionDate: form.session_date,
          sessionType: form.session_type,
          title: form.title,
          description: form.description,
          notes: form.notes,
        },
      );

      setForm({
        ...EMPTY_FORM,
        session_date: new Date().toISOString().slice(0, 10),
      });

      setShowForm(false);

      await loadData();
      setSelectedSessionId(created.id);

      notify("Attendance session created successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to create attendance session.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAttendanceChange = async (
    member: ChurchMember,
    status: ChurchAttendanceStatus,
  ) => {
    if (!organizationId || !selectedSession) return;
    if (selectedSession.status !== "draft") return;

    const existing = records.find(
      (record) => record.member_id === member.id,
    );

    if (
      existing &&
      existing.attendance_status === status
    ) {
      return;
    }

    setSavingMemberId(member.id);
    setError("");

    try {
      if (existing) {
        await updateChurchAttendanceRecord(
          organizationId,
          existing.id,
          { attendanceStatus: status },
        );
      } else {
        await createChurchAttendanceRecord(
          organizationId,
          selectedSession.id,
          {
            memberId: member.id,
            attendanceStatus: status,
          },
        );
      }

      const updatedRecords = await getChurchAttendanceRecords(
        organizationId,
        selectedSession.id,
      );

      setRecords(updatedRecords);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save attendance.";

      setError(message);
      notify(message, "error");
    } finally {
      setSavingMemberId("");
    }
  };

  const handleDeleteRecord = async (
    record: ChurchAttendanceRecord,
  ) => {
    if (!organizationId || !selectedSession) return;
    if (selectedSession.status !== "draft") return;

    const confirmed = window.confirm(
      "Remove this attendance record? The member will become unrecorded for this session.",
    );

    if (!confirmed) return;

    setSavingMemberId(record.member_id);
    setError("");

    try {
      await deleteChurchAttendanceRecord(
        organizationId,
        record.id,
      );

      setRecords((current) =>
        current.filter((item) => item.id !== record.id),
      );

      notify("Attendance record removed.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to remove attendance record.";

      setError(message);
      notify(message, "error");
    } finally {
      setSavingMemberId("");
    }
  };

  const handleCompleteSession = async () => {
    if (!organizationId || !selectedSession) return;

    if (selectedSession.status !== "draft") return;

    const confirmed = window.confirm(
      "Complete this attendance session? Once completed, its records cannot be changed.",
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      await completeChurchAttendanceSession(
        organizationId,
        selectedSession.id,
      );

      await loadData();
      notify("Attendance session completed and locked.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to complete attendance session.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSessionTitle = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !selectedSession) return;
    if (selectedSession.status !== "draft") return;

    const title = window.prompt(
      "Enter the session title:",
      selectedSession.title,
    );

    if (title === null || !title.trim()) return;

    setSaving(true);
    setError("");

    try {
      await updateChurchAttendanceSession(
        organizationId,
        selectedSession.id,
        { title },
      );

      await loadData();
      notify("Session title updated.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to update session title.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const branchName = useCallback(
    (branchId: string) =>
      branches.find((branch) => branch.id === branchId)?.name || "Branch",
    [branches],
  );

  const ministryName = useCallback(
    (ministryId: string | null) =>
      ministryId
        ? ministries.find((ministry) => ministry.id === ministryId)?.name ||
          "Ministry"
        : "All ministries",
    [ministries],
  );

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return members.filter((member) => {
      const searchable = [
        member.first_name,
        member.other_names,
        member.last_name,
        member.member_number,
        member.phone,
        member.email,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return !query || searchable.includes(query);
    });
  }, [members, search]);

  const summary = useMemo(() => {
    const result = {
      total: records.length,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      unrecorded: Math.max(members.length - records.length, 0),
    };

    records.forEach((record) => {
      result[record.attendance_status] += 1;
    });

    return result;
  }, [records, members]);

  const recordForMember = (memberId: string) =>
    records.find((record) => record.member_id === memberId);

  const filteredSessions = useMemo(() => {
    if (sessionFilter === "all") return sessions;

    return sessions.filter(
      (session) => session.status === sessionFilter,
    );
  }, [sessions, sessionFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Attendance Entry
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create attendance sessions and record member attendance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setShowForm((current) => !current);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {showForm ? "Close form" : "New attendance session"}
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

      {showForm && (
        <form
          onSubmit={handleCreateSession}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800"
        >
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Create attendance session
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch *
              <select
                required
                value={form.branch_id}
                onChange={(event) =>
                  updateField("branch_id", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="">Select branch</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Ministry (optional)
              <select
                value={form.ministry_id}
                onChange={(event) =>
                  updateField("ministry_id", event.target.value)
                }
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
              Session date *
              <input
                type="date"
                required
                value={form.session_date}
                onChange={(event) =>
                  updateField("session_date", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Session type *
              <select
                required
                value={form.session_type}
                onChange={(event) =>
                  updateField("session_type", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                {SESSION_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
              Session title *
              <input
                required
                maxLength={200}
                value={form.title}
                onChange={(event) =>
                  updateField("title", event.target.value)
                }
                placeholder="e.g. Sunday Morning Service"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Description
              <textarea
                rows={2}
                maxLength={4000}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Notes
              <textarea
                rows={2}
                maxLength={4000}
                value={form.notes}
                onChange={(event) =>
                  updateField("notes", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Creating..." : "Create session"}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Present", value: summary.present },
          { label: "Late", value: summary.late },
          { label: "Absent", value: summary.absent },
          { label: "Unrecorded", value: summary.unrecorded },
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="min-w-0 flex-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          Select session
          <select
            value={selectedSessionId}
            onChange={(event) => setSelectedSessionId(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          >
            <option value="">Select attendance session</option>
            {filteredSessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.title} — {displayDate(session.session_date)} (
                {session.status})
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Session status
          <select
            value={sessionFilter}
            onChange={(event) => setSessionFilter(event.target.value)}
            className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          >
            <option value="all">All sessions</option>
            <option value="draft">Draft only</option>
            <option value="completed">Completed only</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => void loadData()}
          className="self-end rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
        >
          Refresh
        </button>
      </div>

      {selectedSession && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  {selectedSession.title}
                </h3>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    selectedSession.status === "completed"
                      ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                      : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                  }`}
                >
                  {selectedSession.status === "completed"
                    ? "Completed"
                    : "Draft"}
                </span>
              </div>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {branchName(selectedSession.branch_id)} ·{" "}
                {ministryName(selectedSession.ministry_id)} ·{" "}
                {displayDate(selectedSession.session_date)}
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {SESSION_TYPES.find(
                  (item) => item.value === selectedSession.session_type,
                )?.label || selectedSession.session_type}
              </p>
            </div>

            {selectedSession.status === "draft" && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateSessionTitle({
                      preventDefault: () => {},
                    } as React.FormEvent<HTMLFormElement>)
                  }
                  disabled={saving}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                >
                  Edit title
                </button>

                <button
                  type="button"
                  onClick={() => void handleCompleteSession()}
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? "Processing..." : "Complete session"}
                </button>
              </div>
            )}
          </div>

          {selectedSession.description && (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              {selectedSession.description}
            </p>
          )}
        </div>
      )}

      {selectedSession && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              placeholder="Search member name, number or contact..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
            />

            <button
              type="button"
              onClick={() => void loadSessionDetails(selectedSession)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
            >
              Refresh members
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            {loadingMembers ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading eligible members and attendance...
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No eligible members found for this session.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Member number</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Attendance status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {filteredMembers.map((member) => {
                      const record = recordForMember(member.id);
                      const status = record?.attendance_status || "";

                      return (
                        <tr key={member.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {memberName(member)}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {member.member_number}
                          </td>

                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {member.phone || member.email || "—"}
                          </td>

                          <td className="px-4 py-3">
                            <select
                              aria-label={`Attendance status for ${memberName(member)}`}
                              value={status}
                              disabled={
                                selectedSession.status !== "draft" ||
                                savingMemberId === member.id
                              }
                              onChange={(event) =>
                                void handleAttendanceChange(
                                  member,
                                  event.target.value as ChurchAttendanceStatus,
                                )
                              }
                              className="max-w-[190px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                            >
                              <option value="">Not recorded</option>
                              {ATTENDANCE_STATUSES.map((item) => (
                                <option
                                  key={item.value}
                                  value={item.value}
                                >
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="px-4 py-3">
                            {record && selectedSession.status === "draft" && (
                              <button
                                type="button"
                                disabled={savingMemberId === member.id}
                                onClick={() => void handleDeleteRecord(record)}
                                className="text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-50 dark:text-red-400"
                              >
                                {savingMemberId === member.id
                                  ? "Saving..."
                                  : "Remove"}
                              </button>
                            )}

                            {savingMemberId === member.id && (
                              <span className="ml-2 text-xs text-slate-400">
                                Saving...
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {!loading && sessions.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
          <p className="font-medium text-slate-700 dark:text-slate-300">
            No attendance sessions yet.
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create a session to begin recording attendance.
          </p>
        </div>
      )}

      {selectedSession && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Recorded: {summary.total} of {members.length} eligible members.
          {" "}Present: {summary.present}, Late: {summary.late}, Absent:{" "}
          {summary.absent}, Excused: {summary.excused}, Unrecorded:{" "}
          {summary.unrecorded}.
        </p>
      )}
    </div>
  );
}
