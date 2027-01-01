import {
  syncToSupabase,
  fetchFromSupabase,
  verifyOrganizationRecordChanges,
} from "./supabaseClient.js";
import { getProduct, PRODUCTS } from "../config/products";
import {
  idbGet,
  idbSet,
  idbDelete,
  idbQueueDelete,
  idbQueueSet,
} from "./indexedDb.js";
import { createDefaultSchoolState, DEFAULT_GRADING_SCHEME, GHANA_STAGE_GRADING_SCHEMES } from "../components/school/engine.ts";
import { createDefaultChurchState } from "../components/church/engine.ts";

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
    ? { userId, organization, pending: Boolean(vault.pending), reconciliationPending: Boolean(vault.reconciliationPending), }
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
    pending: false,
    reconciliationPending: false,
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
      reconciliationPending: Boolean(vault.reconciliationPending),
      reconciliationData: snapshot.reconciliationData
        ? normalizeData(snapshot.reconciliationData)
        : null,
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
  reconciliationPending = false,
  reconciliationData = null,
) {
  const vaultStorageKey = `${OFFLINE_VAULT_KEY}:${userId}`;
  const vault = await readMigratedJson(vaultStorageKey);

  if (!vault || !key) {
    throw new Error("Offline access is not unlocked.");
  }

  const encrypted = await encryptOfflineSnapshot(
    {
      userId,
      organization,
      data: normalizeData(data),
      cloudData: cloudData ? normalizeData(cloudData) : null,
      revision,
      reconciliationData: reconciliationData
        ? normalizeData(reconciliationData)
        : null,
    },
    key,
  );

  await idbSet(vaultStorageKey, {
    ...vault,
    ...encrypted,
    pending: Boolean(pending),
    reconciliationPending: Boolean(reconciliationPending),
  });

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
  const cache = await readTenantCache(key);

  if (cache?.reconciliationPending) {
    return;
  }

  await idbDelete(key);
  await idbQueueDelete(`tenant:${organizationId}`);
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

  const validRoles = ["owner", "manager", "cashier", "driver", "worker", "teacher", "student", "general_overseer", "branch_pastor",
    "ministry_leader", "church_secretary", "financial_officer", "member" ];
  const schoolCategories = getProduct("school")?.categories || [];
  if (
    organization?.userId !== userId ||
    typeof organization.id !== "string" ||
    typeof organization.name !== "string" ||
    !getProduct(organization.productId) ||
    typeof organization.userName !== "string" ||
    !validRoles.includes(organization.role) ||
    (organization.schoolLevelCategory != null &&
      !schoolCategories.some(
        (category) => category.id === organization.schoolLevelCategory,
      ))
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
  waterDepotMovements: [],
  productionRuns: [],
  sales: [],
  creditPaybacks: [],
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
    waterDepots: [],
  },
  school: createDefaultSchoolState(),
  auditLog: [],
  church: createDefaultChurchState(),
};

function normalizeChurchState(church) {
  const defaults = createDefaultChurchState();
  const source = church && typeof church === "object" ? church : {};

  return {
    ...defaults,
    ...source,

    settings: {
      ...defaults.settings,
      ...(source.settings || {}),
    },

    members: dedupeArray(source.members),
    registrations: dedupeArray(source.registrations),
    transfers: dedupeArray(source.transfers),

    branches: dedupeArray(source.branches),
    ministries: dedupeArray(source.ministries),
    leaders: dedupeArray(source.leaders),

    soulsWon: dedupeArray(source.soulsWon),
    followUps: dedupeArray(source.followUps),

    attendance: dedupeArray(source.attendance),
    activities: dedupeArray(source.activities),
    specialEvents: dedupeArray(source.specialEvents),

    reports: {
      ...defaults.reports,
      ...(source.reports || {}),
      statistical: dedupeArray(source.reports?.statistical),
      comprehensive: dedupeArray(source.reports?.comprehensive),
      archives: dedupeArray(source.reports?.archives),
    },

    finance: {
      ...defaults.finance,
      ...(source.finance || {}),
      income: dedupeArray(source.finance?.income),
      expenses: dedupeArray(source.finance?.expenses),
    },
  };
}

