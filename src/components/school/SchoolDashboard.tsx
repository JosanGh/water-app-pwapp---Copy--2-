import React, { Component, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  Calendar,
  ClipboardCheck,
  DollarSign,
  FileText,
  GraduationCap,
  MapPin,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import ClassesAndStreamsView from "./academics/ClassesAndStreamsView";
import PromotionsRolloverView from "./academics/PromotionsRolloverView";
import AcademicTermsView from "./academics/AcademicTermsView";
import SubjectsView from "./academics/SubjectsView";
import TimetableView from "./academics/TimetableView";
import DailyAttendanceView from "./attendance/DailyAttendanceView";
import AttendanceReportsView from "./attendance/AttendanceReportsView";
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
  getGradingSchemeForStage,
  getSchoolStateForBranch,
  formatCurrencyAmount,
  getSchoolStateForCategory,
  isRouteAllowedForRole,
  resolveGradeBand,
  roundMoney,
  SCHOOL_CATEGORY_LABELS,
} from "./engine";
import ReportCardsView from "./exams/ReportCardsView";
import ClassBroadsheetView from "./exams/ClassBroadsheetView";
import ScoreEntryView from "./exams/ScoreEntryView";
import PayrollView from "./hr/PayrollView";
import StaffDirectoryView from "./hr/StaffDirectoryView";
import StaffInvitationsView from "./hr/StaffInvitationsView";
import StudentPortalView from "./portal/StudentPortalView";
import SchoolSettingsView from "./settings/SchoolSettingsView";
import AdmissionsView from "./students/AdmissionsView";
import StudentsDirectoryView from "./students/StudentsDirectoryView";
import GuardiansDirectoryView from "./students/GuardiansDirectoryView";
import AnalyticsReportsView from "./reports/AnalyticsReportsView";
import CampusesView from "./campus/CampusesView";
import StudentLogisticsView from "./logistics/StudentLogisticsView";
import SchoolPaymentsView from "../payout/SchoolPaymentsView";
import SchoolTransfersView from "./transfers/SchoolTransfersView";
import SchoolCommunicationsView from "./communications/SchoolCommunicationsView";
import type {
  AcademicTerm,
  AttendanceSession,
  FeePaymentRecord,
  FeeStructureItem,
  GuardianContact,
  PayrollRunEntry,
  SchoolClass,
  SchoolCampus,
  SchoolExpenseRecord,
  SchoolRole,
  SchoolState,
  SchoolTransferRecord,
  StudentLifecycleRecord,
  SchoolSubject,
  StaffMember,
  StudentRecord,
  StudentScoreRecord,
  TimetableSlot,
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
        <div className="rounded-xl border border-red-300 bg-red-50 p-5 text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/50 dark:text-red-200">
          <div className="font-semibold">
            {this.props.sectionName} encountered an isolated error
          </div>
          <p className="mt-1 text-sm opacity-90">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-3 rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800"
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
  organizationId?: string;
  organizationName?: string;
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
  workspaceBranches?: Array<{ id: string; name: string; status?: string; address?: string; phone?: string }>;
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
    campuses: [],
    activeCampusId: "all",
    logisticsCatalog: [],
    logisticsCharges: [],
    transfers: [],
    studentLifecycleRecords: [],
  };
}

