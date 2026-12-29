
import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import type { ChurchBranch } from "../services/churchMembers";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

interface BranchForm {
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
}

const emptyForm: BranchForm = {
  name: "",
  code: "",
  address: "",
  phone: "",
  email: "",
};

export default function ChurchBranches({
  organizationId,
  showToast,
}: Props) {
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editingBranch, setEditingBranch] =
    useState<ChurchBranch | null>(null);
  const [form, setForm] = useState<BranchForm>(emptyForm);
  const [errorMessage, setErrorMessage] = useState("");
  const [paidBranchSlots, setPaidBranchSlots] = useState(0);
  const activeBranchCount = branches.filter((branch) => branch.status === "active").length;
  const branchLimit = 1 + paidBranchSlots;

  const notify = useCallback(
    (message: string, type = "success") => {
      if (showToast) {
        showToast(message, type);
      }
    },
    [showToast],
  );

  const getClient = () => {
    if (!supabase) {
      throw new Error(
        "Supabase is not configured. Check your environment settings.",
      );
    }

    return supabase;
  };

  const loadBranches = useCallback(async () => {
    if (!organizationId) {
      setErrorMessage("No Church organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const client = getClient();

      const { data, error } = await client.rpc(
        "get_church_branches",
        {
          p_organization_id: organizationId,
          p_include_inactive: includeInactive,
        },
      );

      if (error) throw error;

      setBranches((data ?? []) as ChurchBranch[]);
      const { data: entitlement, error: entitlementError } = await client.rpc(
        "get_workspace_branch_entitlement",
        { p_organization_id: organizationId, p_product_id: "church" },
      );
      if (entitlementError) {
        setPaidBranchSlots(0);
      } else {
        const row = Array.isArray(entitlement) ? entitlement[0] : entitlement;
        setPaidBranchSlots(Math.max(0, Number(row?.paid_branch_count) || 0));
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to load branches.";

      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId, includeInactive]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const resetForm = () => {
    setEditingBranch(null);
    setForm(emptyForm);
  };

  const startEditing = (branch: ChurchBranch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name ?? "",
      code: branch.code ?? "",
      address: branch.address ?? "",
      phone: branch.phone ?? "",
      email: branch.email ?? "",
    });

    setErrorMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) {
      setErrorMessage("No Church organization is selected.");
      return;
    }

    const name = form.name.trim();

    if (!editingBranch && activeBranchCount >= branchLimit) {
      setErrorMessage(
        `This organization has reached its ${branchLimit}-branch allowance. Purchase and have another branch add-on applied to continue.`,
      );
      return;
    }

    if (!name) {
      setErrorMessage("Branch name is required.");
      return;
    }

    if (name.length > 160) {
      setErrorMessage("Branch name cannot exceed 160 characters.");
      return;
    }

    if (form.code.trim().length > 40) {
      setErrorMessage("Branch code cannot exceed 40 characters.");
      return;
    }

    setSaving(true);
    setErrorMessage("");

    try {
      const client = getClient();

      const args = {
        p_organization_id: organizationId,
        p_name: name,
        p_code: form.code.trim() || null,
        p_address: form.address.trim() || null,
        p_phone: form.phone.trim() || null,
        p_email: form.email.trim() || null,
      };

      const { error } = editingBranch
        ? await client.rpc("update_church_branch", {
            ...args,
            p_branch_id: editingBranch.id,
          })
        : await client.rpc("create_church_branch", args);

      if (error) throw error;

      notify(
        editingBranch
          ? "Branch updated successfully."
          : "Branch created successfully.",
      );

      resetForm();
      await loadBranches();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save branch.";

      setErrorMessage(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleBranchStatus = async (branch: ChurchBranch) => {
    if (!organizationId) return;

    const nextStatus =
      branch.status === "active" ? "inactive" : "active";

    if (nextStatus === "active" && activeBranchCount >= branchLimit) {
      setErrorMessage(
        "One active sub-branch is included. Purchase and have a branch add-on applied before activating another branch.",
      );
      return;
    }

    const confirmed = window.confirm(
      `${nextStatus === "inactive" ? "Deactivate" : "Activate"} "${branch.name}"?`,
    );

    if (!confirmed) return;

    setErrorMessage("");

    try {
      const client = getClient();

      const { error } = await client.rpc(
        "set_church_branch_status",
        {
          p_organization_id: organizationId,
          p_branch_id: branch.id,
          p_status: nextStatus,
        },
      );

      if (error) throw error;

      notify(
        `Branch ${nextStatus === "active" ? "activated" : "deactivated"} successfully.`,
      );

      await loadBranches();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update branch status.";

      setErrorMessage(message);
      notify(message, "error");
    }
  };

  const updateField = (
    field: keyof BranchForm,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        Select a Church organization before managing branches.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Branch Management
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One active sub-branch is included. Additional active branches require a paid add-on.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeBranchCount} active · allowance {branchLimit}
          </p>
        </div>

        <button
          type="button"
          onClick={resetForm}
          disabled={activeBranchCount >= branchLimit && !editingBranch}
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
        >
          + Add Branch
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {editingBranch ? "Edit Branch" : "New Branch"}
          </h3>

          {editingBranch && (
            <button
              type="button"
              onClick={resetForm}
              className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              Cancel editing
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Branch name *
            </span>
            <input
              required
              maxLength={160}
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="e.g. Accra Central"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Branch code
            </span>
            <input
              maxLength={40}
              value={form.code}
              onChange={(e) => updateField("code", e.target.value)}
              placeholder="e.g. ACC-001"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>

          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Address
            </span>
            <input
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              placeholder="Branch location"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Phone
            </span>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="Contact number"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Email
            </span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="branch@example.com"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving
              ? "Saving..."
              : editingBranch
                ? "Save Changes"
                : "Create Branch"}
          </button>

          <button
            type="button"
            onClick={resetForm}
            disabled={saving}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Clear
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Church Branches
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {branches.length} branch{branches.length === 1 ? "" : "es"} displayed
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-slate-300"
              />
              Include inactive
            </label>

            <button
              type="button"
              onClick={() => void loadBranches()}
              disabled={loading}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading branches...
          </div>
        ) : branches.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-medium text-slate-700 dark:text-slate-200">
              No branches found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Create your first Church branch using the form above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      {branch.name}
                    </h4>

                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        branch.status === "active"
                          ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {branch.status}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {branch.code || "No branch code"}
                    {branch.address ? ` · ${branch.address}` : ""}
                  </p>

                  {(branch.phone || branch.email) && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {[branch.phone, branch.email]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => startEditing(branch)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleBranchStatus(branch)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
                      branch.status === "active"
                        ? "border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
                        : "border border-green-200 text-green-700 hover:bg-green-50 dark:border-green-900 dark:text-green-300 dark:hover:bg-green-950"
                    }`}
                  >
                    {branch.status === "active"
                      ? "Deactivate"
                      : "Activate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
