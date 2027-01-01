import { useState } from "react";
import { exportWorkspaceData } from "../../lib/supabaseClient";

function flattenFields(value, prefix = "", output = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    if (prefix) output[prefix] = value;
    return output;
  }

  for (const [key, child] of Object.entries(value)) {
    const field = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      flattenFields(child, field, output);
    } else if (Array.isArray(child)) {
      output[field] = JSON.stringify(child);
    } else {
      output[field] = child;
    }
  }
  return output;
}

function makeCsvRows(exportData) {
  const rows = [];
  const organization = exportData.organization || {};
  rows.push({
    record_type: "workspace",
    collection: "workspace",
    organization_id: organization.id || "",
    workspace_name: organization.name || "",
    product_id: organization.product_id || "",
    exported_at: exportData.exported_at || "",
  });

  for (const member of exportData.memberships || []) {
    rows.push({
      record_type: "workspace_member",
      collection: "workspace_members",
      ...flattenFields(member),
    });
  }

  for (const record of exportData.organization_records || []) {
    rows.push({
      record_type: "workspace_record",
      collection: record.collection || "",
      record_id: record.record_id || "",
      created_by: record.created_by || "",
      updated_by: record.updated_by || "",
      created_at: record.created_at || "",
      updated_at: record.updated_at || "",
      ...flattenFields(record.data, "data"),
    });
  }

  for (const [table, records] of Object.entries(exportData.church_tables || {})) {
    for (const record of records || []) {
      rows.push({
        record_type: "church_record",
        collection: table,
        record_id: record.id || record.record_id || "",
        ...flattenFields(record, "data"),
      });
    }
  }

  return rows;
}

function createCsv(exportData) {
  const rows = makeCsvRows(exportData);
  const preferredColumns = [
    "record_type", "collection", "record_id", "organization_id",
    "workspace_name", "product_id", "user_id", "full_name", "role",
    "created_by", "updated_by", "created_at", "updated_at", "exported_at",
  ];
  const foundColumns = new Set(rows.flatMap((row) => Object.keys(row)));
  const columns = [
    ...preferredColumns.filter((column) => foundColumns.has(column)),
    ...[...foundColumns].filter((column) => !preferredColumns.includes(column)).sort(),
  ];
  const escapeCell = (value) => {
    if (value === null || value === undefined) return "";
    let text = typeof value === "string" ? value : String(value);
    let index = 0;
    while (index < text.length) {
      const code = text.charCodeAt(index);
      if (code > 0x1f && code !== 0x7f && !/\s/.test(text[index])) break;
      index += 1;
    }
    if (index < text.length && "=+@-".includes(text[index])) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return `\uFEFF${[columns, ...rows.map((row) => columns.map((column) => row[column] ?? ""))]
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n")}`;
}

function downloadFile(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WorkspaceDataExportButton({
  organization,
  role,
  terminationStatus = null,
  showToast,
}) {
  const [busy, setBusy] = useState(false);
  const normalizedRole = String(role || "").toLowerCase();
  if (!organization?.id || !["owner", "admin", "manager"].includes(normalizedRole)) {
    return null;
  }

  const terminated = Boolean(terminationStatus?.isTerminated);
  const deadline = terminationStatus?.exportAccessUntil
    ? new Date(terminationStatus.exportAccessUntil).getTime()
    : null;
  const exportAllowed = !terminated || (
    terminationStatus?.exportAllowed && deadline !== null && deadline > Date.now()
  );
  if (!exportAllowed) return null;

  const download = async (format) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await exportWorkspaceData(organization.id, organization.productId);
      const date = new Date().toISOString().slice(0, 10);
      if (format === "csv") {
        downloadFile(
          createCsv(data),
          "text/csv;charset=utf-8",
          `workspace-${organization.id}-${date}.csv`,
        );
        showToast?.("Spreadsheet-ready CSV export downloaded.");
      } else {
        downloadFile(
          JSON.stringify(data, null, 2),
          "application/json;charset=utf-8",
          `workspace-${organization.id}-${date}.json`,
        );
        showToast?.("Complete JSON backup downloaded.");
      }
    } catch (error) {
      showToast?.(error.message || "Could not export workspace data.", "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => download("csv")}
        disabled={busy}
        className="inline-flex items-center justify-center rounded-lg bg-[#0B3B45] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12505C] disabled:opacity-50"
      >
        {busy ? "Preparing export…" : "Download spreadsheet (CSV)"}
      </button>
      <button
        type="button"
        onClick={() => download("json")}
        disabled={busy}
        className="inline-flex items-center justify-center rounded-lg border border-[#1C8C9E] px-4 py-2 text-sm font-semibold text-[#0B3B45] hover:bg-[#EAF3F1] disabled:opacity-50 dark:text-cyan-200 dark:hover:bg-[#1C2C33]"
      >
        Download complete backup (JSON)
      </button>
    </div>
  );
}
