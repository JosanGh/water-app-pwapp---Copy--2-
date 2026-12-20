
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  createChurchBackslider,
  createChurchBacksliderFollowUp,
  getChurchBacksliderFollowUps,
  getChurchBacksliderMembers,
  getChurchBacksliders,
  restoreChurchBackslider,
  updateChurchBacksliderStatus,
  type ChurchBackslider,
  type ChurchBacksliderFollowUp,
  type ChurchBacksliderFollowUpInput,
  type ChurchBacksliderInput,
  type ChurchBacksliderMember,
  type ChurchBacksliderStatus,
  type ChurchBacksliderFollowUpMethod,
} from "../services/churchEvangelism";

import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

const STATUS_OPTIONS: {
  value: ChurchBacksliderStatus;
  label: string;
}[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up", label: "Follow-up required" },
  { value: "restored", label: "Restored" },
  { value: "not_interested", label: "Not interested" },
];

const METHOD_OPTIONS: {
  value: ChurchBacksliderFollowUpMethod;
  label: string;
}[] = [
  { value: "phone", label: "Phone call" },
  { value: "visit", label: "Personal visit" },
  { value: "text", label: "Text message" },
  { value: "email", label: "Email" },
  { value: "church_service", label: "Church service" },
  { value: "other", label: "Other" },
];

const EMPTY_FORM = {
  branch_id: "",
  member_id: "",
  backslid_on: new Date().toISOString().slice(0, 10),
  reason: "",
  notes: "",
};

const EMPTY_FOLLOWUP_FORM = {
  followed_up_on: new Date().toISOString().slice(0, 10),
  follow_up_method: "phone" as ChurchBacksliderFollowUpMethod,
  outcome: "",
  notes: "",
};

const EMPTY_RESTORATION_FORM = {
  restored_on: new Date().toISOString().slice(0, 10),
  restoration_notes: "",
};

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function memberName(member?: ChurchBacksliderMember | null) {
  if (!member) return "Church member";

  return [
    member.first_name,
    member.other_names,
    member.last_name,
  ]
    .filter(Boolean)
    .join(" ");
}

function methodLabel(method: ChurchBacksliderFollowUpMethod) {
  return (
    METHOD_OPTIONS.find((option) => option.value === method)?.label ||
    method
  );
}

