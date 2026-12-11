import { memo } from "react";
import { Printer, X } from "lucide-react";
import { fmtGHS } from "../../../lib/helpers";
import type { PharmacySaleRecord } from "../types";

export interface PharmacyReceiptModalProps {
  sale: PharmacySaleRecord;
  businessDetails?: Record<string, any>;
  councilLicenseNo?: string;
  receiptFooter?: string;
  onClose: () => void;
}

export const PharmacyReceiptModal = memo(function PharmacyReceiptModal({
  sale,
  businessDetails,
  councilLicenseNo,
  receiptFooter,
  onClose,
}: PharmacyReceiptModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Dispensing receipt ${sale.receiptNo}`}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-5 shadow-xl space-y-4 text-xs text-[#102A20] dark:text-emerald-50">
        <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#C8DDD3] dark:border-[#27463B] pb-3">
          <div className="flex-1 text-center space-y-0.5">
            <h2 className="font-extrabold text-base text-[#102A20] dark:text-white">
              {businessDetails?.name || "Pharmacy"}
            </h2>
            {(businessDetails?.phone || businessDetails?.address) && (
              <p className="text-[11px] text-[#567467] dark:text-emerald-300/75">
                {[businessDetails?.address, businessDetails?.phone]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {councilLicenseNo && (
              <p className="text-[11px] font-semibold text-[#1B6B4A] dark:text-emerald-300">
                License: {councilLicenseNo}
              </p>
            )}
            <p className="font-mono text-[11px] text-[#567467] dark:text-emerald-300/75">
              Receipt #{sale.receiptNo} · {sale.date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="p-1 rounded-lg text-[#567467] hover:bg-[#EEF7F2] dark:hover:bg-[#193329]"
          >
            <X size={16} />
          </button>
        </div>

        {sale.voided && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-rose-800 dark:text-rose-200 font-semibold">
            VOIDED RECEIPT{sale.voidReason ? `: ${sale.voidReason}` : ""}
          </div>
        )}

        {(sale.prescription || sale.customerName) && (
          <div className="rounded-xl bg-[#F3FAF6] dark:bg-[#152922] p-2.5 space-y-0.5 text-[11px]">
            <p className="font-bold text-[#134E36] dark:text-emerald-200">
              Patient / Customer:{" "}
              {sale.prescription?.patientName || sale.customerName}
            </p>
            {sale.prescription?.prescriberName && (
              <p className="text-[#567467] dark:text-emerald-300/80">
                Prescriber: {sale.prescription.prescriberName}
                {sale.prescription.prescriberLicense
                  ? ` (${sale.prescription.prescriberLicense})`
                  : ""}
              </p>
            )}
            <p className="text-[10px] text-[#567467] dark:text-emerald-300/70">
              Dispensed by: {sale.dispensedBy}
            </p>
          </div>
        )}

        <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
          {(sale.items || []).map((item, idx) => (
            <div
              key={`${item.lineKey || item.drugId}-${idx}`}
              className="border-b border-[#ECF4F0] dark:border-[#1B332A] pb-2"
            >
              <div className="flex justify-between gap-2 font-semibold text-[#102A20] dark:text-white">
                <span>
                  {item.genericName} {item.strength || ""} × {item.qty}{" "}
                  {item.unitLabel}
                  {item.isNhis ? " [NHIS]" : ""}
                </span>
                <span className="font-mono shrink-0">
                  {fmtGHS(item.lineTotal)}
                </span>
              </div>
              {item.dosageInstructions && (
                <p className="text-[11px] italic text-[#1B6B4A] dark:text-emerald-300 mt-0.5">
                  Directions: {item.dosageInstructions}
                </p>
              )}
              {(item.batchesUsed || []).length > 0 && (
                <p className="text-[10px] text-[#567467] dark:text-emerald-300/65 font-mono mt-0.5">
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
              <span>Tax ({sale.taxRatePercent}%)</span>
              <span className="font-mono">{fmtGHS(sale.taxAmount)}</span>
            </div>
          )}
          {sale.creditAmount > 0 && (
            <div className="flex justify-between text-amber-700 dark:text-amber-300">
              <span>Credit Balance</span>
              <span className="font-mono">{fmtGHS(sale.creditAmount)}</span>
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
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1B6B4A] text-[#1B6B4A] dark:text-emerald-300 dark:border-emerald-500 font-bold py-2 hover:bg-[#F3FAF6] dark:hover:bg-[#152922]"
          >
            <Printer size={14} /> Print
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
