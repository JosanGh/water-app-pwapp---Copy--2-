import React, { useMemo, useState } from "react";
import {
  getAllowedStagesForCategory,
  isStageAllowedInCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  SchoolCategoryId,
  SchoolClass,
  SchoolRole,
  SchoolStage,
  StudentRecord,
} from "../types";

export interface ClassesAndStreamsViewProps {
  schoolCategory: SchoolCategoryId;
  classes: readonly SchoolClass[];
  students: readonly StudentRecord[];
  userRole: SchoolRole;
  onSaveClass: (cls: SchoolClass) => void;
  onToggleClassActive: (classId: string) => void;
}

const STAGE_LABELS: Record<SchoolStage, string> = {
  creche_kg: "Creche / KG",
  primary: "Primary",
  jhs: "JHS",
  shs: "SHS",
};

export default function ClassesAndStreamsView({
  schoolCategory,
  classes,
  students,
  userRole,
  onSaveClass,
  onToggleClassActive,
}: ClassesAndStreamsViewProps) {
  const canEdit = ["owner", "manager"].includes(userRole);

  const allowedStages = useMemo(
    () => getAllowedStagesForCategory(schoolCategory),
    [schoolCategory],
  );

  const [name, setName] = useState("");
  const [stage, setStage] = useState<SchoolStage>(
    allowedStages[0] ?? "primary",
  );
  const [stream, setStream] = useState("");
  const [levelOrder, setLevelOrder] = useState<string>("1");
  const capacity = "40";
  const [message, setMessage] = useState<string | null>(null);

  const effectiveStage = allowedStages.includes(stage)
    ? stage
    : (allowedStages[0] ?? "primary");

  const visibleClasses = useMemo(
    () =>
      classes
        .filter((c) => isStageAllowedInCategory(schoolCategory, c.stage))
        .sort((a, b) => a.levelOrder - b.levelOrder),
    [classes, schoolCategory],
  );

  const hiddenClassesCount = classes.length - visibleClasses.length;

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setMessage("Only School Owners or Managers can create classes.");
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setMessage("Enter a class name (e.g., Basic 1, JHS 1, SHS 1 Science).");
      return;
    }

    if (!isStageAllowedInCategory(schoolCategory, effectiveStage)) {
      setMessage(
        `${STAGE_LABELS[effectiveStage]} is not enabled under ${SCHOOL_CATEGORY_LABELS[schoolCategory]}.`,
      );
      return;
    }

    const parsedOrder = Number(levelOrder);
    const parsedCapacity = Number(capacity);

    const newClass: SchoolClass = {
      id: `cls-${Date.now()}`,
      name: trimmedName,
      stage: effectiveStage,
      levelOrder: Number.isFinite(parsedOrder) && parsedOrder > 0 ? parsedOrder : 1,
      stream: stream.trim() || undefined,
      capacity:
        Number.isFinite(parsedCapacity) && parsedCapacity > 0
          ? parsedCapacity
          : undefined,
      active: true,
    };

    onSaveClass(newClass);
    setName("");
    setStream("");
    setMessage(`Added class "${newClass.name}" (${STAGE_LABELS[effectiveStage]}).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Classes & Streams</h2>
          <p className="text-xs opacity-75">
            Tier: {SCHOOL_CATEGORY_LABELS[schoolCategory]} • Allowed stages:{" "}
            {allowedStages.map((s) => STAGE_LABELS[s]).join(", ")}
          </p>
        </div>
        {hiddenClassesCount > 0 && (
          <span className="rounded bg-slate-200 px-2.5 py-1 text-xs dark:bg-slate-800">
            {hiddenClassesCount} class(es) hidden by current tier
          </span>
        )}
      </div>

      {message && (
        <div className="rounded-lg border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          {message}
        </div>
      )}

      {canEdit && (
        <form
          onSubmit={handleAddClass}
          className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">
              Class Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Basic 4, JHS 2, SHS 1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Stage *</label>
            <select
              value={effectiveStage}
              onChange={(e) => setStage(e.target.value as SchoolStage)}
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {allowedStages.map((st) => (
                <option key={st} value={st}>
                  {STAGE_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Stream</label>
            <input
              type="text"
              placeholder="A, B, Science..."
              value={stream}
              onChange={(e) => setStream(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Rollover Order
            </label>
            <input
              type="number"
              min={1}
              value={levelOrder}
              onChange={(e) => setLevelOrder(e.target.value)}
              className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Add Class
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-3">Order</th>
              <th className="p-3">Class</th>
              <th className="p-3">Stage</th>
              <th className="p-3">Stream</th>
              <th className="p-3">Enrolled</th>
              <th className="p-3">Status</th>
              {canEdit && <th className="p-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody>
            {visibleClasses.map((cls) => {
              const enrolledCount = students.filter(
                (s) => s.classId === cls.id && s.status === "active",
              ).length;

              return (
                <tr
                  key={cls.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-3 font-mono text-xs">{cls.levelOrder}</td>
                  <td className="p-3 font-medium">{cls.name}</td>
                  <td className="p-3">{STAGE_LABELS[cls.stage]}</td>
                  <td className="p-3 text-xs">{cls.stream || "—"}</td>
                  <td className="p-3">
                    {enrolledCount}
                    {cls.capacity ? ` / ${cls.capacity}` : ""}
                  </td>
                  <td className="p-3 text-xs">
                    {cls.active ? "Active" : "Inactive"}
                  </td>
                  {canEdit && (
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleClassActive(cls.id)}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {cls.active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {visibleClasses.length === 0 && (
              <tr>
                <td
                  colSpan={canEdit ? 7 : 6}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No classes configured yet for {SCHOOL_CATEGORY_LABELS[schoolCategory]}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
