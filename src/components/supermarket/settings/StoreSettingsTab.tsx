import { memo, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Users } from "lucide-react";
import { createOrganizationInvite } from "../../../lib/supabaseClient.js";
import { roundMoney } from "../engine";
import type { TaxMode, TaxRatesConfig } from "../types";

interface StoreSettingsTabProps {
  organizationId?: string;
  organizationName?: string;
  businessDetails?: {
    name?: string;
    phone?: string;
    address?: string;
    tin?: string;
  };
  taxConfig: TaxRatesConfig;
  receiptFooter: string;
  categories: string[];
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  onSaveSupermarketConfig: (config: {
    taxConfig: TaxRatesConfig;
    receiptFooter: string;
    categories: string[];
  }) => void;
  showToast?: (msg: string, tone?: "ok" | "warn") => void;
}

export const StoreSettingsTab = memo(function StoreSettingsTab({
  organizationId,
  organizationName,
  businessDetails,
  taxConfig,
  receiptFooter,
  categories,
  onSaveBusinessDetails,
  onSaveSupermarketConfig,
  showToast,
}: StoreSettingsTabProps) {
  const [bizName, setBizName] = useState(
    businessDetails?.name || organizationName || "",
  );
  const [bizPhone, setBizPhone] = useState(businessDetails?.phone || "");
  const [bizAddress, setBizAddress] = useState(businessDetails?.address || "");
  const [bizTin, setBizTin] = useState(businessDetails?.tin || "");
  const [vatPercent, setVatPercent] = useState(String(taxConfig.standardVatPercent));
  const [flatPercent, setFlatPercent] = useState(String(taxConfig.flatRatePercent));
  const [taxMode, setTaxMode] = useState<TaxMode>(taxConfig.taxMode);
  const [footer, setFooter] = useState(receiptFooter);
  const [newCat, setNewCat] = useState("");
  const [busyBiz, setBusyBiz] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("cashier");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBizName(businessDetails?.name || organizationName || "");
    setBizPhone(businessDetails?.phone || "");
    setBizAddress(businessDetails?.address || "");
    setBizTin(businessDetails?.tin || "");
    setVatPercent(String(taxConfig.standardVatPercent));
    setFlatPercent(String(taxConfig.flatRatePercent));
    setTaxMode(taxConfig.taxMode);
    setFooter(receiptFooter);
  }, [
    businessDetails?.address,
    businessDetails?.name,
    businessDetails?.phone,
    businessDetails?.tin,
    organizationName,
    receiptFooter,
    taxConfig.flatRatePercent,
    taxConfig.standardVatPercent,
    taxConfig.taxMode,
  ]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (busyBiz) return;
    if (!bizName.trim()) {
      showToast?.("Store name is required.", "warn");
      return;
    }

    setBusyBiz(true);
    try {
      if (typeof onSaveBusinessDetails === "function") {
        await onSaveBusinessDetails({
          name: bizName.trim(),
          phone: bizPhone.trim(),
          address: bizAddress.trim(),
          tin: bizTin.trim(),
        });
      }
      onSaveSupermarketConfig({
        taxConfig: {
          standardVatPercent: Math.min(50, Math.max(0, roundMoney(Number(vatPercent)))),
          flatRatePercent: Math.min(20, Math.max(0, roundMoney(Number(flatPercent)))),
          taxMode,
        },
        receiptFooter: footer.trim() || "Thank you for shopping with us!",
        categories,
      });
    } finally {
      setBusyBiz(false);
    }
  };

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    const clean = newCat.trim();
    if (!clean) return;
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      showToast?.("Category already exists.", "warn");
      return;
    }
    onSaveSupermarketConfig({
      taxConfig,
      receiptFooter: footer,
      categories: [...categories, clean],
    });
    setNewCat("");
    showToast?.("Category added.");
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (inviteBusy || !organizationId) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast?.("Enter a valid staff email address.", "warn");
      return;
    }
    setInviteBusy(true);
    setInviteCode("");
    setCopied(false);
    try {
      const code = await createOrganizationInvite(
        organizationId,
        cleanEmail,
        inviteRole,
      );
      setInviteCode(code || "");
      setInviteEmail("");
      showToast?.("Staff invite created!");
    } catch (error) {
      showToast?.(
        `Invite failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        "warn",
      );
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
      >
        <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2">
          Store, GRA Tax &amp; Receipt Setup
        </p>
        <input
          value={bizName}
          onChange={(e) => setBizName(e.target.value)}
          placeholder="Supermarket Name"
          className="inp"
          required
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={bizPhone}
            onChange={(e) => setBizPhone(e.target.value)}
            placeholder="Phone"
            className="inp"
          />
          <input
            value={bizTin}
            onChange={(e) => setBizTin(e.target.value)}
            placeholder="GRA TIN"
            className="inp"
          />
        </div>
        <input
          value={bizAddress}
          onChange={(e) => setBizAddress(e.target.value)}
          placeholder="Store Location / Address"
          className="inp"
        />

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[11px] font-semibold text-gray-500">
              Tax Pricing Mode
            </label>
            <select
              value={taxMode}
              onChange={(e) => setTaxMode(e.target.value as TaxMode)}
              className="inp mt-1"
            >
              <option value="inclusive">Tax-Inclusive Shelf</option>
              <option value="exclusive">Add Tax at Checkout</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-500">
              Standard VAT (%)
            </label>
            <input
              type="number"
              min="0"
              max="50"
              step="0.1"
              value={vatPercent}
              onChange={(e) => setVatPercent(e.target.value)}
              className="inp mt-1"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-gray-500">
              Flat Rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="20"
              step="0.1"
              value={flatPercent}
              onChange={(e) => setFlatPercent(e.target.value)}
              className="inp mt-1"
            />
          </div>
        </div>

        <input
          value={footer}
          onChange={(e) => setFooter(e.target.value)}
          placeholder="Receipt Footer Message"
          className="inp"
        />
        <button type="submit" disabled={busyBiz} className="btn-primary w-full">
          {busyBiz ? "Saving..." : "Save Store Settings"}
        </button>
      </form>

      <div className="space-y-4">
        <form
          onSubmit={handleInvite}
          className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
        >
          <p className="font-bold text-[#0B3B45] dark:text-gray-100 border-b dark:border-[#24363D] pb-2 flex items-center gap-1.5">
            <Users size={16} /> Invite Supermarket Staff
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Staff Email"
              className="inp"
              required
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="inp"
            >
              <option value="cashier">Cashier</option>
              <option value="manager">Store Manager</option>
            </select>
          </div>
          <button type="submit" disabled={inviteBusy} className="btn-primary w-full">
            {inviteBusy ? "Creating invite..." : "Create Staff Invite"}
          </button>
          {inviteCode && (
            <div className="flex items-center justify-between gap-2 rounded bg-[#F7F8F5] dark:bg-[#0B1417] p-3 text-xs font-mono">
              <span className="break-all">{inviteCode}</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(inviteCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DDE3DA] shrink-0"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          )}
        </form>

        <form
          onSubmit={handleAddCategory}
          className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-3"
        >
          <p className="font-bold text-sm text-[#0B3B45] dark:text-gray-100">
            Product Categories
          </p>
          <div className="flex gap-2">
            <input
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder="Add Category..."
              className="inp"
            />
            <button type="submit" className="btn-primary shrink-0">
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <span
                key={c}
                className="px-2.5 py-1 rounded-lg bg-[#F7F8F5] dark:bg-[#0B1417] border border-[#DDE3DA] dark:border-[#24363D] text-xs"
              >
                {c}
              </span>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
});
