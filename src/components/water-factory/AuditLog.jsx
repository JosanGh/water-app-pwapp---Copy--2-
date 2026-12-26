import { memo, useMemo, useState } from "react";
import {
  Printer,
  RotateCcw,
  Search,
  ArrowUpDown,
  Download,
} from "lucide-react";

const TIMESTAMP_FORMATTER = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const AuditRow = memo(function AuditRow({ log }) {
  return (
    <tr className="border-t border-[#EDEFEA] dark:border-[#24363D] hover:bg-[#F7F8F5]/60 dark:hover:bg-[#192A30]/50">
      <td className="p-2.5 font-mono text-gray-500 dark:text-gray-400 whitespace-nowrap">
        {log.tsLabel}
      </td>
      <td className="p-2.5 font-semibold text-[#0B3B45] dark:text-gray-100">
        {log.user || "System"}
      </td>
      <td className="p-2.5 uppercase text-[10px] font-mono text-[#5B6B68] dark:text-[#9BB0AE]">
        {log.role || "—"}
      </td>
      <td className="p-2.5 font-bold text-blue-900 dark:text-sky-300">
        {log.action || "—"}
      </td>
      <td className="p-2.5 text-gray-600 dark:text-gray-300">
        {log.detail || "—"}
      </td>
    </tr>
  );
});

