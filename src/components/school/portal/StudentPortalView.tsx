import { useMemo, useState } from "react";
import {
  buildStudentPortalPayload,
  convertFromGhs,
  formatCurrencyAmount,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyCode,
  SchoolCurrencyRate,
  SchoolState,
  SchoolSubject,
} from "../types";

export interface StudentPortalViewProps {
  schoolState: SchoolState;
  studentId: string;
  initialTermId?: string;
  displayCurrency?: CurrencyCode;
  currencies?: readonly SchoolCurrencyRate[];
  isStudentSession?: boolean;
}

export default function StudentPortalView({
  schoolState,
  studentId,
  initialTermId,
  displayCurrency = schoolState.settings.defaultCurrency || "GHS",
  currencies = schoolState.settings.currencies,
  isStudentSession = true,
}: StudentPortalViewProps) {
  const defaultTermId = useMemo(() => {
    if (initialTermId) return initialTermId;
    const current: AcademicTerm | undefined = schoolState.terms.find(
      (t) => t.isCurrent,
    );
    return current?.id ?? schoolState.terms[0]?.id ?? "";
  }, [initialTermId, schoolState.terms]);

  const [selectedTermId, setSelectedTermId] = useState<string>(defaultTermId);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SchoolSubject>();
    for (const sub of schoolState.subjects) {
      map.set(sub.id, sub);
    }
    return map;
  }, [schoolState.subjects]);

  const portalPayload = useMemo(
    () =>
      buildStudentPortalPayload(
        schoolState,
        studentId,
        selectedTermId || undefined,
      ),
    [schoolState, studentId, selectedTermId],
  );

  const formatMoneyFromGhs = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, displayCurrency, currencies);
    return formatCurrencyAmount(converted, displayCurrency, currencies);
  };

  if (!portalPayload) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <div className="font-semibold">Student Portal Record Unavailable</div>
        <p className="mt-1 opacity-85">
          No active student record was found for ID{" "}
          <span className="font-mono">{studentId || "(none)"}</span> in{" "}
          {schoolState.settings.schoolName}.
        </p>
      </div>
    );
  }

  const {
    student,
    classInfo,
    guardians,
    timetable,
    attendanceSummary,
    scores,
    reportSummary,
    fees,
  } = portalPayload;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 dark:border-slate-800">
        <div>
          <div className="text-xs uppercase tracking-wider opacity-60">
            {schoolState.settings.schoolName} •{" "}
            {isStudentSession ? "Personal Student Portal" : "Student Record View"}
          </div>
          <h2 className="text-xl font-bold">
            {student.fullName}{" "}
            <span className="text-sm font-normal opacity-75">
              ({student.admissionNumber})
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="portal-term-select" className="text-xs opacity-75">
            Term:
          </label>
          <select
            id="portal-term-select"
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {schoolState.terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.academicYear} — {term.termName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border p-4 dark:border-slate-800">
          <div className="text-xs uppercase opacity-60">Class & Stream</div>
          <div className="mt-1 text-lg font-semibold">
            {classInfo ? classInfo.name : "Unassigned"}
            {classInfo?.stream ? ` (${classInfo.stream})` : ""}
          </div>
          <div className="mt-0.5 text-xs opacity-75 capitalize">
            {student.boardingStatus} • {student.status}
          </div>
        </div>

        <div className="rounded-lg border p-4 dark:border-slate-800">
          <div className="text-xs uppercase opacity-60">Attendance Rate</div>
          <div className="mt-1 text-2xl font-bold">
            {attendanceSummary.attendanceRatePercent}%
          </div>
          <div className="mt-0.5 text-xs opacity-75">
            P: {attendanceSummary.present} • A: {attendanceSummary.absent} • L:{" "}
            {attendanceSummary.late} • E: {attendanceSummary.excused}
          </div>
        </div>

        <div className="rounded-lg border p-4 dark:border-slate-800">
          <div className="text-xs uppercase opacity-60">Term Standing</div>
          <div className="mt-1 text-2xl font-bold">
            {reportSummary
              ? `#${reportSummary.classPosition} / ${reportSummary.classSize}`
              : scores.length > 0
                ? `${(
                    scores.reduce((acc, s) => acc + s.percentScore, 0) /
                    scores.length
                  ).toFixed(1)}% Avg`
                : "Pending"}
          </div>
          <div className="mt-0.5 text-xs opacity-75">
            {reportSummary
              ? `Average: ${reportSummary.averagePercent}%`
              : `${scores.length} subject(s) graded`}
          </div>
        </div>

        <div className="rounded-lg border p-4 dark:border-slate-800">
          <div className="text-xs uppercase opacity-60">Fee Balance</div>
          <div className="mt-1 text-2xl font-bold">
            {formatMoneyFromGhs(fees.balanceGhs)}
          </div>
          <div className="mt-0.5 text-xs opacity-75">
            Paid {formatMoneyFromGhs(fees.paidGhs)} of{" "}
            {formatMoneyFromGhs(fees.billedGhs)}
          </div>
        </div>
      </div>

      {/* Scoped Profile & Guardians */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border p-4 space-y-2 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Student Profile</h3>
          <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
            <dt className="opacity-70">Admission No.</dt>
            <dd className="font-mono">{student.admissionNumber}</dd>
            <dt className="opacity-70">Gender</dt>
            <dd>{student.gender}</dd>
            <dt className="opacity-70">Date of Birth</dt>
            <dd>{student.dateOfBirth}</dd>
            <dt className="opacity-70">Enrolled Date</dt>
            <dd>{student.admissionDate}</dd>
            {student.scholarshipPercent ? (
              <>
                <dt className="opacity-70">Scholarship</dt>
                <dd>{student.scholarshipPercent}%</dd>
              </>
            ) : null}
          </dl>
        </div>

        <div className="rounded-lg border p-4 space-y-2 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Registered Guardians</h3>
          {guardians.length === 0 ? (
            <p className="text-sm opacity-70">No guardian contact linked.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {guardians.map((g) => (
                <li
                  key={g.id}
                  className="rounded border p-2.5 dark:border-slate-800"
                >
                  <div className="font-medium">
                    {g.fullName}{" "}
                    <span className="text-xs font-normal opacity-70">
                      ({g.relationship})
                    </span>
                  </div>
                  <div className="text-xs opacity-80">{g.phone}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* SBA / Exam Scores & Terminal Report Card Summary */}
      <div className="rounded-lg border p-4 space-y-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            SBA & Exam Results / Terminal Report Summary
          </h3>
          {reportSummary && (
            <span className="rounded bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-900 dark:bg-blue-950 dark:text-blue-200">
              Position #{reportSummary.classPosition} of {reportSummary.classSize}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b dark:border-slate-800">
                <th className="py-2 pr-3">Subject</th>
                <th className="py-2 pr-3">SBA</th>
                <th className="py-2 pr-3">Exam</th>
                <th className="py-2 pr-3">Total %</th>
                <th className="py-2 pr-3">Grade</th>
                <th className="py-2">Remark</th>
              </tr>
            </thead>
            <tbody>
              {scores.map((sc) => (
                <tr
                  key={sc.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="py-2 pr-3 font-medium">{sc.subjectName}</td>
                  <td className="py-2 pr-3">
                    {sc.sbaScore}/{sc.sbaMaxScore}
                  </td>
                  <td className="py-2 pr-3">
                    {sc.examScore}/{sc.examMaxScore}
                  </td>
                  <td className="py-2 pr-3 font-semibold">
                    {sc.percentScore}%
                  </td>
                  <td className="py-2 pr-3">{sc.grade?.code ?? "-"}</td>
                  <td className="py-2 text-xs opacity-80">
                    {sc.teacherRemark || sc.grade?.remark || "-"}
                  </td>
                </tr>
              ))}
              {scores.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center opacity-70">
                    No assessment scores published for this term yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {reportSummary?.headteacherRemark && (
          <div className="rounded bg-slate-100 p-3 text-xs dark:bg-slate-900">
            <span className="font-semibold">Headteacher Remark: </span>
            {reportSummary.headteacherRemark}
          </div>
        )}
      </div>

      {/* Class Timetable & Fee Receipts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border p-4 space-y-2 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Class Timetable</h3>
          {timetable.length === 0 ? (
            <p className="text-sm opacity-70">
              No timetable periods scheduled for this class.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b dark:border-slate-800">
                    <th className="py-1.5 pr-3">Day</th>
                    <th className="py-1.5 pr-3">Period</th>
                    <th className="py-1.5">Subject</th>
                  </tr>
                </thead>
                <tbody>
                  {timetable.map((slot) => (
                    <tr
                      key={slot.id}
                      className="border-b last:border-b-0 dark:border-slate-800"
                    >
                      <td className="py-1.5 pr-3">{slot.dayOfWeek}</td>
                      <td className="py-1.5 pr-3 font-mono text-xs">
                        {slot.periodLabel}
                      </td>
                      <td className="py-1.5">
                        {subjectMap.get(slot.subjectId)?.name ?? slot.subjectId}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-lg border p-4 space-y-2 dark:border-slate-800">
          <h3 className="text-sm font-semibold">Fee Receipts & Ledger</h3>
          <div className="text-xs opacity-75">
            Gross Billed: {formatMoneyFromGhs(fees.billedGhs)} • Scholarship
            Discount: -{formatMoneyFromGhs(fees.discountGhs)} • Paid:{" "}
            {formatMoneyFromGhs(fees.paidGhs)} • Balance:{" "}
            <span className="font-semibold">
              {formatMoneyFromGhs(fees.balanceGhs)}
            </span>
          </div>

          {fees.payments.length === 0 ? (
            <p className="pt-2 text-sm opacity-70">
              No fee payments recorded for this term.
            </p>
          ) : (
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b dark:border-slate-800">
                    <th className="py-1.5 pr-3">Receipt</th>
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pr-3">Method</th>
                    <th className="py-1.5">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {fees.payments.map((pay) => (
                    <tr
                      key={pay.id}
                      className="border-b last:border-b-0 dark:border-slate-800"
                    >
                      <td className="py-1.5 pr-3 font-mono text-xs">
                        {pay.receiptNumber}
                      </td>
                      <td className="py-1.5 pr-3 text-xs">{pay.date}</td>
                      <td className="py-1.5 pr-3 text-xs">
                        {pay.paymentMethod}
                      </td>
                      <td className="py-1.5 font-medium">
                        {formatCurrencyAmount(
                          pay.amountPaid,
                          pay.currency,
                          currencies,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
