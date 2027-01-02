import { useMemo, useState } from "react";
import {
  isTerminalSchoolClass,
  isStageAllowedInCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  SchoolCategoryId,
  SchoolClass,
  SchoolRole,
  StudentRecord,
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
    }>,
  ) => void;
  onCompleteStudents: (studentIds: string[], effectiveDate: string) => void;
}

export default function PromotionsRolloverView({
  schoolCategory,
  classes,
  students,
  userRole,
  onPromoteStudents,
  onCompleteStudents,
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
  const sourceClass = eligibleClasses.find((item) => item.id === sourceClassId);
  const promotionTargets = sourceClass
    ? eligibleClasses.filter((item) => item.levelOrder > sourceClass.levelOrder)
    : [];
  const suggestedTargetClassId = promotionTargets[0]?.id ?? "";

  const [targetSelection, setTargetSelection] = useState<string>(
    suggestedTargetClassId,
  );
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [completionDate, setCompletionDate] = useState(new Date().toISOString().slice(0, 10));
  const canCompleteSchool = isTerminalSchoolClass(schoolCategory, eligibleClasses, sourceClassId);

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
    if (!targetSelection) {
      setStatusMessage("No higher class is configured. Create the next eligible class or use the separate school-completion action if this is the terminal class.");
      return;
    }

    const updates = checkedStudentIds.map((studentId) => ({
      studentId,
      nextClassId: targetSelection,
    }));

    onPromoteStudents(updates);
    setSelectedIds({});
    setStatusMessage(`Promoted ${updates.length} student(s) to the target class.`);
  };

  const handleCompleteSchool = () => {
    if (!canPromote || !canCompleteSchool || !completionDate || checkedStudentIds.length === 0) return;
    const names = sourceStudents
      .filter((student) => checkedStudentIds.includes(student.id))
      .map((student) => student.fullName)
      .join(", ");
    if (!window.confirm(`Record successful school completion for ${names} effective ${completionDate}? This disables student portal access.`)) return;
    onCompleteStudents(checkedStudentIds, completionDate);
    setSelectedIds({});
    setStatusMessage(`Recorded successful school completion for ${checkedStudentIds.length} student(s).`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Term & Class Promotions</h2>
        <p className="text-xs opacity-75">
          {SCHOOL_CATEGORY_LABELS[schoolCategory]} • Promote students to their
          next class separately from recording successful school completion.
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
              const nextClass = eligibleClasses.find((item) => item.id === nextSrc);
              setTargetSelection(nextClass
                ? eligibleClasses.find((item) => item.levelOrder > nextClass.levelOrder)?.id ?? ""
                : "");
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
            Promote To Class
          </label>
          <select
            value={targetSelection}
            onChange={(e) => setTargetSelection(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {promotionTargets.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                  {cls.stream ? ` (${cls.stream})` : ""}
                </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          {canPromote && (
            <button
              type="button"
              disabled={checkedStudentIds.length === 0 || !targetSelection}
              onClick={handleApplyPromotion}
              className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
            >
              Promote Selected ({checkedStudentIds.length})
            </button>
          )}
        </div>
      </div>

      <section className="space-y-3 rounded-lg border p-4 dark:border-slate-800">
        <div>
          <h3 className="font-semibold">Successful school completion</h3>
          <p className="mt-1 text-xs opacity-70">
            This marks students as graduated from the school and disables their student portal. It does not move them to another class.
          </p>
        </div>
        {canCompleteSchool ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium">
              Completion date
              <input
                type="date"
                required
                value={completionDate}
                onChange={(event) => setCompletionDate(event.target.value)}
                className="mt-1 block rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            {canPromote && (
              <button
                type="button"
                disabled={checkedStudentIds.length === 0 || !completionDate}
                onClick={handleCompleteSchool}
                className="rounded bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                Record Completion ({checkedStudentIds.length})
              </button>
            )}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
            {sourceClassId
              ? "School completion is available only in the highest configured class of the final stage allowed by this school category. Promote students into the next stage first when the category includes one."
              : "Create an eligible class before recording school completion."}
          </p>
        )}
      </section>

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
