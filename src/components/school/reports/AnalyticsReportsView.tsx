import { useMemo, useState } from "react";
import {
  calculateStudentFeeSummary,
  computeAttendanceCounts,
  computeClassRankings,
  computeWeightedSubjectPercent,
  convertFromGhs,
  formatCurrencyAmount,
  getGradingSchemeForStage,
  resolveGradeBand,
  roundMoney,
} from "../engine";
import type { SchoolRole, SchoolState } from "../types";

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AnalyticsReportsView({ schoolState, userRole }: {
  schoolState: SchoolState;
  userRole: SchoolRole;
}) {
  const [termId, setTermId] = useState(() => schoolState.terms.find((term) => term.isCurrent)?.id || schoolState.terms[0]?.id || "");
  const term = schoolState.terms.find((item) => item.id === termId);
  const canViewFinance = ["owner", "manager", "cashier"].includes(userRole);
  const activeStudents = schoolState.students.filter((student) => student.status === "active");
  const classMap = useMemo(() => new Map(schoolState.classes.map((item) => [item.id, item])), [schoolState.classes]);
  const subjectMap = useMemo(() => new Map(schoolState.subjects.map((item) => [item.id, item])), [schoolState.subjects]);
  const scheme = schoolState.settings.gradingSchemes.find((item) => item.id === schoolState.settings.activeGradingSchemeId) || schoolState.settings.gradingSchemes[0];
  const attendance = useMemo(() => activeStudents.map((student) => ({ student, summary: computeAttendanceCounts(schoolState.attendanceSessions, student.id, termId) })), [activeStudents, schoolState.attendanceSessions, termId]);
  const termAttendanceSessions = schoolState.attendanceSessions.filter((session) => session.termId === termId).length;
  const averageAttendance = termAttendanceSessions && attendance.length ? Math.round(attendance.reduce((sum, row) => sum + row.summary.attendanceRatePercent, 0) / attendance.length) : 0;
  const termScores = schoolState.scores.filter((score) => score.termId === termId);
  const scorePercents = termScores.filter((score) => classMap.get(score.classId)?.stage !== "creche_kg").map((score) => computeWeightedSubjectPercent(score, getGradingSchemeForStage(schoolState.settings.gradingSchemes, schoolState.settings.activeGradingSchemeId, classMap.get(score.classId)?.stage || "primary"), subjectMap.get(score.subjectId)));
  const averageScore = scorePercents.length ? Math.round((scorePercents.reduce((sum, value) => sum + value, 0) / scorePercents.length) * 10) / 10 : 0;
  const performance = schoolState.classes.map((schoolClass) => {
    const ids = activeStudents.filter((student) => student.classId === schoolClass.id).map((student) => student.id);
    const classScheme = getGradingSchemeForStage(schoolState.settings.gradingSchemes, schoolState.settings.activeGradingSchemeId, schoolClass.stage);
    const rankings = scheme ? computeClassRankings(ids, schoolState.scores, termId, schoolClass.id, classScheme, schoolState.subjects).filter((entry) => entry.subjectCount > 0) : [];
    const average = rankings.length ? Math.round((rankings.reduce((sum, item) => sum + item.averagePercent, 0) / rankings.length) * 10) / 10 : 0;
    const roll = attendance.filter((row) => row.student.classId === schoolClass.id);
    return { schoolClass, average, studentsWithScores: rankings.length, attendance: termAttendanceSessions && roll.length ? Math.round(roll.reduce((sum, row) => sum + row.summary.attendanceRatePercent, 0) / roll.length) : 0 };
  }).filter((row) => row.studentsWithScores > 0 || activeStudents.some((student) => student.classId === row.schoolClass.id));
  const payments = schoolState.feePayments.filter((payment) => payment.termId === termId && !payment.voided);
  const collectedGhs = roundMoney(payments.reduce((sum, payment) => sum + payment.amountGhs, 0));
  const feeBalances = activeStudents.map((student) => calculateStudentFeeSummary(student, classMap.get(student.classId), schoolState.feeStructures, schoolState.feePayments, termId));
  const balanceGhs = roundMoney(feeBalances.reduce((sum, summary) => sum + summary.balanceGhs, 0));
  const termExpenses = term ? schoolState.expenses.filter((expense) => expense.date >= term.startDate && expense.date <= term.endDate) : [];
  const expensesGhs = roundMoney(termExpenses.reduce((sum, expense) => sum + expense.amountGhs, 0));
  const displayMoney = (amountGhs: number) => formatCurrencyAmount(convertFromGhs(amountGhs, schoolState.settings.defaultCurrency, schoolState.settings.currencies), schoolState.settings.defaultCurrency, schoolState.settings.currencies);
  const exportRows = [
    ["Admission ID", "Student", "Class", "Attendance %", "Average assessment / proficiency", ...(canViewFinance ? ["Fee balance GHS"] : [])],
    ...activeStudents.map((student) => {
      const marks = termScores.filter((score) => score.studentId === student.id);
      const studentClass = classMap.get(student.classId);
      const studentScheme = getGradingSchemeForStage(schoolState.settings.gradingSchemes, schoolState.settings.activeGradingSchemeId, studentClass?.stage || "primary");
      const avg = marks.length ? marks.reduce((sum, score) => sum + computeWeightedSubjectPercent(score, studentScheme, subjectMap.get(score.subjectId)), 0) / marks.length : 0;
      const roll = attendance.find((row) => row.student.id === student.id)?.summary.attendanceRatePercent ?? 0;
      const fees = calculateStudentFeeSummary(student, classMap.get(student.classId), schoolState.feeStructures, schoolState.feePayments, termId).balanceGhs;
      return [student.admissionNumber, student.fullName, studentClass?.name || "Unassigned", `${roll}%`, marks.length ? studentScheme.mode === "proficiency" ? resolveGradeBand(avg, studentScheme)?.label || "" : `${avg.toFixed(1)}%` : "", ...(canViewFinance ? [fees.toFixed(2)] : [])];
    }),
  ];

  const metric = (label: string, value: string | number, detail: string, tone: string) => <article className="rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-semibold uppercase tracking-wider opacity-60">{label}</p><p className={`mt-2 text-3xl font-bold tracking-tight ${tone}`}>{value}</p><p className="mt-1 text-xs opacity-65">{detail}</p></article>;
  const bar = (label: string, value: number, detail: string, color: string) => {
    const isKgClass = schoolState.classes.some((item) => item.name === label && item.stage === "creche_kg");
    const displayDetail = isKgClass && detail.includes("scored") ? `Qualitative levels · ${detail.split("·").at(-1)?.trim()}` : detail;
    return <div key={label} className="space-y-1.5"><div className="flex items-center justify-between gap-3 text-xs"><span className="truncate font-medium">{label}</span><span className="shrink-0 tabular-nums">{displayDetail}</span></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div></div>;
  };

  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Analytics & Reports</h2><p className="mt-1 text-sm opacity-70">A term scoped view of attendance, assessment progress, and school finances.</p></div><button type="button" disabled={!term || !activeStudents.length} onClick={() => downloadCsv(`school-analytics-${term?.academicYear || "term"}.csv`, exportRows)} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Export student report</button></header>
    {schoolState.terms.length === 0 ? <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30">Add an academic term before analytics can be grouped by term.</div> : <label className="block max-w-sm text-xs font-medium">Academic term<select value={termId} onChange={(event) => setTermId(event.target.value)} className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900">{schoolState.terms.map((item) => <option key={item.id} value={item.id}>{item.academicYear} · {item.termName}</option>)}</select></label>}
    <div className={`grid gap-3 sm:grid-cols-2 ${canViewFinance ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {metric("Active students", activeStudents.length, "Currently enrolled", "text-cyan-800 dark:text-cyan-200")}
      {metric("Average attendance", termAttendanceSessions ? `${averageAttendance}%` : "—", termAttendanceSessions ? `${termAttendanceSessions} roll-call session(s)` : "No roll-call sessions recorded", "text-violet-700 dark:text-violet-300")}
      {metric("Average assessment", scorePercents.length ? `${averageScore}%` : "Qualitative", `${termScores.length} score record(s); KG uses proficiency levels`, "text-blue-700 dark:text-blue-300")}
      {canViewFinance && metric("Fees collected", displayMoney(collectedGhs), `Outstanding balance ${displayMoney(balanceGhs)}`, "text-emerald-700 dark:text-emerald-300")}
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h3 className="font-semibold">Class performance</h3><p className="mb-4 mt-1 text-xs opacity-65">Average weighted score from assessments entered for this term.</p><div className="space-y-4">{performance.map((row) => bar(row.schoolClass.name, row.average, row.studentsWithScores ? `${row.average}% · ${row.studentsWithScores} scored` : "No scores", "bg-cyan-600"))}{performance.length === 0 && <p className="rounded-xl border border-dashed p-5 text-center text-sm opacity-60">Add classes and assessment scores to see performance.</p>}</div></section>
      <section className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h3 className="font-semibold">Attendance by class</h3><p className="mb-4 mt-1 text-xs opacity-65">Average attendance rate for currently enrolled students.</p><div className="space-y-4">{performance.map((row) => bar(row.schoolClass.name, row.attendance, `${row.attendance}%`, "bg-violet-500"))}{performance.length === 0 && <p className="rounded-xl border border-dashed p-5 text-center text-sm opacity-60">Add classes and record attendance to see this report.</p>}</div></section>
    </div>
    {canViewFinance && <section className="grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">Fees collected</p><p className="mt-1 text-lg font-bold">{displayMoney(collectedGhs)}</p></article><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">Outstanding fees</p><p className="mt-1 text-lg font-bold">{displayMoney(balanceGhs)}</p></article><article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs opacity-65">Expenses in term date range</p><p className="mt-1 text-lg font-bold">{displayMoney(expensesGhs)}</p><p className="text-[11px] opacity-60">Expense records do not have a term field; totals use the term dates.</p></article></section>}
    <p className="text-[11px] opacity-55">Reports reflect records saved in this School workspace. Assessment averages use the configured active grading scheme and available score records.</p>
  </section>;
}
