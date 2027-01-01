import { createClient } from "@supabase/supabase-js";
import { getProduct, PRODUCTS } from "../config/products";
import {
  idbDeletePrefix,
  idbEntriesByPrefix,
  idbGet,
  idbQueueDelete,
  idbQueueList,
  idbQueueSet,
  idbSet,
} from "./indexedDb.js";

const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || "";
const SUPABASE_READ_CACHE_PREFIX = "supabase-read-cache:";
const CHURCH_WRITE_QUEUE_PREFIX = "church-write:";
export const CHURCH_WRITE_QUEUE_EVENT = "church-write-queue-change";
const CHURCH_WRITE_TABLES = new Set([
  "church_activities",
  "church_activity_settings",
  "church_attendance_records",
  "church_attendance_sessions",
  "church_attendance_settings",
  "church_backslider_followups",
  "church_backsliders",
  "church_evangelism_settings",
  "church_finance_accounts",
  "church_finance_categories",
  "church_finance_currencies",
  "church_finance_funds",
  "church_finance_settings",
  "church_general_settings",
  "church_members",
  "church_membership_settings",
  "church_report_archives",
  "church_reporting_settings",
  "church_role_permissions",
  "church_soul_followups",
  "church_souls_won",
  "church_structure_settings",
  "church_testimonies",
]);
const CHURCH_INSERT_CONFLICT_KEYS = {
  church_activities: "id",
  church_attendance_records: "id",
  church_attendance_sessions: "id",
  church_backslider_followups: "id",
  church_backsliders: "id",
  church_finance_accounts: "id",
  church_finance_categories: "id",
  church_finance_currencies: "id",
  church_finance_funds: "id",
  church_members: "id",
  church_report_archives: "id",
  church_soul_followups: "id",
  church_souls_won: "id",
  church_testimonies: "id",
};

function dispatchChurchWriteQueueChange(detail = {}) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHURCH_WRITE_QUEUE_EVENT, { detail }));
  }
}

function uuid() {
  if (typeof crypto?.randomUUID !== "function") {
    throw new Error("Secure random IDs are unavailable; this write cannot be queued.");
  }
  return crypto.randomUUID();
}

function parseOrganizationFilter(url) {
  const value = new URL(url).searchParams.get("organization_id");
  const match = value?.match(/^eq\.([0-9a-f-]{36})$/i);
  return match?.[1] || null;
}

function matchesChurchReadUrl(urlString, row) {
  const url = new URL(urlString);
  for (const [key, filter] of url.searchParams) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    if (filter.startsWith("eq.")) {
      if (String(row?.[key]) !== filter.slice(3)) return false;
    } else if (filter === "is.null") {
      if (row?.[key] != null) return false;
    } else if (filter.startsWith("is.")) {
      if (String(row?.[key]) !== filter.slice(3)) return false;
    } else {
      return false;
    }
  }
  return true;
}

function canEvaluateChurchReadUrl(urlString) {
  const url = new URL(urlString);
  for (const [key, filter] of url.searchParams) {
    if (key === "select") continue;
    if (key === "order") continue;
    if (["limit", "offset"].includes(key)) return false;
    if (!filter.startsWith("eq.") && !filter.startsWith("is.")) return false;
  }
  return true;
}

function getChurchRowId(urlString) {
  const value = new URL(urlString).searchParams.get("id");
  const match = value?.match(/^eq\.(.+)$/);
  return match?.[1] || null;
}

async function findCachedChurchRow(userId, table, organizationId, recordId) {
  const entries = await idbEntriesByPrefix(
    `${SUPABASE_READ_CACHE_PREFIX}${userId}:`,
  );
  for (const entry of entries) {
    if (!entry.value?.url) continue;
    const url = new URL(entry.value.url);
    if (
      url.pathname !== `/rest/v1/${table}` ||
      url.searchParams.get("organization_id") !== `eq.${organizationId}`
    ) {
      continue;
    }

    try {
      const body = JSON.parse(entry.value.body);
      const rows = Array.isArray(body) ? body : body ? [body] : [];
      const row = rows.find((item) => String(item?.id) === String(recordId));
      if (row?.updated_at) return row;
    } catch {
      continue;
    }
  }
  return null;
}

function parseChurchMutationRows(record) {
  if (record.method !== "POST") return [];
  const parsed = JSON.parse(record.body);
  return Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
}

function findChurchRowIndex(rowList, conflictKeys, mutation) {
  return rowList.findIndex((row) =>
    conflictKeys.every(
      (key) =>
        String(row?.[key.trim()]) ===
        String(mutation?.[key.trim()]),
    ),
  );
}

function findChurchRowById(rowList, targetId) {
  return rowList.find((row) => String(row?.id) === String(targetId)) || {};
}

function applyChurchDeleteToCache(rowList, targetId) {
  const nextRows = rowList.filter(
    (row) => String(row?.id) !== String(targetId),
  );
  return { rows: nextRows, changed: nextRows.length !== rowList.length };
}

function applyChurchMutationToCache(
  record,
  rowList,
  readUrl,
  targetId,
  mutationRows,
) {
  const conflictKeys = (record.conflictKey || "id").split(",");
  const updates =
    record.method === "POST"
      ? mutationRows
      : [
          {
            ...findChurchRowById(rowList, targetId),
            ...JSON.parse(record.body),
            ...(targetId ? { id: targetId } : {}),
          },
        ];
  let changed = false;
  let representation = null;

  for (const mutation of updates) {
    const mutationId = String(mutation?.id ?? targetId ?? "");
    const hasConflictKey = conflictKeys.every(
      (key) => mutation?.[key.trim()] != null,
    );
    const index = findChurchRowIndex(rowList, conflictKeys, mutation);

    if (index >= 0) {
      const updatedRow = { ...rowList[index], ...mutation };
      if (matchesChurchReadUrl(readUrl, updatedRow)) {
        rowList[index] = updatedRow;
      } else {
        rowList.splice(index, 1);
      }
      changed = true;
      representation = updatedRow;
    } else if (
      record.method === "POST" &&
      hasConflictKey &&
      matchesChurchReadUrl(readUrl, mutation)
    ) {
      rowList.push(mutation);
      changed = true;
      representation = mutation;
    } else if (
      record.method === "PATCH" &&
      mutationId &&
      matchesChurchReadUrl(readUrl, mutation)
    ) {
      representation = mutation;
    }
  }

  return { changed, representation };
}

function selectChurchMutationRepresentation(
  record,
  representation,
  mutationRows,
  targetId,
) {
  if (representation) return representation;
  if (record.method === "POST") return mutationRows[0] || null;
  if (record.method === "PATCH") {
    return {
      ...JSON.parse(record.body),
      ...(targetId ? { id: targetId } : {}),
    };
  }
  return null;
}

async function updateCachedChurchReads(record) {
  const entries = await idbEntriesByPrefix(
    `${SUPABASE_READ_CACHE_PREFIX}${record.userId}:`,
  );
  const mutationRows = parseChurchMutationRows(record);
  const targetId = getChurchRowId(record.url);
  const recordPathname = new URL(record.url).pathname;
  let representation = null;

  for (const entry of entries) {
    if (!entry.value?.url) continue;
    const readUrl = new URL(entry.value.url);
    if (
      readUrl.pathname !== recordPathname ||
      readUrl.searchParams.get("organization_id") !==
        `eq.${record.organizationId}` ||
      !canEvaluateChurchReadUrl(entry.value.url)
    ) {
      continue;
    }

    let rows;
    try {
      rows = JSON.parse(entry.value.body);
    } catch {
      continue;
    }
    const wasArray = Array.isArray(rows);
    const rowList = wasArray ? rows : rows ? [rows] : [];
    let changed = false;

    if (record.method === "DELETE") {
      const result = applyChurchDeleteToCache(rowList, targetId);
      changed = result.changed;
      rows = wasArray ? result.rows : result.rows[0] || null;
    } else {
      const result = applyChurchMutationToCache(
        record,
        rowList,
        entry.value.url,
        targetId,
        mutationRows,
      );
      changed = result.changed;
      representation = result.representation || representation;
      rows = wasArray ? rowList : rowList[0] || null;
    }

    if (changed) {
      await idbSet(entry.key, {
        ...entry.value,
        body: JSON.stringify(rows),
        cachedAt: new Date().toISOString(),
      });
    }
  }

  return selectChurchMutationRepresentation(
    record,
    representation,
    mutationRows,
    targetId,
  );
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildChurchQueueRecord(
  request,
  userId,
  { organizationId, table, body, prepared, conflictKey, expectedUpdatedAt },
) {
  const storedHeaders = Array.from(prepared.headers.entries()).filter(
    ([name]) => !["authorization", "apikey"].includes(name.toLowerCase()),
  );

  return {
    request: prepared,
    record: {
      id: `${CHURCH_WRITE_QUEUE_PREFIX}${userId}:${uuid()}`,
      kind: "church-write",
      userId,
      organizationId,
      table,
      method: prepared.method,
      url: prepared.url,
      headers: storedHeaders,
      body,
      conflictKey,
      requiresMatch: true,
      expectedUpdatedAt,
      createdAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    },
  };
}

function prepareChurchRequest(url, request, headers, body) {
  return new Request(url, {
    method: request.method,
    headers,
    body: request.method === "DELETE" ? undefined : body,
    signal: request.signal,
  });
}

function buildChurchMutationResult(
  request,
  userId,
  url,
  { organizationId, table, headers, body, conflictKey, expectedUpdatedAt },
) {
  const prepared = prepareChurchRequest(url, request, headers, body);
  return buildChurchQueueRecord(request, userId, {
    organizationId,
    table,
    body,
    prepared,
    conflictKey,
    expectedUpdatedAt,
  });
}

function prepareChurchInsertRequest(
  request,
  userId,
  url,
  table,
  headers,
  body,
  organizationId,
) {
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return null;
  }

  const rows = Array.isArray(payload) ? payload : [payload];
  if (
    rows.length === 0 ||
    rows.some(
      (row) => !row || typeof row !== "object" || Array.isArray(row),
    )
  ) {
    return null;
  }

  organizationId ||= rows.find((row) => row?.organization_id)
    ?.organization_id;
  if (!organizationId || url.searchParams.has("on_conflict")) return null;

  const conflictKey = CHURCH_INSERT_CONFLICT_KEYS[table];
  if (!conflictKey) return null;

  for (const row of rows) {
    if (!row.id) row.id = uuid();
  }
  url.searchParams.set("on_conflict", conflictKey);

  const prefer = headers.get("prefer") || "";
  if (!prefer.includes("resolution=ignore-duplicates")) {
    headers.set(
      "prefer",
      [
        prefer
          .split(",")
          .map((item) => item.trim())
          .filter((item) => !item.startsWith("resolution="))
          .join(","),
        "resolution=ignore-duplicates",
      ]
        .filter(Boolean)
        .join(","),
    );
  }

  const nextBody = JSON.stringify(Array.isArray(payload) ? rows : rows[0]);
  return buildChurchMutationResult(request, userId, url, {
    organizationId,
    table,
    headers,
    body: nextBody,
    conflictKey,
    expectedUpdatedAt: null,
  });
}

