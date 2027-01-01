import { useMemo, useState, type FormEvent } from "react";
import { getAllowedStagesForCategory, SCHOOL_CATEGORY_LABELS } from "../engine";
import type { SchoolCategoryId, SchoolRole, SchoolStage, SchoolSubject, StaffMember } from "../types";

const STAGE_NAMES: Record<SchoolStage, string> = {
  creche_kg: "Creche / KG",
  primary: "Primary",
  jhs: "JHS",
  shs: "SHS",
};

export default function SubjectsView({
  category,
  subjects,
  staff,
  userRole,
  onSave,
  onDelete,
}: {
  category: SchoolCategoryId;
  subjects: readonly SchoolSubject[];
  staff: readonly StaffMember[];
  userRole: SchoolRole;
  onSave: (subject: SchoolSubject) => void;
  onDelete: (id: string) => void;
}) {
  const canEdit = userRole === "owner" || userRole === "manager";
  const stages = getAllowedStagesForCategory(category);
  const teachers = useMemo(() => staff.filter((member) => member.active && (member.staffCategory || member.role) === "teacher"), [staff]);
  const [editingId, setEditingId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [selectedStages, setSelectedStages] = useState<SchoolStage[]>(stages);
  const [sba, setSba] = useState("30");
  const [exam, setExam] = useState("70");
  const [teacherIds, setTeacherIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const reset = () => {
    setEditingId(""); setCode(""); setName(""); setSelectedStages(stages);
    setSba("30"); setExam("70"); setTeacherIds([]);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit) return setNotice("Only owners and managers can manage subjects.");
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const sbaWeightPercent = Number(sba);
    const examWeightPercent = Number(exam);
    if (!cleanCode || !cleanName || selectedStages.length === 0) return setNotice("Enter a code, name, and at least one school stage.");
    if (sbaWeightPercent < 0 || examWeightPercent < 0 || sbaWeightPercent + examWeightPercent !== 100) {
      return setNotice("SBA and exam weights must add up to 100%.");
    }
    if (subjects.some((subject) => subject.id !== editingId && subject.code.toLowerCase() === cleanCode.toLowerCase())) {
      return setNotice("That subject code is already in use.");
    }
    onSave({ id: editingId || `subject-${Date.now()}`, code: cleanCode, name: cleanName, stages: selectedStages, sbaWeightPercent, examWeightPercent, teacherIds });
    setNotice(`${cleanName} ${editingId ? "updated" : "added"}.`);
    reset();
  };

  const edit = (subject: SchoolSubject) => {
    setEditingId(subject.id); setCode(subject.code); setName(subject.name);
    setSelectedStages(subject.stages); setSba(String(subject.sbaWeightPercent ?? 30));
    setExam(String(subject.examWeightPercent ?? 70)); setTeacherIds(subject.teacherIds || []);
    setNotice("");
  };

  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Subjects & assessment weights</h2><p className="mt-1 text-sm opacity-70">Manage subjects by school stage and assign active teachers. {SCHOOL_CATEGORY_LABELS[category]}</p></div>
      <div className="rounded-xl border px-4 py-3 text-sm"><span className="font-semibold">{subjects.length}</span><span className="ml-2 opacity-70">subjects configured</span></div>
    </header>
    {notice && <p role="status" className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm text-cyan-950 dark:bg-cyan-950/30 dark:text-cyan-100">{notice}</p>}
    {canEdit && <form onSubmit={save} className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between"><h3 className="font-semibold">{editingId ? "Edit subject" : "Add a subject"}</h3>{editingId && <button type="button" onClick={reset} className="text-sm underline">Cancel</button>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium">Subject code<input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="ENG" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-medium sm:col-span-1 lg:col-span-2">Subject name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="English Language" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-medium">SBA weight (%)<input type="number" min="0" max="100" value={sba} onChange={(e) => { setSba(e.target.value); setExam(String(100 - (Number(e.target.value) || 0))); }} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-medium">Exam weight (%)<input type="number" min="0" max="100" value={exam} onChange={(e) => { setExam(e.target.value); setSba(String(100 - (Number(e.target.value) || 0))); }} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
      </div>
      <fieldset><legend className="mb-2 text-xs font-semibold">Stages offering this subject</legend><div className="flex flex-wrap gap-2">{stages.map((stage) => <label key={stage} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm dark:border-slate-700"><input type="checkbox" checked={selectedStages.includes(stage)} onChange={(e) => setSelectedStages((prev) => e.target.checked ? [...prev, stage] : prev.filter((item) => item !== stage))} />{STAGE_NAMES[stage]}</label>)}</div></fieldset>
      {teachers.length > 0 && <fieldset><legend className="mb-2 text-xs font-semibold">Assigned teachers</legend><div className="flex flex-wrap gap-2">{teachers.map((teacher) => <label key={teacher.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm dark:border-slate-700"><input type="checkbox" checked={teacherIds.includes(teacher.id)} onChange={(e) => setTeacherIds((prev) => e.target.checked ? [...prev, teacher.id] : prev.filter((id) => id !== teacher.id))} />{teacher.fullName}</label>)}</div></fieldset>}
      <button className="rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700">{editingId ? "Save subject" : "Add subject"}</button>
    </form>}
    <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide opacity-65 dark:border-slate-800"><th className="p-4">Code</th><th className="p-4">Subject</th><th className="p-4">Stages</th><th className="p-4">SBA / Exam</th><th className="p-4">Teachers</th>{canEdit && <th className="p-4 text-right">Actions</th>}</tr></thead><tbody>{subjects.map((subject) => <tr key={subject.id} className="border-b last:border-0 dark:border-slate-800"><td className="p-4 font-mono font-semibold">{subject.code}</td><td className="p-4 font-medium">{subject.name}</td><td className="p-4 text-xs">{subject.stages.map((stage) => STAGE_NAMES[stage]).join(", ")}</td><td className="p-4">{subject.sbaWeightPercent ?? 30}% / {subject.examWeightPercent ?? 70}%</td><td className="p-4 text-xs">{(subject.teacherIds || []).map((id) => teachers.find((teacher) => teacher.id === id)?.fullName).filter(Boolean).join(", ") || "Unassigned"}</td>{canEdit && <td className="space-x-2 p-4 text-right"><button type="button" onClick={() => edit(subject)} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700">Edit</button><button type="button" onClick={() => onDelete(subject.id)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs text-rose-700 dark:border-rose-900 dark:text-rose-300">Remove</button></td>}</tr>)}{subjects.length === 0 && <tr><td colSpan={canEdit ? 6 : 5} className="p-10 text-center text-sm opacity-65">No subjects yet. Add subjects to unlock score entry and broadsheets.</td></tr>}</tbody></table></div>
  </section>;
}

