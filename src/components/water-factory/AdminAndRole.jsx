import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_EXPENSE_CATEGORIES } from "../../lib/storage";
import {
  Users,
  Settings2,
  Building,
  Copy,
  Check,
  AlertTriangle,
  Lock,
  RefreshCw,
} from "lucide-react";
import {
  createOrganizationInvite,
  listOrganizationInvites,
  revokeOrganizationInvite,
  updateOrganizationInviteRole,
  removeOrganizationMembership,
  verifyCurrentUserPassword,
} from "../../lib/supabaseClient";

const MIGRATION_LOCKED_MSG =
  "Import verified legacy records before changing company data.";
const OWNER_ONLY_MSG = "Only the organization owner can access or change these settings.";
const INVITABLE_ROLES = ["manager", "cashier", "driver", "teacher"];

function formatInviteTimestamp(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

const PricingSetupCard = memo(function PricingSetupCard({
  pricePerBag,
  isMigrationLocked,
  isOwner,
  mutate,
  showToast,
}) {
  const [unitPrice, setUnitPrice] = useState(pricePerBag ?? "");
  const canEdit = isOwner && !isMigrationLocked;

  useEffect(() => {
    setUnitPrice(pricePerBag ?? "");
  }, [pricePerBag]);

  const handleUpdatePrice = (e) => {
    e.preventDefault();
    if (!isOwner) {
      showToast(OWNER_ONLY_MSG, "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast(MIGRATION_LOCKED_MSG, "warn");
      return;
    }

    const raw = String(unitPrice).trim();
    const parsedPrice = Number(raw);
    if (!raw || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      showToast("Price per bag must be greater than zero!", "warn");
      return;
    }

    const roundedPrice = Math.round(parsedPrice * 100) / 100;
    const currentPrice = Number(pricePerBag);
    if (Number.isFinite(currentPrice) && roundedPrice === currentPrice) {
      showToast(`Price per bag is already GH₵ ${roundedPrice}.`);
      return;
    }

    mutate(
      (prev) => ({
        ...prev,
        settings: {
          ...prev?.settings,
          pricePerBag: roundedPrice,
        },
      }),
      "Updated Price Per Bag",
      `GH₵ ${roundedPrice} per bag`,
    );

    showToast("Unit Price Updated!");
  };

  return (
    <form
      onSubmit={handleUpdatePrice}
      className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
    >
      <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
        <Settings2 className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
        <p className="font-bold text-[#0B3B45] dark:text-gray-100">
          Sachet Bag Pricing Setup
        </p>
      </div>
      <div>
        <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
          Global Sales Price Per Sachet Bag (GH₵)
        </label>
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={unitPrice}
          onChange={(e) => setUnitPrice(e.target.value)}
          disabled={!canEdit}
          className="inp mt-1 disabled:opacity-60"
          required
        />
      </div>
      <button
        type="submit"
        disabled={!canEdit}
        className="btn-primary w-full disabled:opacity-50"
      >
        Update Bag Price
      </button>
    </form>
  );
});

const BusinessDetailsCard = memo(function BusinessDetailsCard({
  businessDetails,
  isMigrationLocked,
  isOwner,
  onSaveBusinessDetails,
  showToast,
}) {
  const [bizBusy, setBizBusy] = useState(false);
  const [bizName, setBizName] = useState(businessDetails?.name || "");
  const [bizPhone, setBizPhone] = useState(businessDetails?.phone || "");
  const [bizAddress, setBizAddress] = useState(businessDetails?.address || "");
  const [bizTin, setBizTin] = useState(businessDetails?.tin || "");
  const canEdit = isOwner && !isMigrationLocked && !bizBusy;

  useEffect(() => {
    setBizName(businessDetails?.name || "");
    setBizPhone(businessDetails?.phone || "");
    setBizAddress(businessDetails?.address || "");
    setBizTin(businessDetails?.tin || "");
  }, [
    businessDetails?.name,
    businessDetails?.phone,
    businessDetails?.address,
    businessDetails?.tin,
  ]);

  const handleUpdateBusiness = async (e) => {
    e.preventDefault();
    if (bizBusy) return;
    if (!isOwner) {
      showToast(OWNER_ONLY_MSG, "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast(MIGRATION_LOCKED_MSG, "warn");
      return;
    }

    const cleanName = bizName.trim();
    if (!cleanName) {
      showToast("Business Name is required!", "warn");
      return;
    }

    setBizBusy(true);
    try {
      if (typeof onSaveBusinessDetails === "function") {
        await onSaveBusinessDetails({
          name: cleanName,
          phone: bizPhone.trim(),
          address: bizAddress.trim(),
          tin: bizTin.trim(),
        });
      }
    } catch (error) {
      showToast(
        error?.message || "Business information could not be saved.",
        "warn",
      );
    } finally {
      setBizBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleUpdateBusiness}
      className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
    >
      <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
        <Building className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
        <p className="font-bold text-[#0B3B45] dark:text-gray-100">
          Company & GRA Details
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Business Name
          </label>
          <input
            value={bizName}
            onChange={(e) => setBizName(e.target.value)}
            placeholder="Company Name"
            disabled={!canEdit}
            className="inp mt-1 disabled:opacity-60"
            required
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Phone
          </label>
          <input
            value={bizPhone}
            onChange={(e) => setBizPhone(e.target.value)}
            placeholder="Phone"
            disabled={!canEdit}
            className="inp mt-1 disabled:opacity-60"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Address / City
          </label>
          <input
            value={bizAddress}
            onChange={(e) => setBizAddress(e.target.value)}
            placeholder="Location"
            disabled={!canEdit}
            className="inp mt-1 disabled:opacity-60"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            TIN Number
          </label>
          <input
            value={bizTin}
            onChange={(e) => setBizTin(e.target.value)}
            placeholder="TIN"
            disabled={!canEdit}
            className="inp mt-1 disabled:opacity-60"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={!canEdit}
        className="btn-primary w-full disabled:opacity-50"
      >
        {bizBusy ? "Saving..." : "Save Business Info"}
      </button>
    </form>
  );
});

const LegacyMigrationSection = memo(function LegacyMigrationSection({
  syncStatus,
  onLegacyBackfillComplete,
  onDownloadPendingTenantCache,
  showToast,
}) {
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [confirmBackfill, setConfirmBackfill] = useState(false);

  const handleLegacyBackfill = async () => {
    if (backfillBusy) return;
    setConfirmBackfill(false);
    setBackfillBusy(true);
    try {
      await onLegacyBackfillComplete();
      showToast("Legacy records imported. The source document was retained.");
    } catch (error) {
      showToast(
        error?.message?.startsWith("The legacy import completed")
          ? error.message
          : `Legacy import did not complete: ${error?.message || "Unknown error"}`,
        "warn",
      );
    } finally {
      setBackfillBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
      <div className="flex items-center gap-2">
        <AlertTriangle className="text-amber-700 shrink-0" size={18} />
        <h2 className="font-bold text-amber-950">Legacy record migration</h2>
      </div>
      <p className="text-sm text-amber-900">
        Use only after confirming that the old company document belongs to this
        organization. The original remains unchanged; imported records are
        attributed to the owner as stewards because historic authorship cannot
        be verified.
      </p>
      <p className="text-sm text-amber-950">
        If this device has unsynced entries, download and keep a copy before
        importing. Pending local data has no trusted baseline and will not be
        uploaded automatically.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onDownloadPendingTenantCache}
          className="rounded-lg border border-amber-700 px-3 py-2 text-sm font-semibold text-amber-950"
        >
          Download pending device data
        </button>
        {syncStatus === "legacy_conflict" && (
          <p className="text-sm font-semibold text-amber-950 w-full">
            Import is disabled while this device has pending local changes.
            Preserve and reconcile those changes before migrating.
          </p>
        )}
        {confirmBackfill ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-100 p-2 border border-amber-400">
            <span className="text-xs font-semibold text-amber-950">
              Run one-time legacy import now?
            </span>
            <button
              type="button"
              onClick={handleLegacyBackfill}
              disabled={backfillBusy}
              className="btn-primary text-xs py-1.5 px-3 disabled:opacity-50"
            >
              Confirm Import
            </button>
            <button
              type="button"
              onClick={() => setConfirmBackfill(false)}
              disabled={backfillBusy}
              className="rounded-lg border border-amber-700 px-2.5 py-1.5 text-xs font-semibold text-amber-950"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmBackfill(true)}
            disabled={backfillBusy || syncStatus !== "migration_required"}
            className="btn-primary disabled:opacity-50"
          >
            {backfillBusy
              ? "Importing legacy records..."
              : "Import verified legacy records"}
          </button>
        )}
      </div>
    </section>
  );
});

const InviteMemberCard = memo(function InviteMemberCard({
  organizationId,
  showToast,
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("manager");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [invites, setInvites] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteActionId, setInviteActionId] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState("");

  const refreshInvites = useCallback(async () => {
    if (!organizationId || !navigator.onLine) return;
    setLoadingInvites(true);
    setInviteError("");
    try {
      const rows = await listOrganizationInvites(organizationId);
      setInvites(rows);
    } catch (error) {
      const message = error?.message || "Unknown error";
      setInviteError(message);
      showToast(`Invites could not be loaded: ${message}`, "warn");
    } finally {
      setLoadingInvites(false);
    }
  }, [organizationId, showToast]);

  useEffect(() => {
    setInvites([]);
    void refreshInvites();
  }, [organizationId, refreshInvites]);

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    if (inviteBusy) return;

    if (!organizationId) {
      showToast("Sign in online to invite team members.", "warn");
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      showToast("You are offline. Connect to the internet to create invites.", "warn");
      return;
    }

    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast("Enter a valid email address for the team member.", "warn");
      return;
    }

    setInviteCode("");
    setCopiedId("");
    setInviteBusy(true);
    try {
      const code = await createOrganizationInvite(
        organizationId,
        cleanEmail,
        inviteRole,
      );
      const resolvedCode = code || "";
      setInviteCode(resolvedCode);
      setInviteEmail("");
      showToast(`Invite created for ${cleanEmail} (${inviteRole}).`);
      await refreshInvites();
    } catch (error) {
      showToast(
        `Invite could not be created: ${error?.message || "Unknown error"}`,
        "warn",
      );
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyInvite = async (id, code) => {
    if (!code) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setCopiedId(id);
        showToast("Invite code copied to clipboard.");
        setTimeout(() => setCopiedId(""), 2000);
      } else {
        showToast("Copy is unavailable in this browser. Select the code manually.", "warn");
      }
    } catch {
      showToast("Could not copy automatically. Please copy the code manually.", "warn");
    }
  };

  const handleInviteRoleChange = async (invite, role) => {
    if (role === invite.role) return;
    setInviteActionId(invite.id);
    try {
      const updatedInvite = await updateOrganizationInviteRole(invite.id, role);
      setInvites((current) =>
        current.map((item) => (item.id === invite.id ? updatedInvite : item)),
      );
      showToast(`Updated ${invite.email}'s invite role to ${role}.`);
    } catch (error) {
      showToast(
        `Invite role could not be updated: ${error?.message || "Unknown error"}`,
        "warn",
      );
    } finally {
      setInviteActionId("");
    }
  };

  const handleRevokeInvite = async (invite) => {
    setInviteActionId(invite.id);
    try {
      await revokeOrganizationInvite(invite.id);
      setInvites((current) =>
        current.map((item) =>
          item.id === invite.id ? { ...item, status: "revoked" } : item,
        ),
      );
      setConfirmRevokeId("");
      showToast(`Invite for ${invite.email} revoked.`);
    } catch (error) {
      showToast(
        `Invite could not be revoked: ${error?.message || "Unknown error"}`,
        "warn",
      );
    } finally {
      setInviteActionId("");
    }
  };

  return (
    <form
      onSubmit={handleCreateInvite}
      className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
    >
      <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
        <Users className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
        <p className="font-bold text-[#0B3B45] dark:text-gray-100">
          Invite a team member
        </p>
      </div>
      <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
        The invite is email-bound, single-use, and expires after 24 hours. The recipient must verify their account with this email.
      </p>
      <div className="grid sm:grid-cols-2 gap-2">
        <input
          type="email"
          value={inviteEmail}
          onChange={(event) => setInviteEmail(event.target.value)}
          placeholder="Member email"
          disabled={inviteBusy}
          className="inp disabled:opacity-60"
          required
        />
        <select
          value={inviteRole}
          onChange={(event) => setInviteRole(event.target.value)}
          disabled={inviteBusy}
          className="inp disabled:opacity-60"
        >
          <option value="manager">Manager</option>
          <option value="cashier">Cashier</option>
          <option value="driver">Driver</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={inviteBusy}
        className="btn-primary w-full disabled:opacity-50"
      >
        {inviteBusy ? "Creating invite..." : "Create secure invite"}
      </button>
      {inviteCode && (
        <div className="flex items-center justify-between gap-2 rounded bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] p-3">
          <p className="break-all font-mono text-xs text-[#16211F] dark:text-gray-100">
            Share this code privately: {inviteCode}
          </p>
          <button
            type="button"
            onClick={() => handleCopyInvite("latest", inviteCode)}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] px-2.5 py-1 text-xs font-semibold text-[#0B3B45] dark:text-gray-100 hover:bg-[#EAF3F1] dark:hover:bg-[#1E3138]"
          >
            {copiedId === "latest" ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedId === "latest" ? "Copied" : "Copy"}</span>
          </button>
        </div>
      )}
      <section className="space-y-2 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0B3B45] dark:text-gray-100">
              Invited team members
            </h3>
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              View invite status and manage the role assigned to each invite.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshInvites()}
            disabled={loadingInvites || !organizationId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] px-3 py-2 text-xs font-semibold text-[#0B3B45] dark:text-gray-100 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loadingInvites ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {loadingInvites ? (
          <p className="rounded-xl border border-[#DDE3DA] dark:border-[#24363D] p-4 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
            Loading invited team members...
          </p>
        ) : inviteError ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900 p-4 text-sm text-red-700 dark:text-red-300">
            <p>Invites could not be loaded: {inviteError}</p>
            <button
              type="button"
              onClick={() => void refreshInvites()}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        ) : invites.length === 0 ? (
          <p className="rounded-xl border border-[#DDE3DA] dark:border-[#24363D] p-4 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
            No team member invites found for this workspace.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#DDE3DA] dark:border-[#24363D]">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#F7F8F5] dark:bg-[#0B1417] text-[#0B3B45] dark:text-gray-200">
                <tr>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3">Expires</th>
                  <th className="p-3">Manage</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((invite) => {
                  const inviteKey = String(invite.id);
                  const inviteStatus = String(invite.status || "").toLowerCase();
                  const isPending = inviteStatus === "pending";
                  const isBusy = inviteActionId === invite.id;

                  return (
                    <tr
                      key={invite.id}
                      className="border-t border-[#EDEFEA] dark:border-[#24363D]"
                    >
                      <td className="p-3 font-semibold text-[#0B3B45] dark:text-gray-100">
                        {invite.email}
                      </td>
                      <td className="p-3">
                        {isPending ? (
                          <select
                            value={invite.role}
                            onChange={(event) =>
                              void handleInviteRoleChange(invite, event.target.value)
                            }
                            disabled={isBusy}
                            aria-label={`Role for ${invite.email}`}
                            className="inp w-auto"
                          >
                            {!INVITABLE_ROLES.includes(invite.role) && (
                              <option value={invite.role} disabled>
                                {invite.role}
                              </option>
                            )}
                            {INVITABLE_ROLES.map((role) => (
                              <option key={role} value={role}>
                                {role}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="capitalize">{invite.role}</span>
                        )}
                      </td>
                      <td className="p-3 capitalize">
                        {inviteStatus === "accepted" ? "Joined" : invite.status || "Unknown"}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {formatInviteTimestamp(invite.created_at)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {formatInviteTimestamp(invite.expires_at)}
                      </td>
                      <td className="p-3">
                        {isPending ? (
                          confirmRevokeId === inviteKey ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRevokeInvite(invite)}
                                disabled={isBusy}
                                className="font-semibold text-red-700 dark:text-red-300 disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeId("")}
                                disabled={isBusy}
                                className="font-semibold text-[#5B6B68] dark:text-[#9BB0AE]"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeId(inviteKey)}
                              disabled={isBusy}
                              className="font-semibold text-red-700 dark:text-red-300 disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          )
                        ) : (
                          <span
                            className="text-[#5B6B68] dark:text-[#9BB0AE] italic"
                            title="Only pending invites can be modified or revoked."
                          >
                            {inviteStatus === "accepted"
                              ? "Joined (in team below)"
                              : inviteStatus === "revoked"
                                ? "No actions (revoked)"
                                : inviteStatus === "expired"
                                  ? "No actions (expired)"
                                  : "No actions"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </form>
  );
});

const TeamMembersCard = memo(function TeamMembersCard({
  organizationId,
  currentUserId,
  currentUserEmail,
  membersFromData,
  mutate,
  showToast,
}) {
  const [members, setMembers] = useState(() =>
    Array.isArray(membersFromData) ? membersFromData : [],
  );
  const [targetMember, setTargetMember] = useState(null);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Array.isArray(membersFromData)) {
      setMembers(membersFromData);
    }
  }, [membersFromData]);

  const ownerCount = useMemo(
    () => members.filter((m) => normalizeRole(m.role) === "owner").length,
    [members],
  );

  const openRemoveModal = (member) => {
    setTargetMember(member);
    setPassword("");
    setAuthError("");
  };

  const closeRemoveModal = () => {
    if (busy) return;
    setTargetMember(null);
    setPassword("");
    setAuthError("");
  };

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!targetMember || busy) return;

    const memberId = String(targetMember.userId || targetMember.id);
    if (!organizationId || !memberId) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setAuthError("You are offline. Connect to remove a team member.");
      return;
    }

    setBusy(true);
    setAuthError("");
    try {
      await verifyCurrentUserPassword(currentUserEmail, password);
      await removeOrganizationMembership(organizationId, memberId);

      setMembers((prev) =>
        prev.filter((m) => String(m.userId || m.id) !== memberId),
      );
      mutate?.((prev) => ({
        ...prev,
        users: Array.isArray(prev?.users)
          ? prev.users.filter((u) => String(u.userId || u.id) !== memberId)
          : prev?.users,
      }));

      showToast(
        `${targetMember.name || "Worker"} removed from this business.`,
      );
      setTargetMember(null);
      setPassword("");
    } catch (error) {
      setAuthError(error?.message || "Verification or removal failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
      <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
        <Users className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
        <div>
          <h3 className="font-bold text-[#0B3B45] dark:text-gray-100">
            Active team members
          </h3>
          <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
            Remove workers who have left. Historical records stay; church role assignments for this org cascade.
          </p>
        </div>
      </div>

      {members.length === 0 ? (
        <p className="rounded-xl border border-[#DDE3DA] dark:border-[#24363D] p-4 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          No active team members found for this workspace.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#DDE3DA] dark:border-[#24363D]">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-[#F7F8F5] dark:bg-[#0B1417] text-[#0B3B45] dark:text-gray-200">
              <tr>
                <th className="p-3">Member</th>
                <th className="p-3">Role</th>
                <th className="p-3">Manage</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const memberId = String(member.userId || member.id);
                const role = normalizeRole(member.role);
                const isSelf = Boolean(
                  currentUserId && memberId === String(currentUserId),
                );
                const isLastOwner = role === "owner" && ownerCount <= 1;

                return (
                  <tr
                    key={memberId}
                    className="border-t border-[#EDEFEA] dark:border-[#24363D]"
                  >
                    <td className="p-3 font-semibold text-[#0B3B45] dark:text-gray-100">
                      {member.name || "Unnamed worker"}
                    </td>
                    <td className="p-3 capitalize">{role || "unknown"}</td>
                    <td className="p-3">
                      {isSelf || isLastOwner ? (
                        <span className="text-[#5B6B68] dark:text-[#9BB0AE] italic">
                          {isSelf ? "Current owner" : "Last owner"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openRemoveModal(member)}
                          disabled={busy}
                          className="font-semibold text-red-700 dark:text-red-300 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {targetMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleConfirmRemove}
            className="w-full max-w-md rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] p-5 space-y-3"
          >
            <h4 className="font-bold text-[#0B3B45] dark:text-gray-100">
              Confirm worker removal
            </h4>
            <p className="text-xs text-[#5B6B68] dark:text-[#9BB0AE]">
              Enter your password to remove{" "}
              <strong className="text-[#0B3B45] dark:text-gray-100">
                {targetMember.name || "this worker"}
              </strong>{" "}
              ({targetMember.role}) from this business.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your account password"
              autoComplete="current-password"
              disabled={busy}
              className="inp"
              required
            />
            {authError && (
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                {authError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeRemoveModal}
                disabled={busy}
                className="rounded-lg border border-[#DDE3DA] dark:border-[#24363D] px-3 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !password}
                className="rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Verifying..." : "Verify & Remove"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
});

const ExpenseCategoriesCard = memo(function ExpenseCategoriesCard({
  categories,
  isMigrationLocked,
  isOwner,
  mutate,
  showToast,
}) {
  const [newCategory, setNewCategory] = useState("");
  const [confirmRemoveCat, setConfirmRemoveCat] = useState("");
  const canEdit = isOwner && !isMigrationLocked;

  useEffect(() => {
    if (confirmRemoveCat && !categories.includes(confirmRemoveCat)) {
      setConfirmRemoveCat("");
    }
  }, [categories, confirmRemoveCat]);

  const handleAddCategory = (e) => {
    e.preventDefault();
    if (!isOwner) {
      showToast(OWNER_ONLY_MSG, "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast(MIGRATION_LOCKED_MSG, "warn");
      return;
    }

    const cleanCategory = newCategory.trim();
    if (!cleanCategory) {
      showToast("Enter an expense category name.", "warn");
      return;
    }

    const duplicate = categories.some(
      (c) => String(c).trim().toLowerCase() === cleanCategory.toLowerCase(),
    );
    if (duplicate) {
      showToast("Category already exists!", "warn");
      return;
    }

    mutate(
      (prev) => {
        const base = Array.isArray(prev?.expenseCategories)
          ? prev.expenseCategories
          : DEFAULT_EXPENSE_CATEGORIES || [];
        return {
          ...prev,
          expenseCategories: [...base, cleanCategory],
        };
      },
      "Added Expense Category",
      cleanCategory,
    );

    setNewCategory("");
    showToast("Expense Category Added!");
  };

  const handleRemoveCategory = useCallback(
    (cat) => {
      if (!isOwner) {
        showToast(OWNER_ONLY_MSG, "warn");
        return;
      }
      if (isMigrationLocked) {
        showToast(MIGRATION_LOCKED_MSG, "warn");
        return;
      }
      mutate(
        (prev) => {
          const base = Array.isArray(prev?.expenseCategories)
            ? prev.expenseCategories
            : DEFAULT_EXPENSE_CATEGORIES || [];
          return {
            ...prev,
            expenseCategories: base.filter((c) => c !== cat),
          };
        },
        "Removed Expense Category",
        cat,
      );
      setConfirmRemoveCat("");
      showToast("Category removed.");
    },
    [isOwner, isMigrationLocked, mutate, showToast],
  );

  return (
    <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
      <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
        <Settings2 className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
        <p className="font-bold text-[#0B3B45] dark:text-gray-100">
          Expense Categories Config
        </p>
      </div>
      <form onSubmit={handleAddCategory} className="flex gap-2">
        <input
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          placeholder="New Expense Name"
          disabled={!canEdit}
          className="inp disabled:opacity-60"
          required
        />
        <button
          type="submit"
          disabled={!canEdit}
          className="btn-primary shrink-0 py-2 disabled:opacity-50"
        >
          Add
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5 pt-2 max-h-36 overflow-y-auto">
        {categories.map((c) => (
          <span
            key={c}
            className="px-2.5 py-1 bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] rounded-lg text-xs flex items-center gap-1.5"
          >
            <span>{c}</span>
            {confirmRemoveCat === c ? (
              <span className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => handleRemoveCategory(c)}
                  className="text-red-600 font-bold text-[10px] hover:underline disabled:opacity-50"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveCat("")}
                  className="text-gray-500 text-[10px] hover:underline"
                >
                  No
                </button>
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Remove ${c}`}
                disabled={!canEdit}
                onClick={() => setConfirmRemoveCat(c)}
                className="text-red-500 hover:text-red-700 font-bold text-xs disabled:opacity-40"
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
});

export function AdminManagementModule({
  data,
  mutate,
  showToast,
  organization,
  session,
  syncStatus,
  onSaveBusinessDetails,
  onLegacyBackfillComplete,
  onDownloadPendingTenantCache,
}) {
  const categories = useMemo(
    () =>
      Array.isArray(data?.expenseCategories)
        ? data.expenseCategories
        : DEFAULT_EXPENSE_CATEGORIES || [],
    [data?.expenseCategories],
  );

  const effectiveRole = normalizeRole(organization?.role || session?.role);
  const isOwner = effectiveRole === "owner";
  const isMigrationLocked =
    syncStatus === "migration_required" || syncStatus === "legacy_conflict";

  if (!isOwner) {
    return (
      <div className="bg-white dark:bg-[#132025] p-6 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2">
        <div className="flex items-center gap-2 text-[#0B3B45] dark:text-gray-100">
          <Lock size={18} />
          <h2 className="font-bold text-lg">Access restricted</h2>
        </div>
        <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          {OWNER_ONLY_MSG}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-display font-extrabold text-2xl text-[#0B3B45] dark:text-gray-100">
          Company Settings
        </p>
        <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          Sachet pricing, company details, and operating preferences.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <PricingSetupCard
          pricePerBag={data?.settings?.pricePerBag}
          isMigrationLocked={isMigrationLocked}
          isOwner={isOwner}
          mutate={mutate}
          showToast={showToast}
        />

        <BusinessDetailsCard
          businessDetails={data?.businessDetails}
          isMigrationLocked={isMigrationLocked}
          isOwner={isOwner}
          onSaveBusinessDetails={onSaveBusinessDetails}
          showToast={showToast}
        />
      </div>

      {isMigrationLocked && (
        <LegacyMigrationSection
          syncStatus={syncStatus}
          onLegacyBackfillComplete={onLegacyBackfillComplete}
          onDownloadPendingTenantCache={onDownloadPendingTenantCache}
          showToast={showToast}
        />
      )}

      <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2">
        <div className="flex items-center gap-2 border-b dark:border-[#24363D] pb-2">
          <Users className="text-[#0B3B45] dark:text-[#6EE7B7]" size={18} />
          <p className="font-bold text-[#0B3B45] dark:text-gray-100">
            Secure team access
          </p>
        </div>
        <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          Passwords and role assignments are no longer stored in company data.
          Use verified email accounts and tenant memberships; do not
          create local passwords here.
        </p>
      </div>

      <InviteMemberCard
        organizationId={organization?.id}
        showToast={showToast}
      />

      <TeamMembersCard
        organizationId={organization?.id}
        currentUserId={organization?.userId || session?.userId || session?.user?.id || session?.id}
        currentUserEmail={session?.email || session?.user?.email || organization?.email || ""}
        membersFromData={data?.users}
        mutate={mutate}
        showToast={showToast}
      />

      <ExpenseCategoriesCard
        categories={categories}
        isMigrationLocked={isMigrationLocked}
        isOwner={isOwner}
        mutate={mutate}
        showToast={showToast}
      />
    </div>
  );
}
