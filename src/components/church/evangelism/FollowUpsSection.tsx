
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  createChurchSoulFollowUp,
  getChurchSoulFollowUps,
  getChurchSoulsWon,
  updateChurchSoul,
  type ChurchSoul,
  type ChurchSoulFollowUp,
  type ChurchSoulFollowUpInput,
  type SoulFollowUpMethod,
} from "../services/churchEvangelism";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

const METHOD_OPTIONS: {
  value: SoulFollowUpMethod;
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
  soul_id: "",
  followed_up_on: new Date().toISOString().slice(0, 10),
  follow_up_method: "phone" as SoulFollowUpMethod,
  outcome: "",
  notes: "",
  next_follow_up_on: "",
};

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function soulName(soul: {
  first_name: string;
  other_names?: string | null;
  last_name?: string | null;
}) {
  return [
    soul.first_name,
    soul.other_names,
    soul.last_name,
  ]
    .filter(Boolean)
    .join(" ");
}

function methodLabel(method: SoulFollowUpMethod) {
  return (
    METHOD_OPTIONS.find((option) => option.value === method)?.label ||
    method
  );
}

export default function FollowUpsSection({
  organizationId,
  showToast,
}: Props) {
  const [souls, setSouls] = useState<ChurchSoul[]>([]);
  const [followUps, setFollowUps] = useState<ChurchSoulFollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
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
      const [soulRows, followUpRows] = await Promise.all([
        getChurchSoulsWon(organizationId),
        getChurchSoulFollowUps(organizationId),
      ]);

      setSouls(soulRows);
      setFollowUps(followUpRows);

      setForm((current) => ({
        ...current,
        soul_id:
          current.soul_id ||
          soulRows.find(
            (soul) => soul.follow_up_status !== "converted",
          )?.id ||
          soulRows[0]?.id ||
          "",
      }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load follow-up records.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredFollowUps = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return followUps;

    return followUps.filter((item) => {
      const name = item.soul ? soulName(item.soul) : "";

      return [
        name,
        item.outcome,
        item.notes,
        item.follow_up_method,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [followUps, search]);

  const pendingSouls = useMemo(
    () =>
      souls.filter(
        (soul) => soul.follow_up_status !== "converted",
      ),
    [souls],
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

    if (!form.soul_id) {
      setError("Please select a soul.");
      return;
    }

    if (!form.outcome.trim()) {
      setError("Please enter the follow-up outcome.");
      return;
    }

    setSaving(true);
    setError("");

    const input: ChurchSoulFollowUpInput = {
      soul_id: form.soul_id,
      followed_up_on: form.followed_up_on,
      follow_up_method: form.follow_up_method,
      outcome: form.outcome,
      notes: form.notes,
      next_follow_up_on: form.next_follow_up_on || null,
    };

    try {
      await createChurchSoulFollowUp(organizationId, input);

      let statusWarning = "";

      try {
        await updateChurchSoul(organizationId, form.soul_id, {
          follow_up_status: form.next_follow_up_on
            ? "follow_up"
            : "contacted",
          next_follow_up_on: form.next_follow_up_on || null,
        });
      } catch (statusError) {
        statusWarning =
          statusError instanceof Error
            ? statusError.message
            : "The soul status could not be updated.";
      }

      setForm({
        ...EMPTY_FORM,
        followed_up_on: new Date().toISOString().slice(0, 10),
        soul_id: "",
      });

      setShowForm(false);
      await loadData();

      if (statusWarning) {
        notify(
          `Follow-up saved, but the soul status was not updated: ${statusWarning}`,
          "warning",
        );
      } else {
        notify("Follow-up recorded successfully.");
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to record this follow-up.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  const selectedSoul = souls.find(
    (soul) => soul.id === form.soul_id,
  );

  const today = new Date().toISOString().slice(0, 10);

  const dueCount = souls.filter(
    (soul) =>
      soul.next_follow_up_on &&
      soul.next_follow_up_on <= today &&
      soul.follow_up_status !== "converted" &&
      soul.follow_up_status !== "not_interested",
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Follow-ups
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Record contacts, outcomes and future follow-up dates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setShowForm((current) => !current);
          }}
          disabled={souls.length === 0}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {showForm ? "Close form" : "Record follow-up"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Total follow-ups
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {followUps.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Souls registered
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {souls.length}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800 lg:col-span-1">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Follow-ups due
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {dueCount}
          </p>
        </div>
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
            Record a follow-up
          </h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
              Select person *
              <select
                required
                value={form.soul_id}
                onChange={(event) =>
                  updateField("soul_id", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="">Select a person</option>
                {pendingSouls.map((soul) => (
                  <option key={soul.id} value={soul.id}>
                    {soulName(soul)}
                    {soul.phone ? ` — ${soul.phone}` : ""}
                  </option>
                ))}
              </select>
            </label>

            {selectedSoul && (
              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300 sm:col-span-2">
                <p>
                  <strong>Current status:</strong>{" "}
                  {selectedSoul.follow_up_status.replaceAll("_", " ")}
                </p>
                <p className="mt-1">
                  <strong>Previous next follow-up:</strong>{" "}
                  {displayDate(selectedSoul.next_follow_up_on)}
                </p>
              </div>
            )}

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Follow-up date *
              <input
                type="date"
                required
                value={form.followed_up_on}
                onChange={(event) =>
                  updateField("followed_up_on", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Method *
              <select
                required
                value={form.follow_up_method}
                onChange={(event) =>
                  updateField("follow_up_method", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                {METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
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
                value={form.outcome}
                onChange={(event) =>
                  updateField("outcome", event.target.value)
                }
                placeholder="Describe what happened during the follow-up..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
              Additional notes
              <textarea
                maxLength={4000}
                rows={3}
                value={form.notes}
                onChange={(event) =>
                  updateField("notes", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Next follow-up date
              <input
                type="date"
                min={form.followed_up_on}
                value={form.next_follow_up_on}
                onChange={(event) =>
                  updateField("next_follow_up_on", event.target.value)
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
              {saving ? "Saving..." : "Save follow-up"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          placeholder="Search person, outcome or method..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        />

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
            Loading follow-up history...
          </div>
        ) : filteredFollowUps.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No follow-up history found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Person</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Next follow-up</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredFollowUps.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {item.soul ? soulName(item.soul) : "Soul record"}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(item.followed_up_on)}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {methodLabel(item.follow_up_method)}
                    </td>

                    <td className="max-w-sm whitespace-normal px-4 py-3 text-slate-600 dark:text-slate-300">
                      <p>{item.outcome}</p>
                      {item.notes && (
                        <p className="mt-1 text-xs text-slate-500">
                          {item.notes}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(item.next_follow_up_on)}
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
