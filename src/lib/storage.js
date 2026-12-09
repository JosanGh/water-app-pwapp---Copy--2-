import {
  syncToSupabase,
  fetchFromSupabase,
  applySyncedMetadata,
} from "./supabaseClient.js";
import { getProduct } from "../config/products";
import { idbGet, idbSet, idbDelete } from "./indexedDb.js";

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Utilities & Fuel",
  "Machine Maintenance & Repairs",
  "Raw Materials & Factory Supplies",
  "Salaries & Staff Wages",
  "Transport & Delivery Logistics",
  "Administrative & Office",
  "Taxes, GRA & Regulatory Fees",
  "Marketing & Promotional",
  "Miscellaneous Expenses",
];

export const STORAGE_KEY = "pureledger-ghana-erp-db";
const DARK_MODE_KEY = "aquaflow_dark_mode_active";
const TENANT_CONTEXT_KEY = "water-app-tenant-context";
const OFFLINE_VAULT_KEY = "water-app-offline-vault";
const OFFLINE_USER_KEY = "water-app-offline-user";
const OFFLINE_PIN_ITERATIONS = 310000;
const LEGACY_EXPORT_KEY = "water-app-legacy-exported";

const DEDUPED_RECORD_COLLECTIONS = [
  "rollTypes",
  "intake",
  "issuance",
  "bagTypes",
  "bagIntake",
  "bagIssuance",
  "bagUsage",
  "productionRuns",
  "sales",
  "debtPayments",
  "expenses",
  "adminExpenses",
  "bankDeposits",
  "adminbankDeposits",
  "notifications",
  "auditLog",
];

function dedupeArray(items, seenKey = "id") {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (item && typeof item === "object" && item[seenKey] != null) {
      const k = String(item[seenKey]);
      if (seen.has(k)) continue;
      seen.add(k);
    }
    out.push(item);
  }
  return out;
}

function getLegacyLocalStorage(key) {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeLegacyLocalStorage(key) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore cleanup failure
  }
}

async function readMigratedJson(key) {
  const existing = await idbGet(key);
  if (existing !== null && existing !== undefined) {
    removeLegacyLocalStorage(key);
    return existing;
  }
  const legacyRaw = getLegacyLocalStorage(key);
  if (!legacyRaw) return null;
  const parsed = JSON.parse(legacyRaw);
  await idbSet(key, parsed);
  removeLegacyLocalStorage(key);
  return parsed;
}

async function readMigratedString(key) {
  const existing = await idbGet(key);
  if (existing !== null && existing !== undefined) {
    removeLegacyLocalStorage(key);
    return existing;
  }
  const legacyRaw = getLegacyLocalStorage(key);
  if (legacyRaw === null || legacyRaw === undefined) return null;
  await idbSet(key, legacyRaw);
  removeLegacyLocalStorage(key);
  return legacyRaw;
}

function applySyncedMetadataToData(data, updatedMeta) {
  if (!updatedMeta || !data) return data;
  const next = { ...data };
  const recordsMap = updatedMeta.records || updatedMeta;

  for (const collection of DEDUPED_RECORD_COLLECTIONS) {
    const colMeta = recordsMap?.[collection];
    if (!colMeta || !Array.isArray(next[collection])) continue;
    next[collection] = next[collection].map((item) => {
      if (!item || item.id == null) return item;
      const ts =
        colMeta instanceof Map ? colMeta.get(String(item.id)) : colMeta[String(item.id)];
      return ts ? { ...item, recordUpdatedAt: ts } : item;
    });
  }

  if (recordsMap?.machines && next.machineRecordMetadata) {
    const nextMachineMeta = { ...next.machineRecordMetadata };
    for (const [name, meta] of Object.entries(nextMachineMeta)) {
      const id = String(meta?.id || name);
      const ts =
        recordsMap.machines instanceof Map
          ? recordsMap.machines.get(id)
          : recordsMap.machines[id];
      if (ts) {
        nextMachineMeta[name] = { ...meta, recordUpdatedAt: ts };
      }
    }
    next.machineRecordMetadata = nextMachineMeta;
  }

  if (updatedMeta.settingsUpdatedAt || updatedMeta.organizationSettingsRecordUpdatedAt) {
    next.organizationSettingsRecordUpdatedAt =
      updatedMeta.settingsUpdatedAt || updatedMeta.organizationSettingsRecordUpdatedAt;
  }

  return next;
}

