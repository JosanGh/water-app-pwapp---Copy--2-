import { memo, useState, type FormEvent } from "react";
import { fmtGHS } from "../../../lib/helpers";
import type { PharmacySaleRecord } from "../types";

interface PharmacySettingsViewProps {
  businessDetails?: Record<string, any>;
  taxRatePercent: number;
  councilLicenseNo: string;
  receiptFooter: string;
  pharmacyCategories: string[];
  expenseCategories: string[];
  organization?: { id?: string; name?: string; role?: string } | null;
  userRole: string;
  isMigrationLocked: boolean;
  onSaveBusinessDetails?: (details: {
    name: string;
    phone: string;
    address: string;
    tin: string;
  }) => Promise<void>;
  onSavePharmacySettings: (
    updates: {
      pharmacyTaxRatePercent?: number;
      pharmacyLicenseNo?: string;
      pharmacyReceiptFooter?: string;
      pharmacyCategories?: string[];
      expenseCategories?: string[];
    },
    auditTitle: string,
    auditDetail: string,
  ) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

export const PharmacySettingsView = memo(function PharmacySettingsView({
  businessDetails,
  taxRatePercent,
  councilLicenseNo,
  receiptFooter,
  pharmacyCategories,
  expenseCategories,
  organization,
  userRole,
  isMigrationLocked,
  onSaveBusinessDetails,
  onSavePharmacySettings,
  showToast,
}: PharmacySettingsViewProps) {
  const isOwner = userRole === "owner";

  const [bizName, setBizName] = useState(
    String(businessDetails?.name || organization?.name || ""),
  );
  const [bizPhone, setBizPhone] = useState(
    String(businessDetails?.phone || ""),
  );
  const [bizAddress, setBizAddress] = useState(
    String(businessDetails?.address || ""),
  );
  const [bizTin, setBizTin] = useState(String(businessDetails?.tin || ""));

  const [licenseNo, setLicenseNo] = useState(councilLicenseNo);
  const [taxRate, setTaxRate] = useState(String(taxRatePercent));
  const [footerText, setFooterText] = useState(receiptFooter);
  const [categoriesText, setCategoriesText] = useState(
    pharmacyCategories.join(", "),
  );
  const [expCategoriesText, setExpCategoriesText] = useState(
    expenseCategories.join(", "),
  );

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveBusinessDetails || !isOwner || isMigrationLocked) return;
    await onSaveBusinessDetails({
      name: bizName.trim() || organization?.name || "Pharmacy",
      phone: bizPhone.trim(),
      address: bizAddress.trim(),
      tin: bizTin.trim(),
    });
  };

  const handleSaveConfig = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner || isMigrationLocked) return;
    const parsedTax = Math.max(0, Number(taxRate) || 0);
    const parsedCats = categoriesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedExpCats = expCategoriesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    onSavePharmacySettings(
      {
        pharmacyLicenseNo: licenseNo.trim(),
        pharmacyTaxRatePercent: parsedTax,
        pharmacyReceiptFooter: footerText.trim(),
        ...(parsedCats.length ? { pharmacyCategories: parsedCats } : {}),
        ...(parsedExpCats.length ? { expenseCategories: parsedExpCats } : {}),
      },
      "Updated Pharmacy Settings",
      `Tax ${parsedTax}% · License ${licenseNo.trim() || "—"}`,
    );
    showToast("Pharmacy settings saved.");
  };

  const inputCls =
    "w-full rounded-xl border border-[#C8DDD3] dark:border-[#27463B] bg-[#F6FBF8] dark:bg-[#0B1713] px-3 py-2 text-xs text-[#102A20] dark:text-emerald-50";

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-3"
      >
        <h2 className="font-bold text-sm text-[#102A20] dark:text-white border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2">
          Pharmacy Facility Profile
        </h2>
        <input
          value={bizName}
          onChange={(e) => setBizName(e.target.value)}
          placeholder="Pharmacy Name"
          className={inputCls}
          disabled={!isOwner}
        />
        <input
          value={bizPhone}
          onChange={(e) => setBizPhone(e.target.value)}
          placeholder="Phone Number"
          className={inputCls}
          disabled={!isOwner}
        />
        <input
          value={bizAddress}
          onChange={(e) => setBizAddress(e.target.value)}
          placeholder="Street / Location / Digital Address"
          className={inputCls}
          disabled={!isOwner}
        />
        <input
          value={bizTin}
          onChange={(e) => setBizTin(e.target.value)}
          placeholder="TIN / Registration No."
          className={inputCls}
          disabled={!isOwner}
        />
        {isOwner && (
          <button
            type="submit"
            disabled={isMigrationLocked || !onSaveBusinessDetails}
            className="w-full rounded-xl bg-[#1B6B4A] hover:bg-[#15573C] disabled:opacity-45 text-white text-xs font-bold py-2.5"
          >
            Save Facility Profile
          </button>
        )}
      </form>

      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 space-y-3"
      >
        <h2 className="font-bold text-sm text-[#102A20] dark:text-white border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2">
          Licensing, Tax &amp; Receipt Settings
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          <input
            value={licenseNo}
            onChange={(e) => setLicenseNo(e.target.value)}
            placeholder="Pharmacy Council / Premises No."
            className={inputCls}
            disabled={!isOwner}
          />
          <input
            type="number"
            min="0"
            max="100"
            step="0.1"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
            placeholder="Tax Rate (%)"
            className={inputCls}
            disabled={!isOwner}
          />
        </div>
        <textarea
          rows={2}
          value={footerText}
          onChange={(e) => setFooterText(e.target.value)}
          placeholder="Receipt & dispensing advice footer"
          className={inputCls}
          disabled={!isOwner}
        />
        <input
          value={categoriesText}
          onChange={(e) => setCategoriesText(e.target.value)}
          placeholder="Drug categories (comma-separated)"
          className={inputCls}
          disabled={!isOwner}
        />
        <input
          value={expCategoriesText}
          onChange={(e) => setExpCategoriesText(e.target.value)}
          placeholder="Expense categories (comma-separated)"
          className={inputCls}
          disabled={!isOwner}
        />
        {isOwner && (
          <button
            type="submit"
            disabled={isMigrationLocked}
            className="w-full rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-xs font-bold py-2.5"
          >
            Save Pharmacy Settings
          </button>
        )}
      </form>
    </div>
  );
});