async function prepareChurchUpdateRequest(
  request,
  userId,
  url,
  table,
  headers,
  body,
  organizationId,
) {
  const idFilter = url.searchParams.get("id");
  if (
    !organizationId ||
    !idFilter ||
    !/^eq\.[0-9a-f-]{36}$/i.test(idFilter)
  ) {
    return null;
  }

  const recordId = idFilter.slice(3);
  const cachedRow = await findCachedChurchRow(
    userId,
    table,
    organizationId,
    recordId,
  );
  if (!cachedRow?.updated_at) return null;

  url.searchParams.set("updated_at", `eq.${cachedRow.updated_at}`);
  const prefer = (headers.get("prefer") || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => !item.startsWith("return="));
  headers.set("prefer", [...prefer, "return=representation"].join(","));

  return buildChurchMutationResult(request, userId, url, {
    organizationId,
    table,
    headers,
    body,
    conflictKey: "id",
    expectedUpdatedAt: cachedRow.updated_at,
  });
}

async function prepareChurchMutationRequest(request, userId) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/rest/v1/")) return null;
  if (!["POST", "PATCH", "DELETE"].includes(request.method)) return null;

  const body = request.method === "DELETE" ? "" : await request.clone().text();
  const organizationId = parseOrganizationFilter(request.url);
  const headers = new Headers(request.headers);
  const table = decodeURIComponent(url.pathname.slice("/rest/v1/".length));
  if (!CHURCH_WRITE_TABLES.has(table)) return null;

  const prepared = request.method === "POST"
    ? prepareChurchInsertRequest(
        request,
        userId,
        url,
        table,
        headers,
        body,
        organizationId,
      )
    : await prepareChurchUpdateRequest(
        request,
        userId,
        url,
        table,
        headers,
        body,
        organizationId,
      );

  if (!prepared) return null;
  if (!UUID_PATTERN.test(prepared.record.organizationId)) return null;
  return prepared;
}

async function prepareChurchMemberTransferRequest(request, userId) {
  const url = new URL(request.url);
  if (
    request.method !== "POST" ||
    decodeURIComponent(url.pathname) !==
      "/rest/v1/rpc/transfer_church_member"
  ) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(await request.clone().text());
  } catch {
    return null;
  }

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    !payload ||
    !uuidPattern.test(payload.p_organization_id || "") ||
    !uuidPattern.test(payload.p_member_id || "") ||
    !uuidPattern.test(payload.p_to_branch_id || "") ||
    !uuidPattern.test(payload.p_request_id || "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(payload.p_transferred_on || "") ||
    (payload.p_reason !== null &&
      typeof payload.p_reason !== "string") ||
    (typeof payload.p_reason === "string" &&
      payload.p_reason.length > 1000)
  ) {
    return null;
  }

  const cachedMember = await findCachedChurchRow(
    userId,
    "church_members",
    payload.p_organization_id,
    payload.p_member_id,
  );
  if (!cachedMember) return null;

  const headers = new Headers(request.headers);
  const prepared = new Request(request.url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: request.signal,
  });
  const storedHeaders = Array.from(prepared.headers.entries()).filter(
    ([name]) => !["authorization", "apikey"].includes(name.toLowerCase()),
  );
  const requestId = payload.p_request_id;

  return {
    request: prepared,
    record: {
      id: `${CHURCH_WRITE_QUEUE_PREFIX}${userId}:transfer:${requestId}`,
      kind: "church-write",
      userId,
      organizationId: payload.p_organization_id,
      table: "church_member_transfers",
      method: "POST",
      url: prepared.url,
      headers: storedHeaders,
      body: JSON.stringify(payload),
      conflictKey: "id",
      requiresMatch: false,
      rpcName: "transfer_church_member",
      requestId,
      memberId: payload.p_member_id,
      fromBranchId: cachedMember.branch_id,
      toBranchId: payload.p_to_branch_id,
      transferredOn: payload.p_transferred_on,
      reason: payload.p_reason,
      createdAt: new Date().toISOString(),
      attempts: 0,
      lastError: null,
    },
  };
}

async function updateCachedChurchMemberTransfer(record, resultId = null) {
  const transferId = resultId || record.requestId;
  const transferUrl = new URL(
    "/rest/v1/church_member_transfers",
    SUPABASE_URL,
  );
  transferUrl.searchParams.set(
    "organization_id",
    `eq.${record.organizationId}`,
  );
  if (resultId && resultId !== record.requestId) {
    const pendingTransferUrl = new URL(transferUrl);
    pendingTransferUrl.searchParams.set("id", `eq.${record.requestId}`);
    await updateCachedChurchReads({
      ...record,
      method: "DELETE",
      url: pendingTransferUrl.toString(),
      body: "",
    });
  }
  await updateCachedChurchReads({
    ...record,
    method: "POST",
    url: transferUrl.toString(),
    body: JSON.stringify({
      id: transferId,
      organization_id: record.organizationId,
      member_id: record.memberId,
      from_branch_id: record.fromBranchId,
      to_branch_id: record.toBranchId,
      transferred_on: record.transferredOn,
      reason: record.reason,
      initiated_by: record.userId,
      created_at: record.createdAt,
      ...(resultId ? {} : { offline_pending: true }),
    }),
    conflictKey: "id",
  });

  const memberUrl = new URL("/rest/v1/church_members", SUPABASE_URL);
  memberUrl.searchParams.set("organization_id", `eq.${record.organizationId}`);
  memberUrl.searchParams.set("id", `eq.${record.memberId}`);
  await updateCachedChurchReads({
    ...record,
    method: "PATCH",
    url: memberUrl.toString(),
    body: JSON.stringify({ branch_id: record.toBranchId }),
    conflictKey: "id",
  });
}

