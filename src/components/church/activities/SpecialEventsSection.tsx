
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  createChurchActivity,
  getChurchActivities,
  updateChurchActivity,
  completeChurchActivity,
  type ChurchActivity,
  type ChurchActivityInput,
  type ChurchActivityStatus,
} from "../services/churchActivities";

import { getChurchBranches } from "../services/churchMembers";

interface Props {
  organizationId?: string;
  showToast?: (message: string) => void;
}

interface EventForm {
  branchId: string;
  title: string;
  activityDate: string;
  endDate: string;
  location: string;
  description: string;
  objectives: string;
}

function getLocalDate(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const EMPTY_FORM: EventForm = {
  branchId: "",
  title: "",
  activityDate: getLocalDate(),
  endDate: "",
  location: "",
  description: "",
  objectives: "",
};

function displayDate(value?: string | null): string {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function statusLabel(status: ChurchActivityStatus): string {
  switch (status) {
    case "planned":
      return "Planned";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    default:
      return status;
  }
}

export default function SpecialEventsSection({
  organizationId,
  showToast,
}: Props) {
  const [events, setEvents] = useState<ChurchActivity[]>([]);
  const [branches, setBranches] = useState<
    Awaited<ReturnType<typeof getChurchBranches>>
  >([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const notify = useCallback(
    (message: string) => {
      showToast?.(message);
    },
    [showToast]
  );

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setEvents([]);
      setBranches([]);
      setError("An organization is required to manage special events.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [activityData, branchData] = await Promise.all([
        getChurchActivities(organizationId, {
          activityType: "special_event",
        }),
        getChurchBranches(organizationId),
      ]);

      setEvents(activityData);
      setBranches(branchData);
    } catch (err) {
      console.error("Failed to load special events:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load special events."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredEvents = useMemo(() => {
    const term = search.trim().toLowerCase();

    return events.filter((event) => {
      const matchesSearch =
        !term ||
        event.title.toLowerCase().includes(term) ||
        (event.location ?? "").toLowerCase().includes(term) ||
        (event.description ?? "").toLowerCase().includes(term);

      const matchesBranch =
        !branchFilter || event.branch_id === branchFilter;

      const matchesStatus =
        !statusFilter || event.status === statusFilter;

      return matchesSearch && matchesBranch && matchesStatus;
    });
  }, [events, search, branchFilter, statusFilter]);

  const summary = useMemo(
    () => ({
      total: events.length,
      planned: events.filter((event) => event.status === "planned").length,
      completed: events.filter((event) => event.status === "completed").length,
      cancelled: events.filter((event) => event.status === "cancelled").length,
    }),
    [events]
  );

  const updateForm = (field: keyof EventForm, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const resetForm = () => {
    setForm({
      ...EMPTY_FORM,
      activityDate: getLocalDate(),
    });
    setShowForm(false);
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!organizationId) {
      setError("An organization is required.");
      return;
    }

    if (!form.branchId) {
      setError("Please select a branch.");
      return;
    }

    if (!form.title.trim()) {
      setError("Please enter the event title.");
      return;
    }

    if (
      form.endDate &&
      form.endDate < form.activityDate
    ) {
      setError("The end date cannot be earlier than the start date.");
      return;
    }

    const input: ChurchActivityInput = {
      branchId: form.branchId,
      title: form.title.trim(),
      activityType: "special_event",
      activityDate: form.activityDate,
      endDate: form.endDate || null,
      location: form.location.trim() || null,
      description: form.description.trim() || null,
      objectives: form.objectives.trim() || null,
    };

    setSaving(true);
    setError("");

    try {
      await createChurchActivity(organizationId, input);

      resetForm();
      await loadData();

      notify("Special event created successfully.");
    } catch (err) {
      console.error("Failed to create special event:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create the special event."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (activityId: string) => {
    if (!organizationId) return;

    const confirmed = window.confirm(
      "Are you sure you want to cancel this special event?"
    );

    if (!confirmed) return;

    setError("");

    try {
      await updateChurchActivity(organizationId, activityId, {
        status: "cancelled",
      });

      await loadData();
      notify("Special event cancelled.");
    } catch (err) {
      console.error("Failed to cancel special event:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to cancel the special event."
      );
    }
  };

  const handleComplete = async (activity: ChurchActivity) => {
    if (!organizationId) return;

    const activitiesCarriedOut = window.prompt(
      "Enter the activities carried out during this event:"
    );

    if (activitiesCarriedOut === null) return;

    if (!activitiesCarriedOut.trim()) {
      setError("A completion report is required.");
      return;
    }

    setError("");

    try {
      await completeChurchActivity(
        organizationId,
        activity.id,
        activitiesCarriedOut.trim()
      );

      await loadData();
      notify("Special event marked as completed.");
    } catch (err) {
      console.error("Failed to complete special event:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete the special event."
      );
    }
  };

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
        An organization must be selected before special events can be managed.
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Special Events
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Plan, monitor and record special church events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setShowForm((current) => !current);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          {showForm ? "Close Form" : "Create Special Event"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total Events", value: summary.total },
          { label: "Planned", value: summary.planned },
          { label: "Completed", value: summary.completed },
          { label: "Cancelled", value: summary.cancelled },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
          >
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {item.label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-800"
        >
          <h3 className="font-semibold text-gray-900 dark:text-white">
            Register Special Event
          </h3>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">
                Branch *
              </label>
              <select
                required
                value={form.branchId}
                onChange={(e) => updateForm("branchId", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
              >
                <option value="">Select branch</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Event Title *
              </label>
              <input
                required
                maxLength={200}
                value={form.title}
                onChange={(e) => updateForm("title", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
                placeholder="Enter event title"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                Start Date *
              </label>
              <input
                required
                type="date"
                value={form.activityDate}
                onChange={(e) => updateForm("activityDate", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">
                End Date
              </label>
              <input
                type="date"
                min={form.activityDate}
                value={form.endDate}
                onChange={(e) => updateForm("endDate", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Location
              </label>
              <input
                maxLength={300}
                value={form.location}
                onChange={(e) => updateForm("location", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
                placeholder="Event venue"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Description
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={form.description}
                onChange={(e) => updateForm("description", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
                placeholder="Describe the event..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium">
                Objectives
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={form.objectives}
                onChange={(e) => updateForm("objectives", e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
                placeholder="What does the event aim to achieve?"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Special Event"}
            </button>

            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search special events..."
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800"
        />

        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800"
        >
          <option value="">All branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800"
        >
          <option value="">All statuses</option>
          <option value="planned">Planned</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500 dark:border-gray-700">
          Loading special events...
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500 dark:border-gray-700">
          No special events found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Event</th>
                <th className="px-4 py-3 text-left font-semibold">Branch</th>
                <th className="px-4 py-3 text-left font-semibold">Date</th>
                <th className="px-4 py-3 text-left font-semibold">Location</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredEvents.map((activity) => {
                const branch = branches.find(
                  (item) => item.id === activity.branch_id
                );

                return (
                  <tr key={activity.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {activity.title}
                      </div>
                      {activity.description && (
                        <p className="mt-1 max-w-xs text-xs text-gray-500">
                          {activity.description}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {branch?.name ?? "—"}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      {displayDate(activity.activity_date)}
                      {activity.end_date &&
                        activity.end_date !== activity.activity_date && (
                          <span className="block text-xs text-gray-500">
                            to {displayDate(activity.end_date)}
                          </span>
                        )}
                    </td>

                    <td className="px-4 py-3">
                      {activity.location || "—"}
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                        {statusLabel(activity.status)}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {activity.status === "planned" && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleComplete(activity)}
                              className="text-xs font-medium text-green-700 hover:underline dark:text-green-400"
                            >
                              Complete
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCancel(activity.id)}
                              className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                            >
                              Cancel
                            </button>
                          </>
                        )}

                        {activity.status !== "planned" && (
                          <span className="text-xs text-gray-400">
                            No actions
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