export default function SchoolDashboard({
  organizationId,
  organizationName,
  activePage,
  userRole,
  currentStudentId,
  actorLabel = userRole,
  schoolState,
  onUpdateState,
  onNavigate,
  workspaceBranches = [],
}: SchoolDashboardProps) {
  const [branchContextId, setBranchContextId] = useState("main");
  const selectedBranch = workspaceBranches.find((branch) => branch.id === branchContextId);
  const branchName = selectedBranch?.name || "Main school";
  const safeState = useMemo(() => {
    const sourceState = schoolState ?? createInitialSchoolState();
    const normalized = {
      ...sourceState,
      campuses: sourceState.campuses ?? [],
      activeCampusId: sourceState.activeCampusId ?? "all",
      logisticsCatalog: sourceState.logisticsCatalog ?? [],
      logisticsCharges: sourceState.logisticsCharges ?? [],
      transfers: sourceState.transfers ?? [],
    };
    return getSchoolStateForBranch(
      getSchoolStateForCategory(normalized, normalized.settings.category),
      branchContextId,
    );
  }, [schoolState, branchContextId]);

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
        students: [{ ...student, ...(branchContextId !== "main" ? { branchId: branchContextId } : {}) }, ...prev.students],
      }),
      `Admitted student ${student.fullName} (${student.admissionNumber})`,
    );
    setPortalPreviewStudentId(student.id);
  };

  const handleSaveGuardian = (guardian: GuardianContact) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        guardians: prev.guardians.some((item) => item.id === guardian.id)
          ? prev.guardians.map((item) =>
              item.id === guardian.id ? guardian : item,
            )
          : [...prev.guardians, guardian],
      }),
      `Saved guardian ${guardian.fullName}`,
    );
  };

  const handleDeleteGuardian = (guardianId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        guardians: prev.guardians.filter(
          (guardian) => guardian.id !== guardianId,
        ),
        students: prev.students.map((student) => ({
          ...student,
          guardianIds: student.guardianIds.filter((id) => id !== guardianId),
        })),
      }),
      `Removed guardian ${guardianId}`,
    );
  };

  const handleLinkGuardianStudent = (
    guardianId: string,
    studentId: string,
    linked: boolean,
  ) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        students: prev.students.map((student) => {
          if (student.id !== studentId) return student;
          const current = student.guardianIds || [];
          return {
            ...student,
            guardianIds: linked
              ? [...new Set([...current, guardianId])]
              : current.filter((id) => id !== guardianId),
          };
        }),
      }),
      `${linked ? "Linked" : "Unlinked"} guardian ${guardianId} ${linked ? "to" : "from"} student ${studentId}`,
    );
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
            ? prev.classes.map((c) => (c.id === cls.id ? { ...cls, ...(branchContextId !== "main" ? { branchId: branchContextId } : {}) } : c))
            : [...prev.classes, { ...cls, ...(branchContextId !== "main" ? { branchId: branchContextId } : {}) }],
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

  const handleSaveSubject = (subject: SchoolSubject) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        subjects: prev.subjects.some((item) => item.id === subject.id)
          ? prev.subjects.map((item) =>
              item.id === subject.id ? subject : item,
            )
          : [...prev.subjects, subject],
      }),
      `Saved subject ${subject.name}`,
    );
  };

  const handleDeleteSubject = (subjectId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        subjects: prev.subjects.filter((subject) => subject.id !== subjectId),
        timetable: prev.timetable.filter(
          (slot) => slot.subjectId !== subjectId,
        ),
      }),
      `Removed subject ${subjectId} and its timetable periods`,
    );
  };

  const handleSaveTimetableSlot = (slot: TimetableSlot) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        timetable: prev.timetable.some((item) => item.id === slot.id)
          ? prev.timetable.map((item) => (item.id === slot.id ? slot : item))
          : [...prev.timetable, slot],
      }),
      `Saved ${slot.dayOfWeek} timetable period`,
    );
  };

  const handleDeleteTimetableSlot = (slotId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        timetable: prev.timetable.filter((slot) => slot.id !== slotId),
      }),
      `Removed timetable period ${slotId}`,
    );
  };

  const handleSaveTerm = (term: AcademicTerm) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        terms: prev.terms.some((item) => item.id === term.id)
          ? prev.terms.map((item) => (item.id === term.id ? term : item))
          : [...prev.terms, term],
      }),
      `Saved academic term ${term.termName}`,
    );
  };

  const handleSetCurrentTerm = (termId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        terms: prev.terms.map((term) => ({
          ...term,
          isCurrent: term.id === termId,
        })),
      }),
      `Set current academic term ${termId}`,
    );
  };

  const handleToggleTermClosed = (termId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        terms: prev.terms.map((term) =>
          term.id === termId
            ? {
                ...term,
                isClosed: !term.isClosed,
                isCurrent: term.isClosed ? term.isCurrent : false,
              }
            : term,
        ),
      }),
      `Changed term status ${termId}`,
    );
  };

  const handlePromoteStudents = (
    updates: Array<{
      studentId: string;
      nextClassId: string;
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
          };
        }),
      }),
      `Promoted ${updates.length} student(s)`,
    );
  };

  const handleCompleteStudents = (studentIds: string[], effectiveDate: string) => {
    const completedAt = new Date().toISOString();
    onUpdateState((prev) => {
      const selectedIds = new Set(studentIds);
      const completed = prev.students.filter(
        (student) => selectedIds.has(student.id) && student.status === "active",
      );
      const records: StudentLifecycleRecord[] = completed.map((student) => ({
        id: `lifecycle-${student.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentId: student.id,
        studentName: student.fullName,
        action: "completed",
        effectiveDate,
        reason: "Successfully completed the final school level.",
        recordedAt: completedAt,
        recordedBy: actorLabel,
        classId: student.classId,
      }));
      const completedIds = new Set(completed.map((student) => student.id));
      return {
        ...prev,
        students: prev.students.map((student) =>
          completedIds.has(student.id)
            ? { ...student, status: "graduated", portalEnabled: false }
            : student,
        ),
        studentLifecycleRecords: [...(prev.studentLifecycleRecords ?? []), ...records],
      };
    }, `Recorded successful school completion for ${studentIds.length} student(s)`);
  };

  const handleStudentDeparture = (
    studentId: string,
    action: "withdrawn" | "transferred",
    effectiveDate: string,
    reason: string,
    destinationSchool?: string,
  ) => {
    const recordedAt = new Date().toISOString();
    onUpdateState((prev) => {
      const student = prev.students.find(
        (item) => item.id === studentId && item.status === "active",
      );
      if (!student) return prev;
      const record: StudentLifecycleRecord = {
        id: `lifecycle-${student.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentId: student.id,
        studentName: student.fullName,
        action: action === "transferred" ? "transferred_out" : "withdrawn",
        effectiveDate,
        reason,
        destinationSchool: action === "transferred" ? destinationSchool?.trim() : undefined,
        recordedAt,
        recordedBy: actorLabel,
        classId: student.classId,
      };
      return {
        ...prev,
        students: prev.students.map((item) =>
          item.id === studentId
            ? { ...item, status: action, portalEnabled: false }
            : item,
        ),
        studentLifecycleRecords: [...(prev.studentLifecycleRecords ?? []), record],
      };
    }, `${action === "transferred" ? "Transferred out" : "Withdrew"} student ${studentId}`);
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

  const handleSaveFeeItem = (item: FeeStructureItem) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        feeStructures: prev.feeStructures.some((fee) => fee.id === item.id)
          ? prev.feeStructures.map((fee) => (fee.id === item.id ? item : fee))
          : [...prev.feeStructures, item],
      }),
      `Saved fee item ${item.name}`,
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
        expenses: [{ ...expense, ...(branchContextId !== "main" ? { branchId: branchContextId } : {}) }, ...prev.expenses],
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
        staff: [...prev.staff, { ...member, ...(branchContextId !== "main" ? { branchId: branchContextId } : {}) }],
      }),
      `Added staff member ${member.fullName}`,
    );
  };

  const handleSaveStaffMember = (member: StaffMember) => {
    const scopedMember = {
      ...member,
      ...(branchContextId !== "main" ? { branchId: branchContextId } : {}),
    };
    onUpdateState(
      (prev) => ({
        ...prev,
        staff: prev.staff.some((item) => item.id === member.id)
          ? prev.staff.map((item) => (item.id === member.id ? scopedMember : item))
          : [...prev.staff, scopedMember],
      }),
      `Saved staff member ${member.fullName}`,
    );
  };

  const handleToggleStaffActive = (staffId: string) => {
    onUpdateState(
      (prev) => ({
        ...prev,
        staff: prev.staff.map((member) =>
          member.id === staffId ? { ...member, active: !member.active } : member,
        ),
      }),
      `Changed staff status ${staffId}`,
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

  const handleSaveCampus = (campus: SchoolCampus) => {
    onUpdateState((prev) => ({
      ...prev,
      campuses: (prev.campuses ?? []).some((item) => item.id === campus.id)
        ? (prev.campuses ?? []).map((item) => item.id === campus.id ? campus : item)
        : [...(prev.campuses ?? []), campus],
    }), `Saved campus ${campus.name}`);
  };

  const handleTransferStudents = (studentIds: string[], toClassId: string, reason: string, destination?: { campusId?: string; branchId?: string }) => {
    const targetClass = safeState.classes.find((item) => item.id === toClassId);
    if (!targetClass) return;
    const transferredAt = new Date().toISOString();
    onUpdateState((prev) => {
      const records: SchoolTransferRecord[] = prev.students.filter((student) => studentIds.includes(student.id)).map((student) => ({
        id: `transfer-student-${student.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        personType: "student",
        personId: student.id,
        personName: student.fullName,
        reason,
        transferredAt,
        transferredBy: actorLabel,
        fromClassId: student.classId,
        toClassId,
        fromCampusId: student.campusId,
        toCampusId: destination?.campusId || targetClass.campusId || student.campusId,
        fromBranchId: student.branchId,
        toBranchId: destination?.branchId || targetClass.branchId || student.branchId,
      }));
      const ids = new Set(records.map((record) => record.personId));
      return {
        ...prev,
        students: prev.students.map((student) => ids.has(student.id) ? { ...student, classId: toClassId, campusId: destination?.campusId || targetClass.campusId || student.campusId, branchId: destination?.branchId || targetClass.branchId || student.branchId } : student),
        transfers: [...(prev.transfers ?? []), ...records],
      };
    }, `Transferred ${studentIds.length} student(s) to ${targetClass.name}: ${reason}`);
  };

  const handleTransferStaff = (staffId: string, reason: string, destination?: { campusId?: string; branchId?: string }) => {
    const person = safeState.staff.find((item) => item.id === staffId);
    if (!person) return;
    const record: SchoolTransferRecord = {
      id: `transfer-staff-${person.id}-${Date.now()}`,
      personType: "staff",
      personId: person.id,
      personName: person.fullName,
      reason,
      transferredAt: new Date().toISOString(),
      transferredBy: actorLabel,
      fromCampusId: person.campusId,
      toCampusId: destination?.campusId || person.campusId,
      fromBranchId: person.branchId,
      toBranchId: destination?.branchId || person.branchId,
    };
    onUpdateState((prev) => ({
      ...prev,
      staff: prev.staff.map((item) => item.id === staffId ? { ...item, campusId: destination?.campusId || item.campusId, branchId: destination?.branchId || item.branchId } : item),
      transfers: [...(prev.transfers ?? []), record],
    }), `Transferred teacher ${person.fullName}${destination?.branchId ? ` to branch ${workspaceBranches.find((branch) => branch.id === destination.branchId)?.name || destination.branchId}` : ""}: ${reason}`);
  };

  const renderSection = () => {
    switch (effectivePage) {
      case "school:transfers":
        return <SchoolTransfersView students={safeState.students} classes={safeState.classes} staff={safeState.staff} campuses={safeState.campuses ?? []} branches={workspaceBranches} transfers={safeState.transfers ?? []} studentLifecycleRecords={safeState.studentLifecycleRecords ?? []} actorLabel={actorLabel} userRole={userRole} onTransferStudents={handleTransferStudents} onTransferStaff={handleTransferStaff} onStudentDeparture={handleStudentDeparture} />;
      case "school:campuses":
        return <CampusesView campuses={safeState.campuses ?? []} activeCampusId={safeState.activeCampusId ?? "all"} classes={safeState.classes} students={safeState.students} staff={safeState.staff} feePayments={safeState.feePayments} defaultCurrency={displayCurrency} currencies={safeState.settings.currencies} userRole={userRole} onSelectActiveCampus={(campusId) => onUpdateState((prev) => ({ ...prev, activeCampusId: campusId }), `Selected campus ${campusId}`)} onSaveCampus={handleSaveCampus} onDeleteCampus={(campusId) => onUpdateState((prev) => ({ ...prev, campuses: (prev.campuses ?? []).filter((item) => item.id !== campusId), activeCampusId: prev.activeCampusId === campusId ? "all" : prev.activeCampusId }), `Deleted campus ${campusId}`)} />;
      case "school:logistics":
        return <StudentLogisticsView terms={safeState.terms} classes={safeState.classes} students={safeState.students} catalog={safeState.logisticsCatalog ?? []} charges={safeState.logisticsCharges ?? []} defaultCurrency={displayCurrency} currencies={safeState.settings.currencies} userRole={userRole} actorLabel={actorLabel} onSaveCatalogItem={(item) => onUpdateState((prev) => ({ ...prev, logisticsCatalog: (prev.logisticsCatalog ?? []).some((row) => row.id === item.id) ? (prev.logisticsCatalog ?? []).map((row) => row.id === item.id ? item : row) : [...(prev.logisticsCatalog ?? []), item] }), `Saved logistics item ${item.name}`)} onDeleteCatalogItem={(itemId) => onUpdateState((prev) => ({ ...prev, logisticsCatalog: (prev.logisticsCatalog ?? []).filter((item) => item.id !== itemId) }), `Deleted logistics item ${itemId}`)} onAddCharges={(rows) => onUpdateState((prev) => ({ ...prev, logisticsCharges: [...(prev.logisticsCharges ?? []), ...rows] }), `Added ${rows.length} student logistics charges`)} onRecordChargePayment={(chargeId, amountGhs) => onUpdateState((prev) => ({ ...prev, logisticsCharges: (prev.logisticsCharges ?? []).map((charge) => charge.id === chargeId ? { ...charge, amountPaidGhs: Math.min(charge.totalGhs, charge.amountPaidGhs + amountGhs), status: charge.amountPaidGhs + amountGhs >= charge.totalGhs ? "billed" : "pending_payment" } : charge) }), `Recorded logistics payment ${chargeId}`)} onMarkChargeIssued={(chargeId, issuedBy) => onUpdateState((prev) => ({ ...prev, logisticsCharges: (prev.logisticsCharges ?? []).map((charge) => charge.id === chargeId ? { ...charge, status: "issued", issuedAt: new Date().toISOString().slice(0, 10), issuedBy } : charge) }), `Issued logistics item ${chargeId}`)} onDeleteCharge={(chargeId) => onUpdateState((prev) => ({ ...prev, logisticsCharges: (prev.logisticsCharges ?? []).filter((charge) => charge.id !== chargeId) }), `Deleted logistics charge ${chargeId}`)} />;
      case "school:payments":
        return organizationId ? <SchoolPaymentsView organizationId={organizationId} organizationName={organizationName || safeState.settings.schoolName || "School"} userRole={userRole} /> : <p className="rounded-xl border p-4 text-sm">Organization context is unavailable for payments.</p>;
      case "school:communications":
        return organizationId ? <SchoolCommunicationsView organizationId={organizationId} organizationName={organizationName || safeState.settings.schoolName || "School"} schoolState={safeState} userRole={userRole} /> : <p className="rounded-xl border p-4 text-sm">Organization context is unavailable for communications.</p>;
      case "school:analytics":
        return (
          <AnalyticsReportsView schoolState={safeState} userRole={userRole} />
        );

      case "school:portal": {
        const scopedStudentId =
          userRole === "student"
            ? currentStudentId || ""
            : portalPreviewStudentId || safeState.students[0]?.id || "";

        return (
          <div className="space-y-4">
            {userRole !== "student" && safeState.students.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-200 bg-cyan-50/60 p-3 dark:border-cyan-900/50 dark:bg-cyan-950/30">
                <span className="text-xs font-semibold text-cyan-900 dark:text-cyan-200">
                  Staff Portal Preview — Select Student:
                </span>
                <select
                  value={scopedStudentId}
                  onChange={(e) => setPortalPreviewStudentId(e.target.value)}
                  className="rounded-lg border border-cyan-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
            schoolName={safeState.settings.schoolName || "School"}
            schoolLogo={safeState.settings.logoDataUrl}
            idCardAccentColor={safeState.settings.idCardAccentColor}
            onUpdateStudent={handleUpdateStudent}
            onOpenStudentPortal={(studentId) => {
              setPortalPreviewStudentId(studentId);
              onNavigate?.("school:portal");
            }}
            onNavigateToAdmissions={() => onNavigate?.("school:admissions")}
          />
        );

      case "school:guardians":
        return (
          <GuardiansDirectoryView
            guardians={safeState.guardians}
            students={safeState.students}
            userRole={userRole}
            onSave={handleSaveGuardian}
            onDelete={handleDeleteGuardian}
            onLinkStudent={handleLinkGuardianStudent}
          />
        );

      case "school:classes":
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

      case "school:subjects":
        return (
          <SubjectsView
            category={safeState.settings.category}
            subjects={safeState.subjects}
            staff={safeState.staff}
            userRole={userRole}
            onSave={handleSaveSubject}
            onDelete={handleDeleteSubject}
          />
        );

      case "school:timetable":
        return (
          <TimetableView
            slots={safeState.timetable}
            classes={safeState.classes}
            subjects={safeState.subjects}
            staff={safeState.staff}
            userRole={userRole}
            onSave={handleSaveTimetableSlot}
            onDelete={handleDeleteTimetableSlot}
          />
        );

      case "school:academic-terms":
        return (
          <AcademicTermsView
            terms={safeState.terms}
            userRole={userRole}
            onSave={handleSaveTerm}
            onSetCurrent={handleSetCurrentTerm}
            onToggleClosed={handleToggleTermClosed}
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
            onCompleteStudents={handleCompleteStudents}
          />
        );

      case "school:attendance-daily":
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

      case "school:attendance-report":
        return (
          <AttendanceReportsView
            terms={safeState.terms}
            classes={safeState.classes}
            students={safeState.students}
            sessions={safeState.attendanceSessions}
          />
        );

      case "school:scores":
        return (
          <ScoreEntryView
            terms={safeState.terms}
            classes={safeState.classes}
            subjects={safeState.subjects}
            students={safeState.students}
            scores={safeState.scores}
            gradingScheme={activeScheme}
            gradingSchemes={safeState.settings.gradingSchemes}
            activeGradingSchemeId={safeState.settings.activeGradingSchemeId}
            userRole={userRole}
            onSaveScore={handleSaveScore}
          />
        );

      case "school:broadsheet":
        return (
          <ClassBroadsheetView
            terms={safeState.terms}
            classes={safeState.classes}
            students={safeState.students}
            subjects={safeState.subjects}
            scores={safeState.scores}
            scheme={activeScheme}
            schemes={safeState.settings.gradingSchemes}
            activeGradingSchemeId={safeState.settings.activeGradingSchemeId}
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
            gradingSchemes={safeState.settings.gradingSchemes}
            activeGradingSchemeId={safeState.settings.activeGradingSchemeId}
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
            terms={safeState.terms}
            classes={safeState.classes}
            feeStructures={safeState.feeStructures}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            onSaveFeeItem={handleSaveFeeItem}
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
        return (
          <StaffDirectoryView
            staff={safeState.staff}
            userRole={userRole}
            branches={workspaceBranches}
            onSave={handleSaveStaffMember}
            onToggleActive={handleToggleStaffActive}
          />
        );

      case "school:staff-invitations":
        return <StaffInvitationsView organizationId={organizationId} userRole={userRole} onAudit={(action) => onUpdateState((prev) => prev, action)} />;

      case "school:payroll":
        return (
          <PayrollView
            staff={safeState.staff}
            payrollEntries={safeState.payrollEntries}
            defaultCurrency={displayCurrency}
            currencies={safeState.settings.currencies}
            userRole={userRole}
            showStaffForm={false}
            onAddStaffMember={handleAddStaffMember}
            onGeneratePayrollRun={handleGeneratePayrollRun}
            onMarkPayrollPaid={handleMarkPayrollPaid}
          />
        );

      case "school:overview":
      default: {
        const activeStudentsCount = safeState.students.filter(
          (s) => s.status === "active",
        ).length;
        const totalStudentsCount = safeState.students.length;
        const activeClassesCount = safeState.classes.filter(
          (c) => c.active,
        ).length;
        const activeStaffCount = safeState.staff.filter(
          (st) => st.active,
        ).length;
        const validPayments = safeState.feePayments.filter((p) => !p.voided);
        const totalCollectedGhs = roundMoney(
          validPayments.reduce((sum, p) => sum + p.amountGhs, 0),
        );
        const totalExpensesGhs = roundMoney(
          safeState.expenses.reduce((sum, e) => sum + e.amountGhs, 0),
        );
        const netBalanceGhs = roundMoney(totalCollectedGhs - totalExpensesGhs);
        const totalCashFlow = totalCollectedGhs + totalExpensesGhs;
        const collectedSharePercent =
          totalCashFlow > 0
            ? Math.round((totalCollectedGhs / totalCashFlow) * 100)
            : 0;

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

        const rankingClass = safeState.classes[0];
        const rankingScheme = rankingClass
          ? getGradingSchemeForStage(safeState.settings.gradingSchemes, safeState.settings.activeGradingSchemeId, rankingClass.stage)
          : activeScheme;
        const topRankings = computeClassRankings(
          safeState.students.map((s) => s.id),
          safeState.scores,
          activeTerm?.id ?? "term-current",
          rankingClass?.id ?? "",
          rankingScheme,
          safeState.subjects,
        ).slice(0, 5);

        const quickActions = [
          {
            id: "school:admissions",
            label: "Admit Student",
            description: "Register new learner & guardian",
            icon: UserPlus,
            accent:
              "bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900",
          },
          {
            id: "school:attendance-daily",
            label: "Daily Attendance",
            description: "Mark present, absent & late",
            icon: ClipboardCheck,
            accent:
              "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900",
          },
          {
            id: "school:fee-pos",
            label: "Collect Fees",
            description: "Issue receipt & update balance",
            icon: DollarSign,
            accent:
              "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
          },
          {
            id: "school:scores",
            label: "Enter Scores",
            description: "Record class & exam marks",
            icon: BookOpen,
            accent:
              "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900",
          },
          {
            id: "school:report-cards",
            label: "Report Cards",
            description: "Generate term summaries",
            icon: FileText,
            accent:
              "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900",
          },
        ].filter((action) => isRouteAllowedForRole(action.id, userRole));

        return (
          <div className="space-y-6">
            {/* Hero Banner */}
            <section className="school-overview-hero relative overflow-hidden rounded-2xl p-6 text-white shadow-md sm:p-7">
              <div
                aria-hidden="true"
                className="school-hero-orb school-hero-orb--top"
              />
              <div
                aria-hidden="true"
                className="school-hero-orb school-hero-orb--bottom"
              />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="school-hero-mark flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-cyan-100 ring-1 ring-white/25 backdrop-blur-sm">
                    <GraduationCap size={24} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="school-hero-eyebrow text-xs font-semibold uppercase tracking-widest text-cyan-200">
                      School management overview
                    </p>
                    <h2 className="school-hero-title mt-1 truncate text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                      {safeState.settings.schoolName || "School Overview"}
                    </h2>
                    <div className="school-hero-meta mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="school-level-badge rounded-full bg-white/15 px-3 py-1 font-semibold text-white ring-1 ring-white/20">
                        {SCHOOL_CATEGORY_LABELS[safeState.settings.category]}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 font-medium text-emerald-100 ring-1 ring-emerald-300/30">
                        <Calendar size={12} aria-hidden="true" />
                        {activeTerm
                          ? `${activeTerm.academicYear} · ${activeTerm.termName}`
                          : "No active term"}
                      </span>
                      {activeTerm && (
                        <span className="text-cyan-100/80">
                          {activeTerm.startDate} → {activeTerm.endDate}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {onNavigate && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate("school:admissions")}
                      className="school-hero-primary inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-[#0B3B45] shadow-sm transition hover:bg-cyan-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      Admit student{" "}
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate("school:fee-pos")}
                      className="school-hero-secondary rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                    >
                      Record a payment
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Color-Coded KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="school-metric-card relative overflow-hidden rounded-2xl border border-cyan-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-cyan-900/60 dark:bg-slate-900">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-teal-500" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Active students
                  </span>
                  <span className="rounded-lg bg-cyan-50 p-2 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
                    <Users size={18} aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {activeStudentsCount}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {totalStudentsCount} total enrolled · {activeClassesCount}{" "}
                  active classes
                </p>
              </div>

              <div className="school-metric-card relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-emerald-900/60 dark:bg-slate-900">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-green-500" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Fees collected
                  </span>
                  <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <TrendingUp size={18} aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">
                  {formatGhs(totalCollectedGhs)}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {validPayments.length} verified receipt
                  {validPayments.length === 1 ? "" : "s"} recorded
                </p>
              </div>

              <div className="school-metric-card relative overflow-hidden rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-amber-900/60 dark:bg-slate-900">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    School expenses
                  </span>
                  <span className="rounded-lg bg-amber-50 p-2 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    <TrendingDown size={18} aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 text-2xl font-extrabold tracking-tight text-amber-700 dark:text-amber-300">
                  {formatGhs(totalExpensesGhs)}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {safeState.expenses.length} expense voucher
                  {safeState.expenses.length === 1 ? "" : "s"} logged
                </p>
              </div>

              <div className="school-metric-card relative overflow-hidden rounded-2xl border border-violet-200/80 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-violet-900/60 dark:bg-slate-900">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-500 to-purple-500" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    Average attendance
                  </span>
                  <span className="rounded-lg bg-violet-50 p-2 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                    <ClipboardCheck size={18} aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tracking-tight text-violet-700 dark:text-violet-300">
                    {avgAttendanceRate}%
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      avgAttendanceRate >= 85
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                        : avgAttendanceRate >= 70
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                          : "bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300"
                    }`}
                  >
                    {avgAttendanceRate >= 85
                      ? "Healthy"
                      : avgAttendanceRate >= 70
                        ? "Watch"
                        : "Low"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {safeState.attendanceSessions.length} session
                  {safeState.attendanceSessions.length === 1 ? "" : "s"} ·{" "}
                  {activeStaffCount} active staff
                </p>
              </div>
            </div>

            {/* Financial Snapshot & Quick Navigation */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Financial Snapshot
                  </h3>
                  <Wallet
                    size={16}
                    className="text-slate-400"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-4">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Net Balance (Fees − Expenses)
                  </p>
                  <p
                    className={`mt-1 text-2xl font-extrabold ${
                      netBalanceGhs >= 0
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-red-700 dark:text-red-300"
                    }`}
                  >
                    {formatGhs(netBalanceGhs)}
                  </p>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Income ({collectedSharePercent}%)
                    </span>
                    <span className="text-amber-700 dark:text-amber-300">
                      Expenses ({100 - collectedSharePercent}%)
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${collectedSharePercent}%` }}
                    />
                    <div
                      className="bg-amber-500 transition-all"
                      style={{
                        width:
                          totalCashFlow > 0
                            ? `${100 - collectedSharePercent}%`
                            : "0%",
                      }}
                    />
                  </div>
                </div>
              </div>

              {onNavigate && quickActions.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Quick Workspace Actions
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Jump straight to common daily tasks for your role
                  </p>
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {quickActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => onNavigate(action.id)}
                          className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${action.accent}`}
                        >
                          <Icon
                            size={18}
                            className="mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold">
                              {action.label}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] opacity-80">
                              {action.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Top Standings Leaderboard */}
            {topRankings.length > 0 && rankingClass?.stage !== "creche_kg" && (
              <div className="school-rankings space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Top Standings ({safeState.classes[0]?.name ?? "Class"})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Highest-scoring learners in the current term
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Top {topRankings.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  {topRankings.map((r) => {
                    const stu = safeState.students.find(
                      (s) => s.id === r.studentId,
                    );
                    const band = resolveGradeBand(
                      r.averagePercent,
                      rankingScheme,
                    );
                    const badgeClass =
                      r.position === 1
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
                        : r.position === 2
                          ? "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200"
                          : r.position === 3
                            ? "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300"
                            : "bg-cyan-50 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300";

                    return (
                      <li
                        key={r.studentId}
                        className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeClass}`}
                          >
                            #{r.position}
                          </span>
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {stu?.fullName ?? r.studentId}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="hidden h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:block">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{
                                width: `${Math.min(100, Math.max(0, r.averagePercent))}%`,
                              }}
                            />
                          </div>
                          <span className="min-w-[4.5rem] text-right font-bold text-slate-900 dark:text-white">
                            {r.averagePercent}%{" "}
                            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                              ({band?.code ?? "-"})
                            </span>
                          </span>
                        </div>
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
    <div className={`school-workspace space-y-5 ${branchContextId !== "main" ? "school-workspace--branch" : ""}`}>
      <header className="school-workspace-header">
        <div className="school-workspace-brand">
          <div className="school-workspace-brandmark">
            {safeState.settings.logoDataUrl ? (
              <img
                src={safeState.settings.logoDataUrl}
                alt={`${safeState.settings.schoolName || "School"} logo`}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <GraduationCap size={28} aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="school-workspace-kicker">
              School workspace
            </p>
            <h1 className="school-workspace-name">
              {safeState.settings.schoolName || "School workspace"}
            </h1>
            {safeState.settings.motto && (
              <p className="school-workspace-motto">
                {safeState.settings.motto}
              </p>
            )}
          </div>
        </div>
        <span className="school-workspace-role">
          {userRole}
        </span>
      </header>

      {(userRole === "owner" || userRole === "manager") && workspaceBranches.length > 0 && (
        <section className={`overflow-hidden rounded-[26px] border shadow-sm ${branchContextId === "main" ? "border-slate-200 bg-gradient-to-r from-slate-50 via-white to-indigo-50 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40" : "border-teal-200 bg-gradient-to-br from-[#092f36] via-[#0b5960] to-[#087f72] text-white shadow-teal-950/20 dark:border-teal-800"}`}>
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${branchContextId === "main" ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200" : "bg-white/15 text-teal-50 ring-1 ring-white/20"}`}>
                {branchContextId === "main" ? <Building2 size={23} /> : <MapPin size={23} />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={`text-[10px] font-extrabold uppercase tracking-[0.2em] ${branchContextId === "main" ? "text-indigo-700 dark:text-indigo-300" : "text-teal-100"}`}>
                    {branchContextId === "main" ? "Main school · central office" : "Sub-branch · local operations"}
                  </p>
                  {branchContextId !== "main" && <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">Branch desk</span>}
                </div>
                <h2 className={`mt-1 text-xl font-black tracking-tight sm:text-2xl ${branchContextId === "main" ? "text-slate-900 dark:text-white" : "text-white"}`}>{branchName}</h2>
                <p className={`mt-1 max-w-2xl text-sm ${branchContextId === "main" ? "text-slate-600 dark:text-slate-300" : "text-teal-50/80"}`}>
                  {branchContextId === "main" ? "Central view across the main school. Switch to a sub-branch for its own daily picture and records." : "A focused workspace for this location. Admissions, classes, staff, attendance, fees and reports are scoped to this branch."}
                </p>
                {selectedBranch && (selectedBranch.address || selectedBranch.phone) && <p className="mt-2 text-xs font-medium text-teal-50/70">{[selectedBranch.address, selectedBranch.phone].filter(Boolean).join(" · ")}</p>}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-end">
              <label className={`text-xs font-semibold ${branchContextId === "main" ? "text-slate-600 dark:text-slate-300" : "text-teal-50"}`}>
                Workspace location
                <select value={branchContextId} onChange={(event) => setBranchContextId(event.target.value)} className={`mt-1.5 min-w-52 rounded-xl border px-3 py-2.5 text-sm font-bold outline-none ring-offset-2 transition focus:ring-2 ${branchContextId === "main" ? "border-slate-300 bg-white text-slate-900 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white" : "border-white/25 bg-[#0b4d53] text-white focus:ring-teal-200"}`}>
                  <option value="main">Main school</option>
                  {workspaceBranches.filter((branch) => branch.status === "active").map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
              {branchContextId !== "main" && <span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-center text-xs font-bold text-teal-50">{safeState.students.length} learners · {safeState.classes.length} classes</span>}
              {branchContextId === "main" && workspaceBranches.length === 0 && userRole === "owner" && <button type="button" onClick={() => onNavigate?.("workspace:branches")} className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-bold text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">Set up a sub-branch</button>}
            </div>
          </div>
          {branchContextId !== "main" && (
            <div className="grid gap-px border-t border-white/15 bg-white/10 sm:grid-cols-3">
              <div className="bg-black/10 px-5 py-3"><p className="text-[10px] font-bold uppercase tracking-widest text-teal-100/70">Active learners</p><p className="mt-1 text-lg font-extrabold">{safeState.students.filter((student) => student.status === "active").length}</p></div>
              <div className="bg-black/10 px-5 py-3"><p className="text-[10px] font-bold uppercase tracking-widest text-teal-100/70">Active staff</p><p className="mt-1 text-lg font-extrabold">{safeState.staff.filter((staff) => staff.active).length}</p></div>
              <div className="bg-black/10 px-5 py-3"><p className="text-[10px] font-bold uppercase tracking-widest text-teal-100/70">Current term</p><p className="mt-1 text-lg font-extrabold">{activeTerm ? `${activeTerm.academicYear} · ${activeTerm.termName}` : "Not configured"}</p></div>
            </div>
          )}
        </section>
      )}

      {safeState.terms.length === 0 && userRole !== "student" && (
        <section
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          role="status"
        >
          <div>
            <h2 className="text-sm font-semibold">
              Academic term not configured
            </h2>
            <p className="mt-0.5 text-xs opacity-80">
              Add your school’s academic year and term dates to enable term
              based attendance, assessments, reports, and fees.
            </p>
          </div>
          {userRole === "owner" || userRole === "manager" ? (
            <button
              type="button"
              onClick={() => onNavigate?.("school:academic-terms")}
              className="rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-900"
            >
              Configure academic terms
            </button>
          ) : (
            <span className="text-xs font-medium">
              Ask an owner or manager to configure terms.
            </span>
          )}
        </section>
      )}

      {effectivePage !== "school:overview" &&
        effectivePage !== "school:portal" && (
          <div className="school-context-bar">
            <div className="school-context-icon">
              <GraduationCap size={21} aria-hidden="true" />
            </div>
            <div className="school-context-level">
              <span>School level workspace</span>
              <strong>
                {SCHOOL_CATEGORY_LABELS[safeState.settings.category]}
              </strong>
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
