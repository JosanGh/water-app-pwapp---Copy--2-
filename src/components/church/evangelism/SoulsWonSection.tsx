
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  createChurchSoul,
  getChurchSoulsWon,
  updateChurchSoul,
  type ChurchSoul,
  type ChurchSoulInput,
  type SoulFollowUpStatus,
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
  value: SoulFollowUpStatus;
  label: string;
}[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up", label: "Follow-up required" },
  { value: "ready_for_membership", label: "Ready for membership" },
  { value: "converted", label: "Converted" },
  { value: "not_interested", label: "Not interested" },
];

const EMPTY_FORM = {
  branch_id: "",
  first_name: "",
  other_names: "",
  last_name: "",
  phone: "",
  email: "",
  address: "",
  won_on: new Date().toISOString().slice(0, 10),
  source: "",
  follow_up_status: "new" as SoulFollowUpStatus,
  next_follow_up_on: "",
  notes: "",
};

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function displayName(soul: ChurchSoul) {
  return [
    soul.first_name,
    soul.other_names,
    soul.last_name,
  ]
    .filter(Boolean)
    .join(" ");
}

function statusLabel(status: SoulFollowUpStatus) {
  return (
    STATUS_OPTIONS.find((option) => option.value === status)?.label ||
    status
  );
}

export default function SoulsWonSection({
  organizationId,
  showToast,
}: Props) {
  const [souls, setSouls] = useState<ChurchSoul[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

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
      const [soulRows, branchRows] = await Promise.all([
        getChurchSoulsWon(organizationId),
        getChurchBranches(organizationId),
      ]);

      setSouls(soulRows);
      setBranches(branchRows);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load Souls Won records.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSouls = useMemo(() => {
    const query = search.trim().toLowerCase();

    return souls.filter((soul) => {
      const matchesStatus =
        statusFilter === "all" ||
        soul.follow_up_status === statusFilter;

      const searchable = [
        soul.first_name,
        soul.other_names,
        soul.last_name,
        soul.phone,
        soul.email,
        soul.source,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        (!query || searchable.includes(query))
      );
    });
  }, [souls, search, statusFilter]);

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
    }));
  };

  const handleCreate = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) return;

    if (!form.branch_id) {
      setError("Please select a branch.");
      return;
    }

    if (!form.first_name.trim()) {
      setError("First name is required.");
      return;
    }

    setSaving(true);
    setError("");

    const input: ChurchSoulInput = {
      branch_id: form.branch_id,
      first_name: form.first_name,
      other_names: form.other_names,
      last_name: form.last_name,
      phone: form.phone,
      email: form.email,
      address: form.address,
      won_on: form.won_on,
      source: form.source,
      follow_up_status: form.follow_up_status,
      next_follow_up_on: form.next_follow_up_on || null,
      notes: form.notes,
    };

    try {
      await createChurchSoul(organizationId, input);

      setForm({
        ...EMPTY_FORM,
        won_on: new Date().toISOString().slice(0, 10),
      });
      setShowForm(false);

      await loadData();
      notify("Soul record added successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save the soul record.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    soul: ChurchSoul,
    status: SoulFollowUpStatus,
  ) => {
    if (!organizationId || status === soul.follow_up_status) {
      return;
    }

    setError("");

    try {
      await updateChurchSoul(organizationId, soul.id, {
        follow_up_status: status,
        ...(status === "converted"
          ? { next_follow_up_on: null }
          : {}),
      });

      await loadData();
      notify("Soul follow-up status updated.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to update the follow-up status.";

      setError(message);
      notify(message, "error");
    }
  };

  const summary = useMemo(
    () => ({
      total: souls.length,
      new: souls.filter((soul) => soul.follow_up_status === "new").length,
      pending: souls.filter((soul) =>
        ["contacted", "follow_up", "ready_for_membership"].includes(
          soul.follow_up_status,
        ),
      ).length,
      converted: souls.filter(
        (soul) => soul.follow_up_status === "converted",
      ).length,
    }),
    [souls],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Souls Won
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Register people reached and track their progress.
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
          {showForm ? "Close form" : "Record a soul"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total souls won", value: summary.total },
          { label: "New", value: summary.new },
          { label: "In progress", value: summary.pending },
          { label: "Converted", value: summary.converted },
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
            New soul record
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch *
              <select
                required
                value={form.branch_id}
                onChange={(event) =>
                  updateField("branch_id", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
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
              First name *
              <input
                required
                maxLength={100}
                value={form.first_name}
                onChange={(event) =>
                  updateField("first_name", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Other names
              <input
                value={form.other_names}
                onChange={(event) =>
                  updateField("other_names", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Last name
              <input
                maxLength={100}
                value={form.last_name}
                onChange={(event) =>
                  updateField("last_name", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Phone
              <input
                type="tel"
                value={form.phone}
                onChange={(event) =>
                  updateField("phone", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Email
              <input
                type="email"
                value={form.email}
                onChange={(event) =>
                  updateField("email", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Date won *
              <input
                type="date"
                required
                value={form.won_on}
                onChange={(event) =>
                  updateField("won_on", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Source
              <input
                maxLength={150}
                placeholder="Outreach, invitation, crusade..."
                value={form.source}
                onChange={(event) =>
                  updateField("source", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Follow-up status
              <select
                value={form.follow_up_status}
                onChange={(event) =>
                  updateField("follow_up_status", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Next follow-up date
              <input
                type="date"
                min={form.won_on}
                value={form.next_follow_up_on}
                onChange={(event) =>
                  updateField("next_follow_up_on", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Address
              <input
                value={form.address}
                onChange={(event) =>
                  updateField("address", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Notes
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
              {saving ? "Saving..." : "Save record"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          placeholder="Search name, phone, email or source..."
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading souls won records...
          </div>
        ) : filteredSouls.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No soul records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Name / Contact</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Date won</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Next follow-up</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredSouls.map((soul) => (
                  <tr key={soul.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {displayName(soul)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {soul.phone || soul.email || "No contact details"}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {branchName(soul.branch_id)}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(soul.won_on)}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {soul.source || "—"}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(soul.next_follow_up_on)}
                    </td>

                    <td className="px-4 py-3">
                      <select
                        aria-label={`Update status for ${displayName(soul)}`}
                        value={soul.follow_up_status}
                        onChange={(event) =>
                          void handleStatusChange(
                            soul,
                            event.target.value as SoulFollowUpStatus,
                          )
                        }
                        className="max-w-[190px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                          >
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <span className="sr-only">
                        {statusLabel(soul.follow_up_status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
