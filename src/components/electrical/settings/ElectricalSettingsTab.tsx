import { useEffect, useState, type FormEvent } from "react";
import { Building, Copy, Check, Plus, Settings2, Trash2, Users } from "lucide-react";
import { createOrganizationInvite } from "../../../lib/supabaseClient";

interface Props {
  businessDetails?: {
    name?: string;
    phone?: string;
    address?: string;
    tin?: string;
  };
  taxRatePercent: number;
  receiptFooter: string;
  electricalCategories: string[];
  expenseCategories: string[];
  organization?: {
    id?: string;
    name?: string;
    role?: string;
  } | null;
  userRole: string;
  isMigrationLocked: boolean;
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  onSaveElectricalSettings: (
    updates: {
      electricalTaxRatePercent?: number;
      electricalReceiptFooter?: string;
      electricalCategories?: string[];
      expenseCategories?: string[];
    },
    auditTitle: string,
    auditDetail: string,
  ) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

export function ElectricalSettingsTab({
  businessDetails,
  taxRatePercent,
  receiptFooter,
  electricalCategories,
  expenseCategories,
  organization,
  userRole,
  isMigrationLocked,
  onSaveBusinessDetails,
  onSaveElectricalSettings,
  showToast,
}: Props) {
  const isOwner = userRole === "owner";
  const settingsDisabled = !isOwner || isMigrationLocked;

  const [bizName, setBizName] = useState(businessDetails?.name || organization?.name || "");
  const [bizPhone, setBizPhone] = useState(businessDetails?.phone || "");
  const [bizAddress, setBizAddress] = useState(businessDetails?.address || "");
  const [bizTin, setBizTin] = useState(businessDetails?.tin || "");
  const [bizBusy, setBizBusy] = useState(false);

  const [taxInput, setTaxInput] = useState(String(taxRatePercent ?? 0));
  const [footerInput, setFooterInput] = useState(receiptFooter || "");

  const [newElecCat, setNewElecCat] = useState("");
  const [confirmRemoveElecCat, setConfirmRemoveElecCat] = useState("");
  const [newExpCat, setNewExpCat] = useState("");
  const [confirmRemoveExpCat, setConfirmRemoveExpCat] = useState("");

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"manager" | "cashier">("cashier");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBizName(businessDetails?.name || organization?.name || "");
    setBizPhone(businessDetails?.phone || "");
    setBizAddress(businessDetails?.address || "");
    setBizTin(businessDetails?.tin || "");
  }, [
    businessDetails?.name,
    businessDetails?.phone,
    businessDetails?.address,
    businessDetails?.tin,
    organization?.name,
  ]);

  useEffect(() => {
    setTaxInput(String(taxRatePercent ?? 0));
    setFooterInput(receiptFooter || "");
  }, [taxRatePercent, receiptFooter]);

  const handleSaveStore = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast("Only the Business Owner can update store details.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const cleanName = bizName.trim();
    if (!cleanName) {
      showToast("Shop name is required.", "warn");
      return;
    }

    setBizBusy(true);
    try {
      if (onSaveBusinessDetails) {
        await onSaveBusinessDetails({
          name: cleanName,
          phone: bizPhone.trim(),
          address: bizAddress.trim(),
          tin: bizTin.trim(),
        });
      } else {
        showToast("Business details saved locally.");
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Could not save store details.";
      showToast(msg, "warn");
    } finally {
      setBizBusy(false);
    }
  };

  const handleSaveTaxAndReceipt = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast("Only the Business Owner can update tax and receipt terms.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const parsedTax = Number(taxInput);
    if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 30) {
      showToast("Tax rate must be between 0% and 30%.", "warn");
      return;
    }

    onSaveElectricalSettings(
      {
        electricalTaxRatePercent: Number(parsedTax.toFixed(2)),
        electricalReceiptFooter: footerInput.trim(),
      },
      "Updated Electrical Tax & Receipt Settings",
      `Tax: ${parsedTax.toFixed(2)}%`,
    );
    showToast("Tax and warranty receipt preferences saved.");
  };

  const handleAddElecCategory = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast("Only the Business Owner can manage categories.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const clean = newElecCat.trim();
    if (!clean) return;
    if (electricalCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      showToast("Electrical category already exists.", "warn");
      return;
    }
    onSaveElectricalSettings(
      { electricalCategories: [...electricalCategories, clean] },
      "Added Electrical Category",
      clean,
    );
    setNewElecCat("");
    showToast(`Added "${clean}".`);
  };

  const handleRemoveElecCategory = (cat: string) => {
    if (!isOwner || isMigrationLocked) return;
    if (electricalCategories.length <= 1) {
      showToast("Keep at least one electrical category.", "warn");
      setConfirmRemoveElecCat("");
      return;
    }
    onSaveElectricalSettings(
      { electricalCategories: electricalCategories.filter((c) => c !== cat) },
      "Removed Electrical Category",
      cat,
    );
    setConfirmRemoveElecCat("");
    showToast(`Removed "${cat}".`);
  };

  const handleAddExpCategory = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast("Only the Business Owner can manage categories.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    const clean = newExpCat.trim();
    if (!clean) return;
    if (expenseCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      showToast("Expense category already exists.", "warn");
      return;
    }
    onSaveElectricalSettings(
      { expenseCategories: [...expenseCategories, clean] },
      "Added Expense Category",
      clean,
    );
    setNewExpCat("");
    showToast(`Added "${clean}".`);
  };

  const handleRemoveExpCategory = (cat: string) => {
    if (!isOwner || isMigrationLocked) return;
    if (expenseCategories.length <= 1) {
      showToast("Keep at least one expense category.", "warn");
      setConfirmRemoveExpCat("");
      return;
    }
    onSaveElectricalSettings(
      { expenseCategories: expenseCategories.filter((c) => c !== cat) },
      "Removed Expense Category",
      cat,
    );
    setConfirmRemoveExpCat("");
    showToast(`Removed "${cat}".`);
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast("Only the Business Owner can invite team members.", "warn");
      return;
    }
    if (isMigrationLocked) {
      showToast("Company records are locked until legacy migration completes.", "warn");
      return;
    }
    if (!organization?.id) {
      showToast("Sign in online to invite staff members.", "warn");
      return;
    }
    const cleanEmail = inviteEmail.trim();
    if (!cleanEmail) {
      showToast("Enter the staff member's email address.", "warn");
      return;
    }

    setInviteBusy(true);
    setInviteCode("");
    setCopied(false);
    try {
      const code = await createOrganizationInvite(organization.id, cleanEmail, inviteRole);
      setInviteCode(String(code || ""));
      setInviteEmail("");
      showToast("Invite created. Share the code with your staff member.");
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      showToast(`Invite failed: ${msg}`, "warn");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Could not copy automatically — select and copy the code manually.", "warn");
    }
  };

  return (
    <div className="space-y-5">
      {!isOwner && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          View-only mode. Only the Business Owner can modify store, tax, or category settings.
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {/* Store & GRA Details */}
        <form
          onSubmit={handleSaveStore}
          className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
        >
          <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
            <Building size={18} className="text-[#0B3B45] dark:text-[#EAF3F1]" />
            <p className="font-bold text-[#0B3B45] dark:text-[#EAF3F1]">
              Store Identity & GRA TIN
            </p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5B6B68]">Business Name</label>
            <input
              type="text"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              disabled={settingsDisabled}
              className="inp w-full mt-1"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-[#5B6B68]">Phone</label>
              <input
                type="text"
                value={bizPhone}
                onChange={(e) => setBizPhone(e.target.value)}
                disabled={settingsDisabled}
                className="inp w-full mt-1"
                placeholder="024 XXX XXXX"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#5B6B68]">GRA TIN</label>
              <input
                type="text"
                value={bizTin}
                onChange={(e) => setBizTin(e.target.value)}
                disabled={settingsDisabled}
                className="inp w-full mt-1"
                placeholder="C00XXXXXXXX"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5B6B68]">Location / Branch Address</label>
            <input
              type="text"
              value={bizAddress}
              onChange={(e) => setBizAddress(e.target.value)}
              disabled={settingsDisabled}
              className="inp w-full mt-1"
              placeholder="Opera Square, Accra"
            />
          </div>
          <button
            type="submit"
            disabled={bizBusy || settingsDisabled}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            {bizBusy ? "Saving..." : "Save Store Details"}
          </button>
        </form>

        {/* Tax & Warranty Footer */}
        <form
          onSubmit={handleSaveTaxAndReceipt}
          className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
        >
          <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
            <Settings2 size={18} className="text-[#0B3B45] dark:text-[#EAF3F1]" />
            <p className="font-bold text-[#0B3B45] dark:text-[#EAF3F1]">
              Tax & Warranty Receipt Terms
            </p>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5B6B68]">
              Default Tax / VAT Rate (%) — set 0 for flat non-VAT pricing
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="30"
              value={taxInput}
              onChange={(e) => setTaxInput(e.target.value)}
              disabled={settingsDisabled}
              className="inp w-full mt-1"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5B6B68]">
              Receipt & Warranty Policy Footer
            </label>
            <textarea
              rows={3}
              value={footerInput}
              onChange={(e) => setFooterInput(e.target.value)}
              disabled={settingsDisabled}
              className="inp w-full mt-1"
              placeholder="Cut cables are non-returnable. Warranty valid only with serial number and receipt."
            />
          </div>
          <button
            type="submit"
            disabled={settingsDisabled}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            Save Tax & Receipt Terms
          </button>
        </form>
      </div>

      {/* Category Managers */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
          <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
            Electrical Inventory Categories
          </p>
          <form onSubmit={handleAddElecCategory} className="flex gap-2">
            <input
              type="text"
              value={newElecCat}
              onChange={(e) => setNewElecCat(e.target.value)}
              disabled={settingsDisabled}
              placeholder="New category (e.g., Solar & Inverters)"
              className="inp flex-1"
            />
            <button
              type="submit"
              disabled={settingsDisabled}
              className="btn-primary px-3 py-2 text-xs flex items-center gap-1 disabled:opacity-50"
            >
              <Plus size={14} /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {electricalCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] text-xs"
              >
                {cat}
                {isOwner &&
                  electricalCategories.length > 1 &&
                  (confirmRemoveElecCat === cat ? (
                    <>
                      <button
                        type="button"
                        disabled={isMigrationLocked}
                        onClick={() => handleRemoveElecCategory(cat)}
                        className="text-[#C4472F] font-bold disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveElecCat("")}
                        className="text-[#5B6B68]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isMigrationLocked}
                      onClick={() => setConfirmRemoveElecCat(cat)}
                      aria-label={`Remove ${cat}`}
                      className="text-[#5B6B68] hover:text-[#C4472F] disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                    </button>
                  ))}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3">
          <p className="font-bold text-sm text-[#0B3B45] dark:text-[#EAF3F1]">
            Cashbook Expense Categories
          </p>
          <form onSubmit={handleAddExpCategory} className="flex gap-2">
            <input
              type="text"
              value={newExpCat}
              onChange={(e) => setNewExpCat(e.target.value)}
              disabled={settingsDisabled}
              placeholder="New expense category"
              className="inp flex-1"
            />
            <button
              type="submit"
              disabled={settingsDisabled}
              className="btn-primary px-3 py-2 text-xs flex items-center gap-1 disabled:opacity-50"
            >
              <Plus size={14} /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {expenseCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] text-xs"
              >
                {cat}
                {isOwner &&
                  expenseCategories.length > 1 &&
                  (confirmRemoveExpCat === cat ? (
                    <>
                      <button
                        type="button"
                        disabled={isMigrationLocked}
                        onClick={() => handleRemoveExpCategory(cat)}
                        className="text-[#C4472F] font-bold disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveExpCat("")}
                        className="text-[#5B6B68]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isMigrationLocked}
                      onClick={() => setConfirmRemoveExpCat(cat)}
                      aria-label={`Remove ${cat}`}
                      className="text-[#5B6B68] hover:text-[#C4472F] disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                    </button>
                  ))}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Owner-Only Team Invites */}
      {isOwner && (
        <form
          onSubmit={handleCreateInvite}
          className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
        >
          <div className="flex items-center gap-2 border-b border-[#DDE3DA] dark:border-[#24363D] pb-2">
            <Users size={18} className="text-[#0B3B45] dark:text-[#EAF3F1]" />
            <p className="font-bold text-[#0B3B45] dark:text-[#EAF3F1]">
              Invite Shop Staff
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              disabled={isMigrationLocked}
              placeholder="staff@example.com"
              className="inp"
              required
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as "manager" | "cashier")}
              disabled={isMigrationLocked}
              className="inp"
            >
              <option value="cashier">Counter Cashier (POS & Quotes)</option>
              <option value="manager">Shop Manager (POS, Stock, Cashbook)</option>
            </select>
            <button
              type="submit"
              disabled={inviteBusy || isMigrationLocked}
              className="btn-primary py-2 text-xs disabled:opacity-50"
            >
              {inviteBusy ? "Creating..." : "Generate Invite Code"}
            </button>
          </div>

          {inviteCode && (
            <div className="p-3 rounded-xl bg-[#EAF3F1] dark:bg-[#0B1417] border border-[#1C8C9E]/40 flex items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-[#0B3B45] dark:text-[#EAF3F1]">Invite Code: </span>
                <span className="font-mono font-extrabold text-sm">{inviteCode}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="px-2.5 py-1 rounded-lg bg-[#0B3B45] text-white text-xs font-semibold flex items-center gap-1"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
