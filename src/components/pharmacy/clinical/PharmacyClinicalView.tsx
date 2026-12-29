import { memo, useMemo, useState } from "react";
import { AlertOctagon, ClipboardList, FileText, ShieldAlert } from "lucide-react";
import { fmt, fmtGHS, todayISO } from "../../../lib/helpers";
import { getExpiryAlerts } from "../engine";
import type { PharmacyDrug, PharmacySaleRecord } from "../types";
import { RecordListControls } from "../../common/RecordListControls";

interface PharmacyClinicalViewProps {
  drugs: PharmacyDrug[];
  sales: PharmacySaleRecord[];
  isMigrationLocked: boolean;
  onSaveDrugs: (
    nextDrugs: PharmacyDrug[],
    auditTitle: string,
    auditDetail: string,
  ) => void;
  onViewReceipt: (sale: PharmacySaleRecord) => void;
  showToast: (msg: string, tone?: "ok" | "warn") => void;
}

export const PharmacyClinicalView = memo(function PharmacyClinicalView({
  drugs,
  sales,
  isMigrationLocked,
  onSaveDrugs,
  onViewReceipt,
  showToast,
}: PharmacyClinicalViewProps) {
  const today = todayISO();
  const [expiryPage, setExpiryPage] = useState(1);
  const [expiryNewestFirst, setExpiryNewestFirst] = useState(true);
  const [prescriptionPage, setPrescriptionPage] = useState(1);
  const [prescriptionNewestFirst, setPrescriptionNewestFirst] = useState(true);
  const pageSize = 10;

  const expiry = useMemo(() => getExpiryAlerts(drugs, today), [drugs, today]);

  const prescriptionSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          !s.voided &&
          (Boolean(s.prescription) ||
            (s.items || []).some(
              (it) =>
                it.scheduleClass === "POM" ||
                it.scheduleClass === "Controlled",
            )),
      ),
    [sales],
  );
  const orderedPrescriptionSales = useMemo(() => [...prescriptionSales].sort((a, b) => {
    const timestamp = (sale: PharmacySaleRecord) => new Date(sale.createdAt || sale.date || 0).getTime() || 0;
    const difference = timestamp(b) - timestamp(a);
    return (prescriptionNewestFirst ? difference : -difference) || String(a.receiptNo).localeCompare(String(b.receiptNo));
  }), [prescriptionSales, prescriptionNewestFirst]);
  const prescriptionPageCount = Math.max(1, Math.ceil(orderedPrescriptionSales.length / pageSize));
  const visiblePrescriptionSales = orderedPrescriptionSales.slice((Math.min(prescriptionPage, prescriptionPageCount) - 1) * pageSize, Math.min(prescriptionPage, prescriptionPageCount) * pageSize);
  const expiryRows = useMemo(() => {
    const rows = [...expiry.expired, ...expiry.within30Days, ...expiry.within90Days];
    return rows.sort((a, b) => {
      const difference = new Date(b.batch.receivedDate || 0).getTime() - new Date(a.batch.receivedDate || 0).getTime();
      return (expiryNewestFirst ? difference : -difference) || a.batch.expiryDate.localeCompare(b.batch.expiryDate);
    });
  }, [expiry, expiryNewestFirst]);
  const expiryPageCount = Math.max(1, Math.ceil(expiryRows.length / pageSize));
  const visibleExpiryRows = expiryRows.slice((Math.min(expiryPage, expiryPageCount) - 1) * pageSize, Math.min(expiryPage, expiryPageCount) * pageSize);

  const handleQuarantineWriteOff = (drugId: string, batchId: string) => {
    if (isMigrationLocked) return;
    let removedLabel = "";
    const nextDrugs = drugs.map((d) => {
      if (d.id !== drugId) return d;
      const target = (d.batches || []).find((b) => b.id === batchId);
      if (target) {
        removedLabel = `${d.genericName} · Batch ${target.batchNumber} (${target.qtyAvailable} ${d.baseUnit})`;
      }
      return {
        ...d,
        batches: (d.batches || []).map((b) =>
          b.id === batchId ? { ...b, qtyAvailable: 0 } : b,
        ),
      };
    });

    if (!removedLabel) return;
    onSaveDrugs(
      nextDrugs,
      "Quarantined Expired / Near-Expiry Batch",
      removedLabel,
    );
    showToast(`Cleared batch stock: ${removedLabel}`);
  };

  return (
    <div className="space-y-5">
      {/* Expiry & Near-Expiry Watch */}
      <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="text-rose-600 dark:text-rose-400" size={18} />
            <div>
              <h2 className="font-bold text-sm text-[#102A20] dark:text-white">
                Batch Expiry &amp; Quarantine Watch
              </h2>
              <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
                Expired lots are automatically excluded from FEFO dispensing
              </p>
            </div>
          </div>
          <div className="flex gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold">
              Expired: {expiry.expired.length}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
              ≤30d: {expiry.within30Days.length}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
              ≤90d: {expiry.within90Days.length}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#EEF7F2] dark:bg-[#0B1713] text-left text-[#134E36] dark:text-emerald-200">
                <th className="p-2.5 rounded-l-lg">Medicine</th>
                <th className="p-2.5">Batch No.</th>
                <th className="p-2.5">Expiry Date</th>
                <th className="p-2.5 text-right">Qty</th>
                <th className="p-2.5 text-right rounded-r-lg">Quarantine</th>
              </tr>
            </thead>
            <tbody>
              {expiryRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="p-6 text-center text-[#567467] dark:text-emerald-300/70"
                  >
                    No batches expiring within the next 90 days.
                  </td>
                </tr>
              ) : (
                visibleExpiryRows.map(
                  ({ drug, batch, daysLeft }) => {
                    const isExpired = daysLeft <= 0;
                    return (
                      <tr
                        key={batch.id}
                        className="border-t border-[#E6F1EC] dark:border-[#1D362C]"
                      >
                        <td className="p-2.5 font-semibold text-[#102A20] dark:text-white">
                          {drug.genericName} {drug.strength || ""}
                        </td>
                        <td className="p-2.5 font-mono">{batch.batchNumber}</td>
                        <td className="p-2.5 font-mono">
                          <span
                            className={
                              isExpired
                                ? "text-rose-600 dark:text-rose-400 font-bold"
                                : daysLeft <= 30
                                  ? "text-amber-600 dark:text-amber-300 font-bold"
                                  : "text-emerald-700 dark:text-emerald-300"
                            }
                          >
                            {batch.expiryDate} (
                            {isExpired ? "EXPIRED" : `${daysLeft}d left`})
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-mono">
                          {fmt(batch.qtyAvailable, 0)} {drug.baseUnit}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            disabled={isMigrationLocked}
                            onClick={() =>
                              handleQuarantineWriteOff(drug.id, batch.id)
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white px-2.5 py-1 text-[11px] font-semibold"
                          >
                            <AlertOctagon size={12} /> Remove From Stock
                          </button>
                        </td>
                      </tr>
                    );
                  },
                )
              )}
            </tbody>
          </table>
        </div>
        <RecordListControls
          total={expiryRows.length}
          page={Math.min(expiryPage, expiryPageCount)}
          pageSize={pageSize}
          onPageChange={setExpiryPage}
          newestFirst={expiryNewestFirst}
          onNewestFirstChange={setExpiryNewestFirst}
        />
      </div>

      {/* POM & Controlled Prescription Register */}
      <div className="rounded-2xl bg-white dark:bg-[#11211B] border border-[#D4E4DC] dark:border-[#213B31] p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-[#E3EFE9] dark:border-[#1E372D] pb-2.5">
          <ClipboardList className="text-[#1B6B4A] dark:text-emerald-400" size={18} />
          <div>
            <h2 className="font-bold text-sm text-[#102A20] dark:text-white">
              POM &amp; Controlled Prescription Register ({prescriptionSales.length})
            </h2>
            <p className="text-[11px] text-[#567467] dark:text-emerald-300/70">
              Audit trail of prescription medicines, patients, prescribers &amp; dispensed batches
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <RecordListControls
            total={orderedPrescriptionSales.length}
            page={Math.min(prescriptionPage, prescriptionPageCount)}
            pageSize={pageSize}
            onPageChange={setPrescriptionPage}
            newestFirst={prescriptionNewestFirst}
            onNewestFirstChange={setPrescriptionNewestFirst}
          />
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#EEF7F2] dark:bg-[#0B1713] text-left text-[#134E36] dark:text-emerald-200">
                <th className="p-2.5 rounded-l-lg">Date / Receipt</th>
                <th className="p-2.5">Patient</th>
                <th className="p-2.5">Prescriber</th>
                <th className="p-2.5">Medicines Dispensed</th>
                <th className="p-2.5 text-right">Total</th>
                <th className="p-2.5 text-right rounded-r-lg">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {orderedPrescriptionSales.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-6 text-center text-[#567467] dark:text-emerald-300/70"
                  >
                    No prescription-logged dispensing records yet.
                  </td>
                </tr>
              ) : (
                visiblePrescriptionSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="border-t border-[#E6F1EC] dark:border-[#1D362C]"
                  >
                    <td className="p-2.5 font-mono">
                      {sale.date} · <strong>{sale.receiptNo}</strong>
                    </td>
                    <td className="p-2.5">
                      {sale.prescription?.patientName ||
                        sale.customerName ||
                        "—"}
                    </td>
                    <td className="p-2.5">
                      {sale.prescription?.prescriberName || "—"}
                      {sale.prescription?.prescriberLicense && (
                        <span className="block text-[10px] text-[#567467]">
                          Reg: {sale.prescription.prescriberLicense}
                        </span>
                      )}
                    </td>
                    <td className="p-2.5">
                      {(sale.items || []).map((it, idx) => (
                        <div key={`${sale.id}-${idx}`}>
                          {it.genericName} {it.strength || ""} ({it.qty}{" "}
                          {it.unitLabel})
                        </div>
                      ))}
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      {fmtGHS(sale.totalAmount)}
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onViewReceipt(sale)}
                        className="inline-flex items-center gap-1 text-[#1B6B4A] dark:text-emerald-300 font-semibold hover:underline"
                      >
                        <FileText size={13} /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
});
