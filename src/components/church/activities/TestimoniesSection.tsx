
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  createChurchTestimony,
  getChurchTestimonies,
  updateChurchTestimony,
  getChurchActivities,
  type ChurchTestimony,
  type ChurchTestimonyInput,
  type ChurchTestimonyUpdate,
  type ChurchActivity,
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
// Types and constants
// ------------------------------------------------------

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

function getLocalDate(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const EMPTY_FORM = {
  branchId: "",
  ministryId: "",
  activityId: "",
  testimonyTitle: "",
  personName: "",
  testimonyDate: getLocalDate(),
  testimony: "",
  consentToShare: false,
  notes: "",
};

type TestimonyForm = typeof EMPTY_FORM;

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

function testimonyToForm(
  testimony: ChurchTestimony,
): TestimonyForm {
  return {
    branchId: testimony.branch_id,
    ministryId: testimony.ministry_id || "",
    activityId: testimony.activity_id || "",
    testimonyTitle: testimony.testimony_title,
    personName: testimony.person_name || "",
    testimonyDate: testimony.testimony_date,
    testimony: testimony.testimony,
    consentToShare: testimony.consent_to_share,
    notes: testimony.notes || "",
  };
}

// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function TestimoniesSection({
  organizationId,
  showToast,
}: Props) {
  const [testimonies, setTestimonies] = useState<ChurchTestimony[]>([]);
  const [activities, setActivities] = useState<ChurchActivity[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<ChurchRoleMinistry[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [consentFilter, setConsentFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingTestimony, setEditingTestimony] =
    useState<ChurchTestimony | null>(null);

  const [form, setForm] = useState<TestimonyForm>({
    ...EMPTY_FORM,
  });

  const notify = useCallback(
    (message: string, type = "success") => {
      showToast?.(message, type);
    },
    [showToast],
  );

  // ----------------------------------------------------
  // Load data
  // ----------------------------------------------------

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setTestimonies([]);
      setActivities([]);
      setBranches([]);
      setMinistries([]);
      setError("No organization is selected.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [
        testimonyRows,
        activityRows,
        branchRows,
        ministryRows,
      ] = await Promise.all([
        getChurchTestimonies(organizationId),
        getChurchActivities(organizationId),
        getChurchBranches(organizationId),
        getChurchRoleMinistries(organizationId),
      ]);

      setTestimonies(testimonyRows);
      setActivities(activityRows);
      setBranches(branchRows);
      setMinistries(ministryRows);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load testimonies.";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ----------------------------------------------------
  // Filtering and display helpers
  // ----------------------------------------------------

  const filteredTestimonies = useMemo(() => {
    const query = search.trim().toLowerCase();

    return testimonies.filter((item) => {
      const matchesBranch =
        branchFilter === "all" ||
        item.branch_id === branchFilter;

      const matchesConsent =
        consentFilter === "all" ||
        (consentFilter === "yes" && item.consent_to_share) ||
        (consentFilter === "no" && !item.consent_to_share);

      const searchable = [
        item.testimony_title,
        item.person_name,
        item.testimony,
        item.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesBranch &&
        matchesConsent &&
        (!query || searchable.includes(query))
      );
    });
  }, [testimonies, search, branchFilter, consentFilter]);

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

  const activityName = useCallback(
    (activityId: string | null) => {
      if (!activityId) return "Not linked";

      return (
        activities.find((activity) => activity.id === activityId)
          ?.title || "Activity"
      );
    },
    [activities],
  );

  const availableActivities = useMemo(() => {
    if (!form.branchId) return [];

    return activities.filter(
      (activity) =>
        activity.branch_id === form.branchId &&
        activity.ministry_id === (form.ministryId || null),
    );
  }, [activities, form.branchId, form.ministryId]);

  // ----------------------------------------------------
  // Form helpers
  // ----------------------------------------------------

  const updateField = (
    field: keyof TestimonyForm,
    value: string | boolean,
  ) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "branchId"
        ? { ministryId: "", activityId: "" }
        : {}),
      ...(field === "ministryId"
        ? { activityId: "" }
        : {}),
    }));
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingTestimony(null);
    setForm({
      ...EMPTY_FORM,
      testimonyDate: getLocalDate(),
    });
  };

  const openCreateForm = () => {
    setError("");
    setEditingTestimony(null);
    setForm({
      ...EMPTY_FORM,
      testimonyDate: getLocalDate(),
    });
    setShowForm(true);
  };

  const openEditForm = (item: ChurchTestimony) => {
    setError("");
    setEditingTestimony(item);
    setForm(testimonyToForm(item));
    setShowForm(true);
  };

  // ----------------------------------------------------
  // Save testimony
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

    if (!form.testimonyTitle.trim()) {
      setError("Testimony title is required.");
      return;
    }

    if (!form.testimony.trim()) {
      setError("Testimony details are required.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      if (editingTestimony) {
        const updates: ChurchTestimonyUpdate = {
          testimonyTitle: form.testimonyTitle,
          personName: form.personName,
          testimonyDate: form.testimonyDate,
          testimony: form.testimony,
          consentToShare: form.consentToShare,
          notes: form.notes,
        };

        await updateChurchTestimony(
          organizationId,
          editingTestimony.id,
          updates,
        );
      } else {
        const input: ChurchTestimonyInput = {
          branchId: form.branchId,
          ministryId: form.ministryId || null,
          activityId: form.activityId || null,
          testimonyTitle: form.testimonyTitle,
          personName: form.personName,
          testimonyDate: form.testimonyDate,
          testimony: form.testimony,
          consentToShare: form.consentToShare,
          notes: form.notes,
        };

        await createChurchTestimony(organizationId, input);
      }

      closeForm();
      await loadData();

      notify(
        editingTestimony
          ? "Testimony updated successfully."
          : "Testimony recorded successfully.",
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to save testimony.";

      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------

  const summary = useMemo(
    () => ({
      total: testimonies.length,
      withConsent: testimonies.filter(
        (item) => item.consent_to_share,
      ).length,
      withoutConsent: testimonies.filter(
        (item) => !item.consent_to_share,
      ).length,
      linked: testimonies.filter(
        (item) => item.activity_id !== null,
      ).length,
    }),
    [testimonies],
  );

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
        An organization must be selected before testimonies can be managed.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Testimonies
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Record testimonies and track permission to share them.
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
          {showForm ? "Close form" : "Record testimony"}
        </button>
      </div>

      {/* Summary */}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total testimonies", value: summary.total },
          { label: "Consent granted", value: summary.withConsent },
          { label: "Consent not granted", value: summary.withoutConsent },
          { label: "Linked to activities", value: summary.linked },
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
            {editingTestimony ? "Edit testimony" : "New testimony"}
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Branch *
              <select
                required
                disabled={Boolean(editingTestimony)}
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
                disabled={Boolean(editingTestimony) || !form.branchId}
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
              Related activity
              <select
                disabled={Boolean(editingTestimony) || !form.branchId || !form.ministryId || !form.testimonyDate}
                value={form.activityId}
                onChange={(event) =>
                  updateField("activityId", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="">Not linked to an activity</option>
                {availableActivities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.title}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Only activities in the selected branch and ministry are shown.
              </span>
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Testimony title *
              <input
                required
                maxLength={200}
                value={form.testimonyTitle}
                onChange={(event) =>
                  updateField("testimonyTitle", event.target.value)
                }
                placeholder="Enter a short title"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Person's name
              <input
                maxLength={200}
                value={form.personName}
                onChange={(event) =>
                  updateField("personName", event.target.value)
                }
                placeholder="Optional"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Testimony date *
              <input
                required
                type="date"
                value={form.testimonyDate}
                onChange={(event) =>
                  updateField("testimonyDate", event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <div className="flex items-center">
              <label className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.consentToShare}
                  onChange={(event) =>
                    updateField("consentToShare", event.target.checked)
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300"
                />
                <span>
                  <span className="font-medium">
                    Consent to share
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Permission has been granted to share this testimony.
                  </span>
                </span>
              </label>
            </div>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
              Testimony *
              <textarea
                required
                rows={6}
                maxLength={10000}
                value={form.testimony}
                onChange={(event) =>
                  updateField("testimony", event.target.value)
                }
                placeholder="Record the testimony..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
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
                : editingTestimony
                  ? "Update testimony"
                  : "Save testimony"}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}

      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          placeholder="Search title, person or testimony..."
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
          value={consentFilter}
          onChange={(event) => setConsentFilter(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
        >
          <option value="all">All consent statuses</option>
          <option value="yes">Consent granted</option>
          <option value="no">Consent not granted</option>
        </select>
      </div>

      {/* Testimony Register */}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Testimony Register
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
            Loading testimonies...
          </div>
        ) : filteredTestimonies.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No testimonies found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Testimony</th>
                  <th className="px-4 py-3">Branch / Ministry</th>
                  <th className="px-4 py-3">Related activity</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filteredTestimonies.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {item.testimony_title}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {item.person_name || "Name not provided"}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <p>{branchName(item.branch_id)}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {ministryName(item.ministry_id)}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {activityName(item.activity_id)}
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {displayDate(item.testimony_date)}
                    </td>

                    <td className="px-4 py-3">
                      {item.consent_to_share ? (
                        <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700 dark:bg-green-950 dark:text-green-300">
                          Granted
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                          Not granted
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        View / Edit
                      </button>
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
