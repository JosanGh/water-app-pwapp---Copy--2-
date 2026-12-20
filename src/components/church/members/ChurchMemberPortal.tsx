
import { useCallback, useEffect, useState } from "react";
import {
  assignChurchOwnerBranch,
  getMyChurchMemberProfile,
  type ChurchMemberPortalProfile,
} from "../services/churchMemberPortal";
import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

interface Props {
  organizationId?: string;
  isOrganizationOwner?: boolean;
  showToast?: (message: string, type?: string) => void;
}

export default function ChurchMemberPortal({
  organizationId,
  isOrganizationOwner = false,
  showToast,
}: Props) {
  const [profile, setProfile] =
    useState<ChurchMemberPortalProfile | null>(null);

  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadPortal = useCallback(async () => {
    if (!organizationId) {
      setError("Church organization could not be identified.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const memberProfile =
        await getMyChurchMemberProfile(organizationId);

      setProfile(memberProfile);

      // Load branch names for the member's profile.
      try {
        const activeBranches =
          await getChurchBranches(organizationId);
        setBranches(activeBranches);
      } catch (branchError) {
        console.error("Unable to load member branch details:", branchError);
        setBranches([]);
      }
    } catch (profileError) {
      const message =
        profileError instanceof Error
          ? profileError.message
          : "Unable to load your Church member profile.";

      const isUnlinkedProfile =
        message.includes("No Church member profile is linked");

      // Only an owner with no linked profile may start owner assignment.
      if (!isOrganizationOwner || !isUnlinkedProfile) {
        setError(message);
        return;
      }

      try {
        const activeBranches =
          await getChurchBranches(organizationId);

        setBranches(activeBranches);

        if (activeBranches.length === 0) {
          setError(
            "Your church has no active branch. Register a branch before continuing.",
          );
        } else if (activeBranches.length === 1) {
          const result = await assignChurchOwnerBranch(
            organizationId,
            activeBranches[0].id,
          );

          setProfile(result);

          showToast?.(
            "Your owner membership has been created and assigned to the branch.",
            "success",
          );
        }
      } catch (assignmentError) {
        setError(
          assignmentError instanceof Error
            ? assignmentError.message
            : "Unable to prepare your owner membership.",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [organizationId, isOrganizationOwner, showToast]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const handleBranchAssignment = async () => {
    if (!organizationId || !selectedBranch) {
      setError("Please select your branch.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const result = await assignChurchOwnerBranch(
        organizationId,
        selectedBranch,
      );

      setProfile(result);

      showToast?.(
        "Your Church membership has been assigned successfully.",
        "success",
      );
    } catch (assignmentError) {
      setError(
        assignmentError instanceof Error
          ? assignmentError.message
          : "Unable to assign your branch.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Loading Member Portal...</div>;
  }

  if (!profile && isOrganizationOwner && branches.length > 1) {
    return (
      <div className="space-y-5 rounded-xl border p-6">
        <div>
          <h2 className="text-xl font-semibold">
            Assign Your Church Branch
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            You are automatically a Church member. Select the
            branch where your membership should be registered.
            This assignment is required before accessing your
            Member Portal.
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Your Branch
          </label>

          <select
            value={selectedBranch}
            onChange={(event) =>
              setSelectedBranch(event.target.value)
            }
            className="w-full rounded-lg border p-3"
          >
            <option value="">Select a branch</option>

            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        <button
          type="button"
          onClick={handleBranchAssignment}
          disabled={!selectedBranch || saving}
          className="rounded-lg bg-blue-600 px-5 py-3 text-white disabled:opacity-50"
        >
          {saving ? "Assigning Branch..." : "Confirm Branch"}
        </button>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-xl border p-6">
        <h2 className="text-lg font-semibold">
          Member Portal
        </h2>

        <p className="mt-2 text-sm text-gray-600">
          {error ||
            "Your Church member profile is not yet linked to your account. Please contact your church administrator."}
        </p>
      </div>
    );
  }

  const fullName = [
    profile.first_name,
    profile.other_names,
    profile.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  const branchName =
    branches.find((branch) => branch.id === profile.branch_id)
      ?.name;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">
          My Member Portal
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Your personal Church membership information.
        </p>
      </div>

      <div className="rounded-xl border p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold">{fullName}</h3>
            <p className="mt-1 text-sm text-gray-500">
              Member No: {profile.member_number}
            </p>
          </div>

          <span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-700">
            {profile.membership_status}
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray-500">Branch</p>
            <p className="font-medium">
              {branchName || "Branch details unavailable"}
            </p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Membership Date</p>
            <p className="font-medium">{profile.joined_on}</p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Email</p>
            <p className="font-medium">
              {profile.email || "Not provided"}
            </p>
          </div>

          <div>
            <p className="text-sm text-gray-500">Phone</p>
            <p className="font-medium">
              {profile.phone || "Not provided"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
