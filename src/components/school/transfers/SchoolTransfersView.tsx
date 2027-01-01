import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { SchoolCampus, SchoolClass, SchoolRole, SchoolTransferRecord, StaffMember, StudentRecord } from "../types";

type Branch = { id: string; name: string; status?: string };

export default function SchoolTransfersView({
  students, classes, staff, campuses, branches, transfers, actorLabel, userRole,
  onTransferStudents, onTransferStaff,
}: {
  students: readonly StudentRecord[];
  classes: readonly SchoolClass[];
  staff: readonly StaffMember[];
  campuses: readonly SchoolCampus[];
  branches: readonly Branch[];
  transfers: readonly SchoolTransferRecord[];
  actorLabel: string;
  userRole: SchoolRole;
  onTransferStudents: (studentIds: string[], toClassId: string, reason: string, destination?: { campusId?: string; branchId?: string }) => void;
  onTransferStaff: (staffId: string, reason: string, destination?: { campusId?: string; branchId?: string }) => void;
}) {
  const canTransfer = userRole === "owner" || userRole === "manager";
  const [studentClassId, setStudentClassId] = useState("");
  const [targetClassId, setTargetClassId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentReason, setStudentReason] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [teacherReason, setTeacherReason] = useState("");
  const [studentCampusId, setStudentCampusId] = useState("");
  const [studentBranchId, setStudentBranchId] = useState("");
  const [teacherCampusId, setTeacherCampusId] = useState("");
  const [teacherBranchId, setTeacherBranchId] = useState("");
  const sourceStudents = useMemo(() => students.filter((student) => student.status === "active" && student.classId === studentClassId), [students, studentClassId]);
  const teacherOptions = staff.filter((person) => person.active && ((person.staffCategory || person.role) === "teacher" || /teacher/i.test(person.jobTitle)));
  const activeBranches = branches.filter((branch) => branch.status === "active");
  const toggleStudent = (id: string) => setSelectedStudentIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const submitStudents = (event: FormEvent) => {
    event.preventDefault();
    if (!canTransfer || !selectedStudentIds.length || !targetClassId || !studentReason.trim()) return;
    onTransferStudents(selectedStudentIds, targetClassId, studentReason.trim(), { campusId: studentCampusId || undefined, branchId: studentBranchId || undefined });
    setSelectedStudentIds([]); setStudentReason("");
  };
  const submitTeacher = (event: FormEvent) => {
    event.preventDefault();
    if (!canTransfer || !teacherId || !teacherReason.trim()) return;
    onTransferStaff(teacherId, teacherReason.trim(), { campusId: teacherCampusId || undefined, branchId: teacherBranchId || undefined });
    setTeacherReason("");
  };
  const campusPicker = (value: string, setValue: (value: string) => void) => <label className="block text-xs font-medium">Destination campus<select value={value} onChange={(event) => setValue(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Keep current campus</option>{campuses.filter((campus) => campus.status === "active").map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}</select></label>;
  const branchPicker = (value: string, setValue: (value: string) => void) => <label className="block text-xs font-medium">Destination branch<select value={value} onChange={(event) => setValue(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Keep current branch</option><option value="main">Main school workspace</option>{activeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>;
  return <section className="space-y-5">
    <header><h2 className="text-xl font-semibold">Student & teacher transfers</h2><p className="mt-1 text-sm opacity-70">Record the reason and destination for every transfer. Student batches create one history entry per learner.</p></header>
    {!canTransfer && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Only an owner or manager can process transfers.</p>}
    <div className="grid gap-5 xl:grid-cols-2">
      <form onSubmit={submitStudents} className="space-y-4 rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div><h3 className="font-semibold">Transfer students</h3><p className="mt-1 text-xs opacity-65">Choose one learner or select the whole class. Selected: {selectedStudentIds.length}</p></div>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-medium">Current class<select required value={studentClassId} onChange={(event) => { setStudentClassId(event.target.value); setSelectedStudentIds([]); }} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Select class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="block text-xs font-medium">Destination class<select required value={targetClassId} onChange={(event) => setTargetClassId(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Select class</option>{classes.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
        {sourceStudents.length > 0 && <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border p-2 dark:border-slate-800"><label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold"><input type="checkbox" checked={sourceStudents.every((student) => selectedStudentIds.includes(student.id))} onChange={(event) => setSelectedStudentIds(event.target.checked ? sourceStudents.map((student) => student.id) : [])} />Select all {sourceStudents.length} students in this class</label>{sourceStudents.map((student) => <label key={student.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><input type="checkbox" checked={selectedStudentIds.includes(student.id)} onChange={() => toggleStudent(student.id)} />{student.fullName}<span className="ml-auto text-xs opacity-55">{student.admissionNumber}</span></label>)}</div>}
        <div className="grid gap-3 sm:grid-cols-2">{campusPicker(studentCampusId, setStudentCampusId)}{branchPicker(studentBranchId, setStudentBranchId)}</div>
        <label className="block text-xs font-medium">Transfer reason<textarea required minLength={3} value={studentReason} onChange={(event) => setStudentReason(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder="Explain why these students are being transferred" /></label>
        <button disabled={!canTransfer || !selectedStudentIds.length || !targetClassId} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">Transfer {selectedStudentIds.length || "students"}</button>
      </form>
      <form onSubmit={submitTeacher} className="space-y-4 rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div><h3 className="font-semibold">Transfer teacher</h3><p className="mt-1 text-xs opacity-65">When branches exist, choose the receiving branch. The teacher record will show that placement.</p></div>
        <label className="block text-xs font-medium">Teacher<select required value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Select teacher</option>{teacherOptions.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName} · {teacher.jobTitle}</option>)}</select></label>
        <div className="grid gap-3 sm:grid-cols-2">{campusPicker(teacherCampusId, setTeacherCampusId)}{branchPicker(teacherBranchId, setTeacherBranchId)}</div>
        {!activeBranches.length && <p className="rounded-lg bg-slate-50 p-2 text-xs opacity-70 dark:bg-slate-800">No active workspace branches are registered. You can still transfer the teacher to a campus or keep them at the main organization.</p>}
        <label className="block text-xs font-medium">Transfer reason<textarea required minLength={3} value={teacherReason} onChange={(event) => setTeacherReason(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder="Explain why the teacher is being transferred" /></label>
        <button disabled={!canTransfer || !teacherId} className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">Transfer teacher</button>
      </form>
    </div>
    <div className="overflow-x-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><div className="border-b p-4 dark:border-slate-800"><h3 className="font-semibold">Transfer history</h3><p className="text-xs opacity-60">Recorded by {actorLabel} · {transfers.length} transfer(s)</p></div><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase opacity-60 dark:border-slate-800"><th className="p-3">Person</th><th className="p-3">Destination</th><th className="p-3">Reason</th><th className="p-3">Date / by</th></tr></thead><tbody>{[...transfers].reverse().map((record) => <tr key={record.id} className="border-b last:border-0 dark:border-slate-800"><td className="p-3"><span className="font-medium">{record.personName}</span><span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] uppercase dark:bg-slate-800">{record.personType}</span></td><td className="p-3">{classes.find((item) => item.id === record.toClassId)?.name || ""}{record.toCampusId ? ` · ${campuses.find((item) => item.id === record.toCampusId)?.name || "Campus"}` : ""}{record.toBranchId ? ` · ${record.toBranchId === "main" ? "Main school workspace" : branches.find((item) => item.id === record.toBranchId)?.name || "Branch"}` : ""}</td><td className="max-w-sm p-3">{record.reason}</td><td className="p-3 text-xs">{new Date(record.transferredAt).toLocaleString()}<span className="block opacity-60">{record.transferredBy}</span></td></tr>)}{!transfers.length && <tr><td colSpan={4} className="p-8 text-center text-sm opacity-60">No transfers have been recorded.</td></tr>}</tbody></table></div>
  </section>;
}