function normalizeSchoolState(school) {
  const defaults = createDefaultSchoolState();
  const source = school && typeof school === "object" ? school : {};
  const sourceSettings = { ...defaults.settings, ...(source.settings || {}) };
  const savedSchemes = dedupeArray(sourceSettings.gradingSchemes, "id");
  const activeLegacyScheme = savedSchemes.find(
    (scheme) => scheme.id === sourceSettings.activeGradingSchemeId && !scheme.stage,
  );
  const stageSchemes = savedSchemes.map((scheme) => {
    const normalized = scheme.id === activeLegacyScheme?.id
      ? { ...scheme, stage: "primary" }
      : scheme;
    const isUnmodifiedPrimarySetup = scheme.id === DEFAULT_GRADING_SCHEME.id
      && JSON.stringify((scheme.bands || []).map(({ code, minPercent, maxPercent }) => [code, minPercent, maxPercent]))
        === JSON.stringify([["A", 80, 100], ["B", 65, 79.99], ["C", 45, 64.99], ["D", 30, 44.99], ["E", 0, 29.99]]);
    const isUnmodifiedJhsSetup = scheme.id === "ghana-jhs-ae"
      && JSON.stringify((scheme.bands || []).map(({ code, minPercent, maxPercent }) => [code, minPercent, maxPercent]))
        === JSON.stringify([["A", 80, 100], ["B", 65, 79.99], ["C", 45, 64.99], ["D", 30, 44.99], ["E", 0, 29.99]]);
    const isUnmodifiedShsSetup = scheme.id === "ghana-shs-a-u"
      && JSON.stringify((scheme.bands || []).map(({ code, minPercent, maxPercent }) => [code, minPercent, maxPercent]))
        === JSON.stringify([["A", 80, 100], ["B", 70, 79.99], ["C", 60, 69.99], ["D", 50, 59.99], ["E", 40, 49.99], ["F", 30, 39.99], ["G", 20, 29.99], ["U", 0, 19.99]]);
    const isUnmodifiedKgSetup = scheme.id === "ghana-kg-proficiency"
      && JSON.stringify((scheme.bands || []).map(({ code, minPercent, maxPercent }) => [code, minPercent, maxPercent]))
        === JSON.stringify([["G", 0, 49.99], ["S", 50, 79.99], ["B", 80, 100]]);
    const replacement = isUnmodifiedKgSetup
      ? GHANA_STAGE_GRADING_SCHEMES.find((item) => item.id === "ghana-kg-proficiency")
      : isUnmodifiedPrimarySetup
      ? DEFAULT_GRADING_SCHEME
      : isUnmodifiedJhsSetup
        ? GHANA_STAGE_GRADING_SCHEMES.find((item) => item.stage === "jhs")
        : isUnmodifiedShsSetup
          ? GHANA_STAGE_GRADING_SCHEMES.find((item) => item.stage === "shs")
          : null;
    return replacement
      ? { ...replacement, bands: replacement.bands.map((band) => ({ ...band })) }
      : normalized;
  });
  for (const defaultScheme of defaults.settings.gradingSchemes) {
    if (!stageSchemes.some((scheme) => scheme.stage === defaultScheme.stage)) {
      stageSchemes.push(defaultScheme);
    }
  }

  return {
    ...defaults,
    ...source,
    settings: {
      ...sourceSettings,
      gradingSchemes: stageSchemes,
    },
    terms: dedupeArray(source.terms),
    classes: dedupeArray(source.classes),
    subjects: dedupeArray(source.subjects),
    timetable: dedupeArray(source.timetable),
    guardians: dedupeArray(source.guardians),
    students: dedupeArray(source.students),
    attendanceSessions: dedupeArray(source.attendanceSessions),
    scores: dedupeArray(source.scores),
    reportRemarks: dedupeArray(source.reportRemarks, "id"),
    feeStructures: dedupeArray(source.feeStructures),
    feePayments: dedupeArray(source.feePayments),
    expenses: dedupeArray(source.expenses),
    staff: dedupeArray(source.staff).map((member) => ({
      ...member,
      staffCategory: member.staffCategory || member.role || "support_staff",
    })),
    payrollEntries: dedupeArray(source.payrollEntries),
    transfers: dedupeArray(source.transfers),
    campuses: dedupeArray(source.campuses),
    activeCampusId: source.activeCampusId || "all",
    logisticsCatalog: dedupeArray(source.logisticsCatalog),
    logisticsCharges: dedupeArray(source.logisticsCharges),
  };
}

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
    settings: {
      ...emptyData.settings,
      ...(data?.settings || {}),
      waterDepots: data?.settings?.waterDepots ?? data?.settings?.waterWarehouses ?? emptyData.settings.waterDepots,
    },
    school: normalizeSchoolState(data?.school),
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
    waterDepotMovements: dedupeArray(data?.waterDepotMovements ?? data?.waterWarehouseMovements),
    productionRuns: dedupeArray(data?.productionRuns),
    sales: dedupeArray(data?.sales),
    creditPaybacks: dedupeArray(data?.creditPaybacks),
    debtPayments: dedupeArray(data?.debtPayments),
    expenses: dedupeArray(data?.expenses),
    adminExpenses: dedupeArray(data?.adminExpenses),
    bankDeposits: dedupeArray(data?.bankDeposits),
    adminbankDeposits: dedupeArray(data?.adminbankDeposits),
    notifications: dedupeArray(data?.notifications),
    auditLog: dedupeArray(data?.auditLog),
    church: normalizeChurchState(data?.church),
  };
}

