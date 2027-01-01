import { useMemo, useState } from "react";
import { computeWeightedSubjectPercent, getGradingSchemeForStage, resolveGradeBand } from "../engine";
import type { AcademicTerm, GradingScheme, SchoolClass, SchoolSubject, StudentRecord, StudentScoreRecord } from "../types";

function exportCsv(filename: string, rows: string[][]) {
  const body = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}

export default function ClassBroadsheetView({ terms, classes, students, subjects, scores, scheme, schemes = [scheme], activeGradingSchemeId = scheme.id }: {
  terms: readonly AcademicTerm[]; classes: readonly SchoolClass[]; students: readonly StudentRecord[];
  subjects: readonly SchoolSubject[]; scores: readonly StudentScoreRecord[]; scheme: GradingScheme;
  schemes?: GradingScheme[]; activeGradingSchemeId?: string;
}) {
  const [termId, setTermId] = useState(terms.find((term) => term.isCurrent)?.id || terms[0]?.id || "");
  const [classId, setClassId] = useState(classes[0]?.id || "");
  const currentClass = classes.find((item) => item.id === classId);
  const classScheme = currentClass ? getGradingSchemeForStage(schemes, activeGradingSchemeId, currentClass.stage) : scheme;
  const showPercent = classScheme.mode !== "proficiency";
  const classSubjects = useMemo(() => {
    const selected = classes.find((item) => item.id === classId);
    return subjects.filter((subject) => !selected || subject.stages.includes(selected.stage));
  }, [subjects, classes, classId]);
  const classStudents = students.filter((student) => student.status === "active" && student.classId === classId);
  const rows = classStudents.map((student) => {
    const marks = classSubjects.map((subject) => {
      const record = scores.find((score) => score.termId === termId && score.classId === classId && score.studentId === student.id && score.subjectId === subject.id);
      return record ? computeWeightedSubjectPercent(record, classScheme, subject) : null;
    });
    const entered = marks.filter((mark): mark is number => mark !== null);
    const average = entered.length ? entered.reduce((sum, mark) => sum + mark, 0) / entered.length : null;
    return { student, marks, average };
  }).sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.student.fullName.localeCompare(b.student.fullName));
  const gradeFor = (mark: number) => resolveGradeBand(mark, classScheme)?.code || "";
  const csvRows = [["Position", "Admission ID", "Student", ...classSubjects.map((subject) => subject.code), ...(showPercent ? ["Average %"] : []), "Grade"], ...rows.map((row, index) => [row.average === null || !showPercent ? "" : String(index + 1), row.student.admissionNumber, row.student.fullName, ...row.marks.map((mark) => mark === null ? "" : showPercent ? `${mark.toFixed(1)}%` : gradeFor(mark)), ...(showPercent ? [row.average === null ? "" : `${row.average.toFixed(1)}%`] : []), row.average === null ? "" : gradeFor(row.average)])];
  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Class broadsheet</h2><p className="mt-1 text-sm opacity-70">Compare subject results and class standings for the selected term.</p></div><button type="button" onClick={() => exportCsv("class-broadsheet.csv", csvRows)} disabled={!rows.length || !classSubjects.length} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Export CSV</button></header>
    <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"><label className="text-xs font-medium">Term<select value={termId} onChange={(e) => setTermId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{terms.map((term) => <option key={term.id} value={term.id}>{term.academicYear} · {term.termName}</option>)}</select></label><label className="text-xs font-medium">Class<select value={classId} onChange={(e) => setClassId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{classes.map((item) => <option key={item.id} value={item.id}>{item.name}{item.stream ? ` · ${item.stream}` : ""}</option>)}</select></label></div>
    <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-lg border px-3 py-2">Students: <b>{rows.length}</b></span><span className="rounded-lg border px-3 py-2">Subjects: <b>{classSubjects.length}</b></span><span className="rounded-lg border px-3 py-2">Grading: <b>{classScheme.name}</b></span><span className="rounded-lg border px-3 py-2">Scores entered: <b>{rows.reduce((n, row) => n + row.marks.filter((mark) => mark !== null).length, 0)}</b></span></div>
    <div className="overflow-x-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-max text-left text-sm"><thead><tr className="border-b text-xs uppercase opacity-65 dark:border-slate-800"><th className="sticky left-0 bg-white p-3 dark:bg-slate-900">{showPercent ? "#" : ""}</th><th className="sticky left-10 bg-white p-3 dark:bg-slate-900">Student</th>{classSubjects.map((subject) => <th key={subject.id} className="p-3">{subject.code}</th>)}{showPercent && <th className="p-3">Average %</th>}<th className="p-3">Grade</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.student.id} className="border-b last:border-0 dark:border-slate-800"><td className="sticky left-0 bg-white p-3 font-semibold dark:bg-slate-900">{row.average === null || !showPercent ? "—" : index + 1}</td><td className="sticky left-10 bg-white p-3 dark:bg-slate-900"><span className="font-medium">{row.student.fullName}</span><span className="ml-2 text-xs opacity-60">{row.student.admissionNumber}</span></td>{row.marks.map((mark, i) => <td key={classSubjects[i]?.id || i} className="p-3">{mark === null ? <span className="opacity-30">—</span> : showPercent ? `${mark.toFixed(1)}%` : gradeFor(mark)}</td>)}{showPercent && <td className="p-3 font-semibold">{row.average === null ? "—" : `${row.average.toFixed(1)}%`}</td>}<td className="p-3">{row.average === null ? "—" : gradeFor(row.average)}</td></tr>)}{rows.length === 0 && <tr><td colSpan={classSubjects.length + (showPercent ? 4 : 3)} className="p-10 text-center opacity-65">No active students in this class.</td></tr>}</tbody></table></div>
  </section>;
}
