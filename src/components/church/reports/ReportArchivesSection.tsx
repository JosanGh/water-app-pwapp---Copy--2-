
import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  getChurchBranches,
  type ChurchBranch,
} from "../services/churchMembers";

import { getChurchRoleMinistries } from "../services/churchRoles";

import {
  getChurchReportArchives,
  getChurchReportArchiveById,
  type ChurchReportArchive,
  type ChurchReportType,
} from "../services/churchReportArchives";
import { loadChurchProfile, type ChurchProfile } from "../services/churchSettings";

// ------------------------------------------------------
// Types
// ------------------------------------------------------

type Props = {
  organizationId?: string;
  showToast?: (message: string, type?: string) => void;
};

// ------------------------------------------------------
// Helpers
// ------------------------------------------------------

function formatDate(value: string): string {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getReportTypeLabel(type: ChurchReportType): string {
  switch (type) {
    case "statistical":
      return "Statistical Report";
    case "comprehensive":
      return "Comprehensive Report";
    case "custom":
      return "Custom Report";
    default:
      return "Report";
  }
}

function formatCreatedAt(value: string): string {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}


function formatFieldLabel(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function renderReportValue(
  value: unknown,
  fieldName = "",
): React.ReactNode {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return value.toLocaleString();
  }

  if (typeof value === "string") {
    if (!value.trim()) return null;

    if (
      /date/i.test(fieldName) &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return formatDate(value);
    }

    if (
      /savedAt|createdAt|updatedAt/i.test(fieldName)
    ) {
      return formatCreatedAt(value);
    }

    return value;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return null;

    if (value.every((item) => typeof item === "string")) {
      return (
        <ul className="ml-5 list-disc space-y-1">
          {value.map((item, index) => (
            <li key={`${fieldName}-${index}`}>
              {renderReportValue(item)}
            </li>
          ))}
        </ul>
      );
    }

    return (
      <div className="space-y-4">
        {value.map((item, index) => (
          <div
            key={`${fieldName}-${index}`}
            className="rounded-lg border border-gray-200 p-4"
          >
            {renderReportValue(item, fieldName)}
          </div>
        ))}
      </div>
    );
  }

  if (isRecord(value)) {
    // Generated report sections have their own headings and content.
    if (
      typeof value.title === "string" &&
      "content" in value
    ) {
      return (
        <section className="space-y-2">
          <h5 className="font-semibold text-gray-900">
            {value.title}
          </h5>
          <div className="text-sm leading-7 text-gray-700">
            {renderReportValue(value.content, "content")}
          </div>
        </section>
      );
    }

    const entries = Object.entries(value).filter(
      ([, item]) =>
        item !== null &&
        item !== undefined &&
        item !== "",
    );

    if (entries.length === 0) return null;

    return (
      <div className="space-y-3">
        {entries.map(([key, item]) => (
          <div key={key} className="min-w-0">
            <h6 className="mb-1 text-sm font-semibold text-gray-800">
              {formatFieldLabel(key)}
            </h6>
            <div className="text-sm leading-7 text-gray-700">
              {renderReportValue(item, key)}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return String(value);
}


// ------------------------------------------------------
// Component
// ------------------------------------------------------

export default function ReportArchivesSection({
  organizationId,
  showToast,
}: Props) {
  const [churchProfile, setChurchProfile] = useState<ChurchProfile | null>(null);
  useEffect(() => {
    let active = true;
    if (!organizationId) return () => { active = false; };
    void loadChurchProfile(organizationId).then((profile) => {
      if (active) setChurchProfile(profile);
    }).catch((error) => console.error("Unable to load Church report details:", error));
    return () => { active = false; };
  }, [organizationId]);
  const printRef = React.useRef<HTMLDivElement>(null);
  const [archives, setArchives] = useState<ChurchReportArchive[]>([]);
  const [branches, setBranches] = useState<ChurchBranch[]>([]);
  const [ministries, setMinistries] = useState<
    Awaited<ReturnType<typeof getChurchRoleMinistries>>
  >([]);

  const [searchTerm, setSearchTerm] = useState("");
  const [branchId, setBranchId] = useState("all");
  const [ministryId, setMinistryId] = useState("all");
  const [reportType, setReportType] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingArchives, setLoadingArchives] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [selectedArchive, setSelectedArchive] =
    useState<ChurchReportArchive | null>(null);

  const [error, setError] = useState("");

  // ----------------------------------------------------
  // Load branch and ministry options
  // ----------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      if (!organizationId) {
        setBranches([]);
        setMinistries([]);
        setLoadingOptions(false);
        return;
      }

      setLoadingOptions(true);

      try {
        const [branchResults, ministryResults] = await Promise.all([
          getChurchBranches(organizationId),
          getChurchRoleMinistries(organizationId),
        ]);

        if (cancelled) return;

        setBranches(branchResults);
        setMinistries(ministryResults);
      } catch (err) {
        if (cancelled) return;

        const message =
          err instanceof Error
            ? err.message
            : "Unable to load archive filters.";

        setError(message);
        showToast?.(message, "error");
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }

    void loadOptions();

    return () => {
      cancelled = true;
    };
  }, [organizationId, showToast]);

  // ----------------------------------------------------
  // Load archived reports
  // ----------------------------------------------------

  const loadArchives = useCallback(async () => {
    if (!organizationId) {
      setArchives([]);
      setLoadingArchives(false);
      return;
    }

    setLoadingArchives(true);
    setError("");

    try {
      const results = await getChurchReportArchives(organizationId, {
        branchId: branchId === "all" ? undefined : branchId,
        ministryId: ministryId === "all" ? undefined : ministryId,
        reportType:
          reportType === "all"
            ? undefined
            : (reportType as ChurchReportType),
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });

      setArchives(results);

      setSelectedArchive((current) => {
        if (!current) return null;

        return results.find((item) => item.id === current.id) ?? null;
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to load archived reports.";

      setArchives([]);
      setSelectedArchive(null);
      setError(message);
      showToast?.(message, "error");
    } finally {
      setLoadingArchives(false);
    }
  }, [
    organizationId,
    branchId,
    ministryId,
    reportType,
    startDate,
    endDate,
    showToast,
  ]);

  useEffect(() => {
    void loadArchives();
  }, [loadArchives]);

  // ----------------------------------------------------
  // Search
  // ----------------------------------------------------

  const filteredArchives = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    if (!term) return archives;

    return archives.filter((archive) =>
      archive.title.toLowerCase().includes(term),
    );
  }, [archives, searchTerm]);

  // ----------------------------------------------------
  // Open an archived report
  // ----------------------------------------------------

  const openArchive = useCallback(
    async (archiveId: string) => {
      if (!organizationId) return;

      setLoadingDetails(true);
      setError("");

      try {
        const archive = await getChurchReportArchiveById(
          organizationId,
          archiveId,
        );

        setSelectedArchive(archive);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to open the archived report.";

        setError(message);
        showToast?.(message, "error");
      } finally {
        setLoadingDetails(false);
      }
    },
    [organizationId, showToast],
  );

  // ----------------------------------------------------
  // Reset filters
  // ----------------------------------------------------

  function resetFilters() {
    setSearchTerm("");
    setBranchId("all");
    setMinistryId("all");
    setReportType("all");
    setStartDate("");
    setEndDate("");
    setSelectedArchive(null);
  }

  // ----------------------------------------------------
  // Organizational labels
  // ----------------------------------------------------

  function getScopeLabel(archive: ChurchReportArchive): string {
    if (!archive.branch_id) {
      return "Whole Church";
    }

    const branchName =
      branches.find((branch) => branch.id === archive.branch_id)?.name ??
      "Branch";

    if (!archive.ministry_id) {
      return branchName;
    }

    const ministryName =
      ministries.find(
        (ministry) => ministry.id === archive.ministry_id,
      )?.name ?? "Ministry";

    return `${branchName} · ${ministryName}`;
  }

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------

  if (!organizationId) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <p className="text-sm text-amber-800">
          A Church organization is required to view report archives.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Report Archives
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Find and reopen previously saved Church reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadArchives()}
          disabled={loadingArchives}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          {loadingArchives ? "Refreshing..." : "Refresh Archives"}
        </button>
      </div>

      {/* Filters */}

      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="font-semibold text-gray-900">
            Find Archived Reports
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            Filter by title, report type, organizational scope or reporting
            period.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Search by report title
          </label>
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Enter report title..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(event) => setReportType(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Report Types</option>
              <option value="statistical">Statistical</option>
              <option value="comprehensive">Comprehensive</option>
              <option value="custom">Custom</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Branch
            </label>
            <select
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setMinistryId("all");
              }}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Accessible Branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Ministry
            </label>
            <select
              value={ministryId}
              onChange={(event) => setMinistryId(event.target.value)}
              disabled={loadingOptions}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Accessible Ministries</option>
              {ministries.map((ministry) => (
                <option key={ministry.id} value={ministry.id}>
                  {ministry.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Period starts on/after
            </label>
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Period ends on/before
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={() => void loadArchives()}
            disabled={loadingArchives}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            Apply Filters
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Reset Filters
          </button>

          <span className="text-xs text-gray-500">
            {filteredArchives.length} archived report
            {filteredArchives.length === 1 ? "" : "s"} found
          </span>
        </div>
      </div>

      {/* Error */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Archive list */}

      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 p-4">
          <h3 className="font-semibold text-gray-900">
            Saved Reports
          </h3>
        </div>

        {loadingArchives ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Loading archived reports...
          </div>
        ) : filteredArchives.length === 0 ? (
          <div className="p-8 text-center">
            <h4 className="font-semibold text-gray-800">
              No archived reports found
            </h4>
            <p className="mt-2 text-sm text-gray-500">
              Saved reports will appear here once they are added to the
              archive.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredArchives.map((archive) => (
              <div
                key={archive.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <h4 className="font-semibold text-gray-900">
                    {archive.title}
                  </h4>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                    <span>{getReportTypeLabel(archive.report_type)}</span>
                    <span>{getScopeLabel(archive)}</span>
                    <span>
                      {formatDate(archive.reporting_start_date)} –{" "}
                      {formatDate(archive.reporting_end_date)}
                    </span>
                    <span>
                      Archived: {formatCreatedAt(archive.created_at)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void openArchive(archive.id)}
                  disabled={loadingDetails}
                  className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Open Report
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected report */}

      {loadingDetails && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
          Opening archived report...
        </div>
      )}

      {!loadingDetails && selectedArchive && (
        <div
          ref={printRef}
          className="archive-print-area space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center gap-4 border-b border-gray-200 pb-4">
            {churchProfile?.logo_url && <img src={churchProfile.logo_url} alt="Church logo" className="h-16 w-16 object-contain" />}
            <div>
              <h2 className="text-xl font-bold text-gray-900">{churchProfile?.name || "Church"}</h2>
              <p className="text-sm text-gray-600">{[churchProfile?.address, churchProfile?.city, churchProfile?.region, churchProfile?.country].filter(Boolean).join(", ")}</p>
              <p className="text-sm text-gray-600">{[churchProfile?.phone, churchProfile?.email, churchProfile?.website].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Archived Church Report
              </p>
              <h3 className="mt-2 text-xl font-bold text-gray-900">
                {selectedArchive.title}
              </h3>

              <div className="mt-3 space-y-1 text-sm text-gray-600">
                <p>
                  <strong>Type:</strong>{" "}
                  {getReportTypeLabel(selectedArchive.report_type)}
                </p>
                <p>
                  <strong>Scope:</strong>{" "}
                  {getScopeLabel(selectedArchive)}
                </p>
                <p>
                  <strong>Reporting period:</strong>{" "}
                  {formatDate(selectedArchive.reporting_start_date)} to{" "}
                  {formatDate(selectedArchive.reporting_end_date)}
                </p>
                <p>
                  <strong>Archived:</strong>{" "}
                  {formatCreatedAt(selectedArchive.created_at)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedArchive(null)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Close Report
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Print / Save PDF
            </button>
          </div>

          
          <div className="space-y-5">
            <h4 className="border-b border-gray-200 pb-2 text-lg font-bold text-gray-900">
              Saved Report Contents
            </h4>

            <div className="space-y-5 text-sm leading-7 text-gray-700">
              {renderReportValue(selectedArchive.report_content)}
            </div>
          </div>


          
          {Object.keys(selectedArchive.metadata || {}).length > 0 && (
            <div className="space-y-3 border-t border-gray-200 pt-4">
              <h4 className="font-semibold text-gray-900">
                Report Information
              </h4>

              <div className="rounded-lg bg-gray-50 p-4">
                {renderReportValue(selectedArchive.metadata)}
              </div>
            </div>
          )}
        </div>
      )}
      <style>{`
        @page {
          size: A4 portrait;
          margin: 18mm 15mm;
        }

        @media print {
          body {
            background: white !important;
            color: #111827 !important;
            font-size: 11pt !important;
          }

          body * {
            visibility: hidden !important;
          }

          .archive-print-area,
          .archive-print-area * {
            visibility: visible !important;
          }

          .archive-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: white !important;
            color: #111827 !important;
          }

          .archive-print-area h3 {
            font-size: 20pt !important;
            margin-bottom: 12pt !important;
          }

          .archive-print-area h4 {
            font-size: 14pt !important;
            margin-top: 14pt !important;
            margin-bottom: 8pt !important;
            break-after: avoid;
          }

          .archive-print-area h5,
          .archive-print-area h6 {
            break-after: avoid;
          }

          .archive-print-area p,
          .archive-print-area li {
            font-size: 10.5pt !important;
            line-height: 1.6 !important;
          }

          .archive-print-area section,
          .archive-print-area .rounded-lg {
            break-inside: avoid;
          }

          .archive-print-area button {
            display: none !important;
          }

          .archive-print-area .bg-gray-50 {
            background: white !important;
          }

          .archive-print-area .border {
            border-color: #d1d5db !important;
          }
        }
      `}</style>
    </div>
  );
}
