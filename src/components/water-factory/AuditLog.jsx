import React, { useMemo, useState } from "react";
import { Printer, RotateCcw } from "lucide-react";

export function AuditLog({ data = {}, mutate, showToast }) {
  const [confirmReset, setConfirmReset] = useState(false);

  const logs = useMemo(() => {
    const rawLogs = data?.auditLog || [];
    return [...rawLogs].sort((a, b) => {
      const timeA = new Date(a?.ts || 0).getTime();
      const timeB = new Date(b?.ts || 0).getTime();
      return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
    });
  }, [data?.auditLog]);

  const handleResetAuditLog = () => {
    mutate(
      (prev) => ({
        ...prev,
        auditLog: [],
      }),
      "Reset Audit Log",
      "Cleared all system audit log entries",
    );
    setConfirmReset(false);
    showToast("Audit log cleared successfully!");
  };

  const handlePrintAuditLog = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-display font-800 text-2xl text-[#0B3B45]">
            System Audit Trail
          </p>
          <p className="text-sm text-[#5B6B68]">
            Track all operational actions, data updates, and security events.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handlePrintAuditLog}
            className="btn-primary py-1.5 px-3 text-xs bg-[#1C8C9E]"
          >
            <Printer size={14} /> Print Audit Log
          </button>
          {confirmReset ? (
            <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-semibold text-red-800">
                Clear all logs?
              </span>
              <button
                type="button"
                onClick={handleResetAuditLog}
                className="px-2 py-1 rounded-lg bg-[#C4472F] text-white text-[11px] font-bold hover:bg-red-800"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg border border-gray-300 text-[11px] font-semibold text-gray-700"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="btn-primary py-1.5 px-3 text-xs bg-[#C4472F] hover:bg-red-800"
            >
              <RotateCcw size={14} /> Reset Audit Log
            </button>
          )}
        </div>
      </div>

      <div
        id="printable-area"
        className="bg-white p-5 rounded-2xl border border-[#DDE3DA] overflow-x-auto"
      >
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] text-left">
              <th className="p-2">Timestamp</th>
              <th className="p-2">User</th>
              <th className="p-2">Role</th>
              <th className="p-2">Action</th>
              <th className="p-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan="5" className="p-4 text-center text-gray-400">
                  No audit logs recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log, idx) => {
                const parsedMs = log?.ts ? new Date(log.ts).getTime() : NaN;
                const tsLabel = Number.isFinite(parsedMs)
                  ? new Date(parsedMs).toLocaleString()
                  : log?.ts || "—";
                return (
                  <tr key={log.id || idx} className="border-t">
                    <td className="p-2 font-mono text-gray-500">{tsLabel}</td>
                    <td className="p-2 font-semibold text-[#0B3B45]">
                      {log.user}
                    </td>
                    <td className="p-2 uppercase text-[10px] font-mono">
                      {log.role}
                    </td>
                    <td className="p-2 font-bold text-blue-900">
                      {log.action}
                    </td>
                    <td className="p-2 text-gray-600">{log.detail}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
