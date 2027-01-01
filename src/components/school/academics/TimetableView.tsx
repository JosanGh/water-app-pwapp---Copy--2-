import { useMemo, useState, type FormEvent } from "react";
import type { SchoolClass, SchoolRole, SchoolSubject, StaffMember, TimetableSlot } from "../types";

const DAYS: TimetableSlot["dayOfWeek"][] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const DEFAULT_PERIODS = ["08:00 - 08:40", "08:40 - 09:20", "09:20 - 10:00", "10:20 - 11:00", "11:00 - 11:40", "11:40 - 12:20", "13:00 - 13:40", "13:40 - 14:20"];

export default function TimetableView({
  slots, classes, subjects, staff, userRole, onSave, onDelete,
}: {
  slots: readonly TimetableSlot[]; classes: readonly SchoolClass[]; subjects: readonly SchoolSubject[];
  staff: readonly StaffMember[]; userRole: SchoolRole; onSave: (slot: TimetableSlot) => void; onDelete: (id: string) => void;
}) {
  const canEdit = userRole === "owner" || userRole === "manager";
  const activeClasses = useMemo(() => classes.filter((item) => item.active), [classes]);
  const [classId, setClassId] = useState(activeClasses[0]?.id || "");
  const [day, setDay] = useState<TimetableSlot["dayOfWeek"]>("Monday");
  const [period, setPeriod] = useState(DEFAULT_PERIODS[0]);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || "");
  const [teacherId, setTeacherId] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [notice, setNotice] = useState("");
  const teachers = staff.filter((member) => member.active && (member.staffCategory || member.role) === "teacher");
  const classSlots = slots.filter((slot) => slot.classId === classId).sort((a, b) => DAYS.indexOf(a.dayOfWeek) - DAYS.indexOf(b.dayOfWeek) || a.periodLabel.localeCompare(b.periodLabel));

  const addSlot = (event: FormEvent) => {
    event.preventDefault();
    if (!canEdit) return setNotice("Only owners and managers can edit the timetable.");
    if (!classId || !subjectId) return setNotice("Create a class and subject before adding timetable periods.");
    if (slots.some((slot) => slot.classId === classId && slot.dayOfWeek === day && slot.periodLabel === period)) return setNotice("That class already has a period at this time.");
    if (teacherId && slots.some((slot) => slot.teacherId === teacherId && slot.dayOfWeek === day && slot.periodLabel === period)) return setNotice("That teacher is already assigned to a class at this time.");
    onSave({ id: `timetable-${Date.now()}`, classId, dayOfWeek: day, periodLabel: period, subjectId, ...(teacherId ? { teacherId } : {}), ...(roomLabel.trim() ? { roomLabel: roomLabel.trim() } : {}) });
    setNotice("Timetable period added."); setRoomLabel("");
  };

  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Weekly timetable</h2><p className="mt-1 text-sm opacity-70">Plan class periods, staff assignments, and rooms for the school week.</p></div><label className="text-xs font-medium">Class<select value={classId} onChange={(e) => setClassId(e.target.value)} className="ml-2 rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">{activeClasses.map((item) => <option key={item.id} value={item.id}>{item.name}{item.stream ? ` Â· ${item.stream}` : ""}</option>)}</select></label></header>
    {notice && <p role="status" className="rounded-lg border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm dark:bg-cyan-950/30">{notice}</p>}
    {canEdit && <form onSubmit={addSlot} className="grid gap-3 rounded-2xl border bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
      <label className="text-xs font-medium">Day<select value={day} onChange={(e) => setDay(e.target.value as TimetableSlot["dayOfWeek"])} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{DAYS.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="text-xs font-medium">Period<select value={period} onChange={(e) => setPeriod(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{DEFAULT_PERIODS.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="text-xs font-medium lg:col-span-2">Subject<select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">{subjects.map((item) => <option key={item.id} value={item.id}>{item.code} Â· {item.name}</option>)}</select></label>
      <label className="text-xs font-medium">Teacher<select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Unassigned</option>{teachers.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}</select></label>
      <label className="text-xs font-medium">Room<input value={roomLabel} onChange={(e) => setRoomLabel(e.target.value)} placeholder="Room / venue" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
      <button className="rounded-lg bg-cyan-800 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 lg:col-span-6">Add period</button>
    </form>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">{DAYS.map((weekday) => <section key={weekday} className="rounded-2xl border bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"><h3 className="mb-3 font-semibold">{weekday}</h3><div className="space-y-2">{classSlots.filter((slot) => slot.dayOfWeek === weekday).map((slot) => <article key={slot.id} className="rounded-xl border border-cyan-100 bg-cyan-50/70 p-3 dark:border-cyan-950 dark:bg-cyan-950/20"><p className="text-xs font-semibold text-cyan-900 dark:text-cyan-200">{slot.periodLabel}</p><p className="mt-1 text-sm font-medium">{subjects.find((item) => item.id === slot.subjectId)?.name || "Unknown subject"}</p><p className="mt-1 text-xs opacity-70">{staff.find((item) => item.id === slot.teacherId)?.fullName || "Teacher not assigned"}{slot.roomLabel ? ` Â· ${slot.roomLabel}` : ""}</p>{canEdit && <button type="button" onClick={() => onDelete(slot.id)} className="mt-2 text-xs text-rose-700 underline dark:text-rose-300">Remove period</button>}</article>)}{classSlots.filter((slot) => slot.dayOfWeek === weekday).length === 0 && <p className="rounded-lg border border-dashed p-3 text-xs opacity-60 dark:border-slate-700">No periods planned</p>}</div></section>)}</div>
  </section>;
}

