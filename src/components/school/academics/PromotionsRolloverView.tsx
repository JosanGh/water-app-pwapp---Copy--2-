import { useMemo, useState } from "react";
import {
  isStageAllowedInCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  SchoolCategoryId,
  SchoolClass,
  SchoolRole,
  StudentRecord,
  StudentStatus,
} from "../types";

export interface PromotionsRolloverViewProps {
  schoolCategory: SchoolCategoryId;
  classes: readonly SchoolClass[];
  students: readonly StudentRecord[];
  userRole: SchoolRole;
  onPromoteStudents: (
    updates: Array<{
      studentId: string;
      nextClassId: string;
      nextStatus?: StudentStatus;
    }>,
  ) => void;
}

export default function PromotionsRolloverView({
  schoolCategory,
  classes,
  students,
  userRole,
  onPromoteStudents,
}: PromotionsRolloverViewProps) {
  const canPromote = ["owner", "manager"].includes(userRole);

  const eligibleClasses = useMemo(
    () =>
      classes
        .filter((c) => c.active && isStageAllowedInCategory(schoolCategory, c.stage))
        .sort((a, b) => a.levelOrder - b.levelOrder),
    [classes, schoolCategory],
  );

  const [sourceClassId, setSourceClassId] = useState<string>(
    eligibleClasses[0]?.id ?? "",
  );

  const suggestedTargetClassId = useMemo(() => {
    const idx = eligibleClasses.findIndex((c) => c.id === sourceClassId);
    if (idx >= 0 && idx + 1 < eligibleClasses.length) {
      return eligibleClasses[idx + 1].id;
    }
    return "GRADUATE";
  }, [eligibleClasses, sourceClassId]);

  const [targetSelection, setTargetSelection] = useState<string>(
    suggestedTargetClassId,
  );
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const sourceStudents = useMemo(
    () =>
      students.filter(
        (s) => s.classId === sourceClassId && s.status === "active",
      ),
    [students, sourceClassId],
  );

  const checkedStudentIds = useMemo(() => {
    return sourceStudents
      .filter((s) => selectedIds[s.id] !== false)
      .map((s) => s.id);
  }, [sourceStudents, selectedIds]);

  const toggleStudent = (studentId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === false ? true : false,
    }));
  };

  const handleApplyPromotion = () => {
    if (!canPromote) {
      setStatusMessage("Only School Owners or Managers can run promotions.");
      return;
    }
    if (checkedStudentIds.length === 0) {
      setStatusMessage("Select at least one active student to promote.");
      return;
    }

    const isGraduate = targetSelection === "GRADUATE";
    const updates = checkedStudentIds.map((studentId) => ({
      studentId,
      nextClassId: isGraduate ? sourceClassId : targetSelection,
      nextStatus: isGraduate ? ("graduated" as StudentStatus) : ("active" as StudentStatus),
    }));

    onPromoteStudents(updates);
    setSelectedIds({});
    setStatusMessage(
      isGraduate
        ? `Marked ${updates.length} student(s) as graduated.`
        : `Promoted ${updates.length} student(s) to the target class.`,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Term & Class Promotions</h2>
        <p className="text-xs opacity-75">
          {SCHOOL_CATEGORY_LABELS[schoolCategory]} • Advance students to the
          next class or mark terminal cohorts as graduated
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-3 dark:border-slate-800">
        <div>
          <label className="block text-xs font-medium mb-1">From Class</label>
          <select
            value={sourceClassId}
            onChange={(e) => {
              const nextSrc = e.target.value;
              setSourceClassId(nextSrc);
              const idx = eligibleClasses.findIndex((c) => c.id === nextSrc);
              setTargetSelection(
                idx >= 0 && idx + 1 < eligibleClasses.length
                  ? eligibleClasses[idx + 1].id
                  : "GRADUATE",
              );
              setSelectedIds({});
            }}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {eligibleClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
                {cls.stream ? ` (${cls.stream})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            Promote To / Action
          </label>
          <select
            value={targetSelection}
            onChange={(e) => setTargetSelection(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {eligibleClasses
              .filter((c) => c.id !== sourceClassId)
              .map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                  {cls.stream ? ` (${cls.stream})` : ""}
                </option>
              ))}
            <option value="GRADUATE">Graduate (Completed Terminal Level)</option>
          </select>
        </div>

        <div className="flex items-end">
          {canPromote && (
            <button
              type="button"
              disabled={checkedStudentIds.length === 0}
              onClick={handleApplyPromotion}
              className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
            >
              Promote Selected ({checkedStudentIds.length})
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3 w-10">Include</th>
              <th className="p-3">Admission No.</th>
              <th className="p-3">Student Name</th>
              <th className="p-3">Boarding</th>
            </tr>
          </thead>
          <tbody>
            {sourceStudents.map((stu) => {
              const isChecked = selectedIds[stu.id] !== false;
              return (
                <tr
                  key={stu.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-3">
                    <input
                      type="checkbox"
                      disabled={!canPromote}
                      checked={isChecked}
                      onChange={() => toggleStudent(stu.id)}
                    />
                  </td>
                  <td className="p-3 font-mono text-xs">
                    {stu.admissionNumber}
                  </td>
                  <td className="p-3 font-medium">{stu.fullName}</td>
                  <td className="p-3 text-xs capitalize">
                    {stu.boardingStatus}
                  </td>
                </tr>
              );
            })}
            {sourceStudents.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-sm opacity-70">
                  No active students in the selected source class.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