export function isValidOfflinePin(pin) {
  if (!/^[a-z\d]{6}$/i.test(pin)) return false;
  const normalized = pin.toLowerCase();
  if (/(.)\1{3}/.test(normalized)) return false;

  for (let index = 0; index <= normalized.length - 4; index += 1) {
    const sequence = normalized.slice(index, index + 4);
    const codes = [...sequence].map((character) => character.charCodeAt(0));
    const isNumeric = codes.every((code) => code >= 48 && code <= 57);
    const isAlphabetic = codes.every((code) => code >= 97 && code <= 122);
    if (
      (isNumeric || isAlphabetic) &&
      (codes.every((code, offset) => offset === 0 || code === codes[offset - 1] + 1) ||
        codes.every((code, offset) => offset === 0 || code === codes[offset - 1] - 1))
    ) {
      return false;
    }
  }
  return true;
}

function isSupportedOfflinePin(pin) {
  return (
    isValidOfflinePin(pin) ||
    // Keep existing 8–12 digit vaults unlockable after the PIN policy update.
    /^\d{8,12}$/.test(pin)
  );
}

function base64FromBytes(bytes) {
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize),
    );
  }
  return btoa(binary);
}

function bytesFromBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveOfflinePinKey(pin, salt) {
  if (!isSupportedOfflinePin(pin)) {
    throw new Error("Enter a valid 6-character offline PIN.");
  }
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: OFFLINE_PIN_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    256,
  );
  const rawKey = new Uint8Array(bits);
  const verifier = await crypto.subtle.digest("SHA-256", rawKey);
  const key = await crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, verifier: base64FromBytes(new Uint8Array(verifier)) };
}

async function encryptOfflineSnapshot(snapshot, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(snapshot)),
  );
  return {
    iv: base64FromBytes(iv),
    ciphertext: base64FromBytes(new Uint8Array(ciphertext)),
  };
}

export async function getOfflineAccessProfile() {
  const userId = await readMigratedString(OFFLINE_USER_KEY);
  if (!userId) return null;
  const organization = await getCachedOrganizationContext(userId);
  const vault = await readMigratedJson(`${OFFLINE_VAULT_KEY}:${userId}`);
  return organization && vault?.version === 1
    ? { userId, organization, pending: Boolean(vault.pending) }
    : null;
}

