import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import {
  convertFromGhs,
  formatCurrencyAmount,
  roundMoney,
} from "../engine";
import type {
  CampusStatus,
  CurrencyConfig,
  FeePaymentRecord,
  SchoolCampus,
  SchoolClass,
  SchoolRole,
  StaffMember,
  StudentRecord,
} from "../types";

export interface CampusesViewProps {
  campuses: SchoolCampus[];
  activeCampusId: string | "all";
  classes: Array<SchoolClass & { campusId?: string }>;
  students: Array<StudentRecord & { campusId?: string }>;
  staff: Array<StaffMember & { campusId?: string }>;
  feePayments: Array<FeePaymentRecord & { campusId?: string }>;
  defaultCurrency: string;
  currencies: CurrencyConfig[];
  userRole: SchoolRole;
  /** Optional branch allowance limit synced from workspace_branch_addon_grants */
  maxActiveCampuses?: number;
  onSelectActiveCampus: (campusId: string | "all") => void;
  onSaveCampus: (campus: SchoolCampus) => void;
  onDeleteCampus: (campusId: string) => void;
}

const STATUS_STYLES: Record<CampusStatus, string> = {
  active:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  planned:
    "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  inactive:
    "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

function generateCampusId(): string {
  return `campus-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function CampusesView({
  campuses,
  activeCampusId,
  classes,
  students,
  staff,
  feePayments,
  defaultCurrency,
  currencies,
  userRole,
  maxActiveCampuses,
  onSelectActiveCampus,
  onSaveCampus,
  onDeleteCampus,
}: CampusesViewProps) {
  const canManage = userRole === "owner" || userRole === "manager";
  const [searchQuery, setSearchQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [location, setLocation] = useState("");
  const [region, setRegion] = useState("Greater Accra");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [principalName, setPrincipalName] = useState("");
  const [studentCapacity, setStudentCapacity] = useState("500");
  const [status, setStatus] = useState<CampusStatus>("active");
  const [isMainCampus, setIsMainCampus] = useState(false);
  const [notes, setNotes] = useState("");

  const formatMoney = (amountGhs: number) => {
    const converted = convertFromGhs(amountGhs, defaultCurrency, currencies);
    return formatCurrencyAmount(converted, defaultCurrency, currencies);
  };

  const notify = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const activeCampusCount = useMemo(
    () => campuses.filter((c) => c.status === "active").length,
    [campuses],
  );

  const filteredCampuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        (c.principalName ?? "").toLowerCase().includes(q),
    );
  }, [campuses, searchQuery]);

  const campusStats = useMemo(() => {
    const map = new Map<
      string,
      { students: number; staff: number; classes: number; collectedGhs: number }
    >();
    for (const c of campuses) {
      const cStudents = students.filter(
        (s) => s.campusId === c.id && s.status === "active",
      ).length;
      const cStaff = staff.filter(
        (st) => st.campusId === c.id && st.active,
      ).length;
      const cClasses = classes.filter(
        (cl) => cl.campusId === c.id && cl.active,
      ).length;
      const cCollected = roundMoney(
        feePayments
          .filter((p) => !p.voided && p.campusId === c.id)
          .reduce((sum, p) => sum + p.amountGhs, 0),
      );
      map.set(c.id, {
        students: cStudents,
        staff: cStaff,
        classes: cClasses,
        collectedGhs: cCollected,
      });
    }
    return map;
  }, [campuses, students, staff, classes, feePayments]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCode("");
    setLocation("");
    setRegion("Greater Accra");
    setPhone("");
    setEmail("");
    setPrincipalName("");
    setStudentCapacity("500");
    setStatus("active");
    setIsMainCampus(campuses.length === 0);
    setNotes("");
  };

  const openEdit = (campus: SchoolCampus) => {
    setEditingId(campus.id);
    setName(campus.name);
    setCode(campus.code);
    setLocation(campus.location);
    setRegion(campus.region ?? "");
    setPhone(campus.phone ?? "");
    setEmail(campus.email ?? "");
    setPrincipalName(campus.principalName ?? "");
    setStudentCapacity(String(campus.studentCapacity ?? ""));
    setStatus(campus.status);
    setIsMainCampus(campus.isMainCampus);
    setNotes(campus.notes ?? "");
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      notify("error", "Campus name and short code are required.");
      return;
    }

    const isActivatingNew =
      status === "active" &&
      (!editingId ||
        campuses.find((c) => c.id === editingId)?.status !== "active");

    if (
      isActivatingNew &&
      typeof maxActiveCampuses === "number" &&
      activeCampusCount >= maxActiveCampuses
    ) {
      notify(
        "error",
        `Active campus limit reached (${maxActiveCampuses}). Upgrade your branch add-on to activate another campus.`,
      );
      return;
    }

    const cap = Number(studentCapacity);
    onSaveCampus({
      id: editingId ?? generateCampusId(),
      name: name.trim(),
      code: code.trim().toUpperCase(),
      location: location.trim(),
      region: region.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      principalName: principalName.trim() || undefined,
      studentCapacity:
        Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : undefined,
      status,
      isMainCampus,
      notes: notes.trim() || undefined,
      createdAt:
        campuses.find((c) => c.id === editingId)?.createdAt ??
        new Date().toISOString(),
    });

    notify(
      "success",
      editingId ? "Campus updated." : "New campus added to organization.",
    );
    resetForm();
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B3B45] via-[#0E515E] to-[#136978] p-5 text-white shadow-md sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-cyan-300/15 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-white/15 p-2.5 text-cyan-100 ring-1 ring-white/25">
              <Building2 size={22} aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200">
                Organization Structure
              </p>
              <h2 className="mt-0.5 text-xl font-extrabold sm:text-2xl">
                Multi-Campus Management
              </h2>
              <p className="mt-1 text-xs text-cyan-100/85">
                Oversee all school campuses, switch active campus context, and
                track enrollment and fee collections per site.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeCampusId}
              onChange={(e) => onSelectActiveCampus(e.target.value)}
              className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm focus:outline-none"
            >
              <option value="all" className="text-slate-900">
                All Campuses (Org View)
              </option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id} className="text-slate-900">
                  {c.name} ({c.code})
                </option>
              ))}
            </select>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#0B3B45] shadow-sm transition hover:bg-cyan-50"
              >
                <Plus size={15} />
                {showForm ? "Close Form" : "Add Campus"}
              </button>
            )}
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 size={16} />
          ) : (
            <AlertTriangle size={16} />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-2xl border border-cyan-200/80 bg-white p-4 shadow-sm dark:border-cyan-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-cyan-500" />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Active Campuses
          </p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {activeCampusCount}
            {typeof maxActiveCampuses === "number" && (
              <span className="ml-1.5 text-sm font-medium text-slate-400">
                / {maxActiveCampuses} allowed
              </span>
            )}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Org Active Students</span>
            <Users size={15} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
            {students.filter((s) => s.status === "active").length}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-violet-200/80 bg-white p-4 shadow-sm dark:border-violet-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-violet-500" />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Org Active Staff
          </p>
          <p className="mt-2 text-2xl font-extrabold text-violet-700 dark:text-violet-300">
            {staff.filter((st) => st.active).length}
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 bg-white p-4 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
          <div className="absolute inset-x-0 top-0 h-1 bg-amber-500" />
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Org Fees Collected</span>
            <Wallet size={15} className="text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700 dark:text-amber-300">
            {formatMoney(
              roundMoney(
                feePayments
                  .filter((p) => !p.voided)
                  .reduce((sum, p) => sum + p.amountGhs, 0),
              ),
            )}
          </p>
        </div>
      </div>

      {/* Add / Edit Campus Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-cyan-200 bg-white p-5 shadow-sm dark:border-cyan-900/50 dark:bg-slate-900"
        >
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {editingId ? "Edit Campus Details" : "Register New Campus"}
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Campus Name *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., East Legon Main Campus"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Campus Code *</span>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g., EL-01"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CampusStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="active">Active</option>
                <option value="planned">Planned</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Location / Address</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Street, Town, Landmark"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Region</span>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g., Greater Accra"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Head of Campus / Principal</span>
              <input
                type="text"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Phone</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+233 ..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="campus@school.edu.gh"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Student Capacity</span>
              <input
                type="number"
                min="1"
                value={studentCapacity}
                onChange={(e) => setStudentCapacity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2">
              <span>Notes</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sections hosted (e.g., KG & Primary only, Boarding)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="flex items-center gap-2 pt-5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isMainCampus}
                onChange={(e) => setIsMainCampus(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Set as Main / HQ Campus</span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0B3B45] px-5 py-2 text-sm font-bold text-white hover:bg-[#12505c]"
            >
              {editingId ? "Save Changes" : "Create Campus"}
            </button>
          </div>
        </form>
      )}

      {/* Search + Campus Cards */}
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search campus name, code, location, or principal..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        {filteredCampuses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
            No campuses registered yet. Click{" "}
            <span className="font-semibold text-cyan-700 dark:text-cyan-400">
              Add Campus
            </span>{" "}
            to set up your organization's branches.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredCampuses.map((campus) => {
              const stats = campusStats.get(campus.id) ?? {
                students: 0,
                staff: 0,
                classes: 0,
                collectedGhs: 0,
              };
              const isSelected = activeCampusId === campus.id;
              const occupancy =
                campus.studentCapacity && campus.studentCapacity > 0
                  ? Math.min(
                      100,
                      Math.round((stats.students / campus.studentCapacity) * 100),
                    )
                  : null;

              return (
                <div
                  key={campus.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-slate-900 ${
                    isSelected
                      ? "border-cyan-500 ring-2 ring-cyan-500/20"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {campus.code}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLES[campus.status]}`}
                        >
                          {campus.status}
                        </span>
                        {campus.isMainCampus && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            <Star size={10} /> Main
                          </span>
                        )}
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(campus)}
                            title="Edit campus"
                            className="rounded p-1 text-slate-400 hover:bg-cyan-50 hover:text-cyan-700 dark:hover:bg-cyan-950/50"
                          >
                            <Edit3 size={14} />
                          </button>
                          {!campus.isMainCampus && (
                            <button
                              type="button"
                              onClick={() => onDeleteCampus(campus.id)}
                              title="Delete campus"
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <h3 className="mt-2.5 text-lg font-extrabold text-slate-900 dark:text-white">
                      {campus.name}
                    </h3>

                    <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      {campus.location && (
                        <div className="flex items-center gap-1.5">
                          <MapPin size={13} />
                          <span>
                            {campus.location}
                            {campus.region ? `, ${campus.region}` : ""}
                          </span>
                        </div>
                      )}
                      {campus.principalName && (
                        <div>
                          Head:{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {campus.principalName}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                        {campus.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={12} /> {campus.phone}
                          </span>
                        )}
                        {campus.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail size={12} /> {campus.email}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Campus Metrics */}
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800/60">
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-slate-500">
                          Students
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                          {stats.students}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-slate-500">
                          Classes
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                          {stats.classes}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-slate-500">
                          Staff
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                          {stats.staff}
                        </div>
                      </div>
                    </div>

                    {occupancy !== null && (
                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>Capacity used</span>
                          <span>
                            {stats.students} / {campus.studentCapacity} (
                            {occupancy}%)
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              occupancy >= 90
                                ? "bg-rose-500"
                                : occupancy >= 70
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                            }`}
                            style={{ width: `${occupancy}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        Fees Collected
                      </span>
                      <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                        {formatMoney(stats.collectedGhs)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectActiveCampus(isSelected ? "all" : campus.id)
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        isSelected
                          ? "bg-cyan-600 text-white"
                          : "bg-cyan-50 text-cyan-800 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:text-cyan-300"
                      }`}
                    >
                      {isSelected ? "Active View" : "Open Campus"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}