function stableSerialize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }

  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(value[key])}`,
      )
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function isPlainRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function mergeThreeWayValue(base, local, remote, path = "schoolSettings") {
  const localChanged = stableSerialize(local) !== stableSerialize(base);
  const remoteChanged = stableSerialize(remote) !== stableSerialize(base);

  if (!localChanged) return { value: remote, conflicts: [] };
  if (!remoteChanged || stableSerialize(local) === stableSerialize(remote)) {
    return { value: local, conflicts: [] };
  }

  if (isPlainRecord(base) && isPlainRecord(local) && isPlainRecord(remote)) {
    const value = {};
    const conflicts = [];
    const keys = new Set([
      ...Object.keys(base),
      ...Object.keys(local),
      ...Object.keys(remote),
    ]);
    for (const key of keys) {
      const result = mergeThreeWayValue(
        base[key],
        local[key],
        remote[key],
        `${path}.${key}`,
      );
      if (result.value !== undefined) value[key] = result.value;
      conflicts.push(...result.conflicts);
    }
    return { value, conflicts };
  }

  return { value: remote, conflicts: [path] };
}

function rebasePendingSchoolSettings(localCache, remoteData) {
  const baselineData = localCache?.cloudData || {};
  const localData = localCache?.data || {};
  const organizationFields = [
    "businessDetails",
    "settings",
    "expenseCategories",
    "rollTypes",
    "bagTypes",
  ];
  const mergedOrganizationFields = {};
  const conflicts = [];

  for (const field of organizationFields) {
    const merged = mergeThreeWayValue(
      baselineData[field],
      localData[field],
      remoteData?.[field],
      `organizationSettings.${field}`,
    );
    mergedOrganizationFields[field] = merged.value;
    conflicts.push(...merged.conflicts);
  }

  const baseline = localCache?.cloudData?.school?.settings || {};
  const local = localCache?.data?.school?.settings || {};
  const remote = remoteData?.school?.settings || {};
  const merged = mergeThreeWayValue(baseline, local, remote);
  conflicts.push(...merged.conflicts);
  if (conflicts.length) return { conflicts };

  return {
    conflicts: [],
    value: normalizeData({
      ...remoteData,
      ...localCache.data,
      ...mergedOrganizationFields,
      school: {
        ...(remoteData.school || {}),
        ...(localCache.data.school || {}),
        settings: merged.value,
      },
      schoolSettingsRecordUpdatedAt: remoteData.schoolSettingsRecordUpdatedAt,
    }),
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

export async function hasPendingTenantCache(
  organizationId,
  expectedData = undefined,
) {
  const cache = await getTenantCache(organizationId);
  if (!cache?.pending) return false;
  return (
    expectedData === undefined ||
    stableSerialize(normalizeData(cache.data)) ===
      stableSerialize(normalizeData(expectedData))
  );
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
        reconciliationPending: Boolean(parsed.reconciliationPending),
        reconciliationData: parsed.reconciliationData
          ? normalizeData(parsed.reconciliationData)
          : null,
      };
    }
    return {
      data: normalizeData(parsed),
      reconciliationPending: false,
      reconciliationData: null,
      revision: 0,
      pending: true,
      cloudData: null,
    };
  } catch (error) {
    console.error("Error reading this company's IndexedDB data:", error);
    throw error;
  }
}

async function writeTenantCache(
  storageKey,
  data,
  revision,
  pending,
  cloudData = data,
  reconciliationPending = false,
  reconciliationData = null
) {
  await idbSet(storageKey, {
    cacheVersion: 1,
    data: normalizeData(data),
    revision,
    pending,
    cloudData: cloudData ? normalizeData(cloudData) : null,
    reconciliationPending: Boolean(reconciliationPending),
    reconciliationData: reconciliationData
      ? normalizeData(reconciliationData)
      : null,
  });
  removeLegacyLocalStorage(storageKey);
}

async function recoverInterruptedTenantSync(
  syncResult,
  previousData,
  submittedData,
  organization,
) {
  // A confirmed optimistic-concurrency conflict means the RPC rejected the
  // transaction. Do not treat it as an interrupted write and compare the
  // uncommitted local records against the server; that creates misleading
  // sync-verify-mismatch errors for every row in the rejected batch.
  if (syncResult.conflict && !syncResult.outcomeUnknown && !syncResult.writeAccepted) {
    return syncResult;
  }
  if (!syncResult.outcomeUnknown && !syncResult.conflict) return syncResult;

  try {
    const latestCloud = await fetchFromSupabase(organization);
    if (
      latestCloud.success &&
      latestCloud.data &&
      verifyOrganizationRecordChanges(
        previousData,
        submittedData,
        latestCloud.data,
        {
          isOwner: organization.role === "owner",
          productId: organization.productId,
        },
      )
    ) {
      return {
        ...syncResult,
        success: true,
        writeAccepted: true,
        reconciled: true,
        reconciliationPending: false,
        revision: latestCloud.revision,
        syncedData: latestCloud.data,
        updatedMeta: null,
        recoveredAfterInterruptedSync: true,
      };
    }
  } catch (error) {
    console.warn("Could not verify an interrupted tenant sync yet:", error);
  }

  return syncResult;
}


async function reconcileOfflineVault(
  tenantStorageKey,
  localCache,
  offlineSnapshot,
) {
  if (!offlineSnapshot?.reconciliationPending) return { localCache };
  const vaultBaseline = offlineSnapshot.cloudData;
  const vaultAcceptedData = offlineSnapshot.reconciliationData;

  if (
    vaultBaseline?.tenantRecordBaselineVersion !== 1 ||
    !vaultAcceptedData
  ) {
    return {
      result: {
        data: localCache?.data || offlineSnapshot.data,
        revision: localCache?.revision ?? offlineSnapshot.revision ?? 0,
        syncStatus: "conflict",
        cloudData: vaultBaseline || null,
      },
    };
  }

  if (localCache?.reconciliationPending) {
    const sameBaseline =
      stableSerialize(localCache.cloudData) ===
      stableSerialize(vaultBaseline);
    const sameAcceptedData =
      stableSerialize(localCache.reconciliationData) ===
      stableSerialize(vaultAcceptedData);

    if (!sameBaseline || !sameAcceptedData) {
      return {
        result: {
          data: localCache.data,
          revision: localCache.revision,
          syncStatus: "conflict",
          cloudData: localCache.cloudData,
        },
      };
    }
  } else {
    await writeTenantCache(
      tenantStorageKey,
      localCache?.data || offlineSnapshot.data,
      localCache?.revision ?? offlineSnapshot.revision ?? 0,
      true,
      vaultBaseline,
      true,
      vaultAcceptedData,
    );

    return { localCache: await readTenantCache(tenantStorageKey) };
  }

  return { localCache };
}

function createConflictResult(localCache, cloudData) {
  return {
    data: localCache.data,
    revision: localCache.revision,
    syncStatus: "conflict",
    cloudData,
  };
}

function createSyncedResult(data, revision) {
  return {
    data,
    revision,
    syncStatus: "synced",
    cloudData: data,
  };
}

const RECONCILABLE_COLLECTIONS = [
  "bagIssuance",
  "issuance",
  "sales",
  "creditPaybacks",
];

function isSalesOrPaybackConflict(collection, lRow, rRow) {
  if (collection !== "sales" && collection !== "creditPaybacks") return false;
  if (!lRow || !rRow) return false;
  if (collection === "sales") {
    return (
      Number(lRow.amountPaid ?? 0) !== Number(rRow.amountPaid ?? 0) ||
      Number(lRow.amountDue ?? 0) !== Number(rRow.amountDue ?? 0) ||
      Number(lRow.creditBags ?? 0) !== Number(rRow.creditBags ?? 0) ||
      Number(lRow.bagsSold ?? 0) !== Number(rRow.bagsSold ?? 0) ||
      String(lRow.verificationStatus || "verified") !==
        String(rRow.verificationStatus || "verified")
    );
  }
  return (
    Number(lRow.amount ?? 0) !== Number(rRow.amount ?? 0) ||
    String(lRow.verificationStatus || "verified") !==
      String(rRow.verificationStatus || "verified")
  );
}

function indexById(rows = []) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row && typeof row === "object" && row.id != null) {
      map.set(String(row.id), row);
    }
  }
  return map;
}

function toRecordTime(row) {
  const raw = row?.recordUpdatedAt || row?.acceptedAt || row?.updatedAt || 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Attempts 3-way record-level reconciliation for bagIssuance and issuance
 * when a manager hits a sync/reconciliation conflict after owner edits.
 */
export function reconcileConflictingRecords(localCache, remoteData) {
  const local = normalizeData(localCache?.data || {});
  const remote = normalizeData(remoteData || {});
  const baseline = localCache?.cloudData ? normalizeData(localCache.cloudData) : null;
  const accepted = localCache?.reconciliationData
    ? normalizeData(localCache.reconciliationData)
    : null;

  const merged = {
    ...remote,
    settings: {
      ...(remote.settings || {}),
      warehouseAcceptanceEnabled:
        local.settings?.warehouseAcceptanceEnabled ??
        remote.settings?.warehouseAcceptanceEnabled,
    },
  };

  const conflictingIds = [];
  const conflictPairs = [];
  let changed = false;

  for (const collection of RECONCILABLE_COLLECTIONS) {
    const remoteMap = indexById(remote[collection]);
    const localMap = indexById(local[collection]);
    const baseMap = indexById(baseline?.[collection]);
    const acceptedMap = indexById(accepted?.[collection]);

    const allIds = new Set([...remoteMap.keys(), ...localMap.keys()]);
    const nextRows = [];

    for (const id of allIds) {
      const rRow = remoteMap.get(id);
      const lRow = localMap.get(id);
      const bRow = baseMap.get(id);
      const aRow = acceptedMap.get(id);

      if (!rRow && lRow) {
        // Manager created a new transfer/acceptance locally that is not yet in remote.
        nextRows.push(lRow);
        changed = true;
        continue;
      }

      if (rRow && !lRow) {
        // Removed or never present locally; accept authoritative remote row.
        nextRows.push(rRow);
        continue;
      }

      if (stableSerialize(lRow) === stableSerialize(rRow)) {
        nextRows.push(rRow);
        continue;
      }

      const localMatchesBaseline =
        bRow && stableSerialize(lRow) === stableSerialize(bRow);
      const localMatchesAccepted =
        aRow && stableSerialize(lRow) === stableSerialize(aRow);
      const ownerReconciledAccepted =
        (collection === "bagIssuance" || collection === "issuance") &&
        rRow?.status === "ACCEPTED" &&
        (lRow?.status === "ACCEPTED" || localMatchesAccepted) &&
        toRecordTime(rRow) >= toRecordTime(lRow);

      if (localMatchesBaseline || localMatchesAccepted || ownerReconciledAccepted) {
        nextRows.push(rRow);
        changed = true;
        continue;
      }

      // Keep authoritative remote on financial sales/payback conflicts and flag for review.
      if (isSalesOrPaybackConflict(collection, lRow, rRow)) {
        nextRows.push(rRow);
        conflictingIds.push(`${collection}:${id}`);
        conflictPairs.push({ collection, id, local: lRow, remote: rRow });
        continue;
      }

      nextRows.push(lRow);
      conflictingIds.push(`${collection}:${id}`);
      conflictPairs.push({ collection, id, local: lRow, remote: rRow });
    }

    merged[collection] = nextRows;
  }

  return {
    mergedData: normalizeData(merged),
    conflictingIds,
    conflictPairs,
    resolved: conflictingIds.length === 0,
    changed,
  };
}

async function applyRemoteTenantData(
  organization,
  localCache,
  remoteResult,
  tenantStorageKey,
  offlineKey,
) {
  if (remoteResult.migrationRequired) {
    return {
      data: localCache?.data || normalizeData(remoteResult.data),
      revision: localCache?.revision || remoteResult.revision,
      syncStatus: "migration_required",
      cloudData: null,
    };
  }

  if (localCache?.reconciliationPending) {
    if (
      localCache.cloudData?.tenantRecordBaselineVersion !== 1 ||
      !localCache.reconciliationData ||
      !remoteResult.data
    ) {
      return createConflictResult(localCache, remoteResult.data);
    }

    const reconciliationVerified = verifyOrganizationRecordChanges(
      localCache.cloudData,
      localCache.reconciliationData,
      remoteResult.data,
      {
        isOwner: organization.role === "owner",
        productId: organization.productId,
      },
    );

    if (!reconciliationVerified) {
      const autoReconciled = reconcileConflictingRecords(
        localCache,
        remoteResult.data,
      );

      if (autoReconciled.resolved) {
        const reconciledData = autoReconciled.mergedData;
        if (offlineKey) {
          try {
            await updateOfflineSnapshot(
              organization.userId,
              organization,
              reconciledData,
              remoteResult.revision,
              offlineKey,
              false,
              reconciledData,
              false,
              null,
            );
          } catch (error) {
            console.error(
              "Could not reconcile the encrypted offline vault:",
              error,
            );
            return createConflictResult(localCache, remoteResult.data);
          }
        }

        await writeTenantCache(
          tenantStorageKey,
          reconciledData,
          remoteResult.revision,
          false,
          reconciledData,
          false,
          null,
        );
        await idbQueueDelete(`tenant:${organization.id}`);
        return createSyncedResult(reconciledData, remoteResult.revision);
      }

      return {
        ...createConflictResult(localCache, remoteResult.data),
        conflictingRecordIds: autoReconciled.conflictingIds,
      };
    }

    const currentLocalData = normalizeData(localCache.data);
    const acceptedData = normalizeData(localCache.reconciliationData);
    if (
      stableSerialize(currentLocalData) !==
      stableSerialize(acceptedData)
    ) {
      return createConflictResult(localCache, remoteResult.data);
    }

    const reconciledData = normalizeData(remoteResult.data);
    if (offlineKey) {
      try {
        await updateOfflineSnapshot(
          organization.userId,
          organization,
          reconciledData,
          remoteResult.revision,
          offlineKey,
          false,
          reconciledData,
          false,
          null,
        );
      } catch (error) {
        console.error(
          "Could not reconcile the encrypted offline vault:",
          error,
        );
        return createConflictResult(localCache, remoteResult.data);
      }
    }

    await writeTenantCache(
      tenantStorageKey,
      reconciledData,
      remoteResult.revision,
      false,
      reconciledData,
      false,
      null,
    );
    return createSyncedResult(reconciledData, remoteResult.revision);
  }

  if (localCache?.pending) {
    return syncPendingTenantCache(
      organization,
      localCache,
      remoteResult,
      tenantStorageKey,
      offlineKey,
    );
  }

  if (localCache && !remoteResult.data) {
    return createConflictResult(localCache, localCache.cloudData);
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
    await idbQueueDelete(`tenant:${organization.id}`);
    return createSyncedResult(remoteData, remoteResult.revision);
  }

  const freshEmpty = normalizeData(emptyData);
  return createSyncedResult(freshEmpty, remoteResult.revision);
}

async function syncPendingTenantCache(
  organization,
  localCache,
  remoteResult,
  tenantStorageKey,
  offlineKey,
) {
  let pendingData = localCache.data;
  let baselineData = localCache.cloudData;

  if (
    organization.productId === PRODUCTS.school?.id &&
    localCache.cloudData?.tenantRecordBaselineVersion === 1 &&
    remoteResult.data
  ) {
    const rebased = rebasePendingSchoolSettings(localCache, remoteResult.data);
    if (rebased.conflicts.length) {
      await idbQueueSet({
        id: `tenant:${organization.id}`,
        organizationId: organization.id,
        productId: organization.productId,
        data: localCache.data,
        revision: localCache.revision,
        cloudData: localCache.cloudData,
        updatedAt: new Date().toISOString(),
      });
      return {
        ...createConflictResult(localCache, remoteResult.data),
        conflictingRecordIds: rebased.conflicts.map(
          (path) =>
            path.startsWith("organizationSettings.")
              ? `organizationSettings:main:${path}`
              : `schoolSettings:main:${path}`,
        ),
      };
    }
    pendingData = rebased.value;
    baselineData = remoteResult.data;
  }

  await idbQueueSet({
    id: `tenant:${organization.id}`,
    organizationId: organization.id,
    productId: organization.productId,
    data: pendingData,
    revision: localCache.revision,
    cloudData: baselineData,
    updatedAt: new Date().toISOString(),
  });

  if (pendingData !== localCache.data || baselineData !== localCache.cloudData) {
    await writeTenantCache(
      tenantStorageKey,
      pendingData,
      localCache.revision,
      true,
      baselineData,
      false,
      null,
    );
  }

  if (baselineData?.tenantRecordBaselineVersion !== 1) {
    return {
      data: localCache.data,
      revision: localCache.revision,
      syncStatus: "legacy_conflict",
      cloudData: remoteResult.data,
    };
  }

  const syncResult = await recoverInterruptedTenantSync(
    await syncToSupabase(
      pendingData,
      organization,
      localCache.revision,
      baselineData,
    ),
    baselineData,
    pendingData,
    organization,
  );

  if (syncResult.success !== true || syncResult.reconciled !== true) {
    const acceptedButUnreconciled = Boolean(
      syncResult.writeAccepted && syncResult.reconciled !== true,
    );

    if (acceptedButUnreconciled) {
      try {
        await writeTenantCache(
          tenantStorageKey,
          pendingData,
          localCache.revision,
          true,
          baselineData,
          true,
          pendingData,
        );

        if (offlineKey) {
          await updateOfflineSnapshot(
            organization.userId,
            organization,
            pendingData,
            localCache.revision,
            offlineKey,
            true,
            baselineData,
            true,
            pendingData,
          );
        }
      } catch (error) {
        console.error(
          "Could not preserve accepted-write recovery information:",
          error,
        );
      }
    }

    return {
      data: pendingData,
      revision: localCache.revision,
      syncStatus:
        acceptedButUnreconciled || syncResult.conflict
          ? "conflict"
          : "pending",
      cloudData: baselineData,
    };
  }

  const refreshed = await fetchFromSupabase(organization);
  const syncedData = syncResult.syncedData
    ? normalizeData(syncResult.syncedData)
    : refreshed.success && refreshed.data
      ? normalizeData(refreshed.data)
      : null;

  if (!syncedData) {
    return createConflictResult(localCache, localCache.cloudData);
  }

  await writeTenantCache(
    tenantStorageKey,
    syncedData,
    syncResult.revision,
    false,
    syncedData,
  );
  await idbQueueDelete(`tenant:${organization.id}`);

  return createSyncedResult(syncedData, syncResult.revision);
}

export async function loadData(
  organization,
  offlineKey = null,
  offlineSnapshot = null,
) {
  const tenantStorageKey = getTenantStorageKey(organization?.id);
  const localCache = await readTenantCache(tenantStorageKey);

  const vaultReconciliation = await reconcileOfflineVault(
    tenantStorageKey,
    localCache,
    offlineSnapshot,
  );
  if (vaultReconciliation.result) return vaultReconciliation.result;

  const currentCache = vaultReconciliation.localCache;
  if (navigator.onLine) {
    const remoteResult = await fetchFromSupabase(organization);
    if (remoteResult.success) {
      return applyRemoteTenantData(
        organization,
        currentCache,
        remoteResult,
        tenantStorageKey,
        offlineKey,
      );
    }
  }

  if (currentCache) {
    return {
      data: currentCache.data,
      revision: currentCache.revision,
      syncStatus: currentCache.reconciliationPending
        ? "conflict"
        : currentCache.pending
          ? "pending"
          : "offline",
      cloudData: currentCache.cloudData,
    };
  }

  return {
    data: normalizeData(emptyData),
    revision: 0,
    syncStatus: "offline",
    cloudData: null,
  };
}

export async function refreshData(
  organization,
  { allowReplacePendingLocal = false, offlineKey = null } = {},
) {
  const tenantStorageKey = getTenantStorageKey(organization?.id);
  const localCache = await readTenantCache(tenantStorageKey);

  const result = await fetchFromSupabase(organization);

  if (!result.success) {
    return { success: false, error: result.error };
  }

  if (result.migrationRequired) {
    return {
      success: false,
      error: new Error(
        "The owner must import the verified legacy company document before cloud data can be refreshed.",
      ),
    };
  }

  // Only an explicit, backed-up replacement may discard pending local data.
  if (
    !allowReplacePendingLocal &&
    (localCache?.reconciliationPending || localCache?.pending)
  ) {
    return {
      success: false,
      conflict: true,
      reconciliationPending: Boolean(localCache.reconciliationPending),
      error: new Error(
        localCache.reconciliationPending
          ? "A previously accepted cloud write still requires reconciliation. Resolve it before refreshing."
          : "This device has pending local changes. Synchronize or resolve them before refreshing.",
      ),
      data: localCache.data,
      revision: localCache.revision,
      cloudData: result.data ? normalizeData(result.data) : null,
    };
  }

  // Do not replace an existing local snapshot with an empty remote
  // result. This may indicate missing or unexpectedly deleted records.
  if (localCache && !result.data) {
    return {
      success: false,
      conflict: true,
      error: new Error(
        "The cloud returned no company data while a local snapshot exists. Refresh was stopped to protect local data.",
      ),
      data: localCache.data,
      revision: localCache.revision,
      cloudData: null,
    };
  }

  const normalized = result.data
    ? normalizeData(result.data)
    : normalizeData(emptyData);

  if (offlineKey) {
    await updateOfflineSnapshot(
      organization.userId,
      organization,
      normalized,
      result.revision,
      offlineKey,
      false,
      normalized,
      false,
      null,
    );
  }

  await writeTenantCache(
    tenantStorageKey,
    normalized,
    result.revision,
    false,
    normalized,
    false,
    null,
  );
  await idbQueueDelete(`tenant:${organization.id}`);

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
  let normalized = normalizeData(data);
  const localCache = await readTenantCache(tenantStorageKey);

  let cloudBaseline =
    localCache?.cloudData ??
    (!localCache?.pending ? localCache?.data : null) ??
    cloudData;

  const existingReconciliationPending = Boolean(
    localCache?.reconciliationPending,
  );

  // Preserve the original accepted snapshot when a previous write
  // is still awaiting reconciliation.
  const reconciliationData = existingReconciliationPending
    ? localCache.reconciliationData
    : null;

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
        existingReconciliationPending,
        reconciliationData,
      );
    }

    // Never clear or replace a cache containing unresolved reconciliation.
    if (existingReconciliationPending || !localOnly) {
      await writeTenantCache(
        tenantStorageKey,
        normalized,
        expectedRevision,
        true,
        cloudBaseline,
        existingReconciliationPending,
        reconciliationData,
      );
    } else {
      await clearTenantCache(organization.id);
    }

    if (!localOnly) {
      await idbQueueSet({
        id: `tenant:${organization.id}`,
        organizationId: organization.id,
        productId: organization.productId,
        data: normalized,
        revision: expectedRevision,
        cloudData: cloudBaseline,
        updatedAt: new Date().toISOString(),
      });
    }

    localSuccess = true;
  } catch (e) {
    localError = e;
    console.error("IndexedDB write failed:", e);
  }

  let syncResult = {
    success: false,
    writeAccepted: false,
    reconciled: false,
    reason: "local_only",
  };

  let syncedData = normalized;
  let revision = expectedRevision;

  // An earlier accepted write must be resolved by loadData() before
  // another cloud write is allowed.
  if (localSuccess && existingReconciliationPending) {
    syncResult = {
      success: false,
      writeAccepted: true,
      reconciled: false,
      reconciliationPending: true,
      conflict: true,
      reason: "previous_reconciliation_pending",
    };
  } else if (localSuccess && navigator.onLine && !localOnly) {
    syncResult = await syncToSupabase(
      normalized,
      organization,
      expectedRevision,
      cloudBaseline,
    );

    if (
      syncResult.conflict &&
      organization.productId === PRODUCTS.school?.id &&
      cloudBaseline?.tenantRecordBaselineVersion === 1
    ) {
      const latestRemote = await fetchFromSupabase(organization);
      if (latestRemote.success && latestRemote.data) {
        const rebased = rebasePendingSchoolSettings(
          { data: normalized, cloudData: cloudBaseline },
          latestRemote.data,
        );
        if (!rebased.conflicts.length) {
          normalized = rebased.value;
          cloudBaseline = latestRemote.data;
          await writeTenantCache(
            tenantStorageKey,
            normalized,
            expectedRevision,
            true,
            cloudBaseline,
          );
          if (offlineKey) {
            await updateOfflineSnapshot(
              organization.userId,
              organization,
              normalized,
              expectedRevision,
              offlineKey,
              true,
              cloudBaseline,
              false,
              null,
            );
          }
          await idbQueueSet({
            id: `tenant:${organization.id}`,
            organizationId: organization.id,
            productId: organization.productId,
            data: normalized,
            revision: expectedRevision,
            cloudData: cloudBaseline,
            updatedAt: new Date().toISOString(),
          });
          syncResult = await syncToSupabase(
            normalized,
            organization,
            expectedRevision,
            cloudBaseline,
          );
        } else {
          syncResult.conflictingRecordIds = rebased.conflicts.map(
            (path) =>
              path.startsWith("organizationSettings.")
                ? `organizationSettings:main:${path}`
                : `schoolSettings:main:${path}`,
          );
        }
      }
    }

    syncResult = await recoverInterruptedTenantSync(
      syncResult,
      cloudBaseline,
      normalized,
      organization,
    );

    if (syncResult.success && syncResult.reconciled === true) {
      if (!syncResult.syncedData) {
        syncResult = {
          ...syncResult,
          success: false,
          reconciled: false,
          reconciliationPending: true,
          reason: "authoritative_reconciliation_data_missing",
        };
      } else {
        syncedData = normalizeData(syncResult.syncedData);
        revision = syncResult.revision ?? expectedRevision;

        try {
          await writeTenantCache(
            tenantStorageKey,
            syncedData,
            revision,
            false,
            syncedData,
            false,
            null,
          );

          if (offlineKey) {
            await updateOfflineSnapshot(
              organization.userId,
              organization,
              syncedData,
              revision,
              offlineKey,
              false,
              syncedData,
              false,
              null,
            );
          }
          await idbQueueDelete(`tenant:${organization.id}`);
        } catch (e) {
          console.error(
            "Failed to persist reconciled tenant state locally:",
            e,
          );

          syncResult = {
            ...syncResult,
            success: false,
            reconciled: false,
            reconciliationPending: true,
            reason: "local_reconciliation_persistence_failed",
            error: e,
          };

          try {
            await writeTenantCache(
              tenantStorageKey,
              normalized,
              expectedRevision,
              true,
              cloudBaseline,
              true,
              normalized,
            );
          } catch (recoveryError) {
            console.error(
              "Failed to restore pending tenant cache:",
              recoveryError,
            );
          }

          if (offlineKey) {
            try {
              await updateOfflineSnapshot(
                organization.userId,
                organization,
                normalized,
                expectedRevision,
                offlineKey,
                true,
                cloudBaseline,
                true,
                normalized,
              );
            } catch (recoveryError) {
              console.error(
                "Failed to restore pending offline snapshot:",
                recoveryError,
              );
            }
          }

          syncedData = normalized;
          revision = expectedRevision;
        }
      }
    } else {
      // Only mark reconciliation pending when the server explicitly
      // confirms that it accepted the write.
      const acceptedButUnreconciled = Boolean(
        syncResult.writeAccepted &&
        syncResult.reconciled !== true,
      );

      try {
        await writeTenantCache(
          tenantStorageKey,
          normalized,
          expectedRevision,
          true,
          cloudBaseline,
          acceptedButUnreconciled,
          acceptedButUnreconciled ? normalized : null,
        );
      } catch (e) {
        console.error(
          "Failed to preserve pending tenant cache:",
          e,
        );
      }

      if (offlineKey) {
        try {
          await updateOfflineSnapshot(
            organization.userId,
            organization,
            normalized,
            expectedRevision,
            offlineKey,
            true,
            cloudBaseline,
            acceptedButUnreconciled,
            acceptedButUnreconciled ? normalized : null,
          );
        } catch (e) {
          console.error(
            "Failed to preserve pending offline snapshot:",
            e,
          );
        }
      }

      if (acceptedButUnreconciled) {
        syncResult = {
          ...syncResult,
          reconciliationPending: true,
        };
      }
    }
  }

  return {
    localSuccess,
    localError,
    syncResult,
    syncedData,
    revision,
  };
}
