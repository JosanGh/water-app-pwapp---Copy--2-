
import React, { useCallback, useEffect, useMemo, useState } from "react";

import type { ChurchRole } from "../types";

import {
  assignChurchRole,
  getOrganizationUsers,
  getChurchRoleAssignments,
  getChurchRoleBranches,
  getChurchRoleMinistries,
  removeChurchRole,
} from "../services/churchRoles";

import type {
  OrganizationUser,
  ChurchRoleAssignment,
  ChurchRoleBranch,
  ChurchRoleMinistry,
} from "../services/churchRoles";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

const ROLE_OPTIONS: {
  value: ChurchRole;
  label: string;
  scope: "organization" | "branch" | "ministry" | "organization-or-branch";
}[] = [
  {
    value: "general_overseer",
    label: "General Overseer",
    scope: "organization",
  },
  {
    value: "branch_pastor",
    label: "Branch Pastor",
    scope: "branch",
  },
  {
    value: "ministry_leader",
    label: "Ministry Leader",
    scope: "ministry",
  },
  {
    value: "church_secretary",
    label: "Church Secretary",
    scope: "organization-or-branch",
  },
  {
    value: "financial_officer",
    label: "Financial Officer",
    scope: "organization-or-branch",
  },
  {
    value: "member",
    label: "Church Member",
    scope: "organization",
  },
];

const ROLE_LABELS: Record<ChurchRole, string> = {
  general_overseer: "General Overseer",
  branch_pastor: "Branch Pastor",
  ministry_leader: "Ministry Leader",
  church_secretary: "Church Secretary",
  financial_officer: "Financial Officer",
  member: "Church Member",
};

function getScopeLabel(
  assignment: ChurchRoleAssignment,
  branches: ChurchRoleBranch[],
  ministries: ChurchRoleMinistry[],
) {
  if (assignment.scope_type === "organization") {
    return "Whole Church";
  }

  if (assignment.scope_type === "branch") {
    return (
      branches.find((branch) => branch.id === assignment.scope_id)?.name ||
      "Branch"
    );
  }

  return (
    ministries.find((ministry) => ministry.id === assignment.scope_id)?.name ||
    "Ministry"
  );
}

