
import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

interface Ministry {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  status: string;
  created_at?: string;
  updated_at?: string;
}

interface Branch {
  id: string;
  name: string;
  code: string | null;
  status: string;
}

interface AssignedMinistry {
  ministry_id: string;
  ministry_name: string;
  description: string | null;
  status: string;
  assigned_at?: string;
}

interface MinistryForm {
  name: string;
  description: string;
}

const emptyForm: MinistryForm = {
  name: "",
  description: "",
};

export default function ChurchMinistries({
  organizationId,
  showToast,
}: Props) {
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [assignedMinistries, setAssignedMinistries] = useState<
    AssignedMinistry[]
  >([]);

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingAssignmentId, setSavingAssignmentId] = useState("");

  const [editingMinistry, setEditingMinistry] =
    useState<Ministry | null>(null);

  const [form, setForm] = useState<MinistryForm>(emptyForm);
  const [errorMessage, setErrorMessage] = useState("");

  const getClient = () => {
    if (!supabase) {
      throw new Error(
        "Supabase is not configured. Check your environment settings.",
      );
    }

    return supabase;
  };

  const notify = (
    message: string,
    type = "success",
  ) => {
    showToast?.(message, type);
  };

  const loadMinistries = useCallback(async () => {
    if (!organizationId) return;

    const client = getClient();

    const { data, error } = await client.rpc(
      "get_church_ministries",
      {
        p_organization_id: organizationId,
        p_include_inactive: includeInactive,
      },
    );

    if (error) throw error;

    setMinistries((data ?? []) as Ministry[]);
  }, [organizationId, includeInactive]);

  const loadBranches = useCallback(async () => {
    if (!organizationId) return;

    const client = getClient();

    const { data, error } = await client.rpc(
      "get_church_branches",
      {
        p_organization_id: organizationId,
        p_include_inactive: false,
      },
    );

    if (error) throw error;

    const result = (data ?? []) as Branch[];

    setBranches(result);

    setSelectedBranchId((current) => {
      if (current && result.some((branch) => branch.id === current)) {
        return current;
      }

      return result[0]?.id ?? "";
    });
  }, [organizationId]);

  const loadPageData = useCallback(async () => {
    if (!organizationId) {
      setErrorMessage("No Church organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      await Promise.all([
        loadMinistries(),
        loadBranches(),
      ]);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to load Church ministries.";

      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId, loadMinistries, loadBranches]);

  useEffect(() => {
    void loadPageData();
  }, [loadPageData]);

  const loadAssignments = useCallback(async () => {
    if (!organizationId || !selectedBranchId) {
      setAssignedMinistries([]);
      return;
    }

    setLoadingAssignments(true);
    setErrorMessage("");

    try {
      const client = getClient();

      const { data, error } = await client.rpc(
        "get_church_branch_ministries",
        {
          p_organization_id: organizationId,
          p_branch_id: selectedBranchId,
          p_include_inactive: true,
        },
      );

      if (error) throw error;

      setAssignedMinistries(
        (data ?? []) as AssignedMinistry[],
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to load branch ministry assignments.";

      setErrorMessage(message);
    } finally {
      setLoadingAssignments(false);
    }
  }, [organizationId, selectedBranchId]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  const resetForm = () => {
    setEditingMinistry(null);
    setForm(emptyForm);
  };

  const startEditing = (ministry: Ministry) => {
    setEditingMinistry(ministry);
    setForm({
      name: ministry.name,
      description: ministry.description ?? "",
    });

    setErrorMessage("");
  };

  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) return;

    const name = form.name.trim();

    if (!name) {
      setErrorMessage("Ministry name is required.");
      return;
    }

    if (name.length > 160) {
      setErrorMessage(
        "Ministry name cannot exceed 160 characters.",
      );
      return;
    }

    setSaving(true);
    setErrorMessage("");

    try {
      const client = getClient();

      const args = {
        p_organization_id: organizationId,
        p_name: name,
        p_description: form.description.trim() || null,
      };

      const { error } = editingMinistry
        ? await client.rpc("update_church_ministry", {
            ...args,
            p_ministry_id: editingMinistry.id,
          })
        : await client.rpc("create_church_ministry", args);

      if (error) throw error;

      notify(
        editingMinistry
          ? "Ministry updated successfully."
          : "Ministry created successfully.",
      );

      resetForm();
      await loadMinistries();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save ministry.";

      setErrorMessage(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleMinistryStatus = async (
    ministry: Ministry,
  ) => {
    if (!organizationId) return;

    const nextStatus =
      ministry.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `${nextStatus === "inactive" ? "Deactivate" : "Activate"} "${ministry.name}"?`,
    );

    if (!confirmed) return;

    setErrorMessage("");

    try {
      const client = getClient();

      const { error } = await client.rpc(
        "set_church_ministry_status",
        {
          p_organization_id: organizationId,
          p_ministry_id: ministry.id,
          p_status: nextStatus,
        },
      );

      if (error) throw error;

      notify(
        `Ministry ${nextStatus === "active" ? "activated" : "deactivated"} successfully.`,
      );

      await loadMinistries();
      await loadAssignments();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update ministry status.";

      setErrorMessage(message);
      notify(message, "error");
    }
  };

  const toggleAssignment = async (
    ministry: Ministry,
    currentlyAssigned: boolean,
  ) => {
    if (!organizationId || !selectedBranchId) return;

    setSavingAssignmentId(ministry.id);
    setErrorMessage("");

    try {
      const client = getClient();

      const functionName = currentlyAssigned
        ? "remove_church_ministry_from_branch"
        : "assign_church_ministry_to_branch";

      const { data, error } = await client.rpc(functionName, {
        p_organization_id: organizationId,
        p_branch_id: selectedBranchId,
        p_ministry_id: ministry.id,
      });

      if (error) throw error;

      if (data === false) {
        throw new Error(
          currentlyAssigned
            ? "The ministry assignment could not be removed."
            : "The ministry could not be assigned.",
        );
      }

      notify(
        currentlyAssigned
          ? "Ministry removed from branch."
          : "Ministry assigned to branch.",
      );

      await loadAssignments();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update ministry assignment.";

      setErrorMessage(message);
      notify(message, "error");
    } finally {
      setSavingAssignmentId("");
    }
  };

  const assignedIds = new Set(
    assignedMinistries.map((item) => item.ministry_id),
  );

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        Select a Church organization before managing ministries.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Ministries
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage Church ministries and assign them to branches.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading ministries...
        </div>
      ) : (
        <>
          <form
            onSubmit={handleSave}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  {editingMinistry ? "Edit Ministry" : "Create Ministry"}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Ministries are defined once for the whole Church.
                </p>
              </div>

              {editingMinistry && (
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
                  Ministry name *
                </span>
                <input
                  required
                  maxLength={160}
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Youth Ministry"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Description
                </span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Briefly describe the ministry's purpose..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingMinistry
                    ? "Save Changes"
                    : "Create Ministry"}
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

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Ministry Directory
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ministries.length} ministry
                  {ministries.length === 1 ? "" : "ies"} displayed
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(event) =>
                      setIncludeInactive(event.target.checked)
                    }
                    className="rounded border-slate-300"
                  />
                  Include inactive
                </label>

                <button
                  type="button"
                  onClick={() => void loadMinistries()}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Refresh
                </button>
              </div>
            </div>

            {ministries.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No ministries found. Create the first ministry above.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {ministries.map((ministry) => (
                  <div
                    key={ministry.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-semibold text-slate-900 dark:text-white">
                          {ministry.name}
                        </h4>

                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            ministry.status === "active"
                              ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {ministry.status}
                        </span>
                      </div>

                      {ministry.description && (
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          {ministry.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(ministry)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void toggleMinistryStatus(ministry)
                        }
                        className={`rounded-lg px-3 py-2 text-sm font-medium ${
                          ministry.status === "active"
                            ? "border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                            : "border border-green-200 text-green-700 hover:bg-green-50 dark:border-green-900 dark:text-green-300"
                        }`}
                      >
                        {ministry.status === "active"
                          ? "Deactivate"
                          : "Activate"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Branch Ministry Assignments
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Choose a branch to see which ministries serve there.
              </p>

              <div className="mt-4 max-w-md">
                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Select branch
                </label>

                <select
                  value={selectedBranchId}
                  onChange={(event) =>
                    setSelectedBranchId(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {branches.length === 0 && (
                    <option value="">No active branches available</option>
                  )}

                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                      {branch.code ? ` (${branch.code})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!selectedBranchId ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Create an active branch before assigning ministries.
              </div>
            ) : loadingAssignments ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading branch assignments...
              </div>
            ) : ministries.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Create ministries before assigning them to branches.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {ministries.map((ministry) => {
                  const assigned = assignedIds.has(ministry.id);
                  const busy =
                    savingAssignmentId === ministry.id;

                  return (
                    <label
                      key={ministry.id}
                      className="flex cursor-pointer items-start gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <input
                        type="checkbox"
                        checked={assigned}
                        disabled={
                          busy || ministry.status !== "active"
                        }
                        onChange={() =>
                          void toggleAssignment(
                            ministry,
                            assigned,
                          )
                        }
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                      />

                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 font-medium text-slate-900 dark:text-white">
                          {ministry.name}

                          {ministry.status !== "active" && (
                            <span className="text-xs font-normal text-slate-500">
                              Inactive — cannot assign
                            </span>
                          )}

                          {busy && (
                            <span className="text-xs font-normal text-blue-600">
                              Saving...
                            </span>
                          )}
                        </span>

                        {ministry.description && (
                          <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
                            {ministry.description}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Select a ministry to assign it to the selected branch.
              Clear the selection to remove its assignment.
            </div>
          </section>
        </>
      )}
    </div>
  );
}