export function AuditLog({ data = {}, session = {}, mutate, showToast }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const currentRole = String(session?.role || "").trim().toLowerCase();
  const isOwner = currentRole === "owner";

  const currentUserId = String(
    session?.id || session?.userId || session?.authUserId || "",
  ).trim();
  const currentUserName = String(session?.name || "").trim().toLowerCase();

  const scopedLogs = useMemo(() => {
    const rawLogs = Array.isArray(data?.auditLog) ? data.auditLog : [];
    if (isOwner) return rawLogs;

    return rawLogs.filter((log) => {
      const actorId = String(
        log?.userId ||
          log?.actorId ||
          log?.recordedByUserId ||
          log?.createdBy ||
          log?.created_by ||
          "",
      ).trim();

      if (actorId && currentUserId) {
        return actorId === currentUserId;
      }

      const actorName = String(log?.user || log?.actor || "")
        .trim()
        .toLowerCase();
      const actorRole = String(log?.role || "").trim().toLowerCase();

      return (
        Boolean(currentUserName && actorName === currentUserName) &&
        (!currentRole || !actorRole || actorRole === currentRole)
      );
    });
  }, [data?.auditLog, isOwner, currentUserId, currentUserName, currentRole]);

  const normalizedLogs = useMemo(() => {
    return scopedLogs.map((log, index) => {
      const parsedMs = log?.ts ? Date.parse(log.ts) : NaN;
      const validMs = Number.isFinite(parsedMs) ? parsedMs : 0;
      const tsLabel = Number.isFinite(parsedMs)
        ? TIMESTAMP_FORMATTER.format(parsedMs)
        : log?.ts || "—";
      const searchBlob = `${log?.user || ""} ${log?.role || ""} ${log?.action || ""} ${log?.detail || ""}`.toLowerCase();
      return {
        ...log,
        _key: log?.id || `${validMs}-${index}`,
        _ms: validMs,
        tsLabel,
        _search: searchBlob,
      };
    });
  }, [scopedLogs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = normalizedLogs.filter((log) => {
      if (
        isOwner &&
        roleFilter !== "all" &&
        String(log.role || "").toLowerCase() !== roleFilter
      ) {
        return false;
      }
      if (q && !log._search.includes(q)) return false;
      return true;
    });
    list.sort((a, b) => (sortDesc ? b._ms - a._ms : a._ms - b._ms));
    return list;
  }, [normalizedLogs, query, roleFilter, sortDesc, isOwner]);

  const totalPages =
    pageSize === "all"
      ? 1
      : Math.max(1, Math.ceil(filteredLogs.length / Number(pageSize)));
  const safePage = Math.min(page, totalPages);

  const visibleLogs = useMemo(() => {
    if (pageSize === "all") return filteredLogs;
    const size = Number(pageSize);
    const start = (safePage - 1) * size;
    return filteredLogs.slice(start, start + size);
  }, [filteredLogs, pageSize, safePage]);

  const handleResetAuditLog = () => {
    if (!isOwner) {
      showToast("Only the organization owner can reset the audit log.", "warn");
      setConfirmReset(false);
      return;
    }
    if (normalizedLogs.length === 0) {
      setConfirmReset(false);
      return;
    }
    mutate(
      (prev) => ({
        ...prev,
        auditLog: [],
      }),
      "Reset Audit Log",
      "Cleared all system audit log entries",
    );
    setConfirmReset(false);
    setPage(1);
    showToast("Audit log cleared successfully!");
  };

  const handleExportCsv = () => {
    if (!filteredLogs.length) {
      showToast("No matching audit logs to export.", "warn");
      return;
    }
    const esc = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["Timestamp", "User", "Role", "Action", "Details"].map(esc).join(","),
      ...filteredLogs.map((log) =>
        [log.ts || log.tsLabel, log.user || "System", log.role || "", log.action || "", log.detail || ""]
          .map(esc)
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Audit log CSV downloaded.");
  };

  if (!isOwner) {
    return (
      <div className="bg-white dark:bg-[#132025] p-6 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] space-y-2">
        <h2 className="font-bold text-lg text-[#0B3B45] dark:text-gray-100">
          Access restricted
        </h2>
        <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
          Only the organization owner can view or manage the audit log.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-display font-extrabold text-2xl text-[#0B3B45] dark:text-gray-100">
            {isOwner ? "System Audit Trail" : "My Audit Trail"}
          </p>
          <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
            {isOwner
              ? "Track all operational actions, data updates, and security events."
              : "Showing actions recorded under your account."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="btn-primary py-1.5 px-3 text-xs bg-[#2A6E4A]"
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary py-1.5 px-3 text-xs bg-[#1C8C9E]"
          >
            <Printer size={14} /> Print Audit Log
          </button>
          {isOwner &&
            (confirmReset ? (
              <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-2.5 py-1 rounded-xl">
                <span className="text-[11px] font-semibold text-red-800 dark:text-red-200">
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
                  className="px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 text-[11px] font-semibold text-gray-700 dark:text-gray-200"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={normalizedLogs.length === 0}
                onClick={() => setConfirmReset(true)}
                className="btn-primary py-1.5 px-3 text-xs bg-[#C4472F] hover:bg-red-800"
              >
                <RotateCcw size={14} /> Reset Audit Log
              </button>
            ))}
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="bg-white dark:bg-[#132025] p-3.5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] flex flex-wrap items-center gap-2 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search user, action, or details..."
            className="inp pl-8"
          />
        </div>
        {isOwner && (
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="inp w-auto"
          >
            <option value="all">All Roles</option>
            <option value="owner">Owner</option>
            <option value="manager">Manager</option>
            <option value="cashier">Cashier</option>
            <option value="driver">Driver</option>
          </select>
        )}
        <button
          type="button"
          onClick={() => setSortDesc((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] text-xs font-semibold text-[#0B3B45] dark:text-gray-100 hover:bg-[#F7F8F5] dark:hover:bg-[#192A30]"
        >
          <ArrowUpDown size={14} />
          {sortDesc ? "Newest First" : "Oldest First"}
        </button>
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(e.target.value === "all" ? "all" : Number(e.target.value));
            setPage(1);
          }}
          className="inp w-auto"
          aria-label="Rows per page"
        >
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
          <option value="all">Show All</option>
        </select>
      </div>

      <div
        id="printable-area"
        className="bg-white dark:bg-[#132025] p-5 rounded-2xl border border-[#DDE3DA] dark:border-[#24363D] overflow-x-auto"
      >
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#F7F8F5] dark:bg-[#0B1417] text-left text-[#0B3B45] dark:text-gray-200">
              <th className="p-2.5">Timestamp</th>
              <th className="p-2.5">User</th>
              <th className="p-2.5">Role</th>
              <th className="p-2.5">Action</th>
              <th className="p-2.5">Details</th>
            </tr>
          </thead>
          <tbody>
            {visibleLogs.length === 0 ? (
              <tr>
                <td colSpan="5" className="p-6 text-center text-gray-400">
                  {normalizedLogs.length === 0
                    ? isOwner
                      ? "No audit logs recorded yet."
                      : "No audit logs recorded for your account yet."
                    : "No audit logs match the current filter."}
                </td>
              </tr>
            ) : (
              visibleLogs.map((log) => <AuditRow key={log._key} log={log} />)
            )}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#EDEFEA] dark:border-[#24363D] text-xs no-print">
            <span className="text-[#5B6B68] dark:text-[#9BB0AE]">
              Showing {visibleLogs.length} of {filteredLogs.length} entries (Page{" "}
              {safePage} of {totalPages})
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-[#DDE3DA] dark:border-[#24363D] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-[#DDE3DA] dark:border-[#24363D] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
