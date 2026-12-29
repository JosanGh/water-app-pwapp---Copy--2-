import { memo } from "react";
import { Printer } from "lucide-react";
import { fmt, fmtGHS } from "../../../lib/helpers";
import type { ElectricalSale } from "../types";

interface BusinessDetails {
  name?: string;
  address?: string;
  phone?: string;
  tin?: string;
}

interface ElectricalReceiptModalProps {
  sale: ElectricalSale | null;
  companyName?: string;
  businessDetails?: BusinessDetails;
  receiptFooter?: string;
  onClose: () => void;
}

export const ElectricalReceiptModal = memo(function ElectricalReceiptModal({
  sale,
  companyName,
  businessDetails,
  receiptFooter,
  onClose,
}: ElectricalReceiptModalProps) {
  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white text-[#16211F] p-5 shadow-2xl space-y-4">
        <div id="printable-receipt" className="space-y-3 text-xs font-mono">
          <div className="text-center border-b border-dashed border-gray-400 pb-2">
            <p className="font-bold text-sm uppercase">
              {businessDetails?.name || companyName || "Electrical Shop"}
            </p>
            {businessDetails?.address && <p>{businessDetails.address}</p>}
            {businessDetails?.phone && <p>Tel: {businessDetails.phone}</p>}
            {businessDetails?.tin && <p>GRA TIN: {businessDetails.tin}</p>}
          </div>

          <div className="flex justify-between text-[11px]">
            <span>Receipt: {sale.receiptNo || sale.id}</span>
            <span>{sale.date}</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>Cashier: {sale.cashierName || "Staff"}</span>
            <span>Pay: {sale.method}</span>
          </div>
          {sale.momoReference && (
            <p className="text-[11px]">MoMo Ref: {sale.momoReference}</p>
          )}
          {(sale.customerName || sale.contractorName) && (
            <p className="text-[11px]">
              Client: {sale.customerName || sale.contractorName}
              {sale.customerPhone ? ` (${sale.customerPhone})` : ""}
            </p>
          )}

          <table className="w-full border-t border-b border-dashed border-gray-400 py-1 text-[11px]">
            <thead>
              <tr className="text-left border-b border-gray-200">
                <th className="py-1">Item / Warranty</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {(sale.items || []).map((item, idx) => (
                <tr key={`${item.productId}-${item.unitMode}-${idx}`}>
                  <td className="py-1 pr-1">
                    <span className="font-semibold">{item.name}</span>
                    {item.spec && (
                      <span className="block text-[9px] text-gray-500">
                        {item.spec}
                      </span>
                    )}
                    <span className="block text-[9px] text-gray-500">
                      {item.unitLabel} @ {fmt(item.unitPrice)}
                    </span>
                    {item.serialNumber && (
                      <span className="block text-[9px]">
                        S/N: {item.serialNumber}
                      </span>
                    )}
                    {item.warrantyUntil && (
                      <span className="block text-[9px] text-emerald-700">
                        Warranty until: {item.warrantyUntil}
                      </span>
                    )}
                  </td>
                  <td className="py-1 text-right align-top">{item.qty}</td>
                  <td className="py-1 text-right align-top">
                    {fmt(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{fmtGHS(sale.subtotal)}</span>
            </div>
            {Number(sale.discount) > 0 && (
              <div className="flex justify-between">
                <span>Discount</span>
                <span>-{fmtGHS(sale.discount)}</span>
              </div>
            )}
            {Number(sale.taxAmount) > 0 && (
              <div className="flex justify-between">
                <span>VAT / Levy ({sale.taxRatePercent}%)</span>
                <span>{fmtGHS(sale.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm border-t border-dashed border-gray-400 pt-1">
              <span>TOTAL</span>
              <span>{fmtGHS(sale.totalAmount)}</span>
            </div>
            {Number(sale.cashAmount) > 0 && (
              <div className="flex justify-between">
                <span>Cash Paid</span>
                <span>{fmtGHS(sale.cashAmount)}</span>
              </div>
            )}
            {sale.cashTendered !== undefined && (
              <>
                <div className="flex justify-between"><span>Cash Received</span><span>{fmtGHS(sale.cashTendered)}</span></div>
                {Number(sale.changeDue) > 0 && <div className="flex justify-between font-semibold"><span>Change</span><span>{fmtGHS(sale.changeDue)}</span></div>}
              </>
            )}
            {Number(sale.momoAmount) > 0 && (
              <div className="flex justify-between">
                <span>MoMo Paid</span>
                <span>{fmtGHS(sale.momoAmount)}</span>
              </div>
            )}
            {Number(sale.balanceDue) > 0 && (
              <div className="flex justify-between font-bold text-red-700">
                <span>Credit Balance Due</span>
                <span>{fmtGHS(sale.balanceDue)}</span>
              </div>
            )}
          </div>

          <p className="text-center text-[10px] pt-2 border-t border-dashed border-gray-400">
            {receiptFooter ||
              "Keep receipt for warranty claims. Goods tested before dispatch."}
          </p>
        </div>

        <div className="flex gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary flex-1"
          >
            <Printer size={15} /> Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#DDE3DA] text-sm font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
});
