import { useMemo, useState } from "react";
import {
  computeWeightedSubjectPercent,
  getGradingSchemeForStage,
  resolveGradeBand,
} from "../engine";
import type {
  AcademicTerm,
  GradingScheme,
  SchoolClass,
  SchoolRole,
  SchoolSubject,
  StudentRecord,
  StudentScoreRecord,
} from "../types";

export interface ScoreEntryViewProps {
  terms: readonly AcademicTerm[];
  classes: readonly SchoolClass[];
  subjects: readonly SchoolSubject[];
  students: readonly StudentRecord[];
  scores: readonly StudentScoreRecord[];
  gradingScheme: GradingScheme;
  gradingSchemes?: GradingScheme[];
  activeGradingSchemeId?: string;
  userRole: SchoolRole;
  onSaveScore: (record: StudentScoreRecord) => void;
}

interface DraftRow {
  sbaScore: string;
  sbaMaxScore: string;
  examScore: string;
  examMaxScore: string;
  teacherRemark: string;
}

export default function ScoreEntryView({
  terms,
  classes,
  subjects,
  students,
  scores,
  gradingScheme,
  gradingSchemes = [gradingScheme],
  activeGradingSchemeId = gradingScheme.id,
  userRole,
  onSaveScore,
}: ScoreEntryViewProps) {
  const canEnterScores = ["owner", "manager", "teacher"].includes(userRole);

  const defaultTermId =
    terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id ?? "term-current";
  const [selectedTermId, setSelectedTermId] = useState(defaultTermId);
  const [selectedClassId, setSelectedClassId] = useState(
    classes[0]?.id ?? "",
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    subjects[0]?.id ?? "",
  );
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId),
    [subjects, selectedSubjectId],
  );
  const selectedClass = classes.find((item) => item.id === selectedClassId);
  const classScheme = selectedClass
    ? getGradingSchemeForStage(gradingSchemes, activeGradingSchemeId, selectedClass.stage)
    : gradingScheme;

  const classStudents = useMemo(
    () =>
      students.filter(
        (stu) => stu.classId === selectedClassId && stu.status === "active",
      ),
    [students, selectedClassId],
  );

  const existingScoreMap = useMemo(() => {
    const map = new Map<string, StudentScoreRecord>();
    for (const sc of scores) {
      if (
        sc.termId === selectedTermId &&
        sc.classId === selectedClassId &&
        sc.subjectId === selectedSubjectId
      ) {
        map.set(sc.studentId, sc);
      }
    }
    return map;
  }, [scores, selectedTermId, selectedClassId, selectedSubjectId]);

  const getRowValues = (studentId: string): DraftRow => {
    const key = `${selectedTermId}:${selectedClassId}:${selectedSubjectId}:${studentId}`;
    if (drafts[key]) return drafts[key];
    const existing = existingScoreMap.get(studentId);
    if (existing) {
      return {
        sbaScore: String(existing.sbaScore),
        sbaMaxScore: String(existing.sbaMaxScore),
        examScore: String(existing.examScore),
        examMaxScore: String(existing.examMaxScore),
        teacherRemark: existing.teacherRemark ?? "",
      };
    }
    return {
      sbaScore: classScheme.mode === "proficiency" ? "1" : "0",
      sbaMaxScore: classScheme.mode === "proficiency" ? "3" : String(classScheme.sbaWeightPercent || 30),
      examScore: "0",
      examMaxScore: String(classScheme.examWeightPercent || 70),
      teacherRemark: "",
    };
  };

  const updateRowField = (
    studentId: string,
    field: keyof DraftRow,
    value: string,
  ) => {
    const key = `${selectedTermId}:${selectedClassId}:${selectedSubjectId}:${studentId}`;
    const current = getRowValues(studentId);
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...current,
        [field]: value,
      },
    }));
  };

  const handleSaveStudentScore = (student: StudentRecord) => {
    if (!canEnterScores || !selectedClassId || !selectedSubjectId) return;
    const row = getRowValues(student.id);
    const existing = existingScoreMap.get(student.id);

    const record: StudentScoreRecord = {
      id:
        existing?.id ??
        `sc-${selectedTermId}-${selectedClassId}-${selectedSubjectId}-${student.id}`,
      termId: selectedTermId,
      classId: selectedClassId,
      subjectId: selectedSubjectId,
      studentId: student.id,
      sbaScore: Math.max(0, Number(row.sbaScore) || 0),
      sbaMaxScore: Math.max(1, Number(row.sbaMaxScore) || 30),
      examScore: Math.max(0, Number(row.examScore) || 0),
      examMaxScore: Math.max(1, Number(row.examMaxScore) || 70),
      teacherRemark: row.teacherRemark.trim() || undefined,
    };

    onSaveScore(record);
    setSavedNotice(`Saved score for ${student.fullName}.`);
  };

  const handleSaveAll = () => {
    if (!canEnterScores || !selectedClassId || !selectedSubjectId) return;
    for (const stu of classStudents) {
      handleSaveStudentScore(stu);
    }
    setSavedNotice(
      `Saved ${classStudents.length} student score row(s) for ${activeSubject?.name ?? "subject"}.`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">SBA & Exam Score Entry</h2>
          <p className="text-xs opacity-75">
            Scheme: {classScheme.name} {classScheme.mode === "proficiency" ? "· record 1 (Gold), 2 (Silver), or 3 (Bronze)" : `(Default ${
            activeSubject?.sbaWeightPercent ?? classScheme.sbaWeightPercent}%
            SBA /{" "}
            {activeSubject?.examWeightPercent ?? classScheme.examWeightPercent}% Exam)`}
          </p>
        </div>
        {canEnterScores && classStudents.length > 0 && (
          <button
            type="button"
            onClick={handleSaveAll}
            className="rounded bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Save All Scores
          </button>
        )}
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {savedNotice}
        </div>
      )}

      <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3 dark:border-slate-800">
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
          <label className="block text-xs font-medium mb-1">Subject</label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full rounded border px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="p-2.5">Student</th>
              <th className="p-2.5">{classScheme.mode === "proficiency" ? "Observed level / 3" : "SBA / Max"}</th>
              {classScheme.mode !== "proficiency" && <th className="p-2.5">Exam / Max</th>}
              {classScheme.mode !== "proficiency" && <th className="p-2.5">Weighted %</th>}
              <th className="p-2.5">Grade</th>
              <th className="p-2.5">Remark</th>
              {canEnterScores && <th className="p-2.5 text-right">Save</th>}
            </tr>
          </thead>
          <tbody>
            {classStudents.map((stu) => {
              const row = getRowValues(stu.id);
              const pct = computeWeightedSubjectPercent(
                {
                  sbaScore: Number(row.sbaScore) || 0,
                  sbaMaxScore: Number(row.sbaMaxScore) || 30,
                  examScore: Number(row.examScore) || 0,
                  examMaxScore: Number(row.examMaxScore) || 70,
                },
                classScheme,
                activeSubject,
              );
              const band = resolveGradeBand(pct, classScheme);

              return (
                <tr
                  key={stu.id}
                  className="border-b last:border-b-0 dark:border-slate-800"
                >
                  <td className="p-2.5">
                    <div className="font-medium">{stu.fullName}</div>
                    <div className="text-xs opacity-70">{stu.admissionNumber}</div>
                  </td>
                  <td className="p-2.5">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={classScheme.mode === "proficiency" ? 1 : 0}
                        max={classScheme.mode === "proficiency" ? 3 : undefined}
                        step={classScheme.mode === "proficiency" ? 1 : 0.5}
                        disabled={!canEnterScores}
                        value={row.sbaScore}
                        onChange={(e) =>
                          updateRowField(stu.id, "sbaScore", e.target.value)
                        }
                        className="w-16 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <span className="text-xs opacity-60">/</span>
                      <input
                        type="number"
                        min={1}
                        disabled={!canEnterScores}
                        value={row.sbaMaxScore}
                        onChange={(e) =>
                          updateRowField(stu.id, "sbaMaxScore", e.target.value)
                        }
                        className="w-14 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </td>
                  {classScheme.mode !== "proficiency" && <td className="p-2.5">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        disabled={!canEnterScores}
                        value={row.examScore}
                        onChange={(e) =>
                          updateRowField(stu.id, "examScore", e.target.value)
                        }
                        className="w-16 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <span className="text-xs opacity-60">/</span>
                      <input
                        type="number"
                        min={1}
                        disabled={!canEnterScores}
                        value={row.examMaxScore}
                        onChange={(e) =>
                          updateRowField(stu.id, "examMaxScore", e.target.value)
                        }
                        className="w-14 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </td>}
                  {classScheme.mode !== "proficiency" && <td className="p-2.5 font-semibold">{pct}%</td>}
                  <td className="p-2.5">{band?.code ?? "-"}</td>
                  <td className="p-2.5">
                    <input
                      type="text"
                      disabled={!canEnterScores}
                      placeholder={band?.remark ?? ""}
                      value={row.teacherRemark}
                      onChange={(e) =>
                        updateRowField(stu.id, "teacherRemark", e.target.value)
                      }
                      className="w-36 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </td>
                  {canEnterScores && (
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSaveStudentScore(stu)}
                        className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Save
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {classStudents.length === 0 && (
              <tr>
                <td
                  colSpan={canEnterScores ? (classScheme.mode === "proficiency" ? 5 : 7) : (classScheme.mode === "proficiency" ? 4 : 6)}
                  className="p-6 text-center text-sm opacity-70"
                >
                  No active students in the selected class.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
