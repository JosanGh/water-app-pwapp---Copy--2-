
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CHURCH_WRITE_QUEUE_EVENT,
  supabase,
} from "../../../lib/supabaseClient";
import {
  getChurchBranches,
  getChurchMembers,
  transferChurchMember,
  type ChurchBranch,
  type ChurchMember,
} from "../services/churchMembers";

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

type TransferRecord = {
  id: string;
  organization_id: string;
  member_id: string;
  from_branch_id: string;
  to_branch_id: string;
  transferred_on: string;
  reason: string | null;
  initiated_by: string;
  created_at: string;
  offline_pending?: boolean;
};

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(
    undefined,
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

export default function TransferSection({
  organizationId,
  showToast,
}: Props) {
  const [members, setMembers] = useState<ChurchMember[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const transferRequestIdRef = useRef<string | null>(null);

  const [memberId, setMemberId] = useState("");
  const [destinationBranchId, setDestinationBranchId] = useState("");
  const [transferredOn, setTransferredOn] = useState(getLocalDate());
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    if (!organizationId) {
      setMembers([]);
      setBranches([]);
      setTransfers([]);
      setError("No Church organization is selected.");
      setLoading(false);
      return;
    }

    if (!supabase) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [memberData, branchData, transferResult] =
        await Promise.all([
          getChurchMembers(organizationId),
          getChurchBranches(organizationId),
          supabase
            .from("church_member_transfers")
            .select(
              "id, organization_id, member_id, from_branch_id, to_branch_id, transferred_on, reason, initiated_by, created_at",
            )
            .eq("organization_id", organizationId)
            .order("transferred_on", { ascending: false })
            .order("created_at", { ascending: false }),
        ]);

      if (transferResult.error) {
        throw transferResult.error;
      }

      setMembers(memberData);
      setBranches(branchData);
      setTransfers((transferResult.data ?? []) as TransferRecord[]);
    } catch (loadError) {
      console.error("Unable to load Church transfers:", loadError);
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const refreshAfterSync = (event: Event) => {
      if (
        (event as CustomEvent).detail?.phase === "synced" &&
        (event as CustomEvent).detail?.rpcName === "transfer_church_member"
      ) {
        void loadData();
      }
    };

    window.addEventListener(
      CHURCH_WRITE_QUEUE_EVENT,
      refreshAfterSync,
    );
    return () =>
      window.removeEventListener(
        CHURCH_WRITE_QUEUE_EVENT,
        refreshAfterSync,
      );
  }, [loadData]);

  const activeMembers = useMemo(
    () =>
      members.filter(
        (member) => member.membership_status === "active",
      ),
    [members],
  );

  const selectedMember = useMemo(
    () => activeMembers.find((member) => member.id === memberId),
    [activeMembers, memberId],
  );

  const availableDestinations = useMemo(
    () =>
      branches.filter(
        (branch) =>
          branch.status === "active" &&
          branch.id !== selectedMember?.branch_id,
      ),
    [branches, selectedMember],
  );

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return activeMembers;

    return activeMembers.filter((member) => {
      const fullName = [
        member.first_name,
        member.other_names,
        member.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        fullName.includes(query) ||
        member.member_number.toLowerCase().includes(query)
      );
    });
  }, [activeMembers, search]);

  const memberMap = useMemo(
    () => new Map(members.map((member) => [member.id, member])),
    [members],
  );

  const branchMap = useMemo(
    () => new Map(branches.map((branch) => [branch.id, branch])),
    [branches],
  );

  const handleMemberChange = (value: string) => {
    setMemberId(value);
    setDestinationBranchId("");
    setTransferredOn(getLocalDate());
  };

  const handleTransfer = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!organizationId || !selectedMember || !destinationBranchId) {
      showToast?.("Select a member and destination branch.", "error");
      return;
    }

    if (destinationBranchId === selectedMember.branch_id) {
      showToast?.(
        "The member already belongs to this branch.",
        "error",
      );
      return;
    }

    if (
      !transferredOn ||
      transferredOn > getLocalDate() ||
      transferredOn < selectedMember.joined_on
    ) {
      showToast?.("Please select a valid transfer date.", "error");
      return;
    }

    if (reason.trim().length > 1000) {
      showToast?.(
        "Transfer reason cannot exceed 1000 characters.",
        "error",
      );
      return;
    }

    const memberName = [
      selectedMember.first_name,
      selectedMember.other_names,
      selectedMember.last_name,
    ]
      .filter(Boolean)
      .join(" ");

    const confirmed = window.confirm(
      `Transfer ${memberName} to ${
        branchMap.get(destinationBranchId)?.name ?? "the selected branch"
      }?\n\nThis will immediately update the member's branch and record the transfer history.`,
    );

    if (!confirmed) return;

    setSubmitting(true);

    try {
      if (!transferRequestIdRef.current) {
        transferRequestIdRef.current = globalThis.crypto?.randomUUID?.() || null;
      }
      if (!transferRequestIdRef.current) {
        throw new Error("Secure random IDs are unavailable for this transfer.");
      }

      const transferResult = await transferChurchMember(
        organizationId,
        selectedMember.id,
        destinationBranchId,
        transferredOn,
        transferRequestIdRef.current,
        reason.trim() || undefined,
      );

      transferRequestIdRef.current = null;
      showToast?.(
        transferResult.pending
          ? "Transfer saved on this device. It will sync when you reconnect."
          : "Member transferred successfully.",
        "success",
      );

      setMemberId("");
      setDestinationBranchId("");
      setTransferredOn(getLocalDate());
      setReason("");
      setSearch("");

      await loadData();
    } catch (transferError) {
      console.error("Church member transfer failed:", transferError);
      showToast?.(
        getErrorMessage(transferError),
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getMemberName = (id: string) => {
    const member = memberMap.get(id);

    if (!member) return "Member details unavailable";

    return [
      member.first_name,
      member.other_names,
      member.last_name,
    ]
      .filter(Boolean)
      .join(" ");
  };

  const getBranchName = (id: string) =>
    branchMap.get(id)?.name ?? "Branch details unavailable";

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
        Loading membership transfers...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          Transfers & Membership Changes
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Transfer active Church members between branches and review
          previous transfers.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
          <button
            type="button"
            onClick={() => void loadData()}
            className="ml-3 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Accessible active members
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {activeMembers.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Accessible active branches
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {branches.filter((branch) => branch.status === "active").length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Visible transfer records
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {transfers.length}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleTransfer}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
      >
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Transfer a Church Member
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Only active members are eligible. You must have permission
            to manage both branches.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Search members
          </label>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or member number..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="transfer-member"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Select member *
            </label>
            <select
              id="transfer-member"
              value={memberId}
              onChange={(event) => handleMemberChange(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Choose an active member</option>
              {filteredMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.member_number} —{" "}
                  {[member.first_name, member.other_names, member.last_name]
                    .filter(Boolean)
                    .join(" ")}
                </option>
              ))}
            </select>
            {filteredMembers.length === 0 && (
              <p className="mt-1 text-xs text-slate-500">
                No matching active members are available.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="transfer-destination"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Destination branch *
            </label>
            <select
              id="transfer-destination"
              value={destinationBranchId}
              onChange={(event) =>
                setDestinationBranchId(event.target.value)
              }
              required
              disabled={!selectedMember}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Choose destination branch</option>
              {availableDestinations.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedMember && (
          <div className="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800">
            <p className="font-medium text-slate-800 dark:text-slate-200">
              Current membership details
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <p className="text-slate-600 dark:text-slate-400">
                Member:{" "}
                <span className="font-medium text-slate-900 dark:text-white">
                  {getMemberName(selectedMember.id)}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Member number:{" "}
                <span className="font-medium text-slate-900 dark:text-white">
                  {selectedMember.member_number}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Current branch:{" "}
                <span className="font-medium text-slate-900 dark:text-white">
                  {getBranchName(selectedMember.branch_id)}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Joined:{" "}
                <span className="font-medium text-slate-900 dark:text-white">
                  {formatDate(selectedMember.joined_on)}
                </span>
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="transfer-date"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Transfer effective date *
            </label>
            <input
              id="transfer-date"
              type="date"
              value={transferredOn}
              onChange={(event) => setTransferredOn(event.target.value)}
              min={selectedMember?.joined_on}
              max={getLocalDate()}
              required
              disabled={!selectedMember}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="transfer-reason"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Reason for transfer
            </label>
            <textarea
              id="transfer-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Optional explanation for the transfer..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
            />
            <p className="mt-1 text-right text-xs text-slate-500">
              {reason.length}/1000
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setMemberId("");
              setDestinationBranchId("");
              setTransferredOn(getLocalDate());
              setReason("");
              setSearch("");
            }}
            disabled={submitting}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Clear
          </button>

          <button
            type="submit"
            disabled={
              submitting ||
              !selectedMember ||
              !destinationBranchId ||
              availableDestinations.length === 0
            }
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Processing..." : "Confirm Transfer"}
          </button>
        </div>
      </form>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-5 dark:border-slate-700">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Transfer History
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Historical records visible under your Church branch permissions.
          </p>
        </div>

        {transfers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No transfer records are available.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">From branch</th>
                  <th className="px-4 py-3">To branch</th>
                  <th className="px-4 py-3">Effective date</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {transfers.map((transfer) => (
                  <tr key={transfer.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {getMemberName(transfer.member_id)}
                      </p>
                      {transfer.offline_pending && (
                        <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                          Waiting to sync
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {getBranchName(transfer.from_branch_id)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {getBranchName(transfer.to_branch_id)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {formatDate(transfer.transferred_on)}
                    </td>
                    <td className="max-w-xs whitespace-normal px-4 py-3 text-slate-600 dark:text-slate-300">
                      {transfer.reason || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
