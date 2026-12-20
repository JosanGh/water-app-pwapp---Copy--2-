
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  createChurchActivity,
  getChurchActivities,
  updateChurchActivity,
  completeChurchActivity,
  type ChurchActivity,
  type ChurchActivityInput,
  type ChurchActivityType,
  type ChurchActivityStatus,
  type ChurchActivityUpdate,
} from "../services/churchActivities";

import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

import {
  getChurchRoleMinistries,
  type ChurchRoleMinistry,
} from "../services/churchRoles";

// ------------------------------------------------------
// Constants
// ------------------------------------------------------

const ACTIVITY_TYPES: {
  value: ChurchActivityType;
  label: string;
}[] = [
  { value: "church_service", label: "Church service" },
  { value: "evangelism", label: "Evangelism" },
  { value: "outreach", label: "Outreach" },
  { value: "conference", label: "Conference" },
  { value: "convention", label: "Convention" },
  { value: "prayer_meeting", label: "Prayer meeting" },
  { value: "visitation", label: "Visitation" },
  { value: "community_service", label: "Community service" },
  { value: "welfare", label: "Welfare" },
  { value: "youth_programme", label: "Youth programme" },
  { value: "children_programme", label: "Children programme" },
  { value: "leadership_training", label: "Leadership training" },
  { value: "fundraising", label: "Fundraising" },
  { value: "special_event", label: "Special event" },
  { value: "other", label: "Other" },
];

