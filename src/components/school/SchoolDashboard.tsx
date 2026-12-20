import React, { Component, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ClipboardCheck,
  GraduationCap,
  Users,
  Wallet,
} from "lucide-react";
import ClassesAndStreamsView from "./academics/ClassesAndStreamsView";
import PromotionsRolloverView from "./academics/PromotionsRolloverView";
import DailyAttendanceView from "./attendance/DailyAttendanceView";
import DebtorsView from "./bursary/DebtorsView";
import FeePosView from "./bursary/FeePosView";
import FeeStructuresView from "./bursary/FeeStructuresView";
import SchoolExpensesView from "./bursary/SchoolExpensesView";
import {
  computeAttendanceCounts,
  computeClassRankings,
  convertFromGhs,
  DEFAULT_CURRENCIES,
  DEFAULT_GRADING_SCHEME,
  formatCurrencyAmount,
  getSchoolStateForCategory,
  isRouteAllowedForRole,
  resolveGradeBand,
  roundMoney,
  SCHOOL_CATEGORY_LABELS,
} from "./engine";
import ReportCardsView from "./exams/ReportCardsView";
import ScoreEntryView from "./exams/ScoreEntryView";
import PayrollView from "./hr/PayrollView";
import StudentPortalView from "./portal/StudentPortalView";
import SchoolSettingsView from "./settings/SchoolSettingsView";
import AdmissionsView from "./students/AdmissionsView";
import StudentsDirectoryView from "./students/StudentsDirectoryView";
import type {
  AttendanceSession,
  FeePaymentRecord,
  FeeStructureItem,
  GuardianContact,
  PayrollRunEntry,
  SchoolClass,
  SchoolExpenseRecord,
  SchoolRole,
  SchoolState,
  StaffMember,
  StudentRecord,
  StudentScoreRecord,
  StudentStatus,
  TermReportCardSummary,
} from "./types";
import "./school.css";

interface ErrorBoundaryProps {
  sectionName: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class SectionErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error ? error.message : "Unexpected view error",
    };
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
          <div className="font-semibold">
            {this.props.sectionName} encountered an isolated error
          </div>
          <p className="mt-1 text-sm opacity-90">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-3 rounded bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
          >
            Reload Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface SchoolDashboardProps {
  activePage: string;
  userRole: SchoolRole;
  /** Required when userRole === "student" to scope portal strictly to that student. */
  currentStudentId?: string;
  actorLabel?: string;
  schoolState: SchoolState;
  onUpdateState: (
    updater: (prev: SchoolState) => SchoolState,
    auditAction?: string,
  ) => void;
  onNavigate?: (pageId: string) => void;
}

function createInitialSchoolState(): SchoolState {
  return {
    settings: {
      schoolName: "Campus Workspace",
      motto: "Excellence & Integrity",
      category: "creche_to_shs",
      defaultCurrency: "GHS",
      currencies: [...DEFAULT_CURRENCIES],
      activeGradingSchemeId: DEFAULT_GRADING_SCHEME.id,
      gradingSchemes: [DEFAULT_GRADING_SCHEME],
    },
    terms: [
      {
        id: "term-current",
        academicYear: "2026/2027",
        termName: "Term 1",
        startDate: "2026-09-01",
        endDate: "2026-12-18",
        isCurrent: true,
        isClosed: false,
      },
    ],
    classes: [],
    subjects: [],
    timetable: [],
    guardians: [],
    students: [],
    attendanceSessions: [],
    scores: [],
    reportRemarks: [],
    feeStructures: [],
    feePayments: [],
    expenses: [],
    staff: [],
    payrollEntries: [],
  };
}

