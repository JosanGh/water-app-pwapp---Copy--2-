import { useMemo, useState, type FormEvent } from "react";
import { BadgeCheck, BriefcaseBusiness, KeyRound, MapPin, Plus, Search, Users } from "lucide-react";
import type { SchoolRole, SchoolStaffCategory, SchoolStage, StaffMember } from "../types";
import { createAccessCode } from "../imageTools";

const NEW_STAFF: StaffMember = {
  id: "",
  staffCode: "",
  fullName: "",
  staffCategory: "teacher",
  jobTitle: "",
  stage: undefined,
  department: "",
  phone: "",
  email: "",
  baseSalaryGhs: 0,
  allowancesGhs: 0,
  deductionsGhs: 0,
  active: true,
};

const STAFF_CATEGORIES: Array<[SchoolStaffCategory, string]> = [
  ["teacher", "Teaching staff"],
  ["manager", "School leadership"],
  ["cashier", "Finance staff"],
  ["support_staff", "Support staff"],
];

const STAGES: Array<[SchoolStage, string]> = [
  ["creche_kg", "Creche / KG"],
  ["primary", "Primary"],
  ["jhs", "JHS"],
  ["shs", "SHS"],
];

const JOB_TITLE_SUGGESTIONS = [
  "Headteacher", "Headmaster", "Headmistress", "Principal", "Assistant Headteacher",
  "KG Coordinator", "KG Teacher", "Class Teacher", "Subject Teacher", "Department Head",
  "Academic Coordinator", "Examinations Officer", "Guidance and Counselling Coordinator",
  "Bursar", "School Secretary", "Accountant", "Librarian", "ICT Coordinator",
  "Laboratory Technician", "Housemaster", "Housemistress", "Nurse", "Storekeeper",
  "Transport Coordinator", "School Bus Driver", "Security Officer", "Cleaner", "Cook",
];

type BranchChoice = { id: string; name: string };