export async function enableOfflineAccess(
  userId,
  organization,
  data,
  revision,
  pin,
  cloudData = data,
) {
  if (!userId || organization?.userId !== userId) {
    throw new Error("Sign in to the selected company before enabling offline access.");
  }
  if (!isValidOfflinePin(pin)) {
    throw new Error(
      "Choose a 6-character PIN using letters and/or numbers. Avoid repeated or sequential characters.",
    );
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const { key, verifier } = await deriveOfflinePinKey(pin, salt);
  const encrypted = await encryptOfflineSnapshot(
    {
      userId,
      organization,
      data: normalizeData(data),
      cloudData: cloudData ? normalizeData(cloudData) : null,
      revision,
    },
    key,
  );
  const vaultKey = `${OFFLINE_VAULT_KEY}:${userId}`;
  await idbSet(vaultKey, {
    version: 1,
    userId,
    organizationId: organization.id,
    salt: base64FromBytes(salt),
    verifier,
    ...encrypted,
  });
  removeLegacyLocalStorage(vaultKey);
  await cacheOrganizationContext(userId, organization);
  await idbSet(OFFLINE_USER_KEY, userId);
  removeLegacyLocalStorage(OFFLINE_USER_KEY);
  return key;
}

export async function unlockOfflineAccess(pin) {
  const userId = await readMigratedString(OFFLINE_USER_KEY);
  if (!userId) throw new Error("Offline access has not been enabled on this device.");
  const vault = await readMigratedJson(`${OFFLINE_VAULT_KEY}:${userId}`);
  if (!vault) throw new Error("The encrypted offline company data is missing.");
  if (vault?.version !== 1 || vault.userId !== userId) {
    throw new Error("The offline vault is invalid. Sign in online to restore access.");
  }
  const { key, verifier } = await deriveOfflinePinKey(
    pin,
    bytesFromBase64(vault.salt),
  );
  if (verifier !== vault.verifier) {
    throw new Error("Incorrect offline PIN.");
  }
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytesFromBase64(vault.iv) },
      key,
      bytesFromBase64(vault.ciphertext),
    );
    const snapshot = JSON.parse(new TextDecoder().decode(plaintext));
    if (
      snapshot?.userId !== userId ||
      snapshot?.organization?.userId !== userId ||
      snapshot?.organization?.id !== vault.organizationId ||
      !snapshot.data
    ) {
      throw new Error("The offline snapshot does not match this account.");
    }
    return {
      userId,
      organization: snapshot.organization,
      data: normalizeData(snapshot.data),
      cloudData: snapshot.cloudData
        ? normalizeData(snapshot.cloudData)
        : vault.pending
          ? null
          : normalizeData(snapshot.data),
      revision: Number(snapshot.revision) || 0,
      pending: Boolean(vault.pending),
      key,
    };
  } catch (error) {
    if (error instanceof SyntaxError) throw error;
    throw new Error("Could not decrypt offline data. Check the PIN and try again.");
  }
}

export async function updateOfflineSnapshot(
  userId,
  organization,
  data,
  revision,
  key,
  pending = true,
  cloudData = null,
) {
  const vaultStorageKey = `${OFFLINE_VAULT_KEY}:${userId}`;
  const vault = await readMigratedJson(vaultStorageKey);
  if (!vault || !key) throw new Error("Offline access is not unlocked.");
  const encrypted = await encryptOfflineSnapshot(
    {
      userId,
      organization,
      data: normalizeData(data),
      cloudData: cloudData ? normalizeData(cloudData) : null,
      revision,
    },
    key,
  );
  await idbSet(vaultStorageKey, { ...vault, ...encrypted, pending });
  removeLegacyLocalStorage(vaultStorageKey);
}

export async function clearOfflineAccess(userId) {
  if (!userId) return;
  const vaultKey = `${OFFLINE_VAULT_KEY}:${userId}`;
  await idbDelete(vaultKey);
  removeLegacyLocalStorage(vaultKey);
  const currentOfflineUser = await idbGet(OFFLINE_USER_KEY);
  if (currentOfflineUser === userId) {
    await idbDelete(OFFLINE_USER_KEY);
  }
  removeLegacyLocalStorage(OFFLINE_USER_KEY);
}

export async function clearTenantCache(organizationId) {
  const key = getTenantStorageKey(organizationId);
  await idbDelete(key);
  removeLegacyLocalStorage(key);
}

export async function cacheOrganizationContext(userId, organization) {
  if (!userId || organization?.userId !== userId) {
    throw new Error("The cached company must belong to the signed-in account.");
  }
  const key = `${TENANT_CONTEXT_KEY}:${userId}`;
  await idbSet(key, organization);
  removeLegacyLocalStorage(key);
}

export async function getCachedOrganizationContext(userId) {
  if (!userId) return null;
  const organization = await readMigratedJson(`${TENANT_CONTEXT_KEY}:${userId}`);
  if (!organization) return null;

  const validRoles = ["owner", "manager", "cashier", "driver"];
  if (
    organization?.userId !== userId ||
    typeof organization.id !== "string" ||
    typeof organization.name !== "string" ||
    !getProduct(organization.productId) ||
    typeof organization.userName !== "string" ||
    !validRoles.includes(organization.role)
  ) {
    throw new Error("The saved company session is invalid. Connect online to sign in again.");
  }
  return organization;
}

