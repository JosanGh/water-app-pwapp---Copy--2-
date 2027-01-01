
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";
import {
  getChurchRoleBranches,
  getChurchRoleMinistries,
} from "../services/churchRoles";
import ChurchRoleRequestsSettingsSection from "./ChurchRoleRequestsSettingsSection";

type Props = {
  organizationId: string;
  showToast?: (message: string, type?: string) => void;
};

type Invitation = {
  invite_code: string;
  invite_email: string;
  invited_role: string;
  scope_type: string;
  scope_id: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
  invited_by: string | null;
};

type ScopeType = "organization" | "branch" | "ministry";

type Option = {
  id: string;
  name: string;
};

const ROLE_OPTIONS = [
  { value: "general_overseer", label: "General Overseer" },
  { value: "branch_pastor", label: "Branch Pastor" },
  { value: "ministry_leader", label: "Ministry Leader" },
  { value: "church_secretary", label: "Church Secretary" },
  { value: "financial_officer", label: "Financial Officer" },
] as const;

function normalizeOptions(rows: unknown): Option[] {
  if (!Array.isArray(rows)) return [];

  return rows
    .map((row: any) => ({
      id: String(row.id ?? row.branch_id ?? row.ministry_id ?? ""),
      name: String(
        row.name ?? row.branch_name ?? row.ministry_name ?? "Unnamed",
      ),
    }))
    .filter((item) => item.id);
}