export default function ChurchLeaders({
  organizationId,
  showToast,
}: Props) {
  const [users, setUsers] = useState<OrganizationUser[]>([]);
  const [assignments, setAssignments] = useState<ChurchRoleAssignment[]>([]);
  const [branches, setBranches] = useState<ChurchRoleBranch[]>([]);
  const [ministries, setMinistries] = useState<ChurchRoleMinistry[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] =
    useState<ChurchRole>("branch_pastor");
  const [selectedScopeType, setSelectedScopeType] = useState<
    "organization" | "branch" | "ministry"
  >("branch");
  const [selectedScopeId, setSelectedScopeId] = useState("");

  const [search, setSearch] = useState("");
  const [confirmRemoval, setConfirmRemoval] =
    useState<ChurchRoleAssignment | null>(null);

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setError("No active organization was supplied.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [
        organizationUsers,
        roleAssignments,
        churchBranches,
        churchMinistries,
      ] = await Promise.all([
        getOrganizationUsers(organizationId),
        getChurchRoleAssignments(organizationId),
        getChurchRoleBranches(organizationId),
        getChurchRoleMinistries(organizationId),
      ]);

      setUsers(organizationUsers);
      setAssignments(roleAssignments);
      setBranches(churchBranches);
      setMinistries(churchMinistries);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load Church role information.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedRoleOption = useMemo(
    () => ROLE_OPTIONS.find((option) => option.value === selectedRole),
    [selectedRole],
  );

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter(
      (user) =>
        user.name.toLowerCase().includes(term) ||
        user.organizationRole.toLowerCase().includes(term),
    );
  }, [users, search]);

  const scopeOptions = useMemo(() => {
    if (selectedScopeType === "branch") {
      return branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
      }));
    }

    if (selectedScopeType === "ministry") {
      return ministries.map((ministry) => ({
        id: ministry.id,
        name: ministry.name,
      }));
    }

    return [];
  }, [selectedScopeType, branches, ministries]);

  const handleRoleChange = (role: ChurchRole) => {
    setSelectedRole(role);

    const option = ROLE_OPTIONS.find((item) => item.value === role);
    if (!option) return;

    if (option.scope === "organization") {
      setSelectedScopeType("organization");
      setSelectedScopeId("");
    } else if (option.scope === "branch") {
      setSelectedScopeType("branch");
      setSelectedScopeId("");
    } else if (option.scope === "ministry") {
      setSelectedScopeType("ministry");
      setSelectedScopeId("");
    } else {
      setSelectedScopeType("organization");
      setSelectedScopeId("");
    }
  };

  const handleScopeTypeChange = (
    scopeType: "organization" | "branch",
  ) => {
    setSelectedScopeType(scopeType);
    setSelectedScopeId("");
  };

  const handleAssign = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId || !selectedUserId) {
      notify("Select an organization user first.", "error");
      return;
    }

    if (
      selectedScopeType !== "organization" &&
      !selectedScopeId
    ) {
      notify("Select the branch or ministry for this assignment.", "error");
      return;
    }

    setSaving(true);

    try {
      await assignChurchRole({
        organizationId,
        userId: selectedUserId,
        role: selectedRole,
        scopeType: selectedScopeType,
        scopeId: selectedScopeId || null,
      });

      notify("Church role assigned successfully.");
      setSelectedUserId("");
      setSelectedScopeId("");

      await loadData();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Role assignment failed.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!confirmRemoval) return;

    setSaving(true);

    try {
      await removeChurchRole(confirmRemoval.id);
      notify("Church role assignment removed.");
      setConfirmRemoval(null);
      await loadData();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Could not remove assignment.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-500">Loading Church assignments...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
          Leaders & Assignments
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage Church roles and their organization, branch or ministry
          responsibilities.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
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

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Organization Users</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {users.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Role Assignments</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {assignments.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500">Branches & Ministries</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {branches.length + ministries.length}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAssign}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Assign a Church Role
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            A user can hold multiple roles at different scopes.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Organization User
            </span>
            <select
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="">Select a user</option>
              {users.map((user) => (
                <option key={user.userId} value={user.userId}>
                  {user.name} — {user.organizationRole}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Church Role
            </span>
            <select
              value={selectedRole}
              onChange={(event) =>
                handleRoleChange(event.target.value as ChurchRole)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {ROLE_OPTIONS.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {selectedRoleOption?.scope === "organization-or-branch" && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Assignment Scope
            </span>
            <select
              value={selectedScopeType}
              onChange={(event) =>
                handleScopeTypeChange(
                  event.target.value as "organization" | "branch",
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="organization">Whole Church</option>
              <option value="branch">Specific Branch</option>
            </select>
          </label>
        )}

        {selectedScopeType !== "organization" && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {selectedScopeType === "branch" ? "Branch" : "Ministry"}
            </span>
            <select
              value={selectedScopeId}
              onChange={(event) => setSelectedScopeId(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="">
                Select {selectedScopeType === "branch" ? "a branch" : "a ministry"}
              </option>
              {scopeOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !selectedUserId}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Assign Role"}
          </button>
        </div>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Organization Users & Church Roles
            </h3>
            <p className="text-sm text-slate-500">
              Each user can have more than one Church assignment.
            </p>
          </div>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search organization users..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white sm:max-w-xs"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <th className="px-3 py-3 font-medium">User</th>
                <th className="px-3 py-3 font-medium">Organization Role</th>
                <th className="px-3 py-3 font-medium">Church Assignments</th>
              </tr>
            </thead>

            <tbody>
              {filteredUsers.map((user) => {
                const userAssignments = assignments.filter(
                  (assignment) => assignment.user_id === user.userId,
                );

                return (
                  <tr
                    key={user.userId}
                    className="border-b border-slate-100 align-top dark:border-slate-800"
                  >
                    <td className="px-3 py-4 font-medium text-slate-900 dark:text-white">
                      {user.name}
                    </td>

                    <td className="px-3 py-4 text-slate-500">
                      {user.organizationRole}
                    </td>

                    <td className="px-3 py-4">
                      {userAssignments.length === 0 ? (
                        <span className="text-slate-400">
                          No Church roles assigned
                        </span>
                      ) : (
                        <div className="space-y-3">
                          {userAssignments.map((assignment) => (
                            <div
                              key={assignment.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"
                            >
                              <div>
                                <p className="font-semibold text-slate-800 dark:text-slate-100">
                                  {ROLE_LABELS[assignment.role]}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {getScopeLabel(
                                    assignment,
                                    branches,
                                    ministries,
                                  )}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => setConfirmRemoval(assignment)}
                                disabled={saving}
                                className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/30"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td
                    colSpan={3}
                    className="px-3 py-8 text-center text-slate-500"
                  >
                    No organization users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {confirmRemoval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              Remove Church Role?
            </h3>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Are you sure you want to remove the{" "}
              <strong>{ROLE_LABELS[confirmRemoval.role]}</strong> assignment
              for{" "}
              <strong>
                {users.find(
                  (user) => user.userId === confirmRemoval.user_id,
                )?.name || "this user"}
              </strong>
              ?
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRemoval(null)}
                disabled={saving}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => void handleRemove()}
                disabled={saving}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Removing..." : "Confirm Removal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