function createChurchRpcQueuedResponse(record) {
  return new Response(
    JSON.stringify({ id: record.requestId, pending: true }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
}

async function queueChurchMemberTransfer(prepared) {
  await idbQueueSet(prepared.record);
  try {
    await updateCachedChurchMemberTransfer(prepared.record);
  } catch (cacheError) {
    console.error(
      "The transfer was queued, but cached Church data could not be updated:",
      cacheError,
    );
  }
  dispatchChurchWriteQueueChange({
    phase: "queued",
    rpcName: prepared.record.rpcName,
  });
  if (
    typeof window !== "undefined" &&
    (typeof navigator === "undefined" || navigator.onLine)
  ) {
    window.setTimeout(() => {
      flushChurchWriteOutbox().catch((error) => {
        console.error("Could not replay queued church writes:", error);
      });
    }, 1000);
  }
  return createChurchRpcQueuedResponse(prepared.record);
}

function getAuthenticatedCachePartition(request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const payload = token?.split(".")[1];
  if (!payload) return null;

  try {
    const encoded = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "="));
    const claims = JSON.parse(decoded);
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

function getCacheableReadRpc(pathname, method) {
  if (method !== "POST") return false;
  const match = pathname.match(/\/rest\/v1\/rpc\/([^/]+)$/);
  return Boolean(match && /^get_[a-z0-9_]+$/.test(decodeURIComponent(match[1])));
}

async function queueChurchMutation(prepared, originalRequest) {
  await idbQueueSet(prepared.record);
  let representation = null;
  try {
    representation = await updateCachedChurchReads(prepared.record);
  } catch (cacheError) {
    console.warn("Could not update cached church data:", cacheError);
  }
  dispatchChurchWriteQueueChange();
  if (
    typeof window !== "undefined" &&
    (typeof navigator === "undefined" || navigator.onLine)
  ) {
    window.setTimeout(() => {
      flushChurchWriteOutbox().catch((error) => {
        console.error("Could not replay queued church writes:", error);
      });
    }, 1000);
  }
  return createChurchQueuedResponse(
    originalRequest,
    prepared.record,
    representation,
  );
}

function responseHasNoRows(body) {
  if (!body) return true;
  try {
    const parsed = JSON.parse(body);
    return parsed == null || (Array.isArray(parsed) && parsed.length === 0);
  } catch {
    return false;
  }
}

async function verifyChurchMutationAlreadyApplied(record, session) {
  if (!record.requiresMatch) return false;
  const headers = new Headers(record.headers || []);
  headers.set("apikey", SUPABASE_ANON_KEY);
  headers.set("authorization", `Bearer ${session.access_token}`);
  headers.set("accept", "application/json");

  if (record.method === "POST") {
    let submittedRows;
    try {
      const body = JSON.parse(record.body);
      submittedRows = Array.isArray(body) ? body : [body];
    } catch {
      return false;
    }

    for (const submitted of submittedRows) {
      const url = new URL(record.url);
      url.searchParams.delete("on_conflict");
      url.searchParams.delete("select");
      url.searchParams.set(
        "organization_id",
        `eq.${record.organizationId}`,
      );
      url.searchParams.set("id", `eq.${submitted.id}`);
      url.searchParams.set("select", "*");
      const response = await fetch(url, { method: "GET", headers });
      if (!response.ok) return false;
      const result = await response.json();
      const rows = Array.isArray(result) ? result : result ? [result] : [];
      if (rows.length !== 1) return false;
      const matchesSubmitted = Object.entries(submitted).every(
        ([key, value]) => {
          if (key === "created_at" || key === "updated_at") return true;
          return JSON.stringify(rows[0]?.[key]) === JSON.stringify(value);
        },
      );
      if (!matchesSubmitted) return false;
    }
    return true;
  }

  const url = new URL(record.url);
  url.searchParams.delete("updated_at");
  url.searchParams.set("select", "*");
  headers.delete("prefer");

  const response = await fetch(url, { method: "GET", headers });
  if (!response.ok) return false;
  const result = await response.json();
  const rows = Array.isArray(result) ? result : result ? [result] : [];
  if (record.method === "DELETE") return rows.length === 0;
  if (rows.length !== 1) return false;

  let submitted;
  try {
    submitted = JSON.parse(record.body);
  } catch {
    return false;
  }

  return Object.entries(submitted).every(([key, value]) => {
    if (key === "updated_at") return true;
    return JSON.stringify(rows[0]?.[key]) === JSON.stringify(value);
  });
}

async function fetchWithReadCache(request, userId) {
  const rpcBody =
    request.method === "POST" ? await request.clone().text() : "";
  const cacheKey = `${SUPABASE_READ_CACHE_PREFIX}${userId}:${encodeURIComponent(
    request.method === "POST"
      ? `${request.url}:${rpcBody}`
      : request.method === "HEAD"
        ? `HEAD:${request.url}`
        : request.url,
  )}`;

  const readCachedResponse = async () => {
    const cached = await idbGet(cacheKey);
    if (!cached) return null;

    const headers = new Headers(cached.headers);
    headers.set("x-offline-cache", "stale");
    if (cached.cachedAt) {
      headers.set("x-offline-cache-time", cached.cachedAt);
    }

    return new Response(cached.body, {
      status: cached.status,
      statusText: cached.statusText,
      headers,
    });
  };

  try {
    const response = await fetch(request.clone());
    if (response.ok) {
      try {
        await idbSet(cacheKey, {
          body: await response.clone().text(),
          status: response.status,
          statusText: response.statusText,
          headers: Array.from(response.headers.entries()),
          url: request.url,
          cachedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.warn("Could not cache a Supabase read response:", error);
      }
    } else if (response.status >= 500) {
      try {
        const cachedResponse = await readCachedResponse();
        if (cachedResponse) return cachedResponse;
      } catch (cacheError) {
        console.warn("Could not read the cached Supabase response:", cacheError);
      }
    }
    return response;
  } catch (networkError) {
    try {
      const cachedResponse = await readCachedResponse();
      if (cachedResponse) return cachedResponse;
    } catch (cacheError) {
      console.warn("Could not read the cached Supabase response:", cacheError);
    }
    throw networkError;
  }
}

function throwIfRequestUnavailable(request) {
  if (request.signal.aborted) {
    throw new DOMException("The request was aborted.", "AbortError");
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new TypeError("The device is offline.");
  }
}

async function executePreparedChurchRequest(request, prepared, onRetryableFailure) {
  let response;
  try {
    throwIfRequestUnavailable(request);
    response = await fetch(prepared.request.clone());
  } catch (networkError) {
    if (networkError?.name === "AbortError") throw networkError;
    return onRetryableFailure(prepared, request);
  }
  if (response.status >= 500) {
    return onRetryableFailure(prepared, request);
  }
  return response;
}

async function handleChurchWriteRequest(request, userId) {
  const preparedTransfer = await prepareChurchMemberTransferRequest(
    request,
    userId,
  );
  if (preparedTransfer) {
    return executePreparedChurchRequest(
      request,
      preparedTransfer,
      (prepared) => queueChurchMemberTransfer(prepared),
    );
  }

  const prepared = await prepareChurchMutationRequest(request, userId);
  if (!prepared) return null;

  const response = await executePreparedChurchRequest(
    request,
    prepared,
    (mutation, originalRequest) => queueChurchMutation(mutation, originalRequest),
  );

  if (
    prepared.record.method !== "POST" &&
    prepared.record.requiresMatch &&
    response.ok &&
    responseHasNoRows(await response.clone().text())
  ) {
    return new Response(
      JSON.stringify({
        code: "CHURCH_WRITE_CONFLICT",
        message:
          "This church record changed after it was cached. Refresh before editing.",
      }),
      {
        status: 409,
        headers: { "content-type": "application/json" },
      },
    );
  }

  return response;
}

async function offlineAwareSupabaseFetch(input, init) {
  const request = new Request(input, init);
  const requestUrl = new URL(request.url);
  const supabaseOrigin = SUPABASE_URL ? new URL(SUPABASE_URL).origin : "";
  const isSupabaseOrigin = requestUrl.origin === supabaseOrigin;
  const isSupabaseRest =
    isSupabaseOrigin && requestUrl.pathname.startsWith("/rest/v1/");
  const isAuthenticatedUserRead =
    isSupabaseOrigin &&
    requestUrl.pathname === "/auth/v1/user" &&
    request.method === "GET";
  const isRead =
    isAuthenticatedUserRead ||
    (isSupabaseRest &&
      (request.method === "GET" ||
        request.method === "HEAD" ||
        getCacheableReadRpc(requestUrl.pathname, request.method)));
  const userId = getAuthenticatedCachePartition(request);

  if (!isRead) {
    const churchResponse =
      isSupabaseRest && userId
        ? await handleChurchWriteRequest(request, userId)
        : null;
    return churchResponse || fetch(request);
  }

  return userId ? fetchWithReadCache(request, userId) : fetch(request);
}

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { fetch: offlineAwareSupabaseFetch },
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export function getSupabaseClient() {
  if (!supabase) {
      throw new Error(
        "Supabase is not configured. Check your environment settings.",
      );
  }
  return supabase;
}

function createChurchQueuedResponse(request, record, representation) {
  const headers = new Headers({
    "x-offline-sync-status": "pending",
  });
  const prefer = request.headers.get("prefer") || "";
  if (!prefer.includes("return=representation")) {
    return new Response(null, { status: 204, headers });
  }

  const payload =
    representation ||
    (record.method === "POST"
      ? (() => {
          const parsed = JSON.parse(record.body);
          return Array.isArray(parsed) ? parsed[0] : parsed;
        })()
      : {});
  const isSingleObject =
    request.headers.get("accept")?.includes("vnd.pgrst.object+json");
  headers.set("content-type", "application/json");
  return new Response(
    JSON.stringify(isSingleObject ? payload : [payload]),
    { status: 200, headers },
  );
}

let churchOutboxFlushPromise = null;

export async function getChurchWriteQueueStatus(userId = null) {
  const records = (await idbQueueList()).filter(
    (record) =>
      record?.kind === "church-write" &&
      (!userId || record.userId === userId),
  );
  return {
    pending: records.length,
    blocked: records.filter((record) => record.lastError).length,
  };
}

export function flushChurchWriteOutbox() {
  if (churchOutboxFlushPromise) return churchOutboxFlushPromise;
  churchOutboxFlushPromise = flushChurchWriteOutboxInternal().finally(() => {
    churchOutboxFlushPromise = null;
  });
  return churchOutboxFlushPromise;
}

async function flushChurchWriteOutboxInternal() {
  if (!supabase || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return;
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data.session;
  if (!session?.user?.id || !session.access_token) return;

  const pending = (await idbQueueList())
    .filter(
      (record) =>
        record?.kind === "church-write" &&
        record.userId === session.user.id,
    )
    .sort((left, right) =>
      String(left.createdAt).localeCompare(String(right.createdAt)),
    );

  for (const record of pending) {
    const headers = new Headers(record.headers || []);
    headers.set("apikey", SUPABASE_ANON_KEY);
    headers.set("authorization", `Bearer ${session.access_token}`);
    try {
      const response = await fetch(record.url, {
        method: record.method,
        headers,
        body: record.method === "DELETE" ? undefined : record.body,
      });

      const noRepresentation =
        response.ok &&
        record.requiresMatch &&
        responseHasNoRows(await response.text());
      const responseConflict =
        !response.ok &&
        record.requiresMatch &&
        [406, 409].includes(response.status);
      if (noRepresentation || responseConflict) {
        const alreadyApplied = await verifyChurchMutationAlreadyApplied(
          record,
          session,
        );
        if (alreadyApplied) {
          await idbQueueDelete(record.id);
          dispatchChurchWriteQueueChange();
          continue;
        }
        await idbQueueSet({
          ...record,
          attempts: (record.attempts || 0) + 1,
          lastError:
            "The church record changed while this device was offline. Refresh and reconcile before retrying.",
        });
        dispatchChurchWriteQueueChange();
        return;
      }

      if (!response.ok) {
        const detail = await response.text();
        await idbQueueSet({
          ...record,
          attempts: (record.attempts || 0) + 1,
          lastError: `${response.status} ${detail}`.slice(0, 1000),
        });
        dispatchChurchWriteQueueChange();
        return;
      }

      if (record.rpcName === "transfer_church_member") {
        const result = await response.json();
        if (
          !result ||
          typeof result.id !== "string" ||
          typeof result.pending !== "boolean" ||
          result.pending
        ) {
          throw new Error("The member transfer sync response was invalid.");
        }
        await updateCachedChurchMemberTransfer(record, result.id);
      }

      await idbQueueDelete(record.id);
      dispatchChurchWriteQueueChange({
        phase: "synced",
        rpcName: record.rpcName || null,
      });
    } catch (error) {
      await idbQueueSet({
        ...record,
        attempts: (record.attempts || 0) + 1,
        lastError: error instanceof Error ? error.message : String(error),
      });
      dispatchChurchWriteQueueChange();
      return;
    }
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    flushChurchWriteOutbox().catch((error) => {
      console.error("Could not replay queued church writes:", error);
    });
  });
  if (supabase) {
    supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        window.setTimeout(() => {
          flushChurchWriteOutbox().catch((error) => {
            console.error("Could not replay queued church writes:", error);
          });
        }, 0);
      }
    });
  }
}

export function getSupabaseStatus() {
  return {
    configured: Boolean(supabase),
    online: typeof navigator !== "undefined" && navigator.onLine,
  };
}

export async function isPlatformSubscriptionAdmin() {
  const client = requireClient();
  const { data, error } = await client.rpc("is_platform_subscription_admin");
  if (error) throw error;
  return data === true;
}

function requireClient() {
  if (!supabase) {
    throw new Error("Cloud authentication is not configured for this deployment.");
  }
  return supabase;
}

export async function getAuthenticatedUser() {
  const client = requireClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return null;

  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function getPersistedSessionUser() {
  const client = requireClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session?.user || null;
}

export async function signIn(email, password) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data.user;
}

export async function signUp(email, password) {
  const client = requireClient();
  const redirectTo =
    typeof window !== "undefined" ? window.location.origin : undefined;
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
    },
  });
  if (error) throw error;
  return data;
}

export async function requestPasswordReset(email) {
  const client = requireClient();
  const redirectTo =
    typeof window !== "undefined" ? window.location.origin : undefined;
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  const client = requireClient();
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}

export async function updateWorkspaceOwnerName(firstName, lastName) {
  const cleanFirstName = String(firstName || "").trim();
  const cleanLastName = String(lastName || "").trim();
  if (!cleanFirstName || !cleanLastName) {
    throw new Error("First and last name are required.");
  }

  const client = requireClient();
  const { error } = await client.auth.updateUser({
    data: {
      first_name: cleanFirstName,
      last_name: cleanLastName,
      full_name: `${cleanFirstName} ${cleanLastName}`,
    },
  });
  if (error) throw error;

  const { error: refreshError } = await client.auth.refreshSession();
  if (refreshError) throw refreshError;
}

