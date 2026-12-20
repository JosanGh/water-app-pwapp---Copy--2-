
import React, { useCallback, useEffect, useState } from "react";
import {
  getChurchRolePermissions,
  saveChurchRolePermissions,
  type ChurchManagedRole,
  type ChurchPermissionScope,
  type ChurchRolePermissionInput,
} from "../services/churchRolePermissions";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

const ROLES: { value: ChurchManagedRole; label: string }[] = [
  { value: "branch_pastor", label: "Branch Pastor" },
  { value: "ministry_leader", label: "Ministry Leader" },
  { value: "church_secretary", label: "Church Secretary" },
  { value: "financial_officer", label: "Financial Officer" },
  { value: "member", label: "Member" },
];

const PERMISSIONS = [
  { key: "view_members", label: "View member records" },
  { key: "manage_members", label: "Register and manage members" },
  { key: "manage_transfers", label: "Manage member transfers" },
  { key: "manage_branches", label: "Manage branches" },
  { key: "manage_ministries", label: "Manage ministries" },
  { key: "manage_leaders", label: "Manage leaders" },
  { key: "manage_attendance", label: "Manage attendance" },
  { key: "view_attendance_reports", label: "View attendance reports" },
  { key: "manage_souls", label: "Manage Souls Won" },
  { key: "manage_followups", label: "Manage follow-ups" },
  { key: "manage_activities", label: "Manage activities and events" },
  { key: "manage_testimonies", label: "Manage testimonies" },
  { key: "view_reports", label: "View church reports" },
  { key: "manage_finance", label: "Manage church finances" },
  { key: "view_finance_reports", label: "View financial reports" },
  { key: "manage_roles", label: "Manage church roles" },
  { key: "manage_settings", label: "Manage church settings" },
] as const;

const SCOPES: { value: ChurchPermissionScope; label: string }[] = [
  { value: "assigned_scope", label: "Assigned scope" },
  { value: "assigned_branch", label: "Assigned branch" },
  { value: "assigned_ministry", label: "Assigned ministry" },
  { value: "organization", label: "Whole church" },
];

const ChurchRolesSettingsSection: React.FC<Props> = ({
  organizationId,
  showToast,
}) => {
  const [selectedRole, setSelectedRole] =
    useState<ChurchManagedRole>("branch_pastor");

  const [permissions, setPermissions] = useState<
    ChurchRolePermissionInput[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadPermissions = useCallback(async () => {
    if (!organizationId) {
      setError("Church organization could not be identified.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getChurchRolePermissions(organizationId);

      setPermissions(
        result.map((item) => ({
          church_role: item.church_role,
          permission_key: item.permission_key,
          is_allowed: item.is_allowed,
          access_scope: item.access_scope,
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load role permissions."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const getPermission = (key: string) =>
    permissions.find(
      (item) =>
        item.church_role === selectedRole &&
        item.permission_key === key
    );

  const updatePermission = (
    key: string,
    changes: Partial<ChurchRolePermissionInput>
  ) => {
    setPermissions((current) => {
      const existing = current.find(
        (item) =>
          item.church_role === selectedRole &&
          item.permission_key === key
      );

      if (existing) {
        return current.map((item) =>
          item.church_role === selectedRole &&
          item.permission_key === key
            ? { ...item, ...changes }
            : item
        );
      }

      return [
        ...current,
        {
          church_role: selectedRole,
          permission_key: key,
          is_allowed: false,
          access_scope: "assigned_scope",
          ...changes,
        },
      ];
    });
  };

  const handleSave = async () => {
    if (!organizationId) return;

    setSaving(true);

    try {
      const rolePermissions = permissions.filter(
        (item) => item.church_role === selectedRole
      );

      const saved = await saveChurchRolePermissions(
        organizationId,
        rolePermissions
      );

      setPermissions(
        saved.map((item) => ({
          church_role: item.church_role,
          permission_key: item.permission_key,
          is_allowed: item.is_allowed,
          access_scope: item.access_scope,
        }))
      );

      showToast?.("Role permissions saved successfully.", "success");
    } catch (err) {
      showToast?.(
        err instanceof Error
          ? err.message
          : "Failed to save role permissions.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-4">Loading role permissions...</div>;
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-lg border p-4">
        <p className="text-red-600">{error}</p>
        <button
          type="button"
          onClick={() => void loadPermissions()}
          className="rounded-md bg-blue-600 px-4 py-2 text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">
          Roles & Permissions
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Configure the permissions and access scope available to each
          Church role. General Overseer permissions remain controlled by
          the existing owner and role-management rules.
        </p>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          Select Church role
        </label>
        <select
          value={selectedRole}
          onChange={(e) =>
            setSelectedRole(e.target.value as ChurchManagedRole)
          }
          className="w-full rounded-md border p-2 md:w-80"
        >
          {ROLES.map((role) => (
            <option key={role.value} value={role.value}>
              {role.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {PERMISSIONS.map((permission) => {
          const current = getPermission(permission.key);
          const allowed = current?.is_allowed ?? false;

          return (
            <div
              key={permission.key}
              className="rounded-lg border p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={allowed}
                    onChange={(e) =>
                      updatePermission(permission.key, {
                        is_allowed: e.target.checked,
                      })
                    }
                    className="mt-1"
                  />
                  <span className="text-sm font-medium">
                    {permission.label}
                  </span>
                </label>
                <span className="text-xs text-gray-500">
                  {allowed ? "Allowed" : "Not allowed"}
                </span>
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-gray-500">
                  Access scope
                </label>
                <select
                  value={
                    current?.access_scope ?? "assigned_scope"
                  }
                  onChange={(e) =>
                    updatePermission(permission.key, {
                      access_scope: e.target.value as ChurchPermissionScope,
                    })
                  }
                  className="w-full rounded-md border p-2 text-sm md:w-80"
                >
                  {SCOPES.map((scope) => (
                    <option key={scope.value} value={scope.value}>
                      {scope.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={saving}
        className="rounded-md bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Role Permissions"}
      </button>
    </div>
  );
};

export default ChurchRolesSettingsSection;
