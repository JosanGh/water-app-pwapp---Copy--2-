import React, { useState } from "react";
import { Droplets, Printer, Share2, Download, X } from "lucide-react";
import { fmtGHS } from "../../lib/helpers";

export function ReceiptModal({
  sale,
  companyName,
  driversList = [],
  onClose,
  onSaveReceipt,
}) {
  const [statusNote, setStatusNote] = useState("");

  if (!sale) return null;

  const driver = (driversList || []).find(
    (d) => d.id === (sale.driverId || sale.sourceUserId || sale.broughtByUserId),
  );
  const receiptId = String(sale.id || sale._id || "").toUpperCase();
  const isBulkHandover = sale.kind === "bulk_handover";
  const customerLabel = sale.customer || sale.customerName || "";
  const isDirectCustomerReceipt =
    !isBulkHandover &&
    sale.accountType !== "worker_partner" &&
    (sale.accountType === "customer_direct" || Boolean(customerLabel));

  const lines = Array.isArray(sale.customerLines)
    ? sale.customerLines
    : Array.isArray(sale.subSales)
      ? sale.subSales
      : [];

  const broughtBy =
    sale.broughtByName ||
    sale.sourceName ||
    driver?.name ||
    (isBulkHandover ? "Bulk Collector" : "Factory Direct");

  const due = Number(
    sale.amountDue ??
      Math.max(0, Number(sale.totalAmount || 0) - Number(sale.amountPaid || 0)),
  );

  const buildReceiptText = () => {
    const paid = Number(sale.amountPaid ?? sale.totalAmount ?? 0);
    const rows = [
      companyName || "Company",
      `Ref: #${receiptId || "RECEIPT"}`,
      `Date: ${new Date(sale.timestamp || sale.date || Date.now()).toLocaleString()}`,
      customerLabel ? `Customer: ${customerLabel}` : null,
      `Brought By: ${broughtBy}`,
      `Channel: ${(sale.method || sale.paymentMethod || "CASH").toUpperCase()}`,
      `Paid Bags: ${sale.bagsSold || 0} @ ${fmtGHS(sale.pricePerBag ?? 0)}`,
      Number(sale.creditBags) > 0 ? `Credit Bags: ${sale.creditBags}` : null,
      Number(sale.freeBags) > 0 ? `Free Bags: ${sale.freeBags}` : null,
      Number(sale.leakageBags) > 0 ? `Leakage Bags: ${sale.leakageBags}` : null,
      `Total Paid: ${fmtGHS(paid)}`,
      due > 0 ? `Balance Due: ${fmtGHS(due)}` : null,
    ].filter(Boolean);
    return rows.join("\n");
  };

  const handleSaveWithoutPrint = () => {
    const text = buildReceiptText();
    try {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `receipt-${receiptId || Date.now()}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onSaveReceipt?.(sale);
      setStatusNote("Receipt saved to device without printing.");
    } catch {
      setStatusNote("Could not download receipt file.");
    }
  };

  const handleShare = async () => {
    const text = buildReceiptText();
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `${companyName || "Receipt"} #${receiptId}`,
          text,
        });
        setStatusNote("Receipt shared.");
        return;
      }
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setStatusNote("Receipt copied to clipboard for sharing.");
        return;
      }
      setStatusNote("Sharing is not supported on this device.");
    } catch (err) {
      if (err?.name !== "AbortError") {
        setStatusNote("Could not share receipt.");
      }
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:p-0 print:bg-white print:fixed print:inset-0">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-receipt, #printable-receipt * {
            visibility: visible;
          }
          #printable-receipt {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 10px;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl relative print:shadow-none print:w-full print:max-w-full print:p-0">
        <button
          type="button"
          onClick={onClose}
          className="no-print absolute top-3 right-3 text-gray-400 hover:text-black"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>

        <div
          id="printable-receipt"
          className="text-center font-mono text-xs space-y-3"
        >
          <div className="border-b border-dashed border-gray-300 pb-3">
            <div className="flex justify-center items-center gap-1 text-[#0B3B45] font-bold text-base">
              <Droplets size={18} />
              <span>{companyName || "Company"}</span>
            </div>
            <p className="text-[10px] text-gray-500 uppercase mt-0.5">
              {isBulkHandover
                ? "Bulk Sales Handover Receipt"
                : isDirectCustomerReceipt
                  ? "Direct Customer Purchase Receipt"
                  : "Factory / Worker Sales Receipt"}
            </p>
            {receiptId && (
              <p className="text-[9px] text-gray-400">Ref ID: #{receiptId}</p>
            )}
          </div>

          <div className="text-left text-[11px] space-y-1 py-1">
            <div className="flex justify-between">
              <span className="text-gray-500">Date/Time:</span>
              <span>
                {new Date(sale.timestamp || sale.date || Date.now()).toLocaleString()}
              </span>
            </div>
            {customerLabel && (
              <div className="flex justify-between">
                <span className="text-gray-500">Customer:</span>
                <span className="font-bold">{customerLabel}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-500">Brought By:</span>
              <span className="font-bold">{broughtBy}</span>
            </div>
            {sale.batchRef && (
              <div className="flex justify-between">
                <span className="text-gray-500">Batch / Ref:</span>
                <span>{sale.batchRef}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-500">Payment Channel:</span>
              <span className="uppercase font-semibold text-blue-800">
                {sale.method || sale.paymentMethod || "CASH"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Cashier / Manager:</span>
              <span>{sale.recordedBy || "System"}</span>
            </div>
          </div>

          <div className="border-t border-b border-dashed border-gray-300 py-2 space-y-1.5">
            <div className="flex justify-between text-left font-bold border-b pb-1">
              <span>Item Description</span>
              <span>Total</span>
            </div>
            {sale.bagsReceived != null && (
              <div className="flex justify-between text-left">
                <span>Bags Received</span>
                <span className="font-bold">{sale.bagsReceived} bags</span>
              </div>
            )}
            <div className="flex justify-between text-left">
              <span>
                Sachet Water ({sale.bagsSold || 0} paid @{" "}
                {fmtGHS(sale.pricePerBag ?? sale.unitPrice ?? 0)})
              </span>
              <span className="font-bold">
                {fmtGHS(sale.amountPaid ?? sale.totalAmount ?? 0)}
              </span>
            </div>
            {Number(sale.creditBags) > 0 && (
              <div className="flex justify-between text-left text-blue-900 font-bold">
                <span>Credit Bags</span>
                <span>{sale.creditBags} bags</span>
              </div>
            )}
            {Number(sale.freeBags) > 0 && (
              <div className="flex justify-between text-left text-amber-700 font-bold">
                <span>Free / Promo Bags (Courtesy)</span>
                <span>{sale.freeBags} bags</span>
              </div>
            )}
            {Number(sale.leakageBags) > 0 && (
              <div className="flex justify-between text-left text-red-700 font-bold">
                <span>Sales / Supply Leakages</span>
                <span>{sale.leakageBags} bags</span>
              </div>
            )}
            {lines.length > 0 && (
              <div className="pt-1.5 border-t border-dashed border-gray-200 text-left space-y-1">
                <p className="font-bold text-[10px] uppercase text-gray-600">
                  Sub-Sales Breakdown ({lines.length})
                </p>
                {lines.map((line, index) => (
                  <div
                    key={line.id || index}
                    className="flex justify-between gap-2 text-[10px]"
                  >
                    <span>
                      #{line.lineNumber || index + 1}
                      {line.note ? ` (${line.note})` : ""}: {line.bagsSold || 0} paid
                    </span>
                    <span className="font-bold shrink-0">
                      {fmtGHS(line.totalAmount ?? line.amountPaid ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-1 space-y-1 text-sm font-bold">
            <div className="flex justify-between items-center">
              <span>TOTAL PAID:</span>
              <span className="text-base text-green-700">
                {fmtGHS(sale.amountPaid ?? sale.totalAmount ?? 0)}
              </span>
            </div>
            {due > 0 && (
              <div className="flex justify-between items-center text-xs text-amber-800">
                <span>BALANCE DUE:</span>
                <span>{fmtGHS(due)}</span>
              </div>
            )}
          </div>

          <div className="border-t border-dashed border-gray-300 pt-3 text-[10px] text-gray-500">
            <p>Thank you for your business!</p>
          </div>
        </div>

        {statusNote && (
          <p className="no-print mt-3 text-center text-[11px] font-semibold text-[#0B3B45]">
            {statusNote}
          </p>
        )}

        <div className="no-print mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleSaveWithoutPrint}
            className="py-2 px-2 rounded-lg border border-[#DDE3DA] text-xs font-bold text-[#0B3B45] hover:bg-[#F7F8F5] flex items-center justify-center gap-1"
          >
            <Download size={14} /> Save
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="py-2 px-2 rounded-lg border border-[#DDE3DA] text-xs font-bold text-[#0B3B45] hover:bg-[#F7F8F5] flex items-center justify-center gap-1"
          >
            <Share2 size={14} /> Share
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn-primary py-2 px-2 text-xs flex items-center justify-center gap-1"
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>
    </div>
  );
}