export async function signOut({ allowPendingChurchWrites = false } = {}) {
  const client = requireClient();
  const { data: sessionData, error: sessionError } =
    await client.auth.getSession();
  if (sessionError) throw sessionError;
  const pendingChurchWrites = await getChurchWriteQueueStatus(
    sessionData.session?.user.id || null,
  );
  if (pendingChurchWrites.pending > 0 && !allowPendingChurchWrites) {
    throw new Error(
      "Church changes are still pending. Reconnect and sync them before signing out.",
    );
  }
  if (sessionData.session?.user.id) {
    await idbDeletePrefix(
      `${SUPABASE_READ_CACHE_PREFIX}${sessionData.session.user.id}:`,
    );
  }
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function getOrganization(
  userId,
  productId = PRODUCTS.water.id,
  requestedOrganizationId = null,
) {
  const client = requireClient();
  if (!getProduct(productId)) {
    throw new Error("Choose a supported workspace.");
  }
  if (!userId) {
    throw new Error("A signed-in user is required to load a workspace.");
  }

  let membershipQuery = client
    .from("organization_memberships")
    .select("organization_id, full_name, role")
    .eq("user_id", userId);

  if (requestedOrganizationId) {
    membershipQuery = membershipQuery.eq(
      "organization_id",
      requestedOrganizationId,
    );
  }

  const { data: memberships, error: membershipError } = await membershipQuery;
  if (membershipError) throw membershipError;
  if (!memberships?.length) return null;

  const organizationIds = memberships.map(
    (membership) => membership.organization_id,
  );

  const { data: products, error: productError } = await client
    .from("organization_products")
    .select("organization_id, product_id")
    .in("organization_id", organizationIds)
    .eq("product_id", productId);

  if (productError) throw productError;

  const matchingMemberships = memberships.filter((membership) =>
    products?.some(
      (product) => product.organization_id === membership.organization_id,
    ),
  );

  if (!matchingMemberships.length) return null;

  if (matchingMemberships.length > 1) {
    throw new Error(
      `This account belongs to multiple ${getProduct(productId).name} workspaces. Select the intended workspace before continuing.`,
    );
  }

  const membership = matchingMemberships[0];

  const { data: organization, error: organizationError } = await client
    .from("organizations")
    .select("id, name, school_level_category")
    .eq("id", membership.organization_id)
    .single();

  if (organizationError) throw organizationError;

  // product_subscriptions intentionally has no direct authenticated SELECT grant.
  // Read only the fields needed by the app through the membership-checked RPC.
  const { data: subscription, error: subscriptionError } = await client.rpc(
    "get_product_subscription",
    {
      p_organization_id: membership.organization_id,
      p_product_id: productId,
    },
  );

  if (subscriptionError) throw subscriptionError;

  const productSubscription = Array.isArray(subscription)
    ? subscription[0] || null
    : subscription;

  if (!productSubscription) {
    throw new Error(
      `The ${getProduct(productId).name} workspace has no subscription record. Contact support before continuing.`,
    );
  }

  const { data: terminationData, error: terminationError } = await client.rpc(
    "get_workspace_termination_status",
    {
      p_organization_id: membership.organization_id,
      p_product_id: productId,
    },
  );
  if (terminationError) throw terminationError;
  const terminationStatus = terminationData
    ? {
        isTerminated: Boolean(terminationData.is_terminated),
        mode: terminationData.mode || null,
        reason: terminationData.reason || null,
        terminatedAt: terminationData.terminated_at || null,
        exportAccessUntil: terminationData.export_access_until || null,
        exportAllowed: Boolean(terminationData.export_allowed),
      }
    : null;

  const normalizedOrganization = {
    id: organization.id,
    name: organization.name,
    productId,
    schoolLevelCategory: organization.school_level_category || null,
    userId,
    userName: membership.full_name,
    role: membership.role,
    terminationStatus,

    productSubscription: {
      subscriptionStatus: productSubscription.subscription_status,
      subscriptionPlan: productSubscription.subscription_plan,
      paymentStatus: productSubscription.payment_status,
      trialStartedAt: productSubscription.trial_started_at,
      trialEndsAt: productSubscription.trial_ends_at,
      billingStartsAt: productSubscription.billing_starts_at,
      currentPeriodStart: productSubscription.current_period_start,
      currentPeriodEnd: productSubscription.current_period_end,
      expiresAt: productSubscription.expires_at,
      graceUntil: productSubscription.grace_until,
      activatedAt: productSubscription.activated_at,
    },

    // Keep these aliases while existing screens migrate to productSubscription.
    subscriptionStatus: productSubscription.subscription_status,
    subscriptionPlan: productSubscription.subscription_plan,
    paymentStatus: productSubscription.payment_status,
    trialStartedAt: productSubscription.trial_started_at,
    trialEndsAt: productSubscription.trial_ends_at,
    billingStartsAt: productSubscription.billing_starts_at,
    expiresAt: productSubscription.expires_at,
    graceUntil: productSubscription.grace_until,
  };

  return {
    ...normalizedOrganization,
    hasSubscriptionAccess: organizationHasSubscriptionAccess(
      normalizedOrganization,
    ),
  };
}

export const SUBSCRIPTION_GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

export function getOrganizationSubscriptionAccessEnd(organization) {
  const subscription = organization?.productSubscription || organization || {};
  const graceUntil = subscription.graceUntil ?? organization?.graceUntil;
  const expiresAt = subscription.expiresAt ?? organization?.expiresAt;

  if (graceUntil) {
    const graceEnd = new Date(graceUntil).getTime();
    return Number.isFinite(graceEnd) ? graceEnd : null;
  }
  if (expiresAt) {
    const expiry = new Date(expiresAt).getTime();
    return Number.isFinite(expiry) ? expiry + SUBSCRIPTION_GRACE_PERIOD_MS : null;
  }
  return null;
}

export function organizationHasSubscriptionAccess(
  organization,
  now = Date.now(),
) {
  if (organization?.terminationStatus?.isTerminated) return false;

  // Prefer product-level data, with top-level aliases retained for compatibility.
  const subscription = organization?.productSubscription || organization || {};

  const status =
    subscription.subscriptionStatus ?? organization?.subscriptionStatus;

  const trialEndsAt =
    subscription.trialEndsAt ?? organization?.trialEndsAt;

  if (status === "trialing") {
    const trialEnd = trialEndsAt ? new Date(trialEndsAt).getTime() : NaN;
    return Number.isFinite(trialEnd) && trialEnd > now;
  }

  if (status === "one_time") return true;

  if (["active", "grace_period", "expired"].includes(status)) {
    const accessEnd = getOrganizationSubscriptionAccessEnd(organization);
    const hasConfiguredEnd = Boolean(
      subscription.graceUntil ??
        organization?.graceUntil ??
        subscription.expiresAt ??
        organization?.expiresAt,
    );
    if (accessEnd === null) return status === "active" && !hasConfiguredEnd;
    return now <= accessEnd;
  }

  return false;
}

export async function exportWorkspaceData(organizationId, productId) {
  const client = requireClient();
  const { data, error } = await client.rpc("export_workspace_data", {
    p_organization_id: organizationId,
    p_product_id: productId,
  });
  if (error) throw error;
  if (!data || typeof data !== "object") {
    throw new Error("The workspace export returned no data.");
  }
  return data;
}

export async function getWorkspaceTerminationStatus(organizationId, productId) {
  const client = requireClient();
  const { data, error } = await client.rpc("get_workspace_termination_status", {
    p_organization_id: organizationId,
    p_product_id: productId,
  });
  if (error) throw error;
  if (!data) return null;
  return {
    isTerminated: Boolean(data.is_terminated),
    mode: data.mode || null,
    reason: data.reason || null,
    terminatedAt: data.terminated_at || null,
    exportAccessUntil: data.export_access_until || null,
    exportAllowed: Boolean(data.export_allowed),
  };
}

export async function createOrganization(
  name,
  userId,
  productId = PRODUCTS.water.id,
) {
  const client = requireClient();
  if (!getProduct(productId)) {
    throw new Error("Choose a supported workspace.");
  }
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    throw new Error("Workspace name is required.");
  }

  const { data: organizationId, error } = await client.rpc(
    "create_organization",
    {
      p_name: cleanName,
      p_product_id: productId,
    },
  );
  if (error) throw error;
  if (!organizationId) {
    throw new Error("Workspace creation completed without returning an ID.");
  }
  return getOrganization(userId, productId, organizationId);
}

export async function recordOrganizationTermsAcceptance(
  organizationId,
  termsVersion,
) {
  const client = requireClient();
  const cleanVersion = String(termsVersion || "").trim();
  if (!organizationId || !cleanVersion || cleanVersion.length > 64) {
    throw new Error("A workspace and valid terms version are required.");
  }

  const { error } = await client.rpc(
    "record_organization_terms_acceptance",
    {
      p_organization_id: organizationId,
      p_terms_version: cleanVersion,
    },
  );
  if (error) throw error;
}

export async function registerSchoolWorkspaceCategory(
  organizationId,
  category,
) {
  const client = requireClient();
  const isValidCategory = PRODUCTS.school.categories.some(
    (schoolCategory) => schoolCategory.id === category,
  );
  if (!organizationId || !isValidCategory) {
    throw new Error("Choose a valid school level category.");
  }

  const { data, error } = await client.rpc(
    "register_school_workspace_category",
    {
      p_organization_id: organizationId,
      p_school_level_category: category,
    },
  );
  if (error) throw error;
  if (data !== category) {
    throw new Error("The school workspace category could not be verified.");
  }
  return data;
}

export async function activateOrganizationProduct(
  organizationId,
  userId,
  productId,
) {
  const client = requireClient();
  if (!organizationId || !userId) {
    throw new Error("A workspace and signed-in user are required.");
  }
  if (!getProduct(productId)) {
    throw new Error("Choose a supported workspace.");
  }

  const { data, error } = await client.rpc("activate_organization_product", {
    p_organization_id: organizationId,
    p_product_id: productId,
  });
  if (error) throw error;
  if (data !== true) {
    throw new Error("The additional product could not be activated.");
  }

  return getOrganization(userId, productId, organizationId);
}

