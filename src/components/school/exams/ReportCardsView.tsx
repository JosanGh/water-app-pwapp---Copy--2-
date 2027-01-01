import React, { useMemo, useState } from "react";
import {
  buildStudentPortalPayload,
  computeClassRankings,
  convertFromGhs,
  formatCurrencyAmount,
  getGradingSchemeForStage,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyCode,
  GradingScheme,
  SchoolClass,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolSettings,
  SchoolState,
  SchoolSubject,
  StudentRecord,
  StudentScoreRecord,
  TermReportCardSummary,
} from "../types";

export interface ReportCardsViewProps {
  schoolState: SchoolState;
  settings: SchoolSettings;
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  subjects: readonly SchoolSubject[];
  students: readonly StudentRecord[];
  scores: readonly StudentScoreRecord[];
  reportRemarks: readonly TermReportCardSummary[];
  gradingScheme: GradingScheme;
  gradingSchemes?: GradingScheme[];
  activeGradingSchemeId?: string;
  userRole: SchoolRole;
  onSaveReportRemark: (summary: TermReportCardSummary) => void;
}

export default function ReportCardsView({
  schoolState,
  settings,
  terms,
  classes,
  subjects,
  students,
  scores,
  reportRemarks,
  gradingScheme,
  gradingSchemes = [gradingScheme],
  activeGradingSchemeId = gradingScheme.id,
  userRole,
  onSaveReportRemark,
}: ReportCardsViewProps) {
  const canEditRemarks = ["owner", "manager", "teacher"].includes(userRole);

  const defaultTermId =
    terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? "term-current";
  const [selectedTermId, setSelectedTermId] = useState(defaultTermId);
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id ?? "",
  );
  const selectedClass = classes.find((item) => item.id === selectedClassId);
  const classGradingScheme = selectedClass
    ? getGradingSchemeForStage(gradingSchemes, activeGradingSchemeId, selectedClass.stage)
    : gradingScheme;

  const classStudents = useMemo(
    () =>
      students.filter(
        (s) => s.classId === selectedClassId && s.status === "active",
      ),
    [students, selectedClassId],
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    classStudents[0]?.id ?? students[0]?.id ?? "",
  );

  const activeStudentId = useMemo(() => {
    if (classStudents.some((s) => s.id === selectedStudentId)) {
      return selectedStudentId;
    }
    return classStudents[0]?.id ?? students[0]?.id ?? "";
  }, [classStudents, selectedStudentId, students]);

  const rankings = useMemo(
    () =>
      computeClassRankings(
        classStudents.map((s) => s.id),
        scores,
        selectedTermId,
        selectedClassId,
        classGradingScheme,
        subjects,
      ),
    [classStudents, scores, selectedTermId, selectedClassId, classGradingScheme, subjects],
  );

  const studentRank = useMemo(
    () => rankings.find((r) => r.studentId === activeStudentId),
    [rankings, activeStudentId],
  );

  const portalPayload = useMemo(
    () =>
      activeStudentId
        ? buildStudentPortalPayload(schoolState, activeStudentId, selectedTermId)
        : null,
    [schoolState, activeStudentId, selectedTermId],
  );

  const existingRemark = useMemo(
    () =>
      reportRemarks.find(
        (r) => r.studentId === activeStudentId && r.termId === selectedTermId,
      ),
    [reportRemarks, activeStudentId, selectedTermId],
  );

  const [remarkDraft, setRemarkDraft] = useState<string>(
    existingRemark?.headteacherRemark ?? "",
  );
  const [promotedClassId, setPromotedClassId] = useState<string>(
    existingRemark?.promotedToClassId ?? "",
  );
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const activeTermObj = useMemo(
    () => terms.find((t) => t.id === selectedTermId),
    [terms, selectedTermId],
  );

  const displayCurrency: CurrencyCode = settings.defaultCurrency || "GHS";
  const currencies: readonly SchoolCurrencyRate[] = settings.currencies;

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, displayCurrency, currencies);
    return formatCurrencyAmount(converted, displayCurrency, currencies);
  };

  const handleSaveRemark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditRemarks || !activeStudentId) return;

    const avg =
      studentRank?.averagePercent ??
      (portalPayload && portalPayload.scores.length > 0
        ? Math.round(
            (portalPayload.scores.reduce((sum, s) => sum + s.percentScore, 0) /
              portalPayload.scores.length) *
              100,
          ) / 100
        : 0);

    const summary: TermReportCardSummary = {
      studentId: activeStudentId,
      termId: selectedTermId,
      classId: selectedClassId,
      averagePercent: avg,
      totalWeightedScore: studentRank?.totalWeightedScore ?? 0,
      classPosition: studentRank?.position ?? 1,
      classSize: Math.max(1, classStudents.length),
      attendancePresent: portalPayload?.attendanceSummary.present ?? 0,
      attendanceAbsent: portalPayload?.attendanceSummary.absent ?? 0,
      attendanceLate: portalPayload?.attendanceSummary.late ?? 0,
      headteacherRemark: remarkDraft.trim() || undefined,
      promotedToClassId: promotedClassId || undefined,
    };

    onSaveReportRemark(summary);
    setSavedMessage("Saved terminal report card remark.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-semibold">Terminal Report Cards</h2>
          <p className="text-xs opacity-75">
            Generate, review, and print termly academic & attendance report cards.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Print Report Card
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3 print:hidden dark:border-slate-800">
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
          <label className="block text-xs font-medium mb-1">Student</label>
          <select
            value={activeStudentId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedStudentId(nextId);
              const existing = reportRemarks.find(
                (r) => r.studentId === nextId && r.termId === selectedTermId,
              );
              setRemarkDraft(existing?.headteacherRemark ?? "");
              setPromotedClassId(existing?.promotedToClassId ?? "");
              setSavedMessage(null);
            }}
            className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {classStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.admissionNumber})
              </option>
            ))}
          </select>
        </div>
      </div>

      {savedMessage && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 print:hidden dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {savedMessage}
        </div>
      )}

      {!portalPayload ? (
        <div className="rounded-lg border p-6 text-center text-sm opacity-70 dark:border-slate-800">
          Select a class and student to preview a terminal report card.
        </div>
      ) : (
        <div id="school-report-card-print" className="space-y-5 rounded-xl border p-6 dark:border-slate-700">
          {/* School Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4 dark:border-slate-800">
            <div>
              <h3 className="text-xl font-bold uppercase tracking-wide">
                {settings.schoolName}
              </h3>
              {settings.motto && (
                <p className="text-xs italic opacity-80">"{settings.motto}"</p>
              )}
              {settings.address && (
                <p className="mt-1 text-xs opacity-70">{settings.address}</p>
              )}
            </div>
            <div className="text-right text-xs">
              <div className="font-semibold uppercase">Terminal Report Card</div>
              <div>
                {activeTermObj
                  ? `${activeTermObj.academicYear} • ${activeTermObj.termName}`
                  : selectedTermId}
              </div>
              <div className={`mt-1 opacity-75 ${portalPayload.classInfo?.stage === "creche_kg" ? "hidden" : ""}`}>
                Position: #{studentRank?.position ?? "—"} of{" "}
                {Math.max(1, classStudents.length)}
              </div>
            </div>
          </div>

          {/* Student Bio & Summary Row */}
          <div className="grid gap-3 rounded-lg bg-slate-50 p-3.5 text-xs sm:grid-cols-3 dark:bg-slate-900/60">
            <div>
              <span className="opacity-65">Student: </span>
              <span className="font-semibold">
                {portalPayload.student.fullName}
              </span>
            </div>
            <div>
              <span className="opacity-65">Admission No.: </span>
              <span className="font-mono">
                {portalPayload.student.admissionNumber}
              </span>
            </div>
            <div>
              <span className="opacity-65">Class: </span>
              <span className="font-semibold">
                {portalPayload.classInfo?.name ?? "—"}
              </span>
            </div>
            <div>
              <span className="opacity-65">Attendance: </span>
              <span>
                {portalPayload.attendanceSummary.attendanceRatePercent}% (Present:{" "}
                {portalPayload.attendanceSummary.present}, Absent:{" "}
                {portalPayload.attendanceSummary.absent})
              </span>
            </div>
            {portalPayload.classInfo?.stage !== "creche_kg" && <div>
              <span className="opacity-65">Class Average: </span>
              <span className="font-semibold">
                {studentRank ? `${studentRank.averagePercent}%` : "—"}
              </span>
            </div>}
            <div>
              <span className="opacity-65">Term Fee Balance: </span>
              <span className="font-semibold">
                {formatMoney(portalPayload.fees.balanceGhs)}
              </span>
            </div>
          </div>

          {/* Subject Scores Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b dark:border-slate-800">
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">SBA</th>
                  {portalPayload.classInfo?.stage !== "creche_kg" && <th className="py-2 pr-3">Exam</th>}
                  {portalPayload.classInfo?.stage !== "creche_kg" && <th className="py-2 pr-3">Final %</th>}
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2">Teacher Remark</th>
                </tr>
              </thead>
              <tbody>
                {portalPayload.scores.map((sc) => (
                  <tr
                    key={sc.id}
                    className="border-b last:border-b-0 dark:border-slate-800"
                  >
                    <td className="py-2 pr-3 font-medium">{sc.subjectName}</td>
                    <td className="py-2 pr-3 text-xs">
                      {sc.sbaScore}/{sc.sbaMaxScore}
                    </td>
                    {portalPayload.classInfo?.stage !== "creche_kg" && <td className="py-2 pr-3 text-xs">
                      {sc.examScore}/{sc.examMaxScore}
                    </td>}
                    {portalPayload.classInfo?.stage !== "creche_kg" && <td className="py-2 pr-3 font-semibold">
                      {sc.percentScore}%
                    </td>}
                    <td className="py-2 pr-3">{sc.grade?.code ?? "-"}</td>
                    <td className="py-2 text-xs opacity-80">
                      {sc.teacherRemark || sc.grade?.remark || "—"}
                    </td>
                  </tr>
                ))}
                {portalPayload.scores.length === 0 && (
                  <tr>
                    <td colSpan={portalPayload.classInfo?.stage === "creche_kg" ? 4 : 6} className="py-4 text-center opacity-70">
                      No subject scores entered for this student in the selected term.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Headteacher Remark & Signatory */}
          <div className="grid gap-4 border-t pt-4 text-xs sm:grid-cols-2 dark:border-slate-800">
            <div>
              <div className="font-semibold uppercase opacity-70">
                Headteacher / Principal Remark
              </div>
              <p className="mt-1 min-h-[2.5rem]">
                {remarkDraft ||
                  existingRemark?.headteacherRemark ||
                  "Satisfactory term progress. Continue working steadily."}
              </p>
            </div>
            <div className="flex flex-col justify-between sm:items-end">
              <div className="text-left sm:text-right">
                <div className="font-semibold">
                  {settings.headteacherName || "Head of School"}
                </div>
                <div className="opacity-70">Signature & School Stamp</div>
              </div>
            </div>
          </div>

          {/* Editable Remark Form (hidden on print) */}
          {canEditRemarks && (
            <form
              onSubmit={handleSaveRemark}
              className="space-y-3 rounded-lg border border-dashed p-3.5 print:hidden dark:border-slate-700"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">
                    Headteacher Remark
                  </label>
                  <input
                    type="text"
                    value={remarkDraft}
                    onChange={(e) => setRemarkDraft(e.target.value)}
                    placeholder="Enter end-of-term remark..."
                    className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Promoted / Next Class
                  </label>
                  <select
                    value={promotedClassId}
                    onChange={(e) => setPromotedClassId(e.target.value)}
                    className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Not specified</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded border px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Save Report Remark
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
