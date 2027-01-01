import { useMemo, useState } from "react";
import type { AcademicTerm, AttendanceSession, SchoolClass, StudentRecord } from "../types";

function downloadCsv(filename: string, rows: string[][]) {
  const text = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

export default function AttendanceReportsView({ terms, classes, students, sessions }: {
  terms: readonly AcademicTerm[]; classes: readonly SchoolClass[]; students: readonly StudentRecord[]; sessions: readonly AttendanceSession[];
}) {
  const [termId, setTermId] = useState(terms.find((term) => term.isCurrent)?.id || terms[0]?.id || "");
  const [classId, setClassId] = useState("all");
  const rows = useMemo(() => {
    const scopedSessions = sessions.filter((session) => (!termId || session.termId === termId) && (classId === "all" || session.classId === classId));
    const scopedStudents = students.filter((student) => student.status === "active" && (classId === "all" || student.classId === classId));
    return scopedStudents.map((student) => {
      const entries = scopedSessions.flatMap((session) => session.entries.filter((entry) => entry.studentId === student.id));
      const present = entries.filter((entry) => entry.status === "present").length;
      const late = entries.filter((entry) => entry.status === "late").length;
      const absent = entries.filter((entry) => entry.status === "absent").length;
      const excused = entries.filter((entry) => entry.status === "excused").length;
      const rate = entries.length ? Math.round(((present + late * 0.5) / entries.length) * 100) : 0;
      return { student, present, late, absent, excused, marked: entries.length, rate };
    }).sort((a, b) => a.rate - b.rate || a.student.fullName.localeCompare(b.student.fullName));
  }, [sessions, students, termId, classId]);
  const totals = rows.reduce((acc, row) => ({ present: acc.present + row.present, late: acc.late + row.late, absent: acc.absent + row.absent, excused: acc.excused + row.excused, marked: acc.marked + row.marked }), { present: 0, late: 0, absent: 0, excused: 0, marked: 0 });
  const average = rows.length ? Math.round(rows.reduce((sum, row) => sum + row.rate, 0) / rows.length) : 0;
  const exportRows = () => downloadCsv("school-attendance-report.csv", [["Admission ID", "Student", "Class", "Present", "Late", "Absent", "Excused", "Attendance %"], ...rows.map((row) => [row.student.admissionNumber, row.student.fullName, classes.find((item) => item.id === row.student.classId)?.name || "Unassigned", String(row.present), String(row.late), String(row.absent), String(row.excused), String(row.rate)])]);
  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Attendance reports</h2><p className="mt-1 text-sm opacity-70">Term summaries by student, class, and attendance status.</p></div><button type="button" onClick={exportRows} disabled={!rows.length} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Export CSV</button></header>
    <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"><label className="text-xs font-medium">Academic term<select value={termId} onChange={(e) => setTermId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{terms.map((term) => <option key={term.id} value={term.id}>{term.academicYear} · {term.termName}</option>)}</select></label><label className="text-xs font-medium">Class<select value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="all">All classes</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[["Average attendance", `${average}%`], ["Marked records", totals.marked], ["Present", totals.present], ["Late", totals.late], ["Absent", totals.absent]].map(([label, value]) => <article key={String(label)} className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p></article>)}</div>
    <div className="overflow-x-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-xs uppercase opacity-65 dark:border-slate-800"><th className="p-3">Student</th><th className="p-3">Class</th><th className="p-3">Present</th><th className="p-3">Late</th><th className="p-3">Absent</th><th className="p-3">Excused</th><th className="p-3">Marked</th><th className="p-3">Rate</th></tr></thead><tbody>{rows.map((row) => <tr key={row.student.id} className="border-b last:border-0 dark:border-slate-800"><td className="p-3"><span className="font-medium">{row.student.fullName}</span><span className="ml-2 text-xs opacity-60">{row.student.admissionNumber}</span></td><td className="p-3">{classes.find((item) => item.id === row.student.classId)?.name || "Unassigned"}</td><td className="p-3">{row.present}</td><td className="p-3">{row.late}</td><td className="p-3">{row.absent}</td><td className="p-3">{row.excused}</td><td className="p-3">{row.marked}</td><td className="p-3 font-semibold">{row.rate}%</td></tr>)}{rows.length === 0 && <tr><td colSpan={8} className="p-10 text-center opacity-65">No attendance records match these filters.</td></tr>}</tbody></table></div>
  </section>;
}
