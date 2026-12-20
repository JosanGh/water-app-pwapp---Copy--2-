
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "../../../lib/supabaseClient";
import {
  getChurchRoleBranches,
  getChurchRoleMinistries,
} from "../services/churchRoles";

type Props = {
  organizationId: string;
  showToast?: (message: string, type?: string) => void;
};

type ScopeType = "organization" | "branch" | "ministry";

type Option = {
  id: string;
  name: string;
};

type RoleOption = {
  option_id?: string;
  church_role?: string;
  requested_role?: string;
  scope_type: ScopeType;
  scope_id: string | null;
};

type RoleRequest = {
  id: string;
  requester_id: string;
  requested_role: string;
  scope_type: ScopeType;
  scope_id: string | null;
  request_reason: string;
  status: string;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  decision_reason?: string | null;
  created_at: string;
};

const ROLES = [
  { value: "general_overseer", label: "General Overseer" },
  { value: "branch_pastor", label: "Branch Pastor" },
  { value: "ministry_leader", label: "Ministry Leader" },
  { value: "church_secretary", label: "Church Secretary" },
  { value: "financial_officer", label: "Financial Officer" },
];

function normalizeRows(data: unknown): any[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return [data];
  return [];
}

function normalizeOptions(data: unknown): Option[] {
  return normalizeRows(data)
    .map((row) => ({
      id: String(row.id ?? row.branch_id ?? row.ministry_id ?? ""),
      name: String(
        row.name ?? row.branch_name ?? row.ministry_name ?? "Unnamed",
      ),
    }))
    .filter((item) => item.id);
}

function normalizeRequest(row: any): RoleRequest {
  return {
    id: String(row.id ?? row.request_id ?? ""),
    requester_id: String(row.requester_id ?? ""),
    requested_role: String(row.requested_role ?? row.church_role ?? ""),
    scope_type: row.scope_type,
    scope_id: row.scope_id ?? null,
    request_reason: String(row.request_reason ?? ""),
    status: String(row.status ?? "pending"),
    reviewed_by: row.reviewed_by ?? null,
    reviewed_at: row.reviewed_at ?? null,
    decision_reason: row.decision_reason ?? null,
    created_at: String(row.created_at ?? ""),
  };
}

function roleLabel(role: string) {
  return ROLES.find((item) => item.value === role)?.label || role;
}

function shortId(value: string) {
  return value ? `${value.slice(0, 8)}…` : "Unknown";
}

