
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  getChurchWonBack,
  type ChurchBackslider,
} from "../services/churchEvangelism";

import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

interface Props {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
}

const formatDate = (value?: string | null) => {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const memberName = (item: ChurchBackslider) => {
  const member = item.member;

  if (!member) return "Member details unavailable";

  return [
    member.first_name,
    member.other_names,
    member.last_name,
  ]
    .filter(Boolean)
    .join(" ");
};

const branchName = (
  branchId: string,
  branches: ChurchBranch[]
) => {
  const branch = branches.find((item) => item.id === branchId);

  if (!branch) return "Unknown branch";

  // Support the common branch-name field variations used by the
  // existing Church branch service.
  const record = branch as unknown as Record<string, unknown>;

  const name =
    record.name ??
    record.branch_name ??
    record.title;

  return typeof name === "string" && name.trim()
    ? name
    : "Unnamed branch";
};

const WonBackSection: React.FC<Props> = ({
  organizationId,
  showToast,
}) => {
  const [records, setRecords] = useState<ChurchBackslider[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("all");

  const notify = useCallback(
    (message: string, type = "error") => {
      showToast?.(message, type);
    },
    [showToast]
  );

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setRecords([]);
      setBranches([]);
      setLoading(false);
      setError("Church organization information is unavailable.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [wonBackData, branchData] = await Promise.all([
        getChurchWonBack(organizationId),
        getChurchBranches(organizationId),
      ]);

      setRecords(wonBackData || []);
      setBranches(branchData || []);
    } catch (err) {
      console.error("Failed to load Won Back records:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Unable to load Won Back records.";

      setError(message);
      notify(message);
    } finally {
      setLoading(false);
    }
  }, [organizationId, notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((item) => {
      const matchesBranch =
        selectedBranch === "all" ||
        item.branch_id === selectedBranch;

      if (!matchesBranch) return false;

      if (!query) return true;

      const member = item.member;

      const searchable = [
        memberName(item),
        member?.member_number,
        member?.phone,
        item.reason,
        item.restoration_notes,
        branchName(item.branch_id, branches),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [records, search, selectedBranch, branches]);

  const totalRestored = records.length;

  const branchCounts = useMemo(() => {
    return records.reduce<Record<string, number>>((counts, item) => {
      counts[item.branch_id] = (counts[item.branch_id] || 0) + 1;
      return counts;
    }, {});
  }, [records]);

  return (
    <div className="space-y-6 text-slate-800 dark:text-slate-100">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">
            Won Back Members
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Historical records of members who have been restored
            to active membership.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {loading ? "Refreshing..." : "Refresh records"}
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Total members restored
          </p>

          <p className="mt-2 text-3xl font-bold text-green-600 dark:text-green-400">
            {totalRestored}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Branches represented
          </p>

          <p className="mt-2 text-3xl font-bold">
            {Object.keys(branchCounts).length}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label
              htmlFor="won-back-search"
              className="mb-1 block text-sm font-medium"
            >
              Search records
            </label>

            <input
              id="won-back-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search member, number, phone or notes..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:focus:ring-blue-900"
            />
          </div>

          <div>
            <label
              htmlFor="won-back-branch"
              className="mb-1 block text-sm font-medium"
            >
              Filter by branch
            </label>

            <select
              id="won-back-branch"
              value={selectedBranch}
              onChange={(event) => setSelectedBranch(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All branches</option>

              {branches.map((branch) => {
                const record = branch as unknown as Record<string, unknown>;

                const name =
                  record.name ??
                  record.branch_name ??
                  record.title;

                return (
                  <option key={branch.id} value={branch.id}>
                    {typeof name === "string" && name.trim()
                      ? name
                      : "Unnamed branch"}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <h3 className="font-semibold">
            Restoration History
          </h3>

          <span className="text-sm text-slate-500 dark:text-slate-400">
            {filteredRecords.length} record(s)
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading restoration records...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-medium">
              No restoration records found.
            </p>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Restored members will appear here after their restoration
              has been recorded in Backsliders.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Member number</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Backsliding date</th>
                    <th className="px-4 py-3">Restoration date</th>
                    <th className="px-4 py-3">Restoration notes</th>
                    <th className="px-4 py-3">Recorded by</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecords.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium">
                        {memberName(item)}
                      </td>

                      <td className="px-4 py-3">
                        {item.member?.member_number || "—"}
                      </td>

                      <td className="px-4 py-3">
                        {branchName(item.branch_id, branches)}
                      </td>

                      <td className="px-4 py-3">
                        {formatDate(item.backslid_on)}
                      </td>

                      <td className="px-4 py-3 font-medium text-green-700 dark:text-green-400">
                        {formatDate(item.restored_on)}
                      </td>

                      <td className="max-w-xs whitespace-pre-wrap px-4 py-3 text-slate-600 dark:text-slate-300">
                        {item.restoration_notes || "—"}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-500">
                        {item.restored_by || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 p-3 md:hidden">
              {filteredRecords.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold">
                        {memberName(item)}
                      </h4>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Member No: {item.member?.member_number || "—"}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
                      Restored
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Branch</p>
                      <p className="mt-1 font-medium">
                        {branchName(item.branch_id, branches)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Backsliding date
                      </p>
                      <p className="mt-1 font-medium">
                        {formatDate(item.backslid_on)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Restoration date
                      </p>
                      <p className="mt-1 font-medium text-green-700 dark:text-green-400">
                        {formatDate(item.restored_on)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Recorded by
                      </p>
                      <p className="mt-1 break-all text-xs">
                        {item.restored_by || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-700">
                    <p className="text-xs font-medium text-slate-500">
                      Restoration notes
                    </p>

                    <p className="mt-1 whitespace-pre-wrap text-sm">
                      {item.restoration_notes || "No restoration notes recorded."}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        These records are displayed for historical reference. To record
        a new restoration or add follow-up information, use the Backsliders
        section. Restoration history is protected by the database.
      </p>
    </div>
  );
};

export default WonBackSection;
