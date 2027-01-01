import { useCallback, useMemo, useState } from "react";
import { computeAttendanceCounts } from "../engine";
import type {
  AcademicTerm,
  AttendanceSession,
  AttendanceStatus,
  SchoolClass,
  SchoolRole,
  StudentRecord,
} from "../types";

export interface DailyAttendanceViewProps {
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  students: readonly StudentRecord[];
  attendanceSessions: readonly AttendanceSession[];
  userRole: SchoolRole;
  recordedByLabel?: string;
  onSaveAttendanceSession: (session: AttendanceSession) => void;
}

const STATUS_OPTIONS: readonly AttendanceStatus[] = [
  "present",
  "absent",
  "late",
  "excused",
];

export default function DailyAttendanceView({
  terms,
  classes,
  students,
  attendanceSessions,
  userRole,
  recordedByLabel = "staff",
  onSaveAttendanceSession,
}: DailyAttendanceViewProps) {
  const canRecord = ["owner", "manager", "teacher"].includes(userRole);

  const defaultTermId =
    terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? "term-current";
  const [selectedTermId, setSelectedTermId] = useState(defaultTermId);
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id ?? "",
  );
  const [attendanceDate, setAttendanceDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [noteOverrides, setNoteOverrides] = useState<Record<string, string>>(
    {},
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const classStudents = useMemo(
    () =>
      students.filter(
        (stu) => stu.classId === selectedClassId && stu.status === "active",
      ),
    [students, selectedClassId],
  );

  const existingSession = useMemo(
    () =>
      attendanceSessions.find(
        (s) =>
          s.termId === selectedTermId &&
          s.classId === selectedClassId &&
          s.date === attendanceDate,
      ),
    [attendanceSessions, selectedTermId, selectedClassId, attendanceDate],
  );

  const getStudentStatus = useCallback((studentId: string): AttendanceStatus => {
    const key = `${selectedTermId}:${selectedClassId}:${attendanceDate}:${studentId}`;
    if (statusOverrides[key]) return statusOverrides[key];
    const savedEntry = existingSession?.entries.find(
      (e) => e.studentId === studentId,
    );
    return savedEntry?.status ?? "present";
  }, [attendanceDate, existingSession, selectedClassId, selectedTermId, statusOverrides]);

  const getStudentNote = (studentId: string): string => {
    const key = `${selectedTermId}:${selectedClassId}:${attendanceDate}:${studentId}`;
    if (key in noteOverrides) return noteOverrides[key];
    const savedEntry = existingSession?.entries.find(
      (e) => e.studentId === studentId,
    );
    return savedEntry?.note ?? "";
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    const key = `${selectedTermId}:${selectedClassId}:${attendanceDate}:${studentId}`;
    setStatusOverrides((prev) => ({ ...prev, [key]: status }));
  };

  const setStudentNote = (studentId: string, note: string) => {
    const key = `${selectedTermId}:${selectedClassId}:${attendanceDate}:${studentId}`;
    setNoteOverrides((prev) => ({ ...prev, [key]: note }));
  };

  const markAllPresent = () => {
    if (!canRecord) return;
    const next: Record<string, AttendanceStatus> = { ...statusOverrides };
    for (const stu of classStudents) {
      const key = `${selectedTermId}:${selectedClassId}:${attendanceDate}:${stu.id}`;
      next[key] = "present";
    }
    setStatusOverrides(next);
  };

  const summaryCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    for (const stu of classStudents) {
      const st = getStudentStatus(stu.id);
      if (st === "present") present += 1;
      else if (st === "absent") absent += 1;
      else if (st === "late") late += 1;
      else if (st === "excused") excused += 1;
    }
    return { present, absent, late, excused };
  }, [classStudents, getStudentStatus]);

  const handleSaveRollCall = () => {
    if (!canRecord || !selectedClassId) return;

    const session: AttendanceSession = {
      id:
        existingSession?.id ??
        `att-${selectedTermId}-${selectedClassId}-${attendanceDate}`,
      termId: selectedTermId,
      classId: selectedClassId,
      date: attendanceDate,
      recordedBy: recordedByLabel,
      entries: classStudents.map((stu) => ({
        studentId: stu.id,
        status: getStudentStatus(stu.id),
        note: getStudentNote(stu.id).trim() || undefined,
      })),
    };

    onSaveAttendanceSession(session);
    setFeedback(
      `Saved roll call for ${classStudents.length} student(s) on ${attendanceDate}.`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Daily Class Roll Call</h2>
          <p className="text-xs opacity-75">
            Present: {summaryCounts.present} • Absent: {summaryCounts.absent} •
            Late: {summaryCounts.late} • Excused: {summaryCounts.excused}
          </p>
        </div>
        {canRecord && classStudents.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Mark All Present
            </button>
            <button
              type="button"
              onClick={handleSaveRollCall}
              className="rounded bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Save Attendance
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3 dark:border-slate-800">
        <div>
          <label className="block text-xs font-medium mb-1">Term</label>
          <select
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.academicYear} — {t.termName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Class</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.stream ? ` (${c.stream})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Date</label>
          <input
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-2.5">Student</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">Term Rate</th>
              <th className="p-2.5">Note</th>
            </tr>
          </thead>
          <tbody>
            {classStudents.map((stu) => {
              const currentStatus = getStudentStatus(stu.id);
              const termStats = computeAttendanceCounts(
                attendanceSessions,
                stu.id,
                selectedTermId,
              );

              return (
                <tr
                  key={stu.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-2.5">
                    <div className="font-medium">{stu.fullName}</div>
                    <div className="text-xs opacity-70">{stu.admissionNumber}</div>
                  </td>
                  <td className="p-2.5">
                    <div className="flex flex-wrap gap-1">
                      {STATUS_OPTIONS.map((opt) => {
                        const active = currentStatus === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={!canRecord}
                            onClick={() => setStudentStatus(stu.id, opt)}
                            className={`rounded px-2.5 py-1 text-xs capitalize ${
                              active
                                ? "bg-blue-600 font-semibold text-white"
                                : "border hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-2.5 text-xs font-medium">
                    {termStats.attendanceRatePercent}%
                  </td>
                  <td className="p-2.5">
                    <input
                      type="text"
                      disabled={!canRecord}
                      placeholder="Optional note..."
                      value={getStudentNote(stu.id)}
                      onChange={(e) => setStudentNote(stu.id, e.target.value)}
                      className="w-40 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </td>
                </tr>
              );
            })}
            {classStudents.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-sm opacity-70">
                  No active students in the selected class.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