export async function createOrganizationInvite(organizationId, email, role) {
  const client = requireClient();
  const { data, error } = await client.rpc("create_organization_invite", {
    p_organization_id: organizationId,
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw error;
  return data;
}

export async function acceptOrganizationInvite(code, fullName, termsVersion) {
  const client = requireClient();
  const cleanVersion = String(termsVersion || "").trim();
  if (!cleanVersion || cleanVersion.length > 64) {
    throw new Error("A valid terms version is required to join a workspace.");
  }

  const { error } = await client.rpc("accept_organization_invite_with_terms", {
    p_code: code.trim(),
    p_full_name: fullName.trim(),
    p_terms_version: cleanVersion,
  });
  if (error) throw error;
}

const ORGANIZATION_INVITE_COLUMNS =
  "code, email, role, expires_at, accepted_at, revoked_at, created_at";

function normalizeOrganizationInviteRow(row) {
  if (!row) return null;
  const expiresMs = row.expires_at ? Date.parse(row.expires_at) : NaN;
  const isExpired = Number.isFinite(expiresMs) && expiresMs <= Date.now();
  const status = row.revoked_at
    ? "revoked"
    : row.accepted_at
      ? "accepted"
      : isExpired
        ? "expired"
        : "pending";

  return {
    ...row,
    id: row.code,
    status,
  };
}

export async function listOrganizationInvites(organizationId) {
  if (!supabase || !organizationId) return [];
  const client = requireClient();
  const { data, error } = await client
    .from("organization_invites")
    .select(ORGANIZATION_INVITE_COLUMNS)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(normalizeOrganizationInviteRow);
}

export async function updateOrganizationInviteRole(inviteCode, role) {
  if (!supabase || !inviteCode) throw new Error("Missing invite code.");
  const client = requireClient();
  const { data, error } = await client
    .from("organization_invites")
    .update({ role })
    .eq("code", inviteCode)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select(ORGANIZATION_INVITE_COLUMNS)
    .single();
  if (error) throw error;
  return normalizeOrganizationInviteRow(data);
}

export async function revokeOrganizationInvite(inviteCode) {
  if (!supabase || !inviteCode) throw new Error("Missing invite code.");
  const client = requireClient();
  const revokedAt = new Date().toISOString();
  const { data, error } = await client
    .from("organization_invites")
    .update({ revoked_at: revokedAt })
    .eq("code", inviteCode)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select(ORGANIZATION_INVITE_COLUMNS)
    .single();
  if (error) throw error;
  return normalizeOrganizationInviteRow(data);
}

const ORGANIZATION_MEMBERSHIP_COLUMNS = "user_id, full_name, role";

export async function listOrganizationMemberships(organizationId) {
  if (!supabase || !organizationId) return [];
  const client = requireClient();
  const { data, error } = await client
    .from("organization_memberships")
    .select(ORGANIZATION_MEMBERSHIP_COLUMNS)
    .eq("organization_id", organizationId)
    .order("full_name");
  if (error) throw error;
  return (data || []).map((member) => ({
    id: member.user_id,
    userId: member.user_id,
    name: member.full_name,
    role: member.role,
  }));
}

export async function verifyCurrentUserPassword(email, password) {
  const client = requireClient();
  const cleanEmail = String(email || "").trim();
  if (!cleanEmail || !password) {
    throw new Error("Enter your account email and password to confirm.");
  }
  const { error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error) throw error;
}

export async function removeOrganizationMembership(organizationId, userId) {
  if (!organizationId || !userId) {
    throw new Error("Organization and member are required.");
  }
  const client = requireClient();
  const { error } = await client
    .from("organization_memberships")
    .delete()
    .eq("organization_id", organizationId)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function updateOrganizationName(organizationId, name) {
  const client = requireClient();
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    throw new Error("Company name is required.");
  }
  const { error } = await client
    .from("organizations")
    .update({ name: cleanName, updated_at: new Date().toISOString() })
    .eq("id", organizationId);
  if (error) throw error;
}

export async function backfillOrganizationDocument(organizationId, productId) {
  const client = requireClient();
  const { data, error } = await client.rpc("backfill_organization_document", {
    p_organization_id: organizationId,
    p_product_id: productId,
  });
  if (error) throw error;
  return Number(data) || 0;
}

const RECORD_COLLECTIONS = [
  "productionRuns",
  "sales",
  "debtPayments",
  "creditPaybacks",
  "expenses",
  "adminExpenses",
  "bankDeposits",
  "adminbankDeposits",
  "intake",
  "supermarketShifts",
  "supermarketWarehouses",
  "supermarketWarehouseInventory",
  "supermarketWarehouseTransfers",
  "branchStockTransfers",
  "issuance",
  "bagIntake",
  "bagIssuance",
  "bagUsage",
  "waterDepotMovements",
  "auditLog",
  "notifications",
  "machines",
  "materialDispositions",
  "productCatalog",
  "productInventory",
  "schoolTerms",
  "schoolClasses",
  "schoolSubjects",
  "schoolTimetable",
  "schoolGuardians",
  "schoolStudents",
  "schoolAttendanceSessions",
  "schoolScores",
  "schoolReportRemarks",
  "schoolFeeStructures",
  "schoolFeePayments",
  "schoolExpenses",
  "schoolStaff",
  "schoolPayrollEntries",
  "schoolCampuses",
  "schoolLogisticsCatalog",
  "schoolLogisticsCharges",
  "schoolTransfers",
  "schoolSettings",
];

const SCHOOL_COLLECTION_FIELDS = {
  schoolTerms: "terms",
  schoolClasses: "classes",
  schoolSubjects: "subjects",
  schoolTimetable: "timetable",
  schoolGuardians: "guardians",
  schoolStudents: "students",
  schoolAttendanceSessions: "attendanceSessions",
  schoolScores: "scores",
  schoolReportRemarks: "reportRemarks",
  schoolFeeStructures: "feeStructures",
  schoolFeePayments: "feePayments",
  schoolExpenses: "expenses",
  schoolStaff: "staff",
  schoolPayrollEntries: "payrollEntries",
  schoolCampuses: "campuses",
  schoolLogisticsCatalog: "logisticsCatalog",
  schoolLogisticsCharges: "logisticsCharges",
  schoolTransfers: "transfers",
};

const PRODUCT_INVENTORY_SETTINGS = {
  "electrical-shop": "electricalProducts",
  supermarket: "supermarketProducts",
  pharmacy: "pharmacyDrugs",
};

function mergePharmacyBatches(catalogBatches = [], inventoryBatches = []) {
  const inventoryById = new Map(
    inventoryBatches.map((batch) => [String(batch.id), batch]),
  );
  const catalogIds = new Set();
  const merged = catalogBatches.map((batch) => {
    const id = String(batch.id);
    catalogIds.add(id);
    const inventoryBatch = inventoryById.get(id);
    return inventoryBatch
      ? {
          ...batch,
          qtyAvailable: inventoryBatch.qtyAvailable,
          ...(inventoryBatch.stockByBranch ? { stockByBranch: inventoryBatch.stockByBranch } : {}),
          ...(inventoryBatch.branchId
            ? { stockByBranch: { ...(batch.stockByBranch || {}), [inventoryBatch.branchId]: Number(inventoryBatch.qtyAvailable) || 0 } }
            : {}),
        }
      : { ...batch };
  });

  for (const batch of inventoryBatches) {
    if (!catalogIds.has(String(batch.id))) {
      merged.push({ id: batch.id, qtyAvailable: batch.qtyAvailable });
    }
  }
  return merged;
}

const MAX_TENANT_SYNC_CHANGES = 10000;
const TENANT_SYNC_BATCH_SIZE = 1000;
const MAX_TENANT_SYNC_PAYLOAD_BYTES = 7 * 1024 * 1024;

function createEmptyRecordData() {
  return {
    businessDetails: {},
    settings: {},
    expenseCategories: [],
    rollTypes: [],
    bagTypes: [],
    machines: [],
    ...Object.fromEntries(
      RECORD_COLLECTIONS.filter(
        (collection) =>
          collection !== "machines" &&
          collection !== "productCatalog" &&
          collection !== "productInventory" &&
          !collection.startsWith("school"),
      ).map(
        (collection) => [collection, []],
      ),
    ),
    school: {},
    users: [],
  };
}

function recordCollectionItems(data, collection, productId) {
  if (collection === "supermarketShifts") {
    return Array.isArray(data?.supermarketShifts)
      ? data.supermarketShifts
      : [];
  }
  if (collection === "machines") {
    return (data?.machines || []).map((name) => ({
      id: data?.machineRecordMetadata?.[String(name)]?.id || String(name),
      name: String(name),
      ...(data?.machineRecordMetadata?.[String(name)] || {}),
    }));
  }
  if (collection === "productCatalog" || collection === "productInventory") {
    const inventoryKey = PRODUCT_INVENTORY_SETTINGS[productId];
    const products =
      inventoryKey && Array.isArray(data?.settings?.[inventoryKey])
        ? data.settings[inventoryKey]
        : [];
    if (
      collection === "productInventory" &&
      (productId === PRODUCTS.electricalShop.id || productId === PRODUCTS.supermarket.id)
    ) {
      return products.flatMap((product) => {
        const stocks = product.stockByBranch &&
          typeof product.stockByBranch === "object" &&
          Object.keys(product.stockByBranch).length > 0
          ? product.stockByBranch
          : { main: product.stockQty };
        return Object.entries(stocks).map(([branchId, stockQty]) => {
            const branchMetadata = product.inventoryRecordMetadataByBranch?.[branchId] || {};
          return {
            id: branchId === "main" ? String(product.id) : `${product.id}::branch::${branchId}`,
            productId: String(product.id),
            branchId,
            stockQty: Number(stockQty) || 0,
            createdByUserId: branchMetadata.createdByUserId,
            recordUpdatedAt: branchMetadata.recordUpdatedAt,
          };
        });
      });
    }
    if (collection === "productInventory" && productId === PRODUCTS.pharmacy.id) {
      return products.flatMap((product) => (product.batches || []).flatMap((batch) => {
        const stocks = batch.stockByBranch && Object.keys(batch.stockByBranch).length
          ? batch.stockByBranch
          : { main: batch.qtyAvailable };
        return Object.entries(stocks).map(([branchId, qtyAvailable]) => {
          const metadata = product.inventoryRecordMetadataByBranch?.[branchId] || {};
          return {
            id: `${product.id}::branch::${branchId}`,
            productId: String(product.id),
            branchId,
            batches: [{ id: batch.id, qtyAvailable: Number(qtyAvailable) || 0 }],
            createdByUserId: metadata.createdByUserId,
            recordUpdatedAt: metadata.recordUpdatedAt,
          };
        });
      }).reduce((rows, row) => {
        const existing = rows.find((item) => item.id === row.id);
        if (existing) existing.batches.push(...row.batches);
        else rows.push({ ...row, batches: [...row.batches] });
        return rows;
      }, []));
    }
    return products.map((product) => {
      if (collection === "productInventory") {
        const syncMetadata =
          product.inventoryRecordMetadata || {
            createdByUserId: product.createdByUserId,
            recordUpdatedAt: product.recordUpdatedAt,
          };
        return productId === PRODUCTS.pharmacy.id
          ? { id: product.id, ...syncMetadata, batches: (product.batches || []).map((batch) => ({ id: batch.id, qtyAvailable: batch.qtyAvailable })) }
          : {
              id: product.id,
              ...syncMetadata,
              stockQty: product.stockQty,
              ...((productId === PRODUCTS.electricalShop.id || productId === PRODUCTS.supermarket.id) &&
              product.stockByBranch &&
              typeof product.stockByBranch === "object"
                ? { stockByBranch: product.stockByBranch }
                : {}),
            };
      }

      const catalogRecord = { ...product };
      const syncMetadata = product.catalogRecordMetadata || {
        createdByUserId: product.createdByUserId,
        recordUpdatedAt: product.recordUpdatedAt,
      };
      delete catalogRecord.catalogRecordMetadata;
      delete catalogRecord.inventoryRecordMetadata;
      delete catalogRecord.inventoryRecordMetadataByBranch;
      if (productId === PRODUCTS.electricalShop.id || productId === PRODUCTS.supermarket.id) {
        delete catalogRecord.stockByBranch;
        delete catalogRecord.stockQty;
      }
      if (productId === PRODUCTS.pharmacy.id) {
        catalogRecord.batches = (product.batches || []).map((batch) => {
          const catalogBatch = { ...batch };
          delete catalogBatch.qtyAvailable;
          delete catalogBatch.stockByBranch;
          return catalogBatch;
        });
      } else {
        delete catalogRecord.stockQty;
      }
      return {
        ...catalogRecord,
        createdByUserId: syncMetadata.createdByUserId,
        recordUpdatedAt: syncMetadata.recordUpdatedAt,
      };
    });
  }
  if (collection === "schoolSettings") {
    return data?.school?.settings
      ? [{ ...data.school.settings, id: "main" }]
      : [];
  }
  const schoolField = SCHOOL_COLLECTION_FIELDS[collection];
  if (schoolField) {
    const records = Array.isArray(data?.school?.[schoolField])
      ? data.school[schoolField]
      : [];
    return collection === "schoolReportRemarks"
      ? records.map((record) => ({
          ...record,
          id: record.id || `${record.termId}:${record.studentId}`,
        }))
      : records;
  }
  return Array.isArray(data?.[collection]) ? data[collection] : [];
}

export function applySyncedMetadata(data, updatedMeta) {
  if (!data || !updatedMeta || typeof updatedMeta !== "object") return data;
  const next = { ...data };

  const settingsMeta = updatedMeta["organizationSettings:main"];
  if (settingsMeta?.recordUpdatedAt) {
    next.organizationSettingsRecordUpdatedAt = settingsMeta.recordUpdatedAt;
  }

  const schoolSettingsMeta = updatedMeta["schoolSettings:main"];
  if (schoolSettingsMeta?.recordUpdatedAt) {
    next.schoolSettingsRecordUpdatedAt = schoolSettingsMeta.recordUpdatedAt;
  }

  for (const collection of RECORD_COLLECTIONS) {
    if (collection === "machines") {
      if (Array.isArray(next.machines)) {
        const nextMachineMeta = { ...(next.machineRecordMetadata || {}) };
        for (const name of next.machines) {
          const id = nextMachineMeta[String(name)]?.id || String(name);
          const meta = updatedMeta[`machines:${id}`];
          if (meta) {
            nextMachineMeta[String(name)] = {
              ...nextMachineMeta[String(name)],
              id,
              createdByUserId: meta.createdByUserId,
              recordUpdatedAt: meta.recordUpdatedAt,
            };
          }
        }
        next.machineRecordMetadata = nextMachineMeta;
      }
      continue;
    }

    if (collection === "schoolSettings") continue;

    if (collection === "productCatalog" || collection === "productInventory") {
      const inventoryKey = Object.values(PRODUCT_INVENTORY_SETTINGS).find(
        (key) => Array.isArray(next.settings?.[key]),
      );
      if (inventoryKey && Array.isArray(next.settings?.[inventoryKey])) {
        next.settings = {
          ...next.settings,
          [inventoryKey]: next.settings[inventoryKey].map((item) => {
            if (
              collection === "productInventory" &&
              item?.stockByBranch &&
              typeof item.stockByBranch === "object"
            ) {
              const branchMetadata = { ...(item.inventoryRecordMetadataByBranch || {}) };
              for (const branchId of Object.keys(item.stockByBranch)) {
                const meta = updatedMeta[
                  `productInventory:${String(item.id)}::branch::${branchId}`
                ];
                if (meta) {
                  branchMetadata[branchId] = {
                    createdByUserId: meta.createdByUserId ?? branchMetadata[branchId]?.createdByUserId,
                    recordUpdatedAt: meta.recordUpdatedAt,
                  };
                }
              }
              return { ...item, inventoryRecordMetadataByBranch: branchMetadata };
            }
            if (collection === "productInventory" && Array.isArray(item?.batches)) {
              const branchIds = new Set(item.batches.flatMap((batch) => Object.keys(batch.stockByBranch || {})));
              const branchMetadata = { ...(item.inventoryRecordMetadataByBranch || {}) };
              for (const branchId of branchIds) {
                const meta = updatedMeta[`productInventory:${String(item.id)}::branch::${branchId}`];
                if (meta) branchMetadata[branchId] = {
                  createdByUserId: meta.createdByUserId ?? branchMetadata[branchId]?.createdByUserId,
                  recordUpdatedAt: meta.recordUpdatedAt,
                };
              }
              return { ...item, inventoryRecordMetadataByBranch: branchMetadata };
            }
            const meta =
              updatedMeta[`${collection}:${String(item?.id)}`];
            return meta
              ? {
                  ...item,
                  [`${collection === "productCatalog" ? "catalog" : "inventory"}RecordMetadata`]:
                    {
                      createdByUserId:
                        meta.createdByUserId ?? item.createdByUserId,
                      recordUpdatedAt: meta.recordUpdatedAt,
                    },
                }
              : item;
          }),
        };
      }
      continue;
    }

    const schoolField = SCHOOL_COLLECTION_FIELDS[collection];
    if (schoolField) {
      if (Array.isArray(next.school?.[schoolField])) {
        next.school = {
          ...next.school,
          [schoolField]: next.school[schoolField].map((item) => {
            const recordId =
              item?.id ||
              (collection === "schoolReportRemarks"
                ? `${item?.termId}:${item?.studentId}`
                : "");
            const meta = updatedMeta[`${collection}:${String(recordId)}`];
            return meta
              ? {
                  ...item,
                  createdByUserId: meta.createdByUserId ?? item.createdByUserId,
                  recordUpdatedAt: meta.recordUpdatedAt,
                }
              : item;
          }),
        };
      }
      continue;
    }

    if (Array.isArray(next[collection])) {
      next[collection] = next[collection].map((item) => {
        const meta = updatedMeta[`${collection}:${String(item?.id)}`];
        return meta
          ? {
              ...item,
              createdByUserId: meta.createdByUserId ?? item.createdByUserId,
              recordUpdatedAt: meta.recordUpdatedAt,
            }
          : item;
      });
    }
  }

  return next;
}

function normalizeComparableRecord(record) {
  const cleaned = withoutSyncMetadata(record);
  if (cleaned == null || typeof cleaned !== "object") return cleaned;
  return JSON.parse(JSON.stringify(cleaned));
}

export function buildOrganizationRecordChanges(
  previousData,
  nextData,
  { includeSettings = false, isOwner = false, productId = PRODUCTS.water.id } = {},
) {
  const previous = previousData || {};
  const changes = [];

  for (const collection of RECORD_COLLECTIONS) {
    // School records belong only to School tenants. The shell may retain a
    // stale `school` object while a user is in another product workspace;
    // syncing it there creates false schoolSettings conflicts and cross-product
    // record writes.
    if (collection.startsWith("school") && productId !== PRODUCTS.school?.id) continue;
    // School settings are emitted below with their dedicated timestamp
    // metadata. Including them here would put two writes for schoolSettings:main
    // in the same RPC batch and make the second write conflict with the first.
    if (collection === "schoolSettings") continue;
    const oldItems = recordCollectionItems(previous, collection, productId);
    const newItems = recordCollectionItems(nextData, collection, productId);

    for (const item of [...oldItems, ...newItems]) {
      if (
        !item ||
        typeof item !== "object" ||
        item.id == null ||
        String(item.id) === ""
      ) {
        throw new Error(`Cannot sync ${collection}: every record must have an ID.`);
      }
    }

    const oldById = new Map(oldItems.map((item) => [String(item.id), item]));
    const newById = new Map(newItems.map((item) => [String(item.id), item]));

    if (oldById.size !== oldItems.length || newById.size !== newItems.length) {
      throw new Error(`Cannot sync ${collection}: record IDs must be unique.`);
    }

    for (const [id, item] of newById) {
      const prevItem = oldById.get(id);
      if (
        stableJson(normalizeComparableRecord(prevItem)) !==
        stableJson(normalizeComparableRecord(item))
      ) {
        const recordData = normalizeComparableRecord(item);
        changes.push({
          operation: "upsert",
          collection,
          id,
          data: recordData,
          expectedUpdatedAt: prevItem?.recordUpdatedAt || null,
        });
      }
    }

    for (const id of oldById.keys()) {
      if (!newById.has(id) && (collection !== "auditLog" || isOwner)) {
        changes.push({
          operation: "delete",
          collection,
          id,
          expectedUpdatedAt: oldById.get(id)?.recordUpdatedAt || null,
        });
      }
    }
  }

  const previousSettings = {
    businessDetails: previous.businessDetails || {},
    settings: { ...(previous.settings || {}) },
    expenseCategories: previous.expenseCategories || [],
    rollTypes: previous.rollTypes || [],
    bagTypes: previous.bagTypes || [],
  };

  const nextSettings = {
    businessDetails: nextData?.businessDetails || {},
    settings: { ...(nextData?.settings || {}) },
    expenseCategories: nextData?.expenseCategories || [],
    rollTypes: nextData?.rollTypes || [],
    bagTypes: nextData?.bagTypes || [],
  };

  if (productId === PRODUCTS.electricalShop.id) {
    delete previousSettings.settings.electricalQuotes;
    delete nextSettings.settings.electricalQuotes;
  }

  const productInventoryKey = PRODUCT_INVENTORY_SETTINGS[productId];
  if (productInventoryKey) {
    delete previousSettings.settings[productInventoryKey];
    delete nextSettings.settings[productInventoryKey];
  }

  if (
    isOwner &&
    (includeSettings ||
      stableJson(normalizeComparableRecord(previousSettings)) !==
        stableJson(normalizeComparableRecord(nextSettings)))
  ) {
    changes.push({
      operation: "upsert",
      collection: "organizationSettings",
      id: "main",
      data: normalizeComparableRecord(nextSettings),
      expectedUpdatedAt: previous.organizationSettingsRecordUpdatedAt || null,
    });
  }

  if (
    productId === PRODUCTS.school?.id &&
    isOwner &&
    stableJson(normalizeComparableRecord(previous.school?.settings || {})) !==
    stableJson(normalizeComparableRecord(nextData?.school?.settings || {}))
  ) {
    const schoolSettings = normalizeComparableRecord(nextData.school.settings);
    if (schoolSettings && typeof schoolSettings === "object") {
      delete schoolSettings.id;
    }
    changes.push({
      operation: "upsert",
      collection: "schoolSettings",
      id: "main",
      data: schoolSettings,
      expectedUpdatedAt: previous.schoolSettingsRecordUpdatedAt || null,
    });
  }

  return changes;
}

function stableJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }

  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableJson(value[key])}`,
      )
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function withoutSyncMetadata(record) {
  if (!record || typeof record !== "object") return record;

  const result = { ...record };
  delete result.createdByUserId;
  delete result.recordUpdatedAt;
  return result;
}

/**
 * Confirms that every change in the previously accepted snapshot
 * is visible in the authoritative server snapshot.
 */
export function verifyOrganizationRecordChanges(
  previousData,
  acceptedData,
  remoteData,
  { isOwner = false, productId = PRODUCTS.water.id } = {},
) {
  if (!previousData || !acceptedData || !remoteData) return false;

  let changes;

  try {
    changes = buildOrganizationRecordChanges(
      previousData,
      acceptedData,
      { isOwner, productId },
    );
  } catch (error) {
    console.error("Building reconciliation verification changes failed:", error);
    return false;
  }

  const productInventoryKey = PRODUCT_INVENTORY_SETTINGS[productId];

  for (const change of changes) {
    if (change.collection === "organizationSettings") {
      const remoteSettingsObj = { ...(remoteData.settings || {}) };
      if (productInventoryKey) {
        delete remoteSettingsObj[productInventoryKey];
      }
      // Electrical quotes are stored per branch in their own table and are
      // deliberately excluded from organizationSettings writes in
      // buildOrganizationRecordChanges(). Exclude them here too so a branch
      // activation or deactivation verifies against the same settings shape.
      if (productId === PRODUCTS.electricalShop.id) {
        delete remoteSettingsObj.electricalQuotes;
      }

      const remoteSettings = {
        businessDetails: remoteData.businessDetails || {},
        settings: remoteSettingsObj,
        expenseCategories: remoteData.expenseCategories || [],
        rollTypes: remoteData.rollTypes || [],
        bagTypes: remoteData.bagTypes || [],
      };

      const expectedSettings = normalizeComparableRecord(change.data);
      const actualSettings = normalizeComparableRecord(remoteSettings);

      if (stableJson(actualSettings) !== stableJson(expectedSettings)) {
        console.warn("[sync-verify-mismatch]", {
          collection: change.collection,
          operation: change.operation,
          id: change.id,
          expected: expectedSettings,
          actual: actualSettings,
        });
        return false;
      }

      continue;
    }

    if (change.collection === "schoolSettings") {
      const remoteSchoolSettings = { ...(remoteData.school?.settings || {}) };
      delete remoteSchoolSettings.id;

      const expectedSchoolSettings = normalizeComparableRecord(change.data);
      const actualSchoolSettings = normalizeComparableRecord(remoteSchoolSettings);

      if (stableJson(actualSchoolSettings) !== stableJson(expectedSchoolSettings)) {
        console.warn("[sync-verify-mismatch]", {
          collection: change.collection,
          operation: change.operation,
          id: change.id,
          expected: expectedSchoolSettings,
          actual: actualSchoolSettings,
        });
        return false;
      }
      continue;
    }

    if (change.collection === "machines") {
      const machineMetadata = remoteData.machineRecordMetadata || {};

      const remoteMachine = Object.entries(machineMetadata).find(
        ([name, metadata]) =>
          String(metadata?.id || name) === String(change.id),
      );

      if (change.operation === "delete") {
        if (remoteMachine) {
          console.warn("[sync-verify-mismatch]", {
            collection: change.collection,
            operation: change.operation,
            id: change.id,
            expected: null,
            actual: {
              id: remoteMachine[1]?.id || remoteMachine[0],
              name: remoteMachine[0],
            },
          });
          return false;
        }
        continue;
      }

      if (!remoteMachine) {
        console.warn("[sync-verify-mismatch]", {
          collection: change.collection,
          operation: change.operation,
          id: change.id,
          expected: normalizeComparableRecord(change.data),
          actual: null,
        });
        return false;
      }

      const [machineName, metadata] = remoteMachine;
      const actualMachine = normalizeComparableRecord({
        id: metadata.id || machineName,
        name: machineName,
      });
      const expectedMachine = normalizeComparableRecord(change.data);

      if (stableJson(actualMachine) !== stableJson(expectedMachine)) {
        console.warn("[sync-verify-mismatch]", {
          collection: change.collection,
          operation: change.operation,
          id: change.id,
          expected: expectedMachine,
          actual: actualMachine,
        });
        return false;
      }

      continue;
    }

    const remoteItems = recordCollectionItems(
      remoteData,
      change.collection,
      productId,
    );

    const remoteItem = remoteItems.find(
      (item) => String(item?.id) === String(change.id),
    );

    if (change.operation === "delete") {
      if (remoteItem) {
        console.warn("[sync-verify-mismatch]", {
          collection: change.collection,
          operation: change.operation,
          id: change.id,
          expected: null,
          actual: normalizeComparableRecord(remoteItem),
        });
        return false;
      }
      continue;
    }

    if (!remoteItem) {
      console.warn("[sync-verify-mismatch]", {
        collection: change.collection,
        operation: change.operation,
        id: change.id,
        expected: normalizeComparableRecord(change.data),
        actual: null,
      });
      return false;
    }

    const expectedNormalized = normalizeComparableRecord(change.data);
    const actualNormalized = normalizeComparableRecord(remoteItem);

    if (stableJson(actualNormalized) !== stableJson(expectedNormalized)) {
      console.warn("[sync-verify-mismatch]", {
        collection: change.collection,
        operation: change.operation,
        id: change.id,
        expected: expectedNormalized,
        actual: actualNormalized,
      });
      return false;
    }
  }

  return true;
}

export async function fetchFromSupabase(organization) {
  if (!supabase || !navigator.onLine) {
    return { success: false, reason: "offline_or_no_client" };
  }

  if (!organization?.id || !organization?.productId) {
    return {
      success: false,
      reason: "invalid_tenant",
      error: new Error("A valid organization and product are required."),
    };
  }

  const { data: migrationStatus, error: migrationError } = await supabase.rpc(
    "get_organization_record_migration_status",
    {
      p_organization_id: organization.id,
      p_product_id: organization.productId,
    },
  );

  if (migrationError) {
    console.error(
      "Tenant migration status check failed:",
      migrationError.message,
    );

    return { success: false, error: migrationError };
  }

  const tenantData = createEmptyRecordData();

  tenantData.machineRecordMetadata = {};
  tenantData.tenantRecordBaselineVersion = 1;

  const seenMachines = new Set();
  const seenRecordIds = new Map();
  const users = [];

  let offset = 0;
  const pageSize = 1000;

  while (true) {
    const { data: rows, error } = await supabase
      .from("organization_records")
      .select("collection, record_id, data, created_by, updated_at")
      .eq("organization_id", organization.id)
      .eq("product_id", organization.productId)
      .order("collection")
      .order("record_id")
      .range(offset, offset + pageSize - 1);

    if (error) {
      console.error("Tenant record load failed:", error.message);
      return { success: false, error };
    }

    for (const row of rows || []) {
      if (
        row.collection?.startsWith("school") &&
        organization.productId !== PRODUCTS.school?.id
      ) {
        continue;
      }
      if (row.collection === "organizationSettings") {
        if (row.data && typeof row.data === "object" && !Array.isArray(row.data)) {
          Object.assign(tenantData, row.data);
        }
        // Inside fetchFromSupabase() when row.collection === "organizationSettings"
        const prevBagTypes = Array.isArray(tenantData.bagTypes) ? tenantData.bagTypes : [];
        const prevRollTypes = Array.isArray(tenantData.rollTypes) ? tenantData.rollTypes : [];

        if (!Array.isArray(tenantData.bagTypes) || (tenantData.bagTypes.length === 0 && prevBagTypes.length > 0)) {
          tenantData.bagTypes = prevBagTypes;
        }
        if (!Array.isArray(tenantData.rollTypes) || (tenantData.rollTypes.length === 0 && prevRollTypes.length > 0)) {
          tenantData.rollTypes = prevRollTypes;
        }

        // Database metadata must remain authoritative.
        tenantData.organizationSettingsRecordUpdatedAt = row.updated_at;
      } else if (row.collection === "schoolSettings") {
        tenantData.school.settings =
          row.data &&
          typeof row.data === "object" &&
          !Array.isArray(row.data)
            ? row.data
            : {};
        delete tenantData.school.settings.id;
        tenantData.schoolSettingsRecordUpdatedAt = row.updated_at;
      } else if (row.collection === "machines") {
        const machineName = row.data?.name || row.record_id;

        if (!seenMachines.has(machineName)) {
          seenMachines.add(machineName);
          tenantData.machines.push(machineName);
        }

        tenantData.machineRecordMetadata[machineName] = {
          id: row.record_id,
          createdByUserId: row.created_by,
          recordUpdatedAt: row.updated_at,
        };
      } else if (RECORD_COLLECTIONS.includes(row.collection)) {
        if (!seenRecordIds.has(row.collection)) {
          seenRecordIds.set(row.collection, new Set());
        }

        const collectionIds = seenRecordIds.get(row.collection);

        if (!collectionIds.has(row.record_id)) {
          collectionIds.add(row.record_id);

          const recordData =
            row.data &&
            typeof row.data === "object" &&
            !Array.isArray(row.data)
              ? row.data
              : {};

          const inventoryKey =
            row.collection === "productCatalog" ||
            row.collection === "productInventory"
              ? PRODUCT_INVENTORY_SETTINGS[organization.productId]
              : null;
          const schoolField = SCHOOL_COLLECTION_FIELDS[row.collection];
          let target;

          if (inventoryKey) {
            tenantData.settings[inventoryKey] ||= [];
            const products = tenantData.settings[inventoryKey];
            const branchScopedInventory =
              row.collection === "productInventory" &&
              (organization.productId === PRODUCTS.pharmacy.id ||
                organization.productId === PRODUCTS.electricalShop.id ||
                organization.productId === PRODUCTS.supermarket.id);
            const branchProductId = branchScopedInventory
              ? String(recordData.productId || row.record_id.split("::branch::")[0])
              : String(row.record_id);
            const inventoryBranchId = branchScopedInventory
              ? String(recordData.branchId || (row.record_id.includes("::branch::")
                ? row.record_id.split("::branch::").slice(1).join("::")
                : "main"))
              : "";
            const existingIndex = products.findIndex(
              (product) => String(product.id) === branchProductId,
            );
            const product =
              existingIndex >= 0
                ? { ...products[existingIndex] }
              : { id: branchProductId };

            if (row.collection === "productCatalog") {
              Object.assign(product, recordData);
              if (organization.productId === PRODUCTS.pharmacy.id) {
                product.batches = mergePharmacyBatches(
                  recordData.batches || [],
                  product.batches || [],
                );
              }
            } else {
              const inventoryRecord =
                organization.productId === PRODUCTS.pharmacy.id
                  ? {
                      id: row.record_id,
                      batches: (recordData.batches || []).map((batch) => ({
                        id: batch.id,
                        qtyAvailable: batch.qtyAvailable,
                        branchId: inventoryBranchId,
                      })),
                    }
                  : {
                      id: branchScopedInventory ? branchProductId : row.record_id,
                      stockQty: recordData.stockQty,
                        ...(branchScopedInventory
                        ? {
                            stockByBranch: {
                              ...(product.stockByBranch || {}),
                              [inventoryBranchId]: Number(recordData.stockQty) || 0,
                            },
                            stockQty: inventoryBranchId === "main"
                              ? Number(recordData.stockQty) || 0
                              : Number(product.stockQty) || 0,
                          }
                        : {}),
                    };
              const legacyCatalog = { ...recordData };
              delete legacyCatalog.id;
              delete legacyCatalog.stockQty;
              delete legacyCatalog.productId;
              delete legacyCatalog.branchId;
              if (organization.productId === PRODUCTS.pharmacy.id) {
                legacyCatalog.batches = (recordData.batches || []).map(
                  (batch) => {
                    const catalogBatch = { ...batch };
                    delete catalogBatch.qtyAvailable;
                    delete catalogBatch.branchId;
                    delete catalogBatch.stockByBranch;
                    return catalogBatch;
                  },
                );
              } else {
                delete legacyCatalog.batches;
              }
              delete legacyCatalog.createdByUserId;
              delete legacyCatalog.recordUpdatedAt;
              if (
                !product.catalogRecordMetadata &&
                Object.keys(legacyCatalog).length > 0
              ) {
                Object.assign(product, legacyCatalog);
                product.catalogRecordMetadata = {
                  createdByUserId: row.created_by,
                  recordUpdatedAt: null,
                };
              }
              if (organization.productId === PRODUCTS.pharmacy.id) {
                inventoryRecord.batches = mergePharmacyBatches(
                  product.batches || [],
                  inventoryRecord.batches,
                );
              }
              Object.assign(product, inventoryRecord);
            }

            product.id = branchScopedInventory ? branchProductId : row.record_id;
            if (branchScopedInventory) {
              product.inventoryRecordMetadataByBranch = {
                ...(product.inventoryRecordMetadataByBranch || {}),
                [inventoryBranchId]: {
                  createdByUserId: row.created_by,
                  recordUpdatedAt: row.updated_at,
                },
              };
            } else {
              product[
                row.collection === "productCatalog"
                  ? "catalogRecordMetadata"
                  : "inventoryRecordMetadata"
              ] = {
                createdByUserId: row.created_by,
                recordUpdatedAt: row.updated_at,
              };
            }
            if (existingIndex >= 0) products[existingIndex] = product;
            else products.push(product);
            continue;
          } else if (schoolField) {
            tenantData.school[schoolField] ||= [];
            target = tenantData.school[schoolField];
          } else {
            target = tenantData[row.collection];
          }

          target.push({
            ...recordData,

            // Never allow JSON data to overwrite authoritative fields.
            id: row.record_id,
            createdByUserId: row.created_by,
            recordUpdatedAt: row.updated_at,
          });
        }
      }
    }

    if (!rows || rows.length < pageSize) break;

    offset += pageSize;
  }

  if (organization.productId === PRODUCTS.electricalShop.id) {
    const { data: branchQuoteRows, error: branchQuotesError } = await supabase
      .from("electrical_branch_quotes")
      .select("branch_id, quote_id, data, updated_at")
      .eq("organization_id", organization.id)
      .order("branch_id")
      .order("quote_id");
    if (branchQuotesError) {
      // Older/live workspaces may not have the optional branch quote table yet.
      // Do not turn a missing quote feature into a failed tenant load: the rest
      // of the workspace records are valid and should still open in the PWA.
      if (branchQuotesError.code === "PGRST205" || branchQuotesError.code === "42P01") {
        console.warn(
          "Electrical branch quote storage is not installed; continuing with available workspace data.",
        );
      } else {
        console.error("Electrical branch quotes could not be loaded:", branchQuotesError.message);
        return { success: false, error: branchQuotesError };
      }
    } else {
      tenantData.settings.electricalQuotes = (branchQuoteRows || []).map((row) => ({
        ...(row.data || {}),
        id: row.quote_id,
        branchId: row.branch_id,
        recordUpdatedAt: row.updated_at,
      }));
    }
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("user_id, full_name, role")
    .eq("organization_id", organization.id)
    .order("full_name");

  if (membershipError) {
    console.error(
      "Company member list load failed:",
      membershipError.message,
    );

    return { success: false, error: membershipError };
  }

  for (const member of memberships || []) {
    users.push({
      id: member.user_id,
      userId: member.user_id,
      name: member.full_name,
      role: member.role,
    });
  }

  tenantData.users = users;

  // Reassert protected metadata after processing organization settings.
  tenantData.tenantRecordBaselineVersion = 1;

  return {
    success: true,
    data: tenantData,
    revision: 0,
    updatedAt: null,
    migrationRequired: migrationStatus === "legacy_pending",
  };
}

export async function syncToSupabase(
  data,
  organization,
  _expectedRevision = 0,
  previousData = null,
) {
  if (!supabase || !navigator.onLine) {
    return { success: false, reason: "offline_or_no_client" };
  }

  if (!data || typeof data !== "object" || !organization?.id) {
    return { success: false, reason: "invalid_data_or_tenant" };
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    return {
      success: false,
      reason: "not_authenticated",
      error: authError || new Error("A verified sign-in is required."),
    };
  }

  if (authData.user.id !== organization.userId) {
    return {
      success: false,
      reason: "tenant_session_mismatch",
      error: new Error(
        "The signed-in user does not match this company session.",
      ),
    };
  }

  if (!previousData) {
    return {
      success: false,
      reason: "missing_baseline",
      error: new Error(
        "Cannot safely synchronize records without a verified cloud baseline.",
      ),
    };
  }

  if (previousData.tenantRecordBaselineVersion !== 1) {
    return {
      success: false,
      conflict: true,
      reason: "legacy_baseline",
      error: new Error(
        "Local data was saved before tenant-record sync and has no safe record-level baseline.",
      ),
    };
  }

  let changes;

  try {
    changes = buildOrganizationRecordChanges(previousData, data, {
      isOwner: organization.role === "owner",
      productId: organization.productId,
    });
  } catch (error) {
    console.error("Building tenant sync changes failed:", error);

    return {
      success: false,
      reason: "change_build_failed",
      error,
    };
  }

  // Nothing changed. The existing verified baseline remains valid.
  if (!changes.length) {
    return {
      success: true,
      writeAccepted: true,
      reconciled: true,
      revision: 0,
      syncedData: previousData,
      updatedMeta: {},
    };
  }

  if (changes.length > MAX_TENANT_SYNC_CHANGES) {
    return {
      success: false,
      reason: "sync_limit_exceeded",
      error: new Error(
        `This sync contains ${changes.length} changes; the limit is ${MAX_TENANT_SYNC_CHANGES}.`,
      ),
    };
  }

  const serializedChanges = JSON.stringify(changes);
  const payloadBytes = new TextEncoder().encode(serializedChanges).byteLength;

  if (payloadBytes > MAX_TENANT_SYNC_PAYLOAD_BYTES) {
    return {
      success: false,
      reason: "sync_payload_too_large",
      error: new Error(
        "This sync exceeds the safe 7 MiB request limit. Your local data is preserved, but this backlog needs support before it can be uploaded.",
      ),
    };
  }

  let processedCount;
  let syncError;
  let syncStatus;

  try {
    const syncRpc =
      organization.productId === PRODUCTS.water.id
        ? "apply_organization_record_changes_batched"
        : "apply_workspace_record_changes_batched";
    const result = await supabase.rpc(syncRpc, {
      p_organization_id: organization.id,
      p_product_id: organization.productId,
      p_changes: changes,
    });
    processedCount = result.data;
    syncError = result.error;
    syncStatus = result.status;
  } catch (error) {
    console.warn("Tenant data sync response was interrupted:", error);
    return {
      success: false,
      writeAccepted: false,
      outcomeUnknown: true,
      reason: "write_ambiguous",
      error,
    };
  }

  if (syncError) {
    const uniqueKeyCollision = syncError.code === "23505";
    const conflict =
      uniqueKeyCollision || syncError.message.includes("SYNC_CONFLICT");
    if (!conflict) {
      console.error("Tenant data sync failed:", syncError.message);
    }

    if (syncStatus === 0) {
      return {
        success: false,
        writeAccepted: false,
        outcomeUnknown: true,
        reason: "write_ambiguous",
        error: syncError,
      };
    }

    return {
      success: false,
      writeAccepted: false,
      outcomeUnknown: uniqueKeyCollision,
      conflict,
      reason: uniqueKeyCollision ? "write_unique_collision" : "write_failed",
      error: syncError,
    };
  }

  if (Number(processedCount) !== changes.length) {
    console.error(
      "Tenant sync processed-count mismatch:",
      {
        expected: changes.length,
        received: processedCount,
      },
    );

    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "processed_count_mismatch",
      expectedChanges: changes.length,
      processedCount,
    };
  }

  // The server accepted the write. This is not yet a completed sync.
  // Fetch the authoritative tenant state before clearing pending changes.
  if (!navigator.onLine) {
    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "reconciliation_offline",
    };
  }

  let reconciliation;

  try {
    reconciliation = await fetchFromSupabase(organization);
  } catch (error) {
    console.error("Tenant reconciliation failed:", error);

    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "reconciliation_failed",
      error,
    };
  }

  if (!reconciliation?.success || !reconciliation.data) {
    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "reconciliation_failed",
      error: reconciliation?.error || new Error(
        "The server accepted the changes, but the authoritative tenant state could not be retrieved.",
      ),
    };
  }

  if (reconciliation.migrationRequired) {
    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "reconciliation_migration_required",
    };
  }

  const changesVerified = verifyOrganizationRecordChanges(
    previousData,
    data,
    reconciliation.data,
    {
      isOwner: organization.role === "owner",
      productId: organization.productId,
    },
  );

  if (!changesVerified) {
    console.error(
      "Tenant sync reconciliation could not verify every submitted change.",
    );

    return {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      reason: "reconciliation_verification_failed",
    };
  }

  return {
    success: true,
    writeAccepted: true,
    reconciled: true,
    reconciliationPending: false,
    revision: reconciliation.revision ?? 0,
    syncedData: reconciliation.data,
    updatedMeta: null,
  };
}


export async function runTenantSyncSmokeTest(organization) {
  if (!supabase || !navigator.onLine) {
    throw new Error("Connect to the internet before running the tenant sync test.");
  }

  if (!organization?.id || !organization?.productId || !organization?.userId) {
    throw new Error("A signed-in company session is required for the tenant sync test.");
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;

  if (!authData.user || authData.user.id !== organization.userId) {
    throw new Error("The signed-in user does not match this company session.");
  }

  const baseline = await fetchFromSupabase(organization);

  if (!baseline.success) {
    throw baseline.error || new Error("Could not read the tenant cloud baseline.");
  }

  if (baseline.migrationRequired) {
    throw new Error(
      "This company still has a legacy document awaiting owner-approved migration.",
    );
  }

  const batchProbePrefix = `sync-smoke-batch-${crypto.randomUUID()}`;

  const batchProbeChanges = Array.from(
    { length: TENANT_SYNC_BATCH_SIZE + 1 },
    (_, index) => ({
      operation: "delete",
      collection: "notifications",
      id: `${batchProbePrefix}-${index}`,
      expectedUpdatedAt: null,
    }),
  );

  const { data: batchProbeCount, error: batchProbeError } = await supabase.rpc(
    "apply_organization_record_changes_batched",
    {
      p_organization_id: organization.id,
      p_product_id: organization.productId,
      p_changes: batchProbeChanges,
    },
  );

  if (batchProbeError) throw batchProbeError;

  if (Number(batchProbeCount) !== TENANT_SYNC_BATCH_SIZE + 1) {
    throw new Error(
      "The tenant sync batch-boundary check did not process all 1,001 changes.",
    );
  }

  const recordId = `sync-smoke-${crypto.randomUUID()}`;

  const readProbe = () =>
    supabase
      .from("organization_records")
      .select("record_id, data, created_by, updated_at")
      .eq("organization_id", organization.id)
      .eq("product_id", organization.productId)
      .eq("collection", "notifications")
      .eq("record_id", recordId)
      .maybeSingle();

  const applyProbeChange = (change) =>
    supabase.rpc("apply_organization_record_changes_batched", {
      p_organization_id: organization.id,
      p_product_id: organization.productId,
      p_changes: [change],
    });

  let probeMayExist = true;

  try {
    const { error: insertError } = await applyProbeChange({
      operation: "upsert",
      collection: "notifications",
      id: recordId,
      data: {
        id: recordId,
        title: "Temporary tenant sync check",
        message: "Temporary verification record; safe to remove.",
        syncSmokeTest: true,
      },
      expectedUpdatedAt: null,
    });

    if (insertError) throw insertError;

    const { data: saved, error: readError } = await readProbe();
    if (readError) throw readError;

    if (
      !saved ||
      saved.created_by !== authData.user.id ||
      saved.data?.id !== recordId
    ) {
      throw new Error(
        "The test record was not visible through the signed-in tenant read policy.",
      );
    }

    const { error: deleteError } = await applyProbeChange({
      operation: "delete",
      collection: "notifications",
      id: recordId,
      expectedUpdatedAt: saved.updated_at,
    });

    if (deleteError) throw deleteError;

    const { data: remaining, error: verifyDeleteError } = await readProbe();
    if (verifyDeleteError) throw verifyDeleteError;

    if (remaining) {
      throw new Error("The temporary test record could not be confirmed deleted.");
    }

    probeMayExist = false;

    return {
      success: true,
      organizationId: organization.id,
      batchBoundaryVerified: true,
      recordRoundTrip: true,
      cleanupConfirmed: true,
    };
  } catch (error) {
    if (probeMayExist) {
      const { data: existing, error: cleanupReadError } = await readProbe();

      if (cleanupReadError) {
        throw new Error(
          `Tenant sync test failed (${error.message}); cleanup lookup also failed (${cleanupReadError.message}). Probe ID: ${recordId}`,
        );
      }

      if (existing) {
        const { error: cleanupError } = await applyProbeChange({
          operation: "delete",
          collection: "notifications",
          id: recordId,
          expectedUpdatedAt: existing.updated_at,
        });

        if (cleanupError) {
          throw new Error(
            `Tenant sync test failed (${error.message}); temporary probe cleanup failed (${cleanupError.message}). Probe ID: ${recordId}`,
          );
        }
      }
    }

    throw error;
  }
}
