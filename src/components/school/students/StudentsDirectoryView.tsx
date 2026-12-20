import { useMemo, useState } from "react";
import {
  calculateStudentFeeSummary,
  convertFromGhs,
  formatCurrencyAmount,
  isStageAllowedInCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  AcademicTerm,
  CurrencyCode,
  FeePaymentRecord,
  FeeStructureItem,
  GuardianContact,
  SchoolCategoryId,
  SchoolClass,
  SchoolCurrencyRate,
  SchoolRole,
  StudentRecord,
  StudentStatus,
} from "../types";

export interface StudentsDirectoryViewProps {
  schoolCategory: SchoolCategoryId;
  students: readonly StudentRecord[];
  classes: readonly SchoolClass[];
  guardians: readonly GuardianContact[];
  feeStructures: readonly FeeStructureItem[];
  feePayments: readonly FeePaymentRecord[];
  activeTerm?: AcademicTerm | null;
  displayCurrency?: CurrencyCode;
  currencies?: readonly SchoolCurrencyRate[];
  userRole: SchoolRole;
  onUpdateStudent: (
    studentId: string,
    patch: Partial<StudentRecord>,
  ) => void;
  onOpenStudentPortal: (studentId: string) => void;
  onNavigateToAdmissions?: () => void;
}

export default function StudentsDirectoryView({
  schoolCategory,
  students,
  classes,
  guardians,
  feeStructures,
  feePayments,
  activeTerm,
  displayCurrency = "GHS",
  currencies,
  userRole,
  onUpdateStudent,
  onOpenStudentPortal,
  onNavigateToAdmissions,
}: StudentsDirectoryViewProps) {
  const canManage = ["owner", "manager", "cashier"].includes(userRole);

  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StudentStatus | "all">(
    "active",
  );

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes],
  );
  const guardianMap = useMemo(
    () => new Map(guardians.map((g) => [g.id, g])),
    [guardians],
  );

  const eligibleClasses = useMemo(
    () =>
      classes.filter((c) => isStageAllowedInCategory(schoolCategory, c.stage)),
    [classes, schoolCategory],
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((stu) => {
      if (statusFilter !== "all" && stu.status !== statusFilter) return false;
      if (classFilter !== "all" && stu.classId !== classFilter) return false;
      if (!q) return true;
      const guardianNames = stu.guardianIds
        .map((gid) => guardianMap.get(gid)?.fullName ?? "")
        .join(" ")
        .toLowerCase();
      return (
        stu.fullName.toLowerCase().includes(q) ||
        stu.admissionNumber.toLowerCase().includes(q) ||
        (stu.portalUsername ?? "").toLowerCase().includes(q) ||
        guardianNames.includes(q)
      );
    });
  }, [students, statusFilter, classFilter, searchQuery, guardianMap]);

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, displayCurrency, currencies);
    return formatCurrencyAmount(converted, displayCurrency, currencies);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Student Directory</h2>
          <p className="text-xs opacity-75">
            {SCHOOL_CATEGORY_LABELS[schoolCategory]} • {filteredStudents.length}{" "}
            of {students.length} student(s) shown
          </p>
        </div>
        {canManage && onNavigateToAdmissions && (
          <button
            type="button"
            onClick={onNavigateToAdmissions}
            className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            + Admit New Student
          </button>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 dark:border-slate-800">
        <input
          type="search"
          placeholder="Search name, admission ID, portal handle, or guardian..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="min-w-[240px] flex-1 rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All Classes</option>
          {eligibleClasses.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
              {cls.stream ? ` (${cls.stream})` : ""}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as StudentStatus | "all")
          }
          className="rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="active">Active</option>
          <option value="graduated">Graduated</option>
          <option value="transferred">Transferred</option>
          <option value="withdrawn">Withdrawn</option>
          <option value="all">All Statuses</option>
        </select>
      </div>

      {/* Directory Table */}
      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Admission ID</th>
              <th className="p-3">Student</th>
              <th className="p-3">Class</th>
              <th className="p-3">Guardian</th>
              <th className="p-3">Fee Balance</th>
              <th className="p-3">Portal Access</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.map((stu) => {
              const cls = classMap.get(stu.classId);
              const primaryGuardian = stu.guardianIds[0]
                ? guardianMap.get(stu.guardianIds[0])
                : undefined;
              const feeSummary = calculateStudentFeeSummary(
                stu,
                cls,
                feeStructures,
                feePayments,
                activeTerm?.id,
              );

              return (
                <tr
                  key={stu.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-3 font-mono text-xs">
                    {stu.admissionNumber}
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{stu.fullName}</div>
                    <div className="text-xs opacity-70 capitalize">
                      {stu.gender} • {stu.boardingStatus}
                    </div>
                  </td>
                  <td className="p-3">
                    {canManage ? (
                      <select
                        value={stu.classId}
                        onChange={(e) =>
                          onUpdateStudent(stu.id, { classId: e.target.value })
                        }
                        className="rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        {eligibleClasses.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.name}
                            {opt.stream ? ` (${opt.stream})` : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{cls?.name ?? "Unassigned"}</span>
                    )}
                  </td>
                  <td className="p-3 text-xs">
                    {primaryGuardian ? (
                      <>
                        <div className="font-medium">
                          {primaryGuardian.fullName}
                        </div>
                        <div className="opacity-75">{primaryGuardian.phone}</div>
                      </>
                    ) : (
                      <span className="opacity-60">—</span>
                    )}
                  </td>
                  <td className="p-3 font-medium">
                    {formatMoney(feeSummary.balanceGhs)}
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={stu.portalEnabled}
                        onChange={(e) =>
                          onUpdateStudent(stu.id, {
                            portalEnabled: e.target.checked,
                          })
                        }
                      />
                      <span className="text-xs">
                        {stu.portalEnabled
                          ? stu.portalUsername || "Enabled"
                          : "Disabled"}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenStudentPortal(stu.id)}
                      className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      Open Portal
                    </button>
                  </td>
                </tr>
              );
            })}

            {filteredStudents.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-sm opacity-70">
                  No students match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
