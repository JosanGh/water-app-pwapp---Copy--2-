import React, { useMemo, useState } from "react";
import {
  getAllowedStagesForCategory,
  isStageAllowedInCategory,
  SCHOOL_CATEGORY_LABELS,
} from "../engine";
import type {
  BoardingStatus,
  GuardianContact,
  SchoolCategoryId,
  SchoolClass,
  SchoolRole,
  StudentRecord,
} from "../types";
import { createAccessCode, readSchoolImage } from "../imageTools";

export interface AdmissionsViewProps {
  schoolCategory: SchoolCategoryId;
  classes: readonly SchoolClass[];
  guardians: readonly GuardianContact[];
  existingStudentsCount: number;
  userRole: SchoolRole;
  onAdmitStudent: (
    student: StudentRecord,
    newGuardian?: GuardianContact,
  ) => void;
  onNavigate?: (pageId: string) => void;
}

export default function AdmissionsView({
  schoolCategory,
  classes,
  guardians,
  existingStudentsCount,
  userRole,
  onAdmitStudent,
  onNavigate,
}: AdmissionsViewProps) {
  const canAdmit = ["owner", "manager", "cashier"].includes(userRole);

  const allowedStages = useMemo(
    () => getAllowedStagesForCategory(schoolCategory),
    [schoolCategory],
  );

  const eligibleClasses = useMemo(
    () =>
      classes.filter(
        (cls) =>
          cls.active && isStageAllowedInCategory(schoolCategory, cls.stage),
      ),
    [classes, schoolCategory],
  );

  const generatedAdmissionNo = useMemo(() => {
    const year = new Date().getFullYear();
    const seq = String(existingStudentsCount + 1).padStart(4, "0");
    return `SCH-${year}-${seq}`;
  }, [existingStudentsCount]);

  const [admissionNumber, setAdmissionNumber] = useState(generatedAdmissionNo);
  const [fullName, setFullName] = useState("");
  const [studentPhone, setStudentPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("2015-01-01");
  const [gender, setGender] = useState<"Male" | "Female">("Female");
  const [classId, setClassId] = useState<string>(eligibleClasses[0]?.id ?? "");
  const [boardingStatus, setBoardingStatus] = useState<BoardingStatus>("day");
  const [admissionDate, setAdmissionDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [scholarshipPercent, setScholarshipPercent] = useState<string>("0");
  const [portalEnabled, setPortalEnabled] = useState<boolean>(true);
  const [portalUsername, setPortalUsername] = useState("");
  const [portalPinOrCode, setPortalPinOrCode] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [notes, setNotes] = useState("");

  // Guardian selection or inline creation
  const [guardianMode, setGuardianMode] = useState<"new" | "existing">(
    guardians.length > 0 ? "existing" : "new",
  );
  const [existingGuardianId, setExistingGuardianId] = useState<string>(
    guardians[0]?.id ?? "",
  );
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("Parent");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleFullNameChange = (value: string) => {
    setFullName(value);
    if (!portalUsername) {
      const slug = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ".")
        .replace(/^\.|\.$/g, "");
      if (slug) {
        setPortalUsername(slug);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdmit) {
      setFeedback("Your role does not have permission to admit new students.");
      return;
    }

    const trimmedName = fullName.trim();
    const effectiveClassId = classId || eligibleClasses[0]?.id || "";
    if (!trimmedName || !effectiveClassId) {
      setFeedback("Please enter the student's full name and select an eligible class.");
      return;
    }

    let createdGuardian: GuardianContact | undefined;
    const guardianIds: string[] = [];

    if (guardianMode === "existing" && existingGuardianId) {
      guardianIds.push(existingGuardianId);
    } else if (guardianMode === "new" && guardianName.trim()) {
      createdGuardian = {
        id: `grd-${Date.now()}`,
        fullName: guardianName.trim(),
        relationship: guardianRelationship.trim() || "Guardian",
        phone: guardianPhone.trim(),
        email: guardianEmail.trim() || undefined,
      };
      guardianIds.push(createdGuardian.id);
    }

    const parsedScholarship = Math.max(
      0,
      Math.min(100, Number(scholarshipPercent) || 0),
    );

    const student: StudentRecord = {
      id: `stu-${Date.now()}`,
      admissionNumber: admissionNumber.trim() || generatedAdmissionNo,
      fullName: trimmedName,
      phone: studentPhone.trim() || undefined,
      dateOfBirth,
      gender,
      classId: effectiveClassId,
      boardingStatus,
      status: "active",
      admissionDate,
      guardianIds,
      portalUsername: portalUsername.trim() || undefined,
      portalPinOrCode: portalPinOrCode.trim() || undefined,
      portalEnabled,
      photoDataUrl: photoDataUrl || undefined,
      scholarshipPercent: parsedScholarship,
      notes: notes.trim() || undefined,
    };

    onAdmitStudent(student, createdGuardian);

    setFeedback(
      `Admitted ${student.fullName} (${student.admissionNumber}) successfully.`,
    );
    setFullName("");
    setStudentPhone("");
    setPortalUsername("");
    setPortalPinOrCode("");
    setPhotoDataUrl("");
    setNotes("");
    setGuardianName("");
    setGuardianPhone("");
    setGuardianEmail("");
    setAdmissionNumber(
      `SCH-${new Date().getFullYear()}-${String(existingStudentsCount + 2).padStart(4, "0")}`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Student Admissions</h2>
          <p className="text-xs opacity-75">
            Active School Tier: {SCHOOL_CATEGORY_LABELS[schoolCategory]} (Stages:{" "}
            {allowedStages.join(", ")})
          </p>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate("school:students")}
            className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            View Student Directory
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {eligibleClasses.length === 0 ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          No active classes match the current school tier (
          {SCHOOL_CATEGORY_LABELS[schoolCategory]}). Create an eligible class in{" "}
          <span className="font-semibold">Academics - Classes & Streams</span>{" "}
          before enrolling students.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Student Details */}
          <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-3 dark:border-slate-800">
            <div className="md:row-span-2">
              <label className="block text-xs font-medium mb-1">Student photo</label>
              {photoDataUrl ? <img src={photoDataUrl} alt="Student preview" className="mb-2 h-28 w-24 rounded-xl border object-cover" /> : <div className="mb-2 flex h-28 w-24 items-center justify-center rounded-xl border bg-slate-50 text-center text-xs opacity-60 dark:bg-slate-900">No photo</div>}
              <input type="file" accept="image/*" disabled={!canAdmit} onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; try { setPhotoDataUrl(await readSchoolImage(file)); setFeedback("Student photo is ready to save."); } catch (error) { setFeedback(error instanceof Error ? error.message : "Could not load photo."); } }} className="max-w-full text-xs" />
              <p className="mt-1 text-[11px] opacity-65">Images are compressed for offline sync.</p>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Admission Number
              </label>
              <input
                type="text"
                disabled={!canAdmit}
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                className="w-full rounded border px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium mb-1">
                Student Full Name *
              </label>
              <input
                type="text"
                required
                disabled={!canAdmit}
                placeholder="e.g., Abena Kyei-Mensah"
                value={fullName}
                onChange={(e) => handleFullNameChange(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Student phone (for direct messages)
              </label>
              <input
                type="tel"
                disabled={!canAdmit}
                placeholder="+233..."
                value={studentPhone}
                onChange={(e) => setStudentPhone(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                disabled={!canAdmit}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Gender</label>
              <select
                disabled={!canAdmit}
                value={gender}
                onChange={(e) => setGender(e.target.value as "Male" | "Female")}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Assigned Class (Tier-Filtered) *
              </label>
              <select
                disabled={!canAdmit}
                value={classId || eligibleClasses[0]?.id || ""}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {eligibleClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                    {cls.stream ? ` (${cls.stream})` : ""} — {cls.stage}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Enrollment Type
              </label>
              <select
                disabled={!canAdmit}
                value={boardingStatus}
                onChange={(e) =>
                  setBoardingStatus(e.target.value as BoardingStatus)
                }
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="day">Day Student</option>
                <option value="boarding">Boarding Student</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Admission Date
              </label>
              <input
                type="date"
                disabled={!canAdmit}
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                Scholarship / Fee Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canAdmit}
                value={scholarshipPercent}
                onChange={(e) => setScholarshipPercent(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium mb-1">
                Medical / Enrollment Notes
              </label>
              <input
                type="text"
                disabled={!canAdmit}
                placeholder="Allergies, previous school, or special accommodations"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          {/* Student Portal Access Provisioning */}
          <div className="space-y-3 rounded-lg border p-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">
                  Individual Student Portal Provisioning
                </h3>
                <p className="text-xs opacity-75">
                  Grants this student isolated access to their grades, attendance, timetable, and fee receipts.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  disabled={!canAdmit}
                  checked={portalEnabled}
                  onChange={(e) => setPortalEnabled(e.target.checked)}
                />
                Enable Student Portal
              </label>
            </div>

            {portalEnabled && (
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Portal Username / Handle
                  </label>
                  <input
                    type="text"
                    disabled={!canAdmit}
                    placeholder="abena.kyei"
                    value={portalUsername}
                    onChange={(e) => setPortalUsername(e.target.value)}
                    className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Portal Access PIN / Code
                  </label>
                  <input
                    type="text"
                    disabled={!canAdmit}
                    placeholder="e.g., 482910"
                    value={portalPinOrCode}
                    onChange={(e) => setPortalPinOrCode(e.target.value)}
                    className="w-full rounded border px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button type="button" disabled={!canAdmit} onClick={() => { try { setPortalPinOrCode(createAccessCode()); } catch (error) { setFeedback(error instanceof Error ? error.message : "Could not generate a code."); } }} className="mt-2 rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-slate-700">Generate secure access code</button>
                  <p className="mt-1 text-[11px] opacity-65">The code is stored with the student record so authorized staff can recover or reset it.</p>
                </div>
              </div>
            )}
          </div>

          {/* Guardian Link */}
          <div className="space-y-3 rounded-lg border p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Parent / Guardian Link</h3>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setGuardianMode("new")}
                  className={`rounded px-2.5 py-1 ${
                    guardianMode === "new"
                      ? "bg-blue-600 text-white"
                      : "border dark:border-slate-700"
                  }`}
                >
                  New Guardian
                </button>
                <button
                  type="button"
                  disabled={guardians.length === 0}
                  onClick={() => setGuardianMode("existing")}
                  className={`rounded px-2.5 py-1 ${
                    guardianMode === "existing"
                      ? "bg-blue-600 text-white"
                      : "border dark:border-slate-700"
                  } disabled:opacity-40`}
                >
                  Link Existing ({guardians.length})
                </button>
              </div>
            </div>

            {guardianMode === "existing" && guardians.length > 0 ? (
              <div>
                <label className="block text-xs font-medium mb-1">
                  Select Registered Guardian (For Siblings)
                </label>
                <select
                  disabled={!canAdmit}
                  value={existingGuardianId}
                  onChange={(e) => setExistingGuardianId(e.target.value)}
                  className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  {guardians.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.fullName} ({g.relationship}) — {g.phone}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium mb-1">
                    Guardian Full Name
                  </label>
                  <input
                    type="text"
                    disabled={!canAdmit}
                    placeholder="e.g., Kwabena Kyei-Mensah"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Relationship
                  </label>
                  <input
                    type="text"
                    disabled={!canAdmit}
                    value={guardianRelationship}
                    onChange={(e) => setGuardianRelationship(e.target.value)}
                    className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    disabled={!canAdmit}
                    placeholder="+233..."
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="w-full rounded border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {canAdmit && (
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Complete Student Admission
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
