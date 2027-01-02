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
import { createAccessCode, readSchoolImage } from "../imageTools";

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
  schoolName: string;
  schoolLogo?: string;
  idCardAccentColor?: string;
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
  schoolName,
  schoolLogo,
  idCardAccentColor = "#0e7490",
}: StudentsDirectoryViewProps) {
  const canManage = ["owner", "manager", "cashier"].includes(userRole);

  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StudentStatus | "all">(
    "active",
  );
  const [phoneDrafts, setPhoneDrafts] = useState<Record<string, string>>({});
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [revealedCodeId, setRevealedCodeId] = useState<string | null>(null);
  const canRecoverCodes = userRole === "owner" || userRole === "manager";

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
  const selectedCard = students.find((student) => student.id === selectedCardId);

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
                    <div className="flex items-center gap-2.5">
                      {stu.photoDataUrl ? <img src={stu.photoDataUrl} alt="" className="h-10 w-10 rounded-full border object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-50 text-xs font-bold text-cyan-800 dark:bg-cyan-950">{stu.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div>}
                      <div><div className="font-medium">{stu.fullName}</div>
                    {canManage ? <input aria-label={`Phone number for ${stu.fullName}`} type="tel" value={Object.prototype.hasOwnProperty.call(phoneDrafts, stu.id) ? phoneDrafts[stu.id] : (stu.phone || "")} onChange={(event) => setPhoneDrafts((drafts) => ({ ...drafts, [stu.id]: event.target.value }))} onBlur={() => { if (!Object.prototype.hasOwnProperty.call(phoneDrafts, stu.id)) return; const phone = phoneDrafts[stu.id].trim(); if (phone !== (stu.phone || "")) onUpdateStudent(stu.id, { phone: phone || undefined }); setPhoneDrafts((drafts) => { const next = { ...drafts }; delete next[stu.id]; return next; }); }} placeholder="Add student phone" className="mt-1 w-full max-w-48 rounded border px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900" /> : stu.phone && <div className="text-xs opacity-70">{stu.phone}</div>}
                    <div className="text-xs opacity-70 capitalize">
                      {stu.gender} • {stu.boardingStatus} • {stu.status}
                      </div>
                    </div>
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
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {canManage && <label className="cursor-pointer rounded border px-2.5 py-1 text-xs font-medium dark:border-slate-700">{stu.photoDataUrl ? "Change photo" : "Upload photo"}<input type="file" accept="image/*" className="hidden" onChange={async (event) => { const input = event.currentTarget; const file = input.files?.[0]; if (!file) return; try { onUpdateStudent(stu.id, { photoDataUrl: await readSchoolImage(file) }); } catch (error) { window.alert(error instanceof Error ? error.message : "Could not load photo."); } finally { input.value = ""; } }} /></label>}
                      <button type="button" onClick={() => setSelectedCardId(stu.id)} className="rounded border px-2.5 py-1 text-xs font-medium dark:border-slate-700">ID card</button>
                      {canRecoverCodes && stu.portalEnabled && <button type="button" onClick={() => setRevealedCodeId(revealedCodeId === stu.id ? null : stu.id)} className="rounded border px-2.5 py-1 text-xs font-medium dark:border-slate-700">{revealedCodeId === stu.id ? "Hide code" : "Recover code"}</button>}
                      <button type="button" onClick={() => onOpenStudentPortal(stu.id)} className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Open Portal</button>
                    </div>
                    {revealedCodeId === stu.id && <div className="mt-2 text-right text-xs"><span className="font-mono font-semibold">{stu.portalPinOrCode || "No access code set"}</span>{canRecoverCodes && <button type="button" onClick={() => { try { onUpdateStudent(stu.id, { portalPinOrCode: createAccessCode() }); } catch (error) { window.alert(error instanceof Error ? error.message : "Could not generate code."); } }} className="ml-2 underline">Reset code</button>}</div>}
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
      {selectedCard && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label={`${selectedCard.fullName} student ID card`}><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"><div className="mb-4 flex items-center justify-between"><h3 className="font-semibold">Student ID card preview</h3><button type="button" onClick={() => setSelectedCardId(null)} className="rounded border px-3 py-1 text-sm">Close</button></div><div id="school-student-id-card" className="mx-auto max-w-md rounded-2xl border-2 bg-white p-4 text-slate-900 shadow-sm" style={{ borderColor: idCardAccentColor }}><div className="flex items-center gap-3 border-b pb-3" style={{ borderColor: idCardAccentColor }}><div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-slate-100">{schoolLogo ? <img src={schoolLogo} alt="School crest" className="h-full w-full object-contain" /> : <span className="text-xl">🎓</span>}</div><div className="min-w-0"><div className="truncate text-lg font-extrabold">{schoolName}</div><div className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: idCardAccentColor }}>Student identification</div></div></div><div className="flex items-center gap-4 py-4"><div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl border bg-slate-100">{selectedCard.photoDataUrl ? <img src={selectedCard.photoDataUrl} alt={selectedCard.fullName} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-slate-500">Photo</div>}</div><div className="min-w-0 space-y-1.5 text-sm"><div className="text-lg font-bold">{selectedCard.fullName}</div><div><b>Admission:</b> {selectedCard.admissionNumber}</div><div><b>Class:</b> {classMap.get(selectedCard.classId)?.name || "Unassigned"}</div><div><b>Status:</b> {selectedCard.status}</div></div></div><div className="border-t pt-2 text-center text-[10px] font-semibold uppercase tracking-widest" style={{ borderColor: idCardAccentColor }}>Authorized school identification</div></div><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => window.print()} className="rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ backgroundColor: idCardAccentColor }}>Print ID card</button></div><p className="mt-2 text-center text-[11px] opacity-60">Use your browser’s print dialog to save or print this card.</p></div></div>}
    </div>
  );
}