export default function SchoolDashboard({
  activePage,
  userRole,
  currentStudentId,
  actorLabel = userRole,
  schoolState,
  onUpdateState,
  onNavigate,
}: SchoolDashboardProps) {
  const safeState = useMemo(() => {
    const sourceState = schoolState ?? createInitialSchoolState();
    return getSchoolStateForCategory(
      sourceState,
      sourceState.settings.category,
    );
  }, [schoolState]);

  const [portalPreviewStudentId, setPortalPreviewStudentId] = useState<string>(
    currentStudentId || safeState.students[0]?.id || "",
  );
  const [posStudentOverrideId, setPosStudentOverrideId] = useState<string>("");

  const effectivePage = useMemo(() => {
    if (userRole === "student") return "school:portal";
    if (isRouteAllowedForRole(activePage, userRole)) return activePage;
    return "school:overview";
  }, [activePage, userRole]);

  const activeTerm = useMemo(
    () =>
      safeState.terms.find((t) => t.isCurrent) ?? safeState.terms[0] ?? null,
    [safeState.terms],
  );

  const activeScheme = useMemo(
    () =>
      safeState.settings.gradingSchemes.find(
        (g) => g.id === safeState.settings.activeGradingSchemeId,
      ) ?? DEFAULT_GRADING_SCHEME,
    [safeState.settings],
  );

  const displayCurrency = safeState.settings.defaultCurrency || "GHS";

  const formatGhs = (amountGhs: number) => {
    const converted = convertFromGhs(
      amountGhs,
      displayCurrency,
      safeState.settings.currencies,
    );
    return formatCurrencyAmount(
      converted,
      displayCurrency,
      safeState.settings.currencies,
    );
  };

  // --- State Mutators ---

  const handleAdmitStudent = (
    student: StudentRecord,
    newGuardian?: GuardianContact,
  ) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        guardians: newGuardian ? [...prev.guardians, newGuardian] : prev.guardians,
        students: [student, ...prev.students],
      }),
      `Admitted student ${student.fullName} (${student.admissionNumber})`,
    );
    setPortalPreviewStudentId(student.id);
  };

  const handleUpdateStudent = (
    studentId: string,
    patch: Partial<StudentRecord>,
  ) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId ? { ...s, ...patch } : s,
        ),
      }),
      `Updated student ${studentId}`,
    );
  };

  const handleSaveClass = (cls: SchoolClass) => {
    onUpdateState(
      (prev) => {
        const exists = prev.classes.some((c) => c.id === cls.id);
        return {
          ...prev,
          classes: exists
            ? prev.classes.map((c) => (c.id === cls.id ? cls : c))
            : [...prev.classes, cls],
        };
      },
      `Saved class ${cls.name}`,
    );
  };

  const handleToggleClassActive = (classId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        classes: prev.classes.map((c) =>
          c.id === classId ? { ...c, active: !c.active } : c,
        ),
      }),
      `Toggled active status for class ${classId}`,
    );
  };

  const handlePromoteStudents = (
    updates: Array<{
      studentId: string;
      nextClassId: string;
      nextStatus?: StudentStatus;
    }>,
  ) => {
    const updateMap = new Map(updates.map((u) => [u.studentId, u]));
    onUpdateState(
      (prev) => ({
        ...prev,
        students: prev.students.map((stu) => {
          const upd = updateMap.get(stu.id);
          if (!upd) return stu;
          return {
            ...stu,
            classId: upd.nextClassId,
            status: upd.nextStatus ?? stu.status,
          };
        }),
      }),
      `Promoted/updated ${updates.length} student(s)`,
    );
  };

  const handleSaveAttendanceSession = (session: AttendanceSession) => {
    onUpdateState(
      (prev) => {
        const exists = prev.attendanceSessions.some((s) => s.id === session.id);
        return {
          ...prev,
          attendanceSessions: exists
            ? prev.attendanceSessions.map((s) =>
                s.id === session.id ? session : s,
              )
            : [...prev.attendanceSessions, session],
        };
      },
      `Saved attendance for ${session.date}`,
    );
  };

  const handleSaveScore = (record: StudentScoreRecord) => {
    onUpdateState(
      (prev) => {
        const exists = prev.scores.some(
          (sc) =>
            sc.id === record.id ||
            (sc.termId === record.termId &&
              sc.classId === record.classId &&
              sc.subjectId === record.subjectId &&
              sc.studentId === record.studentId),
        );
        return {
          ...prev,
          scores: exists
            ? prev.scores.map((sc) =>
                sc.id === record.id ||
                (sc.termId === record.termId &&
                  sc.classId === record.classId &&
                  sc.subjectId === record.subjectId &&
                  sc.studentId === record.studentId)
                  ? { ...record, id: sc.id }
                  : sc,
              )
            : [...prev.scores, record],
        };
      },
      `Saved score for student ${record.studentId}`,
    );
  };

  const handleSaveReportRemark = (summary: TermReportCardSummary) => {
    onUpdateState(
      (prev) => {
        const exists = prev.reportRemarks.some(
          (r) =>
            r.studentId === summary.studentId && r.termId === summary.termId,
        );
        return {
          ...prev,
          reportRemarks: exists
            ? prev.reportRemarks.map((r) =>
                r.studentId === summary.studentId && r.termId === summary.termId
                  ? summary
                  : r,
              )
            : [...prev.reportRemarks, summary],
        };
      },
      `Saved report card remark for ${summary.studentId}`,
    );
  };

  const handleRecordPayment = (payment: FeePaymentRecord) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        feePayments: [payment, ...prev.feePayments],
      }),
      `Recorded fee receipt ${payment.receiptNumber}`,
    );
  };

  const handleVoidPayment = (paymentId: string, reason: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        feePayments: prev.feePayments.map((p) =>
          p.id === paymentId ? { ...p, voided: true, voidReason: reason } : p,
        ),
      }),
      `Voided fee payment ${paymentId}`,
    );
  };

  const handleAddFeeItem = (item: FeeStructureItem) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        feeStructures: [...prev.feeStructures, item],
      }),
      `Added fee item ${item.name}`,
    );
  };

  const handleDeleteFeeItem = (itemId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        feeStructures: prev.feeStructures.filter((f) => f.id !== itemId),
      }),
      `Removed fee item ${itemId}`,
    );
  };

  const handleAddExpense = (expense: SchoolExpenseRecord) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        expenses: [expense, ...prev.expenses],
      }),
      `Recorded expense voucher ${expense.voucherNumber}`,
    );
  };

  const handleDeleteExpense = (expenseId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }),
      `Deleted expense ${expenseId}`,
    );
  };

  const handleAddStaffMember = (member: StaffMember) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        staff: [...prev.staff, member],
      }),
      `Added staff member ${member.fullName}`,
    );
  };

  const handleGeneratePayrollRun = (
    _periodLabel: string,
    entries: PayrollRunEntry[],
  ) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        payrollEntries: [...prev.payrollEntries, ...entries],
      }),
      `Generated ${entries.length} payroll entries`,
    );
  };

  const handleMarkPayrollPaid = (entryId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    onUpdateState(
      (prev) => ({
        ...prev,
        payrollEntries: prev.payrollEntries.map((entry) =>
          entry.id === entryId
            ? { ...entry, status: "paid", paidDate: today }
            : entry,
        ),
      }),
      `Marked payroll entry ${entryId} as paid`,
    );
  };

  const renderSection = () => {
    switch (effectivePage) {
      case "school:portal": {
        const scopedStudentId =
          userRole === "student"
            ? currentStudentId || ""
            : portalPreviewStudentId || safeState.students[0]?.id || "";

        return (
          <div className="space-y-4">
            {userRole !== "student" && safeState.students.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 dark:border-slate-800">
                <span className="text-xs font-medium opacity-75">
                  Staff Portal Preview — Select Student:
                </span>
                <select
                  value={scopedStudentId}
                  onChange={(e) => setPortalPreviewStudentId(e.target.value)}
                  className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {safeState.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.admissionNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <StudentPortalView
              schoolState={safeState}
              studentId={scopedStudentId}
              initialTermId={activeTerm?.id}
              displayCurrency={displayCurrency}
              currencies={safeState.settings.currencies}
              isStudentSession={userRole === "student"}
            />
          </div>
        );
      }

      case "school:settings":
        return (
          <SchoolSettingsView
            settings={safeState.settings}
            userRole={userRole}
            onSaveSettings={(updater, auditNote) =>
              onUpdateState(
                (prev) => ({
                  ...prev,
                  settings: updater(prev.settings),
                }),
                auditNote ?? "Updated school settings",
              )
            }
          />
        );

      case "school:admissions":
        return (
          <AdmissionsView
            schoolCategory={safeState.settings.category}
            classes={safeState.classes}
            guardians={safeState.guardians}
            existingStudentsCount={safeState.students.length}
            userRole={userRole}
            onAdmitStudent={handleAdmitStudent}
            onNavigate={onNavigate}
          />
        );

      case "school:students":
      case "school:guardians":
        return (
          <StudentsDirectoryView
            schoolCategory={safeState.settings.category}
            students={safeState.students}
            classes={safeState.classes}
            guardians={safeState.guardians}
            feeStructures={safeState.feeStructures}
            feePayments={safeState.feePayments}
            activeTerm={activeTerm}
            displayCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            onUpdateStudent={handleUpdateStudent}
            onOpenStudentPortal={(studentId) => {
              setPortalPreviewStudentId(studentId);
              onNavigate?.("school:portal");
            }}
            onNavigateToAdmissions={() => onNavigate?.("school:admissions")}
          />
        );

      case "school:classes":
      case "school:subjects":
      case "school:timetable":
        return (
          <ClassesAndStreamsView
            schoolCategory={safeState.settings.category}
            classes={safeState.classes}
            students={safeState.students}
            userRole={userRole}
            onSaveClass={handleSaveClass}
            onToggleClassActive={handleToggleClassActive}
          />
        );

      case "school:promotions":
        return (
          <PromotionsRolloverView
            schoolCategory={safeState.settings.category}
            classes={safeState.classes}
            students={safeState.students}
            userRole={userRole}
            onPromoteStudents={handlePromoteStudents}
          />
        );

      case "school:attendance-daily":
      case "school:attendance-report":
        return (
          <DailyAttendanceView
            terms={safeState.terms}
            classes={safeState.classes}
            students={safeState.students}
            attendanceSessions={safeState.attendanceSessions}
            userRole={userRole}
            recordedByLabel={actorLabel}
            onSaveAttendanceSession={handleSaveAttendanceSession}
          />
        );

      case "school:scores":
      case "school:broadsheet":
        return (
          <ScoreEntryView
            terms={safeState.terms}
            classes={safeState.classes}
            subjects={safeState.subjects}
            students={safeState.students}
            scores={safeState.scores}
            gradingScheme={activeScheme}
            userRole={userRole}
            onSaveScore={handleSaveScore}
          />
        );

      case "school:report-cards":
        return (
          <ReportCardsView
            schoolState={safeState}
            settings={safeState.settings}
            terms={safeState.terms}
            classes={safeState.classes}
            subjects={safeState.subjects}
            students={safeState.students}
            scores={safeState.scores}
            reportRemarks={safeState.reportRemarks}
            gradingScheme={activeScheme}
            userRole={userRole}
            onSaveReportRemark={handleSaveReportRemark}
          />
        );

      case "school:fee-pos":
        return (
          <FeePosView
            key={posStudentOverrideId || "pos-default"}
            terms={safeState.terms}
            classes={safeState.classes}
            students={
              posStudentOverrideId
                ? [
                    ...safeState.students.filter(
                      (s) => s.id === posStudentOverrideId,
                    ),
                    ...safeState.students.filter(
                      (s) => s.id !== posStudentOverrideId,
                    ),
                  ]
                : safeState.students
            }
            feeStructures={safeState.feeStructures}
            feePayments={safeState.feePayments}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            receivedByLabel={actorLabel}
            onRecordPayment={handleRecordPayment}
            onVoidPayment={handleVoidPayment}
          />
        );

      case "school:fee-structures":
        return (
          <FeeStructuresView
            schoolCategory={safeState.settings.category}
            feeStructures={safeState.feeStructures}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            onAddFeeItem={handleAddFeeItem}
            onDeleteFeeItem={handleDeleteFeeItem}
          />
        );

      case "school:debtors":
        return (
          <DebtorsView
            terms={safeState.terms}
            classes={safeState.classes}
            students={safeState.students}
            guardians={safeState.guardians}
            feeStructures={safeState.feeStructures}
            feePayments={safeState.feePayments}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            onCollectForStudent={(studentId) => {
              setPosStudentOverrideId(studentId);
              onNavigate?.("school:fee-pos");
            }}
          />
        );

      case "school:expenses":
        return (
          <SchoolExpensesView
            expenses={safeState.expenses}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            recordedByLabel={actorLabel}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        );

      case "school:staff":
      case "school:payroll":
        return (
          <PayrollView
            staff={safeState.staff}
            payrollEntries={safeState.payrollEntries}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            onAddStaffMember={handleAddStaffMember}
            onGeneratePayrollRun={handleGeneratePayrollRun}
            onMarkPayrollPaid={handleMarkPayrollPaid}
          />
        );

      case "school:overview":
      default: {
        const totalCollectedGhs = roundMoney(
          safeState.feePayments
            .filter((p) => !p.voided)
            .reduce((sum, p) => sum + p.amountGhs, 0),
        );
        const totalExpensesGhs = roundMoney(
          safeState.expenses.reduce((sum, e) => sum + e.amountGhs, 0),
        );
        const avgAttendanceRate =
          safeState.students.length > 0
            ? Math.round(
                safeState.students.reduce((sum, s) => {
                  const c = computeAttendanceCounts(
                    safeState.attendanceSessions,
                    s.id,
                    activeTerm?.id,
                  );
                  return sum + c.attendanceRatePercent;
                }, 0) / safeState.students.length,
              )
            : 100;

        const topRankings = computeClassRankings(
          safeState.students.map((s) => s.id),
          safeState.scores,
          activeTerm?.id ?? "term-current",
          safeState.classes[0]?.id ?? "",
          activeScheme,
          safeState.subjects,
        ).slice(0, 5);

        return (
          <div className="space-y-6">
            <section className="school-overview-hero rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="school-hero-mark rounded-xl bg-cyan-50 p-3 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">
                    <GraduationCap size={22} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="school-hero-eyebrow text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      School management
                    </p>
                    <h2 className="school-hero-title mt-0.5 truncate text-2xl font-bold text-slate-900 dark:text-white">
                      {safeState.settings.schoolName || "School Overview"}
                    </h2>
                    <div className="school-hero-meta mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="school-level-badge rounded-full bg-cyan-50 px-2.5 py-1 font-semibold text-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-200">
                        {SCHOOL_CATEGORY_LABELS[safeState.settings.category]}
                      </span>
                      <span className="school-term-label text-slate-500 dark:text-slate-400">
                        {activeTerm
                          ? `${activeTerm.academicYear} · ${activeTerm.termName}`
                          : "No active term"}
                      </span>
                    </div>
                  </div>
                </div>
                {onNavigate && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate("school:admissions")}
                      className="school-hero-primary inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B45] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#12505c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
                    >
                      Admit student <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate("school:fee-pos")}
                      className="school-hero-secondary rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Record a payment
                    </button>
                  </div>
                )}
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="school-metric-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    Active students
                  </span>
                  <Users size={18} className="text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
                </div>
                <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {safeState.students.filter((s) => s.status === "active").length}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Registered school level
                </p>
              </div>
              <div className="school-metric-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    Fees collected
                  </span>
                  <Wallet size={18} className="text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                </div>
                <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {formatGhs(totalCollectedGhs)}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  From students in this workspace
                </p>
              </div>
              <div className="school-metric-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    School expenses
                  </span>
                  <Wallet size={18} className="text-amber-700 dark:text-amber-300" aria-hidden="true" />
                </div>
                <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {formatGhs(totalExpensesGhs)}
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  School-wide total
                </p>
              </div>
              <div className="school-metric-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    Average attendance
                  </span>
                  <ClipboardCheck size={18} className="text-violet-700 dark:text-violet-300" aria-hidden="true" />
                </div>
                <div className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {avgAttendanceRate}%
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Current term
                </p>
              </div>
            </div>

            {topRankings.length > 0 && (
              <div className="school-rankings space-y-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Top Standings ({safeState.classes[0]?.name ?? "Class"})
                </h3>
                <ul className="divide-y text-sm dark:divide-slate-800">
                  {topRankings.map((r) => {
                    const stu = safeState.students.find(
                      (s) => s.id === r.studentId,
                    );
                    const band = resolveGradeBand(
                      r.averagePercent,
                      activeScheme,
                    );
                    return (
                      <li
                        key={r.studentId}
                        className="flex items-center justify-between py-2"
                      >
                        <span>
                          #{r.position} — {stu?.fullName ?? r.studentId}
                        </span>
                        <span className="font-semibold">
                          {r.averagePercent}% ({band?.code ?? "-"})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        );
      }
    }
  };

  return (
    <div className="school-workspace space-y-5">
      {effectivePage !== "school:overview" &&
        effectivePage !== "school:portal" && (
          <div className="school-context-bar">
            <div className="school-context-icon">
              <GraduationCap size={21} aria-hidden="true" />
            </div>
            <div className="school-context-level">
              <span>School level workspace</span>
              <strong>{SCHOOL_CATEGORY_LABELS[safeState.settings.category]}</strong>
            </div>
            <div className="school-context-term">
              <span>Academic term</span>
              <strong>
                {activeTerm
                  ? `${activeTerm.academicYear} · ${activeTerm.termName}`
                  : "Not configured"}
              </strong>
            </div>
            <p>Learner and academic records are scoped to this level.</p>
          </div>
        )}
      <SectionErrorBoundary sectionName={effectivePage}>
        {renderSection()}
      </SectionErrorBoundary>
    </div>
  );
}