export default function ChurchRoleRequestsSettingsSection({
  organizationId,
  showToast,
}: Props) {
  const [branches, setBranches] = useState<Option[]>([]);
  const [ministries, setMinistries] = useState<Option[]>([]);
  const [openOptions, setOpenOptions] = useState<RoleOption[]>([]);
  const [requests, setRequests] = useState<RoleRequest[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingOption, setUpdatingOption] = useState("");
  const [processingRequest, setProcessingRequest] = useState("");

  const [selectedOption, setSelectedOption] = useState("");
  const [requestReason, setRequestReason] = useState("");

  const [canManageOptions, setCanManageOptions] = useState(false);

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  const scopeName = useCallback(
    (scopeType: ScopeType, scopeId: string | null) => {
      if (scopeType === "organization") return "Entire Church";

      const list = scopeType === "branch" ? branches : ministries;
      return list.find((item) => item.id === scopeId)?.name ||
        "Unavailable scope";
    },
    [branches, ministries],
  );

  const configurationOptions = useMemo(() => {
    const result: RoleOption[] = [
      {
        church_role: "general_overseer",
        scope_type: "organization",
        scope_id: null,
      },
      ...branches.map((branch) => ({
        church_role: "branch_pastor",
        scope_type: "branch" as const,
        scope_id: branch.id,
      })),
      ...ministries.map((ministry) => ({
        church_role: "ministry_leader",
        scope_type: "ministry" as const,
        scope_id: ministry.id,
      })),
      {
        church_role: "church_secretary",
        scope_type: "organization",
        scope_id: null,
      },
      {
        church_role: "financial_officer",
        scope_type: "organization",
        scope_id: null,
      },
      ...branches.flatMap((branch) => [
        {
          church_role: "church_secretary",
          scope_type: "branch" as const,
          scope_id: branch.id,
        },
        {
          church_role: "financial_officer",
          scope_type: "branch" as const,
          scope_id: branch.id,
        },
      ]),
    ];

    return result;
  }, [branches, ministries]);

  const optionKey = (option: RoleOption) =>
    `${option.church_role ?? option.requested_role}|${option.scope_type}|${option.scope_id ?? ""}`;

  const isOpen = (option: RoleOption) =>
    openOptions.some((item) => optionKey(item) === optionKey(option));

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const [
        userResult,
        branchRows,
        ministryRows,
        optionsResult,
        requestsResult,
      ] = await Promise.all([
        getSupabaseClient().auth.getUser(),
        getChurchRoleBranches(organizationId),
        getChurchRoleMinistries(organizationId),
        getSupabaseClient().rpc("get_church_role_request_options", {
          p_organization_id: organizationId,
        }),
        getSupabaseClient().rpc("get_church_role_requests", {
          p_organization_id: organizationId,
        }),
      ]);

      if (userResult.error) throw userResult.error;
      setUserId(userResult.data.user?.id ?? "");

      const normalizedBranches = normalizeOptions(branchRows);
      const normalizedMinistries = normalizeOptions(ministryRows);

      const { data: permissionData, error: permissionError } =
        await getSupabaseClient().rpc("can_manage_church_role_requests", {
          p_organization_id: organizationId,
        });

      if (permissionError) {
        throw permissionError;
      }

      setCanManageOptions(permissionData === true);

      setBranches(normalizedBranches);
      setMinistries(normalizedMinistries);

      if (optionsResult.error) throw optionsResult.error;
      if (requestsResult.error) throw requestsResult.error;

      setOpenOptions(
        normalizeRows(optionsResult.data).map((row) => ({
          option_id: row.option_id ?? row.id,
          church_role: row.church_role ?? row.requested_role,
          scope_type: row.scope_type,
          scope_id: row.scope_id ?? null,
        })),
      );

      setRequests(
        normalizeRows(requestsResult.data)
          .map(normalizeRequest)
          .filter((item) => item.id),
      );
    } catch (error: any) {
      notify(error?.message || "Unable to load Church role requests.", "error");
    } finally {
      setLoading(false);
    }
  }, [organizationId, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const availableOptions = useMemo(
    () =>
      configurationOptions.filter((option) =>
        openOptions.some((item) => optionKey(item) === optionKey(option)),
      ),
    [configurationOptions, openOptions],
  );

  useEffect(() => {
    if (!availableOptions.length) {
      setSelectedOption("");
      return;
    }

    if (!availableOptions.some((item) => optionKey(item) === selectedOption)) {
      setSelectedOption(optionKey(availableOptions[0]));
    }
  }, [availableOptions, selectedOption]);

  async function toggleOption(option: RoleOption) {
    const key = optionKey(option);
    const currentlyOpen = isOpen(option);
    setUpdatingOption(key);

    try {
      const { error } = await getSupabaseClient().rpc("set_church_role_request_option", {
        p_organization_id: organizationId,
        p_church_role: option.church_role,
        p_scope_type: option.scope_type,
        p_scope_id: option.scope_id,
        p_is_open: !currentlyOpen,
      });

      if (error) throw error;

      notify(
        `${roleLabel(option.church_role || "")} applications ${
          currentlyOpen ? "closed" : "opened"
        }.`,
      );

      await loadData();
    } catch (error: any) {
      notify(
        error?.message ||
          "You are not authorized to change this application option.",
        "error",
      );
    } finally {
      setUpdatingOption("");
    }
  }

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const selected = availableOptions.find(
      (item) => optionKey(item) === selectedOption,
    );

    if (!selected) {
      notify("Select an available role application.", "error");
      return;
    }

    if (requestReason.trim().length < 10) {
      notify("Please provide at least 10 characters explaining your request.", "error");
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await getSupabaseClient().rpc("submit_church_role_request", {
        p_organization_id: organizationId,
        p_church_role: selected.church_role,
        p_scope_type: selected.scope_type,
        p_scope_id: selected.scope_id,
        p_request_reason: requestReason.trim(),
      });

      if (error) throw error;

      notify("Your Church role request has been submitted.");
      setRequestReason("");
      await loadData();
    } catch (error: any) {
      notify(error?.message || "Unable to submit your request.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function withdrawRequest(request: RoleRequest) {
    const reason = window.prompt(
      "Optional: explain why you are withdrawing this request.",
    );

    if (reason === null) return;

    setProcessingRequest(request.id);

    try {
      const { error } = await getSupabaseClient().rpc("withdraw_church_role_request", {
        p_organization_id: organizationId,
        p_request_id: request.id,
        p_reason: reason.trim() || null,
      });

      if (error) throw error;

      notify("Your request has been withdrawn.");
      await loadData();
    } catch (error: any) {
      notify(error?.message || "Unable to withdraw the request.", "error");
    } finally {
      setProcessingRequest("");
    }
  }

  async function reviewRequest(
    request: RoleRequest,
    decision: "approve" | "reject",
  ) {
    const decisionReason = window.prompt(
      decision === "reject"
        ? "Enter the reason for rejecting this request (at least 5 characters):"
        : "Optional: enter an approval note.",
    );

    if (decisionReason === null) return;

    if (decision === "reject" && decisionReason.trim().length < 5) {
      notify("A rejection reason of at least 5 characters is required.", "error");
      return;
    }

    if (
      decision === "approve" &&
      !window.confirm("Approve this role request and assign the Church role?")
    ) {
      return;
    }

    setProcessingRequest(request.id);

    try {
      const { error } = await getSupabaseClient().rpc("review_church_role_request", {
        p_organization_id: organizationId,
        p_request_id: request.id,
        p_decision: decision,
        p_decision_reason: decisionReason.trim() || null,
      });

      if (error) throw error;

      notify(
        decision === "approve"
          ? "Role request approved and role assigned."
          : "Role request rejected.",
      );

      await loadData();
    } catch (error: any) {
      notify(error?.message || "Unable to review this request.", "error");
    } finally {
      setProcessingRequest("");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          Church Role Applications
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Members can apply for roles that Church leadership has made available.
          Applications do not grant permissions until approved.
        </p>
      </div>

      {loading ? (
        <p className="py-6 text-sm text-slate-500">Loading role applications...</p>
      ) : (
        <>
        {canManageOptions && (
          <section className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
            <h4 className="font-semibold text-slate-900 dark:text-white">
              Available Applications
            </h4>

            {availableOptions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                There are currently no open Church role applications.
              </p>
            ) : (
              <form onSubmit={submitRequest} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Role and scope
                  </label>
                  <select
                    value={selectedOption}
                    onChange={(event) => setSelectedOption(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                  >
                    {availableOptions.map((option) => (
                      <option key={optionKey(option)} value={optionKey(option)}>
                        {roleLabel(option.church_role || "")} —{" "}
                        {scopeName(option.scope_type, option.scope_id)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Why are you applying?
                  </label>
                  <textarea
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={4}
                    value={requestReason}
                    onChange={(event) => setRequestReason(event.target.value)}
                    placeholder="Explain your experience, interest, and suitability for this role..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    10–2000 characters.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting || requestReason.trim().length < 10}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit application"}
                </button>
              </form>
            )}
          </section>
          )}

          <section className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Manage Application Openings
                </h4>
                <p className="mt-1 text-xs text-slate-500">
                  Only the Church Owner or General Overseer can manage eligible
                  application openings. General Overseer applications are
                  controlled by the Owner only.
                </p>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600"
              >
                Refresh
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {configurationOptions.map((option) => {
                const key = optionKey(option);
                const opened = isOpen(option);

                return (
                  <div
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {roleLabel(option.church_role || "")}
                      </p>
                      <p className="text-xs text-slate-500">
                        {scopeName(option.scope_type, option.scope_id)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={updatingOption === key}
                      onClick={() => toggleOption(option)}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                        opened
                          ? "border border-red-300 text-red-700 dark:border-red-900 dark:text-red-300"
                          : "bg-blue-600 text-white hover:bg-blue-700"
                      }`}
                    >
                      {updatingOption === key
                        ? "Saving..."
                        : opened
                          ? "Close applications"
                          : "Open applications"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

            <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Role Request History
              </h4>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Review your applications and requests within your authorized
                leadership scope.
              </p>

              {requests.length === 0 ? (
                <p className="py-5 text-sm text-slate-500">
                  No role requests found.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {requests.map((request) => {
                    const isMine = request.requester_id === userId;
                    const canReview =
                      canManageOptions &&
                      request.status === "pending" &&
                      !isMine;

                    return (
                      <article
                        key={request.id}
                        className="rounded-lg border border-slate-200 p-4 dark:border-slate-700"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {roleLabel(request.requested_role)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {scopeName(request.scope_type, request.scope_id)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {isMine
                                ? "Your application"
                                : `Applicant: ${shortId(request.requester_id)}`}
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                              {request.request_reason}
                            </p>
                            <p className="mt-2 text-xs text-slate-500">
                              Submitted:{" "}
                              {request.created_at
                                ? new Date(request.created_at).toLocaleString()
                                : "—"}
                            </p>
                            {request.decision_reason && (
                              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                                Review note: {request.decision_reason}
                              </p>
                            )}
                          </div>

                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {request.status}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {isMine && request.status === "pending" && (
                            <button
                              type="button"
                              disabled={processingRequest === request.id}
                              onClick={() => withdrawRequest(request)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium dark:border-slate-600"
                            >
                              {processingRequest === request.id
                                ? "Processing..."
                                : "Withdraw request"}
                            </button>
                          )}

                          {canReview && (
                            <>
                              <button
                                type="button"
                                disabled={processingRequest === request.id}
                                onClick={() => reviewRequest(request, "approve")}
                                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={processingRequest === request.id}
                                onClick={() => reviewRequest(request, "reject")}
                                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:text-red-300"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          
        </>
      )}
    </div>
  );
}