export default function ChurchInvitationsSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("church_secretary");
  const [scopeType, setScopeType] = useState<ScopeType>("organization");
  const [scopeId, setScopeId] = useState("");

  const [branches, setBranches] = useState<Option[]>([]);
  const [ministries, setMinistries] = useState<Option[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [generatedCode, setGeneratedCode] = useState("");

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const invitationLoadSequence = useRef(0);

  const notify = useCallback((message: string, type = "success") => {
    if (showToast) showToast(message, type);
  }, [showToast]);

  const selectedRole = ROLE_OPTIONS.find((item) => item.value === role);

  const availableScopes = useMemo(() => {
    if (role === "general_overseer") {
      return [{ value: "organization", label: "Entire Church" }];
    }

    if (role === "branch_pastor") {
      return [{ value: "branch", label: "Assigned branch" }];
    }

    if (role === "ministry_leader") {
      return [{ value: "ministry", label: "Assigned ministry" }];
    }

    return [
      { value: "organization", label: "Entire Church" },
      { value: "branch", label: "Specific branch" },
    ];
  }, [role]);

  const scopeOptions =
    scopeType === "branch"
      ? branches
      : scopeType === "ministry"
        ? ministries
        : [];

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setLoadingOptions(true);

      try {
        const [branchRows, ministryRows] = await Promise.all([
          getChurchRoleBranches(organizationId),
          getChurchRoleMinistries(organizationId),
        ]);

        if (!active) return;

        setBranches(normalizeOptions(branchRows));
        setMinistries(normalizeOptions(ministryRows));
      } catch (error: any) {
        if (active) {
          notify(
            error?.message || "Unable to load Church branches and ministries.",
            "error",
          );
        }
      } finally {
        if (active) setLoadingOptions(false);
      }
    }

    loadOptions();

    return () => {
      active = false;
    };
  }, [organizationId, notify]);

  useEffect(() => {
    const nextScope = availableScopes[0]?.value as ScopeType;
    setScopeType(nextScope || "organization");
    setScopeId("");
    setGeneratedCode("");
  }, [availableScopes]);

  useEffect(() => {
    setScopeId("");
    setGeneratedCode("");
  }, [scopeType]);

  const loadInvitationHistory = useCallback(async () => {
    const requestSequence = ++invitationLoadSequence.current;
    setLoadingHistory(true);
    try {
      const { data, error } = await getSupabaseClient().rpc(
        "get_church_admin_invitation_history",
        { p_organization_id: organizationId },
      );
      if (error) throw error;
      if (requestSequence === invitationLoadSequence.current) {
        setInvitations((data || []) as Invitation[]);
      }
    } catch (error) {
      if (requestSequence === invitationLoadSequence.current) {
        notify(error instanceof Error ? error.message : "Unable to load invitation history.", "error");
      }
    } finally {
      if (requestSequence === invitationLoadSequence.current) setLoadingHistory(false);
    }
  }, [organizationId, notify]);

  useEffect(() => {
    void loadInvitationHistory();
  }, [loadInvitationHistory]);

  async function handleCreateInvitation(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      notify("Enter the administrator's email address.", "error");
      return;
    }

    if (
      (scopeType === "branch" || scopeType === "ministry") &&
      !scopeId
    ) {
      notify("Select the branch or ministry for this invitation.", "error");
      return;
    }

    setSubmitting(true);
    setGeneratedCode("");

    try {
      const { data, error } = await getSupabaseClient().rpc(
        "create_church_admin_invite",
        {
          p_organization_id: organizationId,
          p_email: cleanEmail,
          p_church_role: role,
          p_scope_type: scopeType,
          p_scope_id: scopeId || null,
        },
      );

      if (error) throw error;

      if (!data) {
        throw new Error("The invitation was created without a code.");
      }

      setGeneratedCode(String(data));
      setEmail("");

      notify("Church administrator invitation created successfully.");
    } catch (error: any) {
      notify(
        error?.message || "Unable to create the invitation.",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCode() {
    if (!generatedCode) return;

    try {
      await navigator.clipboard.writeText(generatedCode);
      notify("Invitation code copied.");
    } catch {
      notify("Unable to copy the invitation code.", "error");
    }
  }

    async function revokeInvitation(code: string) {
    if (!window.confirm("Revoke this invitation? The recipient will no longer be able to accept it.")) {
        return;
    }

    setRevokingCode(code);

    try {
        const { error } = await getSupabaseClient().rpc("revoke_church_admin_invite", {
        p_organization_id: organizationId,
        p_code: code,
        });

        if (error) throw error;

        notify("Invitation revoked.");
        await loadInvitationHistory();
    } catch (error: any) {
        notify(error?.message || "Unable to revoke invitation.", "error");
    } finally {
        setRevokingCode(null);
    }
    }

    function getInvitationStatus(invite: Invitation) {
        if (invite.revoked_at) return "Revoked";
        if (invite.accepted_at) return "Accepted";
        if (new Date(invite.expires_at).getTime() <= Date.now()) return "Expired";
        return "Pending";
    }



  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          Administrative Invitations
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Invite people to serve in authorized Church administrative roles.
          Their role and scope are checked by the database.
        </p>
      </div>

      <form
        onSubmit={handleCreateInvitation}
        className="max-w-2xl space-y-5 rounded-xl border border-slate-200 p-5 dark:border-slate-700"
      >
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Invitee email address
          </label>
          <input
            type="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="person@example.com"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Church role
          </label>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          >
            {ROLE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            General Overseer appointments are restricted to the Church owner.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Access scope
          </label>
          <select
            value={scopeType}
            onChange={(event) =>
              setScopeType(event.target.value as ScopeType)
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          >
            {availableScopes.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        {(scopeType === "branch" || scopeType === "ministry") && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {scopeType === "branch" ? "Select branch" : "Select ministry"}
            </label>

            <select
              required
              value={scopeId}
              onChange={(event) => setScopeId(event.target.value)}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            >
              <option value="">
                {loadingOptions
                  ? "Loading..."
                  : `Choose ${scopeType}`}
              </option>

              {scopeOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>

            {!loadingOptions && scopeOptions.length === 0 && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                No {scopeType}s are available. Create one in Church Structure
                settings first.
              </p>
            )}
          </div>
        )}

        <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/30 dark:text-blue-300">
          This invitation expires after 24 hours. The recipient must sign in
          with the verified email address to accept it.
        </div>

        <button
          type="submit"
          disabled={
            submitting ||
            loadingOptions ||
            ((scopeType === "branch" || scopeType === "ministry") &&
              !scopeId)
          }
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Creating invitation..." : "Create invitation"}
        </button>
      </form>

      {generatedCode && (
        <div className="max-w-2xl rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
          <h4 className="font-semibold text-emerald-900 dark:text-emerald-300">
            Invitation created
          </h4>

          <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-400">
            Share this code with the invited administrator.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white p-3 text-sm text-slate-900 dark:bg-slate-900 dark:text-white">
              {generatedCode}
            </code>

            <button
              type="button"
              onClick={copyCode}
              className="rounded-lg border border-emerald-300 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              Copy code
            </button>
          </div>

          <p className="mt-3 text-xs text-emerald-800 dark:text-emerald-400">
            Role: {selectedRole?.label}. Expires in 24 hours.
          </p>
        </div>
      )}

    <div className="border-t border-slate-200 pt-6 dark:border-slate-800">
    <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Invitation History
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review administrative invitations and their current status.
        </p>
        </div>

        <button
        type="button"
        onClick={loadInvitationHistory}
        disabled={loadingHistory}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600"
        >
        {loadingHistory ? "Refreshing..." : "Refresh"}
        </button>
    </div>

    {loadingHistory ? (
        <p className="py-6 text-sm text-slate-500">Loading invitations...</p>
    ) : invitations.length === 0 ? (
        <p className="py-6 text-sm text-slate-500">
        No administrative invitations found.
        </p>
    ) : (
        <div className="mt-4 space-y-3">
        {invitations.map((invite) => {
            const status = getInvitationStatus(invite);

            return (
            <div
                key={invite.invite_code}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-700"
            >
                <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="break-all font-medium text-slate-900 dark:text-white">
                    {invite.invite_email}
                    </p>

                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {ROLE_OPTIONS.find(
                        (item) => item.value === invite.invited_role,
                    )?.label || invite.invited_role}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                    {invite.scope_type === "organization"
                        ? "Entire Church"
                        : `${invite.scope_type}: ${invite.scope_id}`}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                    Created: {new Date(invite.created_at).toLocaleString()}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                    Expires: {new Date(invite.expires_at).toLocaleString()}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {status}
                    </span>

                    {status === "Pending" && (
                    <button
                        type="button"
                        disabled={revokingCode === invite.invite_code}
                        onClick={() => revokeInvitation(invite.invite_code)}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300"
                    >
                        {revokingCode === invite.invite_code
                        ? "Revoking..."
                        : "Revoke"}
                    </button>
                    )}
                </div>
                </div>
            </div>
            );
        })}
        </div>
    )}
    </div>

    <ChurchRoleRequestsSettingsSection
        organizationId={organizationId}
        showToast={showToast}
    />

      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <h3 className="font-semibold text-slate-900 dark:text-white">
          Ordinary Member Onboarding
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Bulk member invitations, phone OTP verification, existing member
          record linking and role requests will be connected as a separate
          workflow. Ordinary member onboarding will never grant administrative
          permissions.
        </p>
      </div>
    </div>
  );
}