export default function StaffDirectoryView({ staff, userRole, onSave, onToggleActive, branches = [] }: {
  staff: readonly StaffMember[];
  userRole: SchoolRole;
  onSave: (member: StaffMember) => void;
  onToggleActive: (id: string) => void;
  branches?: readonly BranchChoice[];
}) {
  const canManage = userRole === "owner" || userRole === "manager";
  const [draft, setDraft] = useState<StaffMember>(NEW_STAFF);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("active");
  const [notice, setNotice] = useState("");
  const [revealedStaffCode, setRevealedStaffCode] = useState<string | null>(null);

  const visible = useMemo(() => staff.filter((member) => {
    const isActiveMatch = activeFilter === "all" || (activeFilter === "active") === member.active;
    const searchText = [member.fullName, member.staffCode, member.jobTitle, member.department, member.staffCategory || member.role]
      .filter(Boolean).join(" ").toLowerCase();
    return isActiveMatch && searchText.includes(query.trim().toLowerCase());
  }), [staff, activeFilter, query]);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!canManage) return setNotice("Only owners and managers can manage staff profiles.");
    if (!draft.fullName.trim() || !draft.staffCode.trim()) return setNotice("Staff name and staff code are required.");
    if (staff.some((member) => member.id !== draft.id && member.staffCode.toLowerCase() === draft.staffCode.trim().toLowerCase())) {
      return setNotice("That staff code is already in use.");
    }
    const saved: StaffMember = {
      ...draft,
      id: draft.id || `staff-${Date.now()}`,
      fullName: draft.fullName.trim(),
      staffCode: draft.staffCode.trim().toUpperCase(),
      staffCategory: draft.staffCategory || draft.role || "support_staff",
      jobTitle: draft.jobTitle.trim(),
      department: draft.department?.trim() || undefined,
      phone: draft.phone.trim(),
      email: draft.email?.trim() || undefined,
      accessCode: draft.accessCode || createAccessCode(),
    };
    delete saved.role;
    onSave(saved);
    setNotice(`${saved.fullName} saved. Workspace permissions are managed separately in Staff invitations.`);
    setDraft(NEW_STAFF);
  };

  const beginEdit = (member: StaffMember) => setDraft({
    ...member,
    staffCategory: member.staffCategory || member.role || "support_staff",
    stage: member.stage,
    department: member.department || "",
  });

  return <section className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300"><Users size={15} /> People & responsibilities</div>
        <h2 className="mt-1 text-2xl font-black tracking-tight">Staff directory</h2>
        <p className="mt-1 max-w-2xl text-sm opacity-70">Record each person’s school position and where they work. Login permissions are assigned separately through staff invitations.</p>
      </div>
      <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white px-5 py-3 text-right shadow-sm dark:border-cyan-900 dark:from-cyan-950/40 dark:to-slate-900">
        <b className="text-2xl font-black text-cyan-800 dark:text-cyan-200">{staff.filter((member) => member.active).length}</b>
        <span className="ml-2 text-xs font-semibold opacity-65">active staff</span>
      </div>
    </header>

    <div className="grid gap-3 md:grid-cols-3">
      <article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300"><BriefcaseBusiness size={15} /> Job title</div><p className="mt-2 text-sm font-semibold">Their real school position</p><p className="mt-1 text-xs opacity-65">For example, JHS Mathematics Teacher or KG Coordinator.</p></article>
      <article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300"><BadgeCheck size={15} /> Staff category</div><p className="mt-2 text-sm font-semibold">How the school classifies the person</p><p className="mt-1 text-xs opacity-65">Used for academic and HR workflows; it does not grant app permissions.</p></article>
      <article className="rounded-2xl border bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300"><KeyRound size={15} /> Workspace access role</div><p className="mt-2 text-sm font-semibold">What they can do in the app</p><p className="mt-1 text-xs opacity-65">Set this when creating their invitation, such as Teacher, Cashier, or Manager.</p></article>
    </div>

    {notice && <p role="status" className="rounded-xl border border-cyan-300 bg-cyan-50 px-4 py-3 text-sm dark:bg-cyan-950/30">{notice}</p>}

    {canManage && <form onSubmit={save} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/50">
        <div><h3 className="font-bold">{draft.id ? "Edit staff profile" : "Add a staff profile"}</h3><p className="mt-0.5 text-xs opacity-60">A school profile is separate from the person’s workspace login.</p></div>
        {draft.id && <button type="button" onClick={() => setDraft(NEW_STAFF)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-slate-700">Cancel edit</button>}
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold">Staff code<input required value={draft.staffCode} onChange={(event) => setDraft({ ...draft, staffCode: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /><button type="button" onClick={() => setDraft({ ...draft, staffCode: `STF-${createAccessCode(5)}` })} className="mt-1 text-xs text-cyan-800 underline dark:text-cyan-300">Generate code</button></label>
        <label className="text-xs font-semibold sm:col-span-1 lg:col-span-2">Full name<input required value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold">Staff category<select value={draft.staffCategory || draft.role || "support_staff"} onChange={(event) => setDraft({ ...draft, staffCategory: event.target.value as SchoolStaffCategory })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950">{STAFF_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="text-xs font-semibold sm:col-span-2">Job title / school position<input list="school-staff-job-titles" value={draft.jobTitle} onChange={(event) => setDraft({ ...draft, jobTitle: event.target.value })} placeholder="e.g. JHS Mathematics Teacher" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /><datalist id="school-staff-job-titles">{JOB_TITLE_SUGGESTIONS.map((title) => <option key={title} value={title} />)}</datalist></label>
        <label className="text-xs font-semibold">School stage<select value={draft.stage || ""} onChange={(event) => setDraft({ ...draft, stage: (event.target.value || undefined) as SchoolStage | undefined })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">All / not set</option>{STAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="text-xs font-semibold">Department<input value={draft.department || ""} onChange={(event) => setDraft({ ...draft, department: event.target.value })} placeholder="e.g. Mathematics" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold"><span className="flex items-center gap-1"><MapPin size={13} /> Branch assignment</span><select value={draft.branchId || "main"} onChange={(event) => setDraft({ ...draft, branchId: event.target.value === "main" ? undefined : event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="main">Main school</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
        <label className="text-xs font-semibold">Phone<input value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold">Email<input type="email" value={draft.email || ""} onChange={(event) => setDraft({ ...draft, email: event.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold">Base salary (GHS)<input type="number" min="0" value={draft.baseSalaryGhs} onChange={(event) => setDraft({ ...draft, baseSalaryGhs: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold">Allowances (GHS)<input type="number" min="0" value={draft.allowancesGhs} onChange={(event) => setDraft({ ...draft, allowancesGhs: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <label className="text-xs font-semibold">Deductions (GHS)<input type="number" min="0" value={draft.deductionsGhs} onChange={(event) => setDraft({ ...draft, deductionsGhs: Number(event.target.value) || 0 })} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
        <div className="flex items-end lg:col-span-1"><button className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-cyan-700"><Plus size={16} />{draft.id ? "Save profile" : "Add staff member"}</button></div>
      </div>
    </form>}

    <div className="flex flex-wrap gap-3 rounded-xl border bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <label className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-45" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search staff, job title, department" className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
      <select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)} className="rounded-lg border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="active">Active staff</option><option value="all">All staff</option><option value="inactive">Inactive staff</option></select>
    </div>

    <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[980px] text-left text-sm">
      <thead><tr className="border-b bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/50"><th className="p-3">Staff member</th><th className="p-3">Position & assignment</th><th className="p-3">Contact</th><th className="p-3">Base pay</th><th className="p-3">Allowances</th><th className="p-3">Status</th>{canManage && <th className="p-3 text-right">Actions</th>}</tr></thead>
      <tbody>{visible.map((member) => {
        const category = member.staffCategory || member.role || "support_staff";
        const categoryName = STAFF_CATEGORIES.find(([value]) => value === category)?.[1] || "Support staff";
        const branchName = branches.find((branch) => branch.id === member.branchId)?.name || "Main school";
        return <tr key={member.id} className="border-b align-top last:border-0 dark:border-slate-800">
          <td className="p-3"><div className="font-semibold">{member.fullName}</div><div className="text-xs opacity-60">{member.staffCode}</div><span className="mt-1.5 inline-flex rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">{categoryName}</span>{canManage && <div className="mt-2 text-xs"><button type="button" onClick={() => setRevealedStaffCode(revealedStaffCode === member.id ? null : member.id)} className="underline">{revealedStaffCode === member.id ? "Hide staff code" : "Show staff code"}</button>{revealedStaffCode === member.id && <span className="ml-2 font-mono font-semibold">{member.accessCode || "No code set"}</span>}</div>}</td>
          <td className="p-3"><div className="font-semibold">{member.jobTitle || "Position not set"}</div><div className="mt-1 flex flex-wrap gap-1">{member.stage && <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">{STAGES.find(([value]) => value === member.stage)?.[1]}</span>}{member.department && <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-800 dark:bg-violet-950/60 dark:text-violet-200">{member.department}</span>}<span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-slate-800">{branchName}</span></div></td>
          <td className="p-3 text-xs">{member.phone || "—"}{member.email && <div className="mt-1 opacity-65">{member.email}</div>}</td>
          <td className="p-3">GH₵{member.baseSalaryGhs.toFixed(2)}</td><td className="p-3">GH₵{member.allowancesGhs.toFixed(2)}</td>
          <td className="p-3"><span className={`rounded-full px-2 py-1 text-xs ${member.active ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800"}`}>{member.active ? "Active" : "Inactive"}</span></td>
          {canManage && <td className="space-x-1 whitespace-nowrap p-3 text-right"><button type="button" onClick={() => beginEdit(member)} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700">Edit</button><button type="button" onClick={() => onSave({ ...member, accessCode: createAccessCode() })} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700">Reset code</button><button type="button" onClick={() => onToggleActive(member.id)} className="rounded-lg border px-3 py-1.5 text-xs dark:border-slate-700">{member.active ? "Deactivate" : "Reactivate"}</button></td>}
        </tr>;
      })}{visible.length === 0 && <tr><td colSpan={canManage ? 7 : 6} className="p-10 text-center opacity-65">No staff records match this filter.</td></tr>}</tbody>
    </table></div>
  </section>;
}