export default function BackslidersSection({
  organizationId,
  showToast,
}: Props) {
  const [backsliders, setBacksliders] = useState<ChurchBackslider[]>([]);
  const [members, setMembers] = useState<ChurchBacksliderMember[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [followUps, setFollowUps] = useState<ChurchBacksliderFollowUp[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [followUpForm, setFollowUpForm] = useState(
    EMPTY_FOLLOWUP_FORM,
  );

  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restorationForm, setRestorationForm] = useState(
    EMPTY_RESTORATION_FORM,
  );

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setError("No organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [
        backsliderRows,
        memberRows,
        branchRows,
        followUpRows,
      ] = await Promise.all([
        getChurchBacksliders(organizationId),
        getChurchBacksliderMembers(organizationId),
        getChurchBranches(organizationId),
        getChurchBacksliderFollowUps(organizationId),
      ]);

      setBacksliders(backsliderRows);
      setMembers(memberRows);
      setBranches(branchRows);
      setFollowUps(followUpRows);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load backslider records.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredMembers = useMemo(
    () =>
      members.filter(
        (member) => member.branch_id === form.branch_id,
      ),
    [members, form.branch_id],
  );

  const filteredBacksliders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return backsliders.filter((item) => {
      const matchesStatus =
        statusFilter === "all" ||
        item.status === statusFilter;

      const searchable = [
        memberName(item.member),
        item.member?.member_number,
        item.member?.phone,
        item.reason,
        item.notes,
        item.status,
        branches.find((branch) => branch.id === item.branch_id)?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        (!query || searchable.includes(query))
      );
    });
  }, [backsliders, search, statusFilter, branches]);

  const branchName = useCallback(
    (branchId: string) =>
      branches.find((branch) => branch.id === branchId)?.name ||
      "Branch",
    [branches],
  );

  const updateField = (
    field: keyof typeof EMPTY_FORM,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "branch_id" ? { member_id: "" } : {}),
    }));
  };

  const updateFollowUpField = (
    field: keyof typeof EMPTY_FOLLOWUP_FORM,
    value: string,
  ) => {
    setFollowUpForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleCreate = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) return;

    if (!form.branch_id || !form.member_id) {
      setError("Please select a branch and church member.");
      return;
    }

    setSaving(true);
    setError("");

    const input: ChurchBacksliderInput = {
      branch_id: form.branch_id,
      member_id: form.member_id,
      backslid_on: form.backslid_on,
      reason: form.reason,
      notes: form.notes,
    };

    try {
      await createChurchBackslider(organizationId, input);

      setForm({
        ...EMPTY_FORM,
        backslid_on: new Date().toISOString().slice(0, 10),
      });

      setShowForm(false);

      await loadData();

      notify("Backslider record added successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to register this backslider.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    item: ChurchBackslider,
    status: ChurchBacksliderStatus,
  ) => {
    if (
      !organizationId ||
      status === item.status ||
      status === "restored"
    ) {
      return;
    }

    setError("");

    try {
      await updateChurchBacksliderStatus(
        organizationId,
        item.id,
        status,
      );

      await loadData();

      notify("Backslider status updated successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to update backslider status.";

      setError(message);
      notify(message, "error");
    }
  };

  const handleCreateFollowUp = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !expandedId) return;

    if (!followUpForm.outcome.trim()) {
      setError("Please enter the follow-up outcome.");
      return;
    }

    setSaving(true);
    setError("");

    const input: ChurchBacksliderFollowUpInput = {
      backslider_id: expandedId,
      followed_up_on: followUpForm.followed_up_on,
      follow_up_method: followUpForm.follow_up_method,
      outcome: followUpForm.outcome,
      notes: followUpForm.notes,
    };

    try {
      await createChurchBacksliderFollowUp(
        organizationId,
        input,
      );

      setFollowUpForm({
        ...EMPTY_FOLLOWUP_FORM,
        followed_up_on: new Date().toISOString().slice(0, 10),
      });

      await loadData();

      notify("Follow-up recorded successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to record follow-up.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !restoringId) return;

    setSaving(true);
    setError("");

    try {
      await restoreChurchBackslider(
        organizationId,
        restoringId,
        restorationForm.restored_on,
        restorationForm.restoration_notes,
      );

      setRestoringId(null);

      setRestorationForm({
        ...EMPTY_RESTORATION_FORM,
        restored_on: new Date().toISOString().slice(0, 10),
      });

      setExpandedId(null);

      await loadData();

      notify(
        "Member restored successfully. The existing membership record has been reactivated.",
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to restore this member.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(
    () => ({
      total: backsliders.length,
      new: backsliders.filter(
        (item) => item.status === "new",
      ).length,
      inProgress: backsliders.filter(
        (item) =>
          ["contacted", "follow_up"].includes(item.status),
      ).length,
      restored: backsliders.filter(
        (item) => item.status === "restored",
      ).length,
    }),
    [backsliders],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Backsliders
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track members who have fallen away, record follow-ups
            and monitor restoration.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setShowForm((current) => !current);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {showForm ? "Close form" : "Register backslider"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total episodes", value: summary.total },
          { label: "New", value: summary.new },
          { label: "In progress", value: summary.inProgress },
          { label: "Restored", value: summary.restored },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
          >
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {item.label}
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800"
        >
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Register a backslider
          </h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch *

              <select
                required
                value={form.branch_id}
                onChange={(event) =>
                  updateField("branch_id", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="">Select branch</option>

                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Existing church member *

              <select
                required
                disabled={!form.branch_id}
                value={form.member_id}
                onChange={(event) =>
                  updateField("member_id", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900 disabled:opacity-50"
              >
                <option value="">Select member</option>

                {filteredMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {memberName(member)}
                    {member.member_number
                      ? ` — ${member.member_number}`
                      : ""}
                  </option>
                ))}
              </select>

              {form.branch_id && filteredMembers.length === 0 && (
                <span className="mt-1 block text-xs text-amber-600">
                  No active members are available in this branch.
                </span>
              )}
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Date backslid *

              <input
                type="date"
                required
                value={form.backslid_on}
                onChange={(event) =>
                  updateField("backslid_on", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Reason

              <input
                maxLength={500}
                value={form.reason}
                onChange={(event) =>
                  updateField("reason", event.target.value)
                }
                placeholder="Optional reason or circumstances"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
              Additional notes

              <textarea
                rows={3}
                maxLength={4000}
                value={form.notes}
                onChange={(event) =>
                  updateField("notes", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save backslider"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          placeholder="Search member, number, phone or reason..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        >
          <option value="all">All statuses</option>

          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
        >
          Refresh
        </button>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
            Loading backslider records...
          </div>
        ) : filteredBacksliders.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
            No backslider records found.
          </div>
        ) : (
          filteredBacksliders.map((item) => {
            const itemFollowUps = followUps.filter(
              (followUp) => followUp.backslider_id === item.id,
            );

            const expanded = expandedId === item.id;

            return (
              <div
                key={item.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {memberName(item.member)}
                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.member?.member_number
                        ? `Member No: ${item.member.member_number} · `
                        : ""}
                      {item.member?.phone || "No phone number"}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Branch: {branchName(item.branch_id)}
                      </span>

                      <span>
                        Date: {displayDate(item.backslid_on)}
                      </span>

                      <span>
                        Follow-ups: {itemFollowUps.length}
                      </span>
                    </div>

                    {item.reason && (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                        <strong>Reason:</strong> {item.reason}
                      </p>
                    )}

                    {item.status === "restored" && (
                      <div className="mt-2 rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/30 dark:text-green-300">
                        <p>
                          <strong>Restored:</strong>{" "}
                          {displayDate(item.restored_on)}
                        </p>

                        {item.restoration_notes && (
                          <p className="mt-1">
                            {item.restoration_notes}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Update status for ${memberName(item.member)}`}
                      value={item.status}
                      disabled={
                        item.status === "restored" ||
                        item.status === "not_interested"
                      }
                      onChange={(event) =>
                        void handleStatusChange(
                          item,
                          event.target.value as ChurchBacksliderStatus,
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white disabled:opacity-60"
                    >
                      {STATUS_OPTIONS.filter(
                        (option) => option.value !== "restored",
                      ).map((option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      ))}

                      {item.status === "restored" && (
                        <option value="restored">Restored</option>
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setExpandedId(
                          expanded ? null : item.id,
                        );
                        setRestoringId(null);
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
                    >
                      {expanded ? "Close details" : "Follow-up history"}
                    </button>

                    {item.status !== "restored" &&
                      item.status !== "not_interested" && (
                        <button
                          type="button"
                          onClick={() => {
                            setError("");
                            setExpandedId(item.id);
                            setRestoringId(item.id);
                            setRestorationForm({
                              ...EMPTY_RESTORATION_FORM,
                              restored_on: new Date()
                                .toISOString()
                                .slice(0, 10),
                            });
                          }}
                          className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700"
                        >
                          Restore member
                        </button>
                      )}
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-4 border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">
                        Follow-up history
                      </h3>

                      {itemFollowUps.length === 0 ? (
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                          No follow-up history has been recorded.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {itemFollowUps.map((followUp) => (
                            <div
                              key={followUp.id}
                              className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <div className="flex flex-wrap justify-between gap-2">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {methodLabel(
                                    followUp.follow_up_method,
                                  )}
                                </p>

                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  {displayDate(
                                    followUp.followed_up_on,
                                  )}
                                </span>
                              </div>

                              <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                                {followUp.outcome}
                              </p>

                              {followUp.notes && (
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {followUp.notes}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {item.status !== "restored" &&
                      item.status !== "not_interested" && (
                        <form
                          onSubmit={handleCreateFollowUp}
                          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <h4 className="font-semibold text-slate-900 dark:text-white">
                            Record a new follow-up
                          </h4>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                              Follow-up date *

                              <input
                                type="date"
                                required
                                value={followUpForm.followed_up_on}
                                onChange={(event) =>
                                  updateFollowUpField(
                                    "followed_up_on",
                                    event.target.value,
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                              />
                            </label>

                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                              Method *

                              <select
                                required
                                value={followUpForm.follow_up_method}
                                onChange={(event) =>
                                  updateFollowUpField(
                                    "follow_up_method",
                                    event.target.value,
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                              >
                                {METHOD_OPTIONS.map((option) => (
                                  <option
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
                              Outcome *

                              <textarea
                                required
                                maxLength={500}
                                rows={3}
                                value={followUpForm.outcome}
                                onChange={(event) =>
                                  updateFollowUpField(
                                    "outcome",
                                    event.target.value,
                                  )
                                }
                                placeholder="Describe the contact and outcome..."
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                              />
                            </label>

                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
                              Additional notes

                              <textarea
                                maxLength={4000}
                                rows={2}
                                value={followUpForm.notes}
                                onChange={(event) =>
                                  updateFollowUpField(
                                    "notes",
                                    event.target.value,
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                              />
                            </label>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={saving}
                              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                            >
                              {saving
                                ? "Saving..."
                                : "Save follow-up"}
                            </button>
                          </div>
                        </form>
                      )}

                    {restoringId === item.id && (
                      <form
                        onSubmit={handleRestore}
                        className="space-y-3 rounded-lg border border-green-200 bg-white p-4 dark:border-green-900 dark:bg-slate-800"
                      >
                        <h4 className="font-semibold text-slate-900 dark:text-white">
                          Restore {memberName(item.member)}
                        </h4>

                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          This records the restoration and reactivates
                          the existing membership record. It does not
                          create a new member.
                        </p>

                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                          Restoration date *

                          <input
                            type="date"
                            required
                            min={item.backslid_on}
                            value={restorationForm.restored_on}
                            onChange={(event) =>
                              setRestorationForm((current) => ({
                                ...current,
                                restored_on: event.target.value,
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                          />
                        </label>

                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                          Restoration notes

                          <textarea
                            rows={3}
                            maxLength={4000}
                            value={restorationForm.restoration_notes}
                            onChange={(event) =>
                              setRestorationForm((current) => ({
                                ...current,
                                restoration_notes: event.target.value,
                              }))
                            }
                            placeholder="Record details of the restoration..."
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                          />
                        </label>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setRestoringId(null)}
                            className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>

                          <button
                            type="submit"
                            disabled={saving}
                            className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                          >
                            {saving
                              ? "Restoring..."
                              : "Confirm restoration"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