const STATUS_OPTIONS: {
  value: ChurchActivityStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  { value: "planned", label: "Planned" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const EMPTY_FORM = {
  branchId: "",
  ministryId: "",
  title: "",
  activityType: "church_service" as ChurchActivityType,
  activityDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  location: "",
  description: "",
  objectives: "",
  activitiesCarriedOut: "",
  outcomes: "",
  challenges: "",
  recommendations: "",
  additionalNotes: "",
};

type ActivityForm = typeof EMPTY_FORM;

// ------------------------------------------------------
// Helpers
// ------------------------------------------------------

function displayDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function activityTypeLabel(type: ChurchActivityType) {
  return (
    ACTIVITY_TYPES.find((item) => item.value === type)?.label ||
    type
  );
}

function statusLabel(status: ChurchActivityStatus) {
  return (
    STATUS_OPTIONS.find((item) => item.value === status)?.label ||
    status
  );
}

function statusClass(status: ChurchActivityStatus) {
  switch (status) {
    case "completed":
      return "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300";
    case "cancelled":
      return "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300";
    default:
      return "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300";
  }
}

function activityToForm(activity: ChurchActivity): ActivityForm {
  return {
    branchId: activity.branch_id,
    ministryId: activity.ministry_id || "",
    title: activity.title,
    activityType: activity.activity_type,
    activityDate: activity.activity_date,
    endDate: activity.end_date || "",
    location: activity.location || "",
    description: activity.description || "",
    objectives: activity.objectives || "",
    activitiesCarriedOut: activity.activities_carried_out || "",
    outcomes: activity.outcomes || "",
    challenges: activity.challenges || "",
    recommendations: activity.recommendations || "",
    additionalNotes: activity.additional_notes || "",
  };
}

// ------------------------------------------------------
// Props
// ------------------------------------------------------

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function ActivitiesSection({
  organizationId,
  showToast,
}: Props) {
  const [activities, setActivities] = useState<ChurchActivity[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<ChurchRoleMinistry[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingActivity, setEditingActivity] =
    useState<ChurchActivity | null>(null);

  const [form, setForm] = useState<ActivityForm>({
    ...EMPTY_FORM,
  });

  const [completingActivity, setCompletingActivity] =
    useState<ChurchActivity | null>(null);

  const [completionReport, setCompletionReport] = useState({
    activitiesCarriedOut: "",
    outcomes: "",
    challenges: "",
    recommendations: "",
    additionalNotes: "",
  });

  // ----------------------------------------------------
  // Notifications
  // ----------------------------------------------------

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  // ----------------------------------------------------
  // Data loading
  // ----------------------------------------------------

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
        activityRows,
        branchRows,
        ministryRows,
      ] = await Promise.all([
        getChurchActivities(organizationId),
        getChurchBranches(organizationId),
        getChurchRoleMinistries(organizationId),
      ]);

      setActivities(activityRows);
      setBranches(branchRows);
      setMinistries(ministryRows);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load church activities.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ----------------------------------------------------
  // Filtering
  // ----------------------------------------------------

  const filteredActivities = useMemo(() => {
    const query = search.trim().toLowerCase();

    return activities.filter((activity) => {
      const matchesStatus =
        statusFilter === "all" ||
        activity.status === statusFilter;

      const matchesType =
        typeFilter === "all" ||
        activity.activity_type === typeFilter;

      const matchesBranch =
        branchFilter === "all" ||
        activity.branch_id === branchFilter;

      const searchable = [
        activity.title,
        activity.location,
        activity.description,
        activityTypeLabel(activity.activity_type),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesStatus &&
        matchesType &&
        matchesBranch &&
        (!query || searchable.includes(query))
      );
    });
  }, [
    activities,
    search,
    statusFilter,
    typeFilter,
    branchFilter,
  ]);

  // ----------------------------------------------------
  // Display helpers
  // ----------------------------------------------------

  const branchName = useCallback(
    (branchId: string) =>
      branches.find((branch) => branch.id === branchId)?.name ||
      "Branch",
    [branches],
  );

  const ministryName = useCallback(
    (ministryId: string | null) => {
      if (!ministryId) return "General church";

      return (
        ministries.find((ministry) => ministry.id === ministryId)
          ?.name || "Ministry"
      );
    },
    [ministries],
  );

  // ----------------------------------------------------
  // Form helpers
  // ----------------------------------------------------

  const updateField = (
    field: keyof ActivityForm,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const openCreateForm = () => {
    setError("");
    setEditingActivity(null);
    setForm({
      ...EMPTY_FORM,
      activityDate: new Date().toISOString().slice(0, 10),
    });
    setShowForm(true);
    setCompletingActivity(null);
  };

  const openEditForm = (activity: ChurchActivity) => {
    if (activity.status !== "planned") {
      return;
    }

    setError("");
    setEditingActivity(activity);
    setForm(activityToForm(activity));
    setShowForm(true);
    setCompletingActivity(null);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingActivity(null);
    setForm({ ...EMPTY_FORM });
  };

  // ----------------------------------------------------
  // Create and update
  // ----------------------------------------------------

  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId) return;

    if (!form.branchId) {
      setError("Please select a branch.");
      return;
    }

    if (!form.title.trim()) {
      setError("Activity title is required.");
      return;
    }

    if (!form.activityDate) {
      setError("Activity date is required.");
      return;
    }

    if (
      form.endDate &&
      form.endDate < form.activityDate
    ) {
      setError("End date cannot be earlier than the activity date.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      if (editingActivity) {
        const updates: ChurchActivityUpdate = {
          title: form.title,
          activityType: form.activityType,
          activityDate: form.activityDate,
          endDate: form.endDate || null,
          location: form.location,
          description: form.description,
          objectives: form.objectives,
          activitiesCarriedOut: form.activitiesCarriedOut,
          outcomes: form.outcomes,
          challenges: form.challenges,
          recommendations: form.recommendations,
          additionalNotes: form.additionalNotes,
        };

        await updateChurchActivity(
          organizationId,
          editingActivity.id,
          updates,
        );
      } else {
        const input: ChurchActivityInput = {
          branchId: form.branchId,
          ministryId: form.ministryId || null,
          title: form.title,
          activityType: form.activityType,
          activityDate: form.activityDate,
          endDate: form.endDate || null,
          location: form.location,
          description: form.description,
          objectives: form.objectives,
          activitiesCarriedOut: form.activitiesCarriedOut,
          outcomes: form.outcomes,
          challenges: form.challenges,
          recommendations: form.recommendations,
          additionalNotes: form.additionalNotes,
        };

        await createChurchActivity(organizationId, input);
      }

      closeForm();
      await loadData();

      notify(
        editingActivity
          ? "Activity updated successfully."
          : "Activity recorded successfully.",
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save activity.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------
  // Activity completion
  // ----------------------------------------------------

  const openCompletionForm = (activity: ChurchActivity) => {
    setError("");
    setShowForm(false);
    setEditingActivity(null);
    setCompletingActivity(activity);

    setCompletionReport({
      activitiesCarriedOut: activity.activities_carried_out || "",
      outcomes: activity.outcomes || "",
      challenges: activity.challenges || "",
      recommendations: activity.recommendations || "",
      additionalNotes: activity.additional_notes || "",
    });
  };

  const handleComplete = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !completingActivity) return;

    if (!completionReport.activitiesCarriedOut.trim()) {
      setError("Please describe the activities carried out.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await completeChurchActivity(
        organizationId,
        completingActivity.id,
        completionReport.activitiesCarriedOut,
        {
          outcomes: completionReport.outcomes,
          challenges: completionReport.challenges,
          recommendations: completionReport.recommendations,
          additionalNotes: completionReport.additionalNotes,
        },
      );

      setCompletingActivity(null);
      await loadData();

      notify("Activity completed and report submitted.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to complete activity.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------
  // Cancel activity
  // ----------------------------------------------------

  const handleCancelActivity = async (
    activity: ChurchActivity,
  ) => {
    if (!organizationId || activity.status !== "planned") return;

    const confirmed = window.confirm(
      `Are you sure you want to cancel "${activity.title}"?`,
    );

    if (!confirmed) return;

    setError("");

    try {
      await updateChurchActivity(
        organizationId,
        activity.id,
        { status: "cancelled" },
      );

      await loadData();
      notify("Activity cancelled.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to cancel activity.";

      setError(message);
      notify(message, "error");
    }
  };

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------

  const summary = useMemo(
    () => ({
      total: activities.length,
      planned: activities.filter(
        (activity) => activity.status === "planned",
      ).length,
      completed: activities.filter(
        (activity) => activity.status === "completed",
      ).length,
      cancelled: activities.filter(
        (activity) => activity.status === "cancelled",
      ).length,
      specialEvents: activities.filter(
        (activity) => activity.activity_type === "special_event",
      ).length,
    }),
    [activities],
  );

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Header */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Church Activities
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Plan, record and report church activities and special events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              closeForm();
            } else {
              openCreateForm();
            }
          }}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {showForm ? "Close form" : "Record activity"}
        </button>
      </div>

      {/* Summary */}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "Total activities", value: summary.total },
          { label: "Planned", value: summary.planned },
          { label: "Completed", value: summary.completed },
          { label: "Cancelled", value: summary.cancelled },
          { label: "Special events", value: summary.specialEvents },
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

      {/* Error */}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Create / Edit Form */}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800"
        >
          <h3 className="font-semibold text-slate-900 dark:text-white">
            {editingActivity ? "Edit activity" : "New church activity"}
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch *
              <select
                required
                disabled={Boolean(editingActivity)}
                value={form.branchId}
                onChange={(event) =>
                  updateField("branchId", event.target.value)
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
              Ministry
              <select
                disabled={Boolean(editingActivity)}
                value={form.ministryId}
                onChange={(event) =>
                  updateField("ministryId", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="">General church</option>
                {ministries.map((ministry) => (
                  <option key={ministry.id} value={ministry.id}>
                    {ministry.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Activity type *
              <select
                required
                value={form.activityType}
                onChange={(event) =>
                  updateField("activityType", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                {ACTIVITY_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Activity title *
              <input
                required
                maxLength={200}
                value={form.title}
                onChange={(event) =>
                  updateField("title", event.target.value)
                }
                placeholder="Enter activity title"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Start date *
              <input
                required
                type="date"
                value={form.activityDate}
                onChange={(event) =>
                  updateField("activityDate", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              End date
              <input
                type="date"
                min={form.activityDate}
                value={form.endDate}
                onChange={(event) =>
                  updateField("endDate", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Location
              <input
                maxLength={300}
                value={form.location}
                onChange={(event) =>
                  updateField("location", event.target.value)
                }
                placeholder="Activity venue"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Description
              <textarea
                rows={3}
                maxLength={4000}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Objectives
              <textarea
                rows={3}
                maxLength={4000}
                value={form.objectives}
                onChange={(event) =>
                  updateField("objectives", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingActivity
                  ? "Update activity"
                  : "Save activity"}
            </button>
          </div>
        </form>
      )}

      {/* Completion Report */}

      {completingActivity && (
        <form
          onSubmit={handleComplete}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800"
        >
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Complete activity and submit report
            </h3>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {completingActivity.title}
            </p>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Activities carried out *
            <textarea
              required
              maxLength={8000}
              rows={4}
              value={completionReport.activitiesCarriedOut}
              onChange={(event) =>
                setCompletionReport((current) => ({
                  ...current,
                  activitiesCarriedOut: event.target.value,
                }))
              }
              placeholder="Describe what was actually carried out..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Outcomes
            <textarea
              rows={3}
              maxLength={8000}
              value={completionReport.outcomes}
              onChange={(event) =>
                setCompletionReport((current) => ({
                  ...current,
                  outcomes: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Challenges
              <textarea
                rows={3}
                maxLength={4000}
                value={completionReport.challenges}
                onChange={(event) =>
                  setCompletionReport((current) => ({
                    ...current,
                    challenges: event.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Recommendations
              <textarea
                rows={3}
                maxLength={4000}
                value={completionReport.recommendations}
                onChange={(event) =>
                  setCompletionReport((current) => ({
                    ...current,
                    recommendations: event.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Additional notes
            <textarea
              rows={3}
              maxLength={4000}
              value={completionReport.additionalNotes}
              onChange={(event) =>
                setCompletionReport((current) => ({
                  ...current,
                  additionalNotes: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCompletingActivity(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-green-600 px-5 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Submitting..." : "Complete activity"}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="search"
          placeholder="Search activities..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        />

        <select
          value={branchFilter}
          onChange={(event) => setBranchFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        >
          <option value="all">All branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        >
          <option value="all">All activity types</option>
          {ACTIVITY_TYPES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        >
          {STATUS_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      {/* Activity Register */}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Activity Register
          </h3>

          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-300"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading church activities...
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No activities found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Branch / Ministry</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Report</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredActivities.map((activity) => (
                  <tr key={activity.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {activity.title}
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {activity.location || "No location specified"}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <p>{branchName(activity.branch_id)}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {ministryName(activity.ministry_id)}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(activity.activity_date)}
                      {activity.end_date && (
                        <p className="mt-1 text-xs text-slate-500">
                          To {displayDate(activity.end_date)}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {activityTypeLabel(activity.activity_type)}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(activity.status)}`}
                      >
                        {statusLabel(activity.status)}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {activity.report_submitted_at
                        ? `Submitted ${displayDate(activity.report_submitted_at)}`
                        : "Not submitted"}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {activity.status === "planned" && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(activity)}
                              className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => openCompletionForm(activity)}
                              className="rounded-md bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700"
                            >
                              Complete
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleCancelActivity(activity)}
                              className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                            >
                              Cancel
                            </button>
                          </>
                        )}

                        {activity.status === "completed" && (
                          <span className="text-xs text-slate-500">
                            Report submitted
                          </span>
                        )}

                        {activity.status === "cancelled" && (
                          <span className="text-xs text-slate-500">
                            No further actions
                          </span>
                        )}
                      </div>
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
