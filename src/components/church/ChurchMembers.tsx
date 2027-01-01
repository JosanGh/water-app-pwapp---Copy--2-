
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  createChurchMember,
  getChurchBranches,
  getChurchMembers,
  updateChurchMember,
  type ChurchBranch,
  type ChurchMember,
  type ChurchMemberInput,
} from "./services/churchMembers";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
  initialCreate?: boolean;
}

const emptyForm: ChurchMemberInput = {
  branch_id: "",
  member_number: "",
  first_name: "",
  other_names: "",
  last_name: "",
  gender: "",
  date_of_birth: "",
  phone: "",
  email: "",
  address: "",
  occupation: "",
  joined_on: new Date().toISOString().slice(0, 10),
  membership_status: "active",
  notes: "",
};

export default function ChurchMembers({
  organizationId,
  showToast,
  initialCreate = false,
}: Props) {
  const [members, setMembers] = useState<ChurchMember[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(initialCreate);
  const [editingMember, setEditingMember] = useState<ChurchMember | null>(null);
  const [form, setForm] = useState<ChurchMemberInput>({ ...emptyForm });
  const [error, setError] = useState("");
  const loadSequence = useRef(0);

  const notify = useCallback((message: string, type = "success") => {
    if (showToast) showToast(message, type);
  }, [showToast]);

  const loadData = useCallback(async () => {
    const requestId = ++loadSequence.current;
    if (!organizationId) {
      setError("No organization is selected. Please reopen the Church workspace.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [memberRows, branchRows] = await Promise.all([
        getChurchMembers(organizationId),
        getChurchBranches(organizationId),
      ]);

      if (requestId !== loadSequence.current) return;
      setMembers(memberRows);
      setBranches(branchRows);
    } catch (err) {
      if (requestId !== loadSequence.current) return;
      const message =
        err instanceof Error ? err.message : "Unable to load church members.";

      setError(message);
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const branchNames = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return members.filter((member) => {
      const fullName = [
        member.first_name,
        member.other_names,
        member.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !query ||
        fullName.includes(query) ||
        member.member_number.toLowerCase().includes(query) ||
        (member.phone || "").toLowerCase().includes(query) ||
        (member.email || "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" ||
        member.membership_status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [members, search, statusFilter]);

  const openNewMember = () => {
    setEditingMember(null);
    setForm({
      ...emptyForm,
      joined_on: new Date().toISOString().slice(0, 10),
      branch_id: branches[0]?.id || "",
    });
    setError("");
    setShowForm(true);
  };

  const openEditMember = (member: ChurchMember) => {
    setEditingMember(member);
    setForm({
      branch_id: member.branch_id,
      member_number: member.member_number,
      first_name: member.first_name,
      other_names: member.other_names || "",
      last_name: member.last_name,
      gender: member.gender || "",
      date_of_birth: member.date_of_birth || "",
      phone: member.phone || "",
      email: member.email || "",
      address: member.address || "",
      occupation: member.occupation || "",
      joined_on: member.joined_on,
      membership_status: member.membership_status,
      notes: member.notes || "",
    });
    setError("");
    setShowForm(true);
  };

  const updateField = (
    field: keyof ChurchMemberInput,
    value: string,
    ) => {
        setForm(
            (current) => ({ ...current, [field]: value }) as ChurchMemberInput,
        );
    };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId) {
      setError("No organization is selected.");
      return;
    }

    if (!form.branch_id && !editingMember) {
      setError("Please select a branch.");
      return;
    }

    if (
      !form.member_number.trim() ||
      !form.first_name.trim() ||
      !form.last_name.trim()
    ) {
      setError("Member number, first name and last name are required.");
      return;
    }

    const payload: ChurchMemberInput = {
      ...form,
      member_number: form.member_number.trim(),
      first_name: form.first_name.trim(),
      other_names: form.other_names?.trim() || null,
      last_name: form.last_name.trim(),
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      phone: form.phone?.trim() || null,
      email: form.email?.trim() || null,
      address: form.address?.trim() || null,
      occupation: form.occupation?.trim() || null,
      notes: form.notes?.trim() || null,
    };

    setSaving(true);
    setError("");

    try {
      if (editingMember) {
        await updateChurchMember(
          organizationId,
          editingMember.id,
          payload,
        );
        notify("Member details updated successfully.");
      } else {
        await createChurchMember(organizationId, payload);
        notify("Member registered successfully.");
      }

      setShowForm(false);
      setEditingMember(null);
      await loadData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to save member details.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingMember(null);
    setError("");
  };

  const formatName = (member: ChurchMember) =>
    [member.first_name, member.other_names, member.last_name]
      .filter(Boolean)
      .join(" ");

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-500">Loading church members...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Church Members
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Register, find and manage church membership records.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewMember}
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
        >
          + Register Member
        </button>
      </div>

      {error && !showForm && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
          <button
            type="button"
            onClick={() => void loadData()}
            className="ml-3 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Total visible members</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {members.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Active members</p>
          <p className="mt-1 text-2xl font-bold text-green-600">
            {members.filter((m) => m.membership_status === "active").length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Branches available</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {branches.length}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, member number, phone or email..."
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="deceased">Deceased</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Member number</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMembers.map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {formatName(member)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {member.member_number}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {branchNames.get(member.branch_id) || "Branch unavailable"}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {member.phone || "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {member.joined_on || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        member.membership_status === "active"
                          ? "bg-green-100 text-green-700"
                          : member.membership_status === "inactive"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {member.membership_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEditMember(member)}
                      className="font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}

              {filteredMembers.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    {members.length === 0
                      ? "No members have been registered yet."
                      : "No members match your search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingMember ? "Edit Member" : "Register New Member"}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the member's details below.
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Member number *
                  </span>
                  <input
                    required
                    value={form.member_number}
                    onChange={(e) => updateField("member_number", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Branch *
                  </span>
                  <select
                    required
                    disabled={Boolean(editingMember)}
                    value={form.branch_id}
                    onChange={(e) => updateField("branch_id", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="">Select branch</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}{branch.code ? ` (${branch.code})` : ""}
                      </option>
                    ))}
                  </select>
                  {editingMember && (
                    <span className="block text-xs text-slate-500">
                      Use Member Transfers to change this member's branch.
                    </span>
                  )}
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    First name *
                  </span>
                  <input
                    required
                    value={form.first_name}
                    onChange={(e) => updateField("first_name", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Other names
                  </span>
                  <input
                    value={form.other_names || ""}
                    onChange={(e) => updateField("other_names", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Last name *
                  </span>
                  <input
                    required
                    value={form.last_name}
                    onChange={(e) => updateField("last_name", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Gender
                  </span>
                  <select
                    value={form.gender || ""}
                    onChange={(e) => updateField("gender", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="">Select gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Date of birth
                  </span>
                  <input
                    type="date"
                    value={form.date_of_birth || ""}
                    onChange={(e) => updateField("date_of_birth", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Phone
                  </span>
                  <input
                    type="tel"
                    value={form.phone || ""}
                    onChange={(e) => updateField("phone", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Email
                  </span>
                  <input
                    type="email"
                    value={form.email || ""}
                    onChange={(e) => updateField("email", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Occupation
                  </span>
                  <input
                    value={form.occupation || ""}
                    onChange={(e) => updateField("occupation", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Date joined
                  </span>
                  <input
                    type="date"
                    required
                    value={form.joined_on}
                    onChange={(e) => updateField("joined_on", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Membership status
                  </span>
                  <select
                    value={form.membership_status}
                    onChange={(e) =>
                      updateField("membership_status", e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="deceased">Deceased</option>
                  </select>
                </label>

                <label className="space-y-1 text-sm sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Address
                  </span>
                  <textarea
                    rows={2}
                    value={form.address || ""}
                    onChange={(e) => updateField("address", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="space-y-1 text-sm sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Notes
                  </span>
                  <textarea
                    rows={3}
                    value={form.notes || ""}
                    onChange={(e) => updateField("notes", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || (!editingMember && branches.length === 0)}
                  className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingMember
                      ? "Save Changes"
                      : "Register Member"}
                </button>
              </div>

              {!editingMember && branches.length === 0 && (
                <p className="text-sm text-amber-600">
                  Create an active church branch before registering members.
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