export function getStoredDarkMode() {
  if (typeof window === "undefined") return false;
  if (document.documentElement.classList.contains("dark")) return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export async function loadStoredDarkMode() {
  if (typeof window === "undefined") return false;
  const stored = await readMigratedString(DARK_MODE_KEY);
  const enabled =
    stored !== null
      ? String(stored) === "true"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
  if (enabled) {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  return enabled;
}

export function setStoredDarkMode(enabled) {
  if (typeof window === "undefined") return;
  if (enabled) {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  removeLegacyLocalStorage(DARK_MODE_KEY);
  void idbSet(DARK_MODE_KEY, String(enabled));
}

export const emptyData = {
  rolesConfig: {
    owner: {
      label: "Business Owner",
      desc: "Full control · Financials · Price setup · Transfers",
      icon: "ShieldCheck",
    },
    manager: {
      label: "Manager",
      desc: "Operations · Production · Stock Acceptance",
      icon: "Users",
    },
    cashier: {
      label: "Cashier",
      desc: "Driver & Customer Sales Entry",
      icon: "Wallet",
    },
    driver: {
      label: "Delivery Driver",
      desc: "Delivery Operations",
      icon: "Truck",
    },
  },
  users: [],
  businessDetails: {
    name: "",
    address: "",
    phone: "",
    tin: "",
    isRegistered: false,
  },
  expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
  rollTypes: [],
  machines: [],
  intake: [],
  issuance: [],
  bagTypes: [],
  bagIntake: [],
  bagIssuance: [],
  bagUsage: [],
  productionRuns: [],
  sales: [],
  debtPayments: [],
  expenses: [],
  adminExpenses: [],
  bankDeposits: [],
  adminbankDeposits: [],
  notifications: [],
  settings: {
    pricePerBag: 0,
    companyName: "",
    lowStockRollKg: 50,
    lowStockBagQty: 200,
    lowStockFinishedBags: 500,
  },
  auditLog: [],
};

export function normalizeData(data = {}) {
  return {
    ...emptyData,
    ...data,
    rolesConfig: { ...emptyData.rolesConfig, ...(data?.rolesConfig || {}) },
    expenseCategories: Array.isArray(data?.expenseCategories)
      ? [...data.expenseCategories]
      : [...DEFAULT_EXPENSE_CATEGORIES],
    machines: Array.isArray(data?.machines) ? [...new Set(data.machines)] : [],
    machineRecordMetadata: data?.machineRecordMetadata
      ? { ...data.machineRecordMetadata }
      : undefined,
    settings: { ...emptyData.settings, ...(data?.settings || {}) },
    businessDetails: {
      ...emptyData.businessDetails,
      ...(data?.businessDetails || {}),
    },
    users: Array.isArray(data?.users)
      ? dedupeArray(
          data.users.map(({ password: _password, ...user }) => ({ ...user })),
        )
      : [],
    rollTypes: dedupeArray(data?.rollTypes),
    intake: dedupeArray(data?.intake),
    issuance: dedupeArray(data?.issuance),
    bagTypes: dedupeArray(data?.bagTypes),
    bagIntake: dedupeArray(data?.bagIntake),
    bagIssuance: dedupeArray(data?.bagIssuance),
    bagUsage: dedupeArray(data?.bagUsage),
    productionRuns: dedupeArray(data?.productionRuns),
    sales: dedupeArray(data?.sales),
    debtPayments: dedupeArray(data?.debtPayments),
    expenses: dedupeArray(data?.expenses),
    adminExpenses: dedupeArray(data?.adminExpenses),
    bankDeposits: dedupeArray(data?.bankDeposits),
    adminbankDeposits: dedupeArray(data?.adminbankDeposits),
    notifications: dedupeArray(data?.notifications),
    auditLog: dedupeArray(data?.auditLog),
  };
}

function getTenantStorageKey(organizationId) {
  if (!organizationId) throw new Error("A company is required to load data.");
  return `${STORAGE_KEY}:${organizationId}`;
}

async function getTenantCache(organizationId) {
  const storageKey = getTenantStorageKey(organizationId);
  const parsed = await readMigratedJson(storageKey);
  if (!parsed) return null;
  if (parsed?.cacheVersion === 1 && parsed.data) return parsed;
  return {
    cacheVersion: 0,
    data: parsed,
    pending: true,
    cloudData: null,
  };
}

export async function hasPendingTenantCache(organizationId) {
  const cache = await getTenantCache(organizationId);
  return Boolean(cache?.pending);
}

export async function downloadPendingTenantCache(organizationId) {
  const cache = await getTenantCache(organizationId);
  if (!cache?.pending) return false;

  const backup = {
    exportedAt: new Date().toISOString(),
    organizationId,
    note: "Unconfirmed local data. Reconcile with the owner before importing.",
    cache,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `water-app-pending-${organizationId}.json`;
  link.click();
  URL.revokeObjectURL(url);

  const exportFlagKey = `${LEGACY_EXPORT_KEY}:${organizationId}`;
  await idbSet(exportFlagKey, "true");
  removeLegacyLocalStorage(exportFlagKey);
  return true;
}

export async function hasDownloadedPendingTenantCache(organizationId) {
  const flag = await readMigratedString(`${LEGACY_EXPORT_KEY}:${organizationId}`);
  return flag === "true";
}

async function readTenantCache(storageKey) {
  try {
    const parsed = await readMigratedJson(storageKey);
    if (!parsed) return null;
    if (parsed?.cacheVersion === 1 && parsed.data) {
      return {
        data: normalizeData(parsed.data),
        revision: Number(parsed.revision) || 0,
        pending: Boolean(parsed.pending),
        cloudData: Object.hasOwn(parsed, "cloudData")
          ? parsed.cloudData
            ? normalizeData(parsed.cloudData)
            : null
          : parsed.pending
            ? null
            : normalizeData(parsed.data),
      };
    }
    return {
      data: normalizeData(parsed),
      revision: 0,
      pending: true,
      cloudData: null,
    };
  } catch (error) {
    console.error("Error reading this company's IndexedDB data:", error);
    return null;
  }
}

async function writeTenantCache(
  storageKey,
  data,
  revision,
  pending,
  cloudData = data,
) {
  await idbSet(storageKey, {
    cacheVersion: 1,
    data: normalizeData(data),
    revision,
    pending,
    cloudData: cloudData ? normalizeData(cloudData) : null,
  });
  removeLegacyLocalStorage(storageKey);
}

export async function loadData(organization) {
  const tenantStorageKey = getTenantStorageKey(organization?.id);
  const localCache = await readTenantCache(tenantStorageKey);

  if (navigator.onLine) {
    const remoteResult = await fetchFromSupabase(organization);
    if (remoteResult.success) {
      if (remoteResult.migrationRequired) {
        return {
          data: localCache?.data || normalizeData(remoteResult.data),
          revision: localCache?.revision || remoteResult.revision,
          syncStatus: "migration_required",
          cloudData: null,
        };
      }
      if (localCache?.pending) {
        if (localCache.cloudData?.tenantRecordBaselineVersion !== 1) {
          return {
            data: localCache.data,
            revision: localCache.revision,
            syncStatus: "legacy_conflict",
            cloudData: remoteResult.data,
          };
        }
        const syncResult = await syncToSupabase(
          localCache.data,
          organization,
          localCache.revision,
          localCache.cloudData,
        );
        if (!syncResult.success) {
          return {
            data: localCache.data,
            revision: localCache.revision,
            syncStatus: syncResult.conflict ? "conflict" : "pending",
            cloudData: localCache.cloudData,
          };
        }
        const refreshed = await fetchFromSupabase(organization);
        const syncedData = refreshed.success
        ? normalizeData(refreshed.data)
        : applySyncedMetadata(localCache.data, syncResult.updatedMeta);
        await writeTenantCache(
          tenantStorageKey,
          syncedData,
          syncResult.revision,
          false,
          syncedData,
        );
        return {
          data: syncedData,
          revision: syncResult.revision,
          syncStatus: "synced",
          cloudData: syncedData,
        };
      }
      if (localCache && !remoteResult.data) {
        return {
          data: localCache.data,
          revision: localCache.revision,
          syncStatus: "conflict",
          cloudData: localCache.cloudData,
        };
      }
      if (remoteResult.data) {
        const remoteData = normalizeData(remoteResult.data);
        await writeTenantCache(
          tenantStorageKey,
          remoteData,
          remoteResult.revision,
          false,
          remoteData,
        );
        return {
          data: remoteData,
          revision: remoteResult.revision,
          syncStatus: "synced",
          cloudData: remoteData,
        };
      }
      const freshEmpty = normalizeData(emptyData);
      return {
        data: freshEmpty,
        revision: remoteResult.revision,
        syncStatus: "synced",
        cloudData: normalizeData(emptyData),
      };
    }
  }

  if (localCache) {
    return {
      data: localCache.data,
      revision: localCache.revision,
      syncStatus: localCache.pending ? "pending" : "offline",
      cloudData: localCache.cloudData,
    };
  }

  return {
    data: normalizeData(emptyData),
    revision: 0,
    syncStatus: "offline",
    cloudData: null,
  };
}

export async function refreshData(organization) {
  const result = await fetchFromSupabase(organization);
  if (!result.success) return { success: false, error: result.error };
  if (result.migrationRequired) {
    return {
      success: false,
      error: new Error(
        "The owner must import the verified legacy company document before cloud data can be refreshed.",
      ),
    };
  }
  if (!result.data) {
    return {
      success: true,
      data: normalizeData(emptyData),
      revision: result.revision,
      cloudData: normalizeData(emptyData),
    };
  }

  const normalized = normalizeData(result.data);
  await writeTenantCache(
    getTenantStorageKey(organization.id),
    normalized,
    result.revision,
    false,
    normalized,
  );
  return {
    success: true,
    data: normalized,
    revision: result.revision,
    cloudData: normalized,
  };
}

export async function saveData(
  data = {},
  organization,
  expectedRevision = 0,
  { offlineKey = null, localOnly = false, cloudData = null } = {},
) {
  const tenantStorageKey = getTenantStorageKey(organization?.id);
  const normalized = normalizeData(data);
  const localCache = await readTenantCache(tenantStorageKey);
  const cloudBaseline =
    localCache?.cloudData ??
    (!localCache?.pending ? localCache?.data : null) ??
    cloudData;
  let localSuccess = false;
  let localError = null;

  try {
    if (offlineKey) {
      await updateOfflineSnapshot(
        organization.userId,
        organization,
        normalized,
        expectedRevision,
        offlineKey,
        true,
        cloudBaseline,
      );
      if (localOnly) {
        await clearTenantCache(organization.id);
      } else {
        await writeTenantCache(
          tenantStorageKey,
          normalized,
          expectedRevision,
          true,
          cloudBaseline,
        );
      }
    } else {
      await writeTenantCache(
        tenantStorageKey,
        normalized,
        expectedRevision,
        true,
        cloudBaseline,
      );
    }
    localSuccess = true;
  } catch (e) {
    localError = e;
    console.error("IndexedDB write failed:", e);
  }

  let syncResult = { success: false, reason: "local_only" };
  let syncedData = normalized;
  if (localSuccess && navigator.onLine && !localOnly) {
    syncResult = await syncToSupabase(
      normalized,
      organization,
      expectedRevision,
      cloudBaseline,
    );
    if (syncResult.success) {
      syncedData = applySyncedMetadata(normalized, syncResult.updatedMeta);
      await writeTenantCache(
        tenantStorageKey,
        syncedData,
        syncResult.revision,
        false,
        syncedData,
      );
      if (offlineKey) {
        await updateOfflineSnapshot(
          organization.userId,
          organization,
          syncedData,
          syncResult.revision,
          offlineKey,
          false,
          syncedData,
        );
      }
    }
  }

  return {
    localSuccess,
    localError,
    syncResult,
    syncedData,
    revision: syncResult.success ? syncResult.revision : expectedRevision,
  };
}