export const PharmacyReceiptModal = memo(function PharmacyReceiptModal({
  sale,
  businessDetails,
  councilLicenseNo,
  receiptFooter,
  onClose,
}: {
  sale: PharmacySaleRecord;
  businessDetails?: Record<string, any>;
  councilLicenseNo?: string;
  receiptFooter?: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-5 shadow-xl space-y-4 text-xs">
        <div className="text-center border-b border-dashed border-[#C8DDD3] dark:border-[#27463B] pb-3 space-y-0.5">
          <h2 className="font-extrabold text-base text-[#102A20] dark:text-white">
            {businessDetails?.name || "Pharmacy"}
          </h2>
          {councilLicenseNo && (
            <p className="text-[11px] text-[#567467] dark:text-emerald-300/75">
              License: {councilLicenseNo}
            </p>
          )}
          <p className="font-mono text-[11px] text-[#567467] dark:text-emerald-300/75">
            Receipt #{sale.receiptNo} · {sale.date}
          </p>
        </div>

        {sale.prescription && (
          <div className="rounded-xl bg-[#F3FAF6] dark:bg-[#152922] p-2.5 space-y-0.5 text-[11px]">
            <p className="font-bold text-[#134E36] dark:text-emerald-200">
              Patient: {sale.prescription.patientName}
            </p>
            <p className="text-[#567467] dark:text-emerald-300/75">
              Prescriber: {sale.prescription.prescriberName}
              {sale.prescription.prescriberLicense
                ? ` (${sale.prescription.prescriberLicense})`
                : ""}
            </p>
          </div>
        )}

        <div className="space-y-2">
          {(sale.items || []).map((item, idx) => (
            <div
              key={`${item.lineKey || item.drugId}-${idx}`}
              className="border-b border-[#ECF4F0] dark:border-[#1B332A] pb-1.5"
            >
              <div className="flex justify-between font-semibold text-[#102A20] dark:text-white">
                <span>
                  {item.genericName} {item.strength || ""} × {item.qty}{" "}
                  {item.unitLabel}
                </span>
                <span className="font-mono">{fmtGHS(item.lineTotal)}</span>
              </div>
              {item.dosageInstructions && (
                <p className="text-[11px] italic text-[#1B6B4A] dark:text-emerald-300 mt-0.5">
                  Directions: {item.dosageInstructions}
                </p>
              )}
              {(item.batchesUsed || []).length > 0 && (
                <p className="text-[10px] text-[#567467] dark:text-emerald-300/65 font-mono">
                  Batches:{" "}
                  {item.batchesUsed
                    .map((b) => `${b.batchNumber} (exp ${b.expiryDate})`)
                    .join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-1 pt-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-mono">{fmtGHS(sale.subtotal)}</span>
          </div>
          {sale.discount > 0 && (
            <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
              <span>Discount</span>
              <span className="font-mono">-{fmtGHS(sale.discount)}</span>
            </div>
          )}
          {sale.taxAmount > 0 && (
            <div className="flex justify-between">
              <span>Tax</span>
              <span className="font-mono">{fmtGHS(sale.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between font-extrabold text-sm pt-1.5 border-t border-[#D4E4DC] dark:border-[#213B31]">
            <span>Total ({sale.method})</span>
            <span className="font-mono text-[#1B6B4A] dark:text-emerald-300">
              {fmtGHS(sale.totalAmount)}
            </span>
          </div>
        </div>

        {receiptFooter && (
          <p className="text-[11px] text-center text-[#567467] dark:text-emerald-300/75 pt-1">
            {receiptFooter}
          </p>
        )}

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 rounded-xl border border-[#1B6B4A] text-[#1B6B4A] dark:text-emerald-300 dark:border-emerald-500 font-bold py-2"
          >
            Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-[#1B6B4A] hover:bg-[#15573C] text-white font-bold py-2"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
});
