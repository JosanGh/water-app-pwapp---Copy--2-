import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { Droplets } from "lucide-react";
import {
  applySyncedMetadata,
  createOrganization,
  acceptOrganizationInvite,
  backfillOrganizationDocument,
  getAuthenticatedUser,
  getPersistedSessionUser,
  getOrganization,
  getSupabaseStatus,
  isPlatformSubscriptionAdmin,
  organizationHasSubscriptionAccess,
  runTenantSyncSmokeTest,
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
  supabase,
  syncToSupabase,
  updatePassword,
  updateOrganizationName,
} from "./lib/supabaseClient";
import {
  cacheOrganizationContext,
  clearOfflineAccess,
  clearTenantCache,
  downloadPendingTenantCache,
  enableOfflineAccess,
  emptyData,
  getOfflineAccessProfile,
  getCachedOrganizationContext,
  getStoredDarkMode,
  hasDownloadedPendingTenantCache,
  hasPendingTenantCache,
  loadData,
  loadStoredDarkMode,
  normalizeData,
  refreshData,
  saveData,
  setStoredDarkMode,
  unlockOfflineAccess,
  updateOfflineSnapshot,
} from "./lib/storage";
import { uid } from "./lib/helpers";
import { CSS_TOOLKIT } from "./styles/styles";
import { getRoleMeta, hasPermission } from "./config/roles";
import { isProductPage, PRODUCTS } from "./config/products";
import { Toast } from "./components/water-factory/Toast";
import { LoginScreen } from "./components/LoginScreen";
import { BusinessDetailsModal } from "./components/water-factory/BusinessDetailsModal";
import { Sidebar, TopBar } from "./components/water-factory/Navigation";
import { TermsAndPolicy } from "./components/water-factory/TermsAndPolicy";

const Dashboard = lazy(() =>
  import("./components/water-factory/Dashboard").then((module) => ({
    default: module.Dashboard,
  })),
);
const WarehouseModule = lazy(() =>
  import("./components/water-factory/WarehouseAndPackingModule").then(
    (module) => ({
      default: module.WarehouseModule,
    }),
  ),
);
const ProductionModule = lazy(() =>
  import("./components/water-factory/ProductionModule").then((module) => ({
    default: module.ProductionModule,
  })),
);
const SalesModule = lazy(() =>
  import("./components/water-factory/SalesModule").then((module) => ({
    default: module.SalesModule,
  })),
);
const ReportsModule = lazy(() =>
  import("./components/water-factory/ReportsAndDrivers").then((module) => ({
    default: module.ReportsModule,
  })),
);
const AdminManagementModule = lazy(() =>
  import("./components/water-factory/AdminAndRole").then((module) => ({
    default: module.AdminManagementModule,
  })),
);
const AuditLog = lazy(() =>
  import("./components/water-factory/AuditLog").then((module) => ({
    default: module.AuditLog,
  })),
);
const OverallGeneralReportView = lazy(() =>
  import("./components/water-factory/OverallGeneralReportView").then(
    (module) => ({
      default: module.OverallGeneralReportView,
    }),
  ),
);
const ElectricalShopDashboard = lazy(() =>
  import("./components/electrical/dashboard").then((module) => ({
    default: module.ElectricalShopDashboard,
  })),
);
const SupermarketDashboard = lazy(() =>
  import("./components/supermarket/dashboard").then((module) => ({
    default: module.SupermarketDashboard,
  })),
);
const PharmacyDashboard = lazy(() =>
  import("./components/pharmacy/dashboard").then((module) => ({
    default: module.PharmacyDashboard,
  })),
);
const SubscriptionAdminPortal = lazy(() =>
  import("./components/admin/SubscriptionAdminPortal").then((module) => ({
    default: module.SubscriptionAdminPortal,
  })),
);

const ACTIVE_PAGE_KEY = "pureledger_active_page";
const WORKSPACE_PRODUCT_KEY = "pureledger_workspace_product";

class WorkspacePageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("Workspace page failed to render:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <section
          role="alert"
          className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-6 text-amber-950 dark:text-amber-100"
        >
          <h1 className="text-lg font-bold">This page could not be loaded</h1>
          <p className="mt-2 text-sm">
            Your saved company data has not been cleared. Check your connection,
            then reload the app to try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-[#0B3B45] px-4 py-2 text-sm font-semibold text-white"
          >
            Reload app
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [platformSubscriptionAdmin, setPlatformSubscriptionAdmin] =
    useState(false);
  const [offlineProfile, setOfflineProfile] = useState(null);
  const [offlineRecoveryRequired, setOfflineRecoveryRequired] = useState(false);
  const [darkMode, setDarkMode] = useState(() => getStoredDarkMode());

  const [page, setPage] = useState(() => {
    return sessionStorage.getItem(ACTIVE_PAGE_KEY) || "dashboard";
  });
  const [workspaceProductId, setWorkspaceProductId] = useState(() => {
    const savedProduct = sessionStorage.getItem(WORKSPACE_PRODUCT_KEY);
    return Object.values(PRODUCTS).some(
      (product) => product.id === savedProduct,
    )
      ? savedProduct
      : PRODUCTS.water.id;
  });

  const [data, setData] = useState(() => normalizeData(emptyData));
  const [loaded, setLoaded] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [syncStatus, setSyncStatus] = useState("idle");
  const [online, setOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showBusinessModal, setShowBusinessModal] = useState(false);
  const [confirmLegacyReplace, setConfirmLegacyReplace] = useState(false);
  const supabaseConfigured = getSupabaseStatus().configured;

  const dataRef = useRef(data);
  const syncStatusRef = useRef(syncStatus);
  const revisionRef = useRef(0);
  const cloudBaseDataRef = useRef(null);
  const saveQueueRef = useRef(Promise.resolve());
  const inFlightSavesRef = useRef(0);
  const offlineKeyRef = useRef(null);
  const offlineOnlyRef = useRef(false);
  const expiryReminderRunRef = useRef("");
  const toastTimerRef = useRef(null);

  const setAppData = useCallback((nextData) => {
    dataRef.current = nextData;
    setData(nextData);
  }, []);

  const setAppSyncStatus = useCallback((nextStatus) => {
    syncStatusRef.current = nextStatus;
    setSyncStatus(nextStatus);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    let mounted = true;
    loadStoredDarkMode()
      .then((enabled) => {
        if (mounted) setDarkMode(Boolean(enabled));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const toggleDarkMode = useCallback(() => {
    const next = !darkMode;
    setDarkMode(next);
    setStoredDarkMode(next);
  }, [darkMode]);

  useEffect(() => {
    document.title = organization?.name || "Water Operations";
  }, [organization?.name]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV || !organization) return undefined;
    const smokeTest = () => runTenantSyncSmokeTest(organization);
    window.runTenantSyncSmokeTest = smokeTest;
    return () => {
      if (window.runTenantSyncSmokeTest === smokeTest) {
        delete window.runTenantSyncSmokeTest;
      }
    };
  }, [organization]);

  const handleWorkspaceProductChange = useCallback((productId) => {
    if (!Object.values(PRODUCTS).some((product) => product.id === productId)) {
      return;
    }
    sessionStorage.setItem(WORKSPACE_PRODUCT_KEY, productId);
    setWorkspaceProductId(productId);
  }, []);

  const activateUser = useCallback(
    async (
      user,
      offlineOrganization = null,
      offlineSnapshot = null,
      offlineKey = null,
      selectedProductId = workspaceProductId,
    ) => {
      setAuthError("");
      const isPlatformAdmin =
        navigator.onLine && (await isPlatformSubscriptionAdmin());
      setPlatformSubscriptionAdmin(isPlatformAdmin);
      if (isPlatformAdmin) {
        setAuthUser(user);
        setOrganization(null);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        return;
      }

      const memberOrganization =
        offlineOrganization ||
        (await getOrganization(user.id, selectedProductId));
      if (!memberOrganization) {
        setAuthUser(user);
        setOrganization(null);
        setPlatformSubscriptionAdmin(false);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        return;
      }

      if (navigator.onLine) {
        try {
          await cacheOrganizationContext(user.id, memberOrganization);
        } catch (error) {
          console.error(
            "Could not cache the company session for offline use:",
            error,
          );
        }
      }

      if (!organizationHasSubscriptionAccess(memberOrganization)) {
        setAuthUser(user);
        setOrganization(memberOrganization);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        setAppSyncStatus("idle");
        return;
      }

      const loadedTenant =
        offlineSnapshot || (await loadData(memberOrganization));
      revisionRef.current = loadedTenant.revision;
      cloudBaseDataRef.current = loadedTenant.cloudData || null;
      if (offlineKey) offlineKeyRef.current = offlineKey;
      setAuthUser(user);
      setOrganization(memberOrganization);
      setSession({
        id: user.id,
        email: user.email,
        name: memberOrganization.userName,
        role: memberOrganization.role,
      });
      setAppSyncStatus(loadedTenant.syncStatus);
      setAppData({
        ...loadedTenant.data,
        businessDetails: {
          ...loadedTenant.data.businessDetails,
          name: memberOrganization.name,
        },
        settings: {
          ...loadedTenant.data.settings,
          companyName: memberOrganization.name,
        },
      });
      setLoaded(true);
    },
    [setAppData, setAppSyncStatus, workspaceProductId],
  );

  useEffect(() => {
    if (!session || !organization) return undefined;

    if (
      organization.subscriptionStatus === "active" &&
      organization.subscriptionPlan === "one-time" &&
      !organization.expiresAt
    ) {
      return undefined;
    }

    const candidates =
      organization.subscriptionStatus === "active"
        ? [organization.expiresAt, organization.graceUntil]
        : organization.subscriptionStatus === "grace_period"
          ? [organization.graceUntil]
          : [];

    const validEndTimes = candidates
      .filter(Boolean)
      .map((value) => new Date(value).getTime())
      .filter((ms) => Number.isFinite(ms));

    if (!validEndTimes.length) return undefined;

    const accessEndMs = Math.max(...validEndTimes);
    const MAX_TIMEOUT_MS = 2_147_483_647; // ~24.85 days (32-bit setTimeout limit)
    let timeoutId = null;

    const scheduleExpirationCheck = () => {
      const remainingMs = accessEndMs - Date.now();
      if (remainingMs <= 0) {
        setSession(null);
        setAppData(normalizeData(emptyData));
        setAppSyncStatus("idle");
        setOrganization((current) =>
          current
            ? {
                ...current,
                subscriptionStatus: "expired",
                hasSubscriptionAccess: false,
              }
            : current,
        );
        return;
      }
      timeoutId = window.setTimeout(
        scheduleExpirationCheck,
        Math.min(remainingMs, MAX_TIMEOUT_MS),
      );
    };

    scheduleExpirationCheck();

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [organization, session, setAppData, setAppSyncStatus]);

  const showToast = useCallback((msg, tone = "ok") => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ msg, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    let active = true;
    const restoreAuth = async () => {
      try {
        let profile = null;
        try {
          profile = await getOfflineAccessProfile();
        } catch (error) {
          console.error("Saved offline access could not be read:", error);
          showToast(
            "Saved offline data could not be checked. Continuing with cloud sign-in.",
            "warn",
          );
        }
        if (active) setOfflineProfile(profile);
        if (navigator.onLine) {
          const user = await getAuthenticatedUser();
          if (active && user && profile?.userId === user.id && profile.pending) {
            setAuthUser(user);
            setOfflineRecoveryRequired(true);
          } else if (active && user) {
            await activateUser(user);
          }
        } else {
          const user = await getPersistedSessionUser();
          if (active && user) {
            const cachedOrganization = await getCachedOrganizationContext(
              user.id,
            );
            if (!cachedOrganization) {
              throw new Error(
                "No saved company session is available offline. Connect to the internet and sign in first.",
              );
            }
            handleWorkspaceProductChange(cachedOrganization.productId);
            await activateUser(
              user,
              cachedOrganization,
              null,
              null,
              cachedOrganization.productId,
            );
          }
        }
      } catch (error) {
        if (active) setAuthError(error.message);
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    restoreAuth();
    const subscription = supabase?.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && active) {
        setPasswordRecovery(true);
      }
      if (event === "SIGNED_OUT" && active) {
        setPasswordRecovery(false);
        setOfflineRecoveryRequired(false);
        setAuthError("");
        setAuthUser(null);
        setOrganization(null);
        setPlatformSubscriptionAdmin(false);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(false);
      }
    })?.data?.subscription;

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [activateUser, handleWorkspaceProductChange, setAppData, showToast]);

  const handlePageChange = useCallback((newPage) => {
    setPage(newPage);
    sessionStorage.setItem(ACTIVE_PAGE_KEY, newPage);
  }, []);

  useEffect(() => {
    if (!session || !organization) return;
    if (organization.productId === PRODUCTS.supermarket.id) {
      const allowedSupermarketPages = [
        "supermarket:pos",
        ...(session.role === "owner" || session.role === "manager"
          ? ["supermarket:inventory", "supermarket:reports"]
          : []),
        "supermarket:cashbook",
        ...(session.role === "owner" ? ["supermarket:settings", "audit"] : []),
        "terms",
      ];
      if (!allowedSupermarketPages.includes(page)) {
        handlePageChange("supermarket:pos");
      }
      return;
    }
    if (organization.productId === PRODUCTS.pharmacy.id) {
      const allowedPharmacyPages = [
        "pharmacy:pos",
        ...(session.role === "owner" || session.role === "manager"
          ? ["pharmacy:inventory", "pharmacy:clinical"]
          : []),
        "pharmacy:cashbook",
        ...(session.role === "owner" ? ["pharmacy:settings", "audit"] : []),
        "terms",
      ];
      if (!allowedPharmacyPages.includes(page)) {
        handlePageChange("pharmacy:pos");
      }
      return;
    }
    if (organization.productId === PRODUCTS.electricalShop.id) {
      const allowedElectricalPages = [
        PRODUCTS.electricalShop.id,
        ...(session.role === "owner" ? ["audit"] : []),
        "terms",
      ];
      if (!allowedElectricalPages.includes(page)) {
        handlePageChange(PRODUCTS.electricalShop.id);
      }
      return;
    }
    if (
      isProductPage(page) ||
      page.startsWith("supermarket:") ||
      page.startsWith("pharmacy:") ||
      page.startsWith("electricalShop:") ||
      !hasPermission(session.role, page)
    ) {
      const landingPage = getRoleMeta(session.role).defaultLandingPage;
      if (landingPage !== page) handlePageChange(landingPage);
    }
  }, [handlePageChange, organization, page, session]);

  const persistTenantData = useCallback(
    (nextData, tenant = organization) => {
      const save = saveQueueRef.current
        .catch(() => undefined)
        .then(() =>
          saveData(nextData, tenant, revisionRef.current, {
            offlineKey: offlineKeyRef.current,
            localOnly: offlineOnlyRef.current,
            cloudData: cloudBaseDataRef.current,
          }),
        )
        .then((result) => {
          if (result.syncResult.success) {
            revisionRef.current = result.revision;
            const syncedNext =
              result.syncedData ||
              (result.syncResult.updatedMeta
                ? applySyncedMetadata(nextData, result.syncResult.updatedMeta)
                : nextData);
            cloudBaseDataRef.current = syncedNext;
            if (result.syncResult.updatedMeta) {
              setAppData(
                applySyncedMetadata(
                  dataRef.current,
                  result.syncResult.updatedMeta,
                ),
              );
            }
          }
          return result;
        });
      saveQueueRef.current = save.catch(() => undefined);
      return save;
    },
    [organization, setAppData],
  );

  const syncOrRefresh = useCallback(async () => {
    if (
      !loaded ||
      !organization ||
      !navigator.onLine ||
      offlineOnlyRef.current
    ) {
      return;
    }

    const currentStatus = syncStatusRef.current;
    if (
      inFlightSavesRef.current > 0 ||
      currentStatus === "saving" ||
      currentStatus === "migration_required"
    ) {
      return;
    }

    try {
      if (currentStatus === "conflict" || currentStatus === "legacy_conflict") {
        showToast(
          currentStatus === "legacy_conflict"
            ? "Local data predates tenant-record sync. Export it before replacing this device copy with cloud data."
            : "Sync conflict: local entries are preserved. Ask the company owner to reconcile changes before continuing.",
          "warn",
        );
        return;
      }

      if (currentStatus === "pending" || currentStatus === "error") {
        const result = await persistTenantData(dataRef.current);
        if (!result.localSuccess || !result.syncResult.success) {
          const conflict = result.syncResult.conflict;
          setAppSyncStatus(
            !result.localSuccess ? "error" : conflict ? "conflict" : "pending",
          );
          showToast(
            !result.localSuccess
              ? `Local save failed: ${result.localError?.message || "storage write failed"}`
              : conflict
                ? "Sync conflict: local entries are preserved and were not uploaded."
                : result.syncResult.error?.message
                  ? `Cloud sync failed: ${result.syncResult.error.message}`
                  : "Cloud sync failed. Your local entries are still saved on this device.",
            "warn",
          );
          return;
        }
        if (inFlightSavesRef.current === 0) {
          setAppSyncStatus("synced");
        }
        return;
      }

      const remote = await refreshData(organization);
      if (!remote.success) {
        setAppSyncStatus("pending");
        showToast("Could not verify cloud data. Local data is unchanged.", "warn");
        return;
      }

      if (
        inFlightSavesRef.current > 0 ||
        syncStatusRef.current === "saving" ||
        syncStatusRef.current === "pending"
      ) {
        return;
      }

      revisionRef.current = remote.revision;
      setAppData(remote.data);
      cloudBaseDataRef.current = remote.cloudData || remote.data;
      setAppSyncStatus("synced");
    } catch (error) {
      setAppSyncStatus("pending");
      showToast(`Cloud sync error: ${error.message}`, "warn");
    }
  }, [
    loaded,
    organization,
    persistTenantData,
    setAppData,
    setAppSyncStatus,
    showToast,
  ]);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      syncOrRefresh();
    };
    const off = () => setOnline(false);
    const onFocus = () => {
      if (navigator.onLine) syncOrRefresh();
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("focus", onFocus);
    };
  }, [syncOrRefresh]);

  const mutate = useCallback(
    (updater, auditAction, auditDetail) => {
      const currentStatus = syncStatusRef.current;
      if (
        currentStatus === "migration_required" ||
        currentStatus === "legacy_conflict"
      ) {
        showToast(
          "Company records are locked until the pending data is reconciled.",
          "warn",
        );
        return;
      }

      const prev = dataRef.current;
      const draft = updater(prev);
      const withAudit = session
        ? {
            ...draft,
            auditLog: [
              {
                id: uid(),
                ts: new Date().toISOString(),
                user: session.name,
                userId: session.id,
                role: session.role,
                action: auditAction,
                detail: auditDetail,
              },
              ...(draft.auditLog || []),
            ].slice(0, 999),
          }
        : draft;

      setAppData(withAudit);
      inFlightSavesRef.current += 1;
      setAppSyncStatus("saving");

      persistTenantData(withAudit)
        .then((result) => {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (!result.localSuccess) {
            setAppSyncStatus("error");
            showToast(
              `Could not save on this device: ${result.localError?.message || "storage write failed"}`,
              "warn",
            );
            return;
          }
          if (!result.syncResult.success) {
            setAppSyncStatus(
              result.syncResult.conflict ? "conflict" : "pending",
            );
            if (!result.syncResult.conflict) {
              showToast(
                result.syncResult.error?.message
                  ? `Saved on this device, but cloud sync failed: ${result.syncResult.error.message}`
                  : "Saved on this device, but cloud sync is not confirmed.",
                "warn",
              );
            }
            return;
          }
          if (inFlightSavesRef.current === 0) {
            setAppSyncStatus("synced");
          }
        })
        .catch((error) => {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          setAppSyncStatus("pending");
          showToast(`Save failed: ${error.message}`, "warn");
        });
    },
    [persistTenantData, session, setAppData, setAppSyncStatus, showToast],
  );

  useEffect(() => {
    if (
      !loaded ||
      !session ||
      !organization ||
      session.role !== "owner" ||
      !organization.expiresAt ||
      organization.subscriptionPlan === "one-time"
    ) {
      return undefined;
    }

    const checkForExpiryReminder = () => {
      const expiresAt = new Date(organization.expiresAt).getTime();
      const now = Date.now();
      const daysRemaining = Math.ceil((expiresAt - now) / 86_400_000);
      if (!Number.isFinite(expiresAt) || daysRemaining < 0 || daysRemaining > 14) {
        return;
      }

      const today = new Date(now).toISOString().slice(0, 10);
      const expiryDay = new Date(expiresAt).toISOString().slice(0, 10);
      const reminderId = `subscription-expiry-${organization.id}-${expiryDay}-${today}`;
      if (
        expiryReminderRunRef.current === reminderId ||
        dataRef.current.notifications?.some(
          (notification) => notification.id === reminderId,
        )
      ) {
        return;
      }
      expiryReminderRunRef.current = reminderId;
      mutate(
        (previous) => ({
          ...previous,
          notifications: [
            {
              id: reminderId,
              title: "Subscription expiry reminder",
              msg:
                daysRemaining === 0
                  ? `${organization.name} subscription expires today. Renew to avoid interruption.`
                  : `${organization.name} subscription expires in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"} (${new Date(expiresAt).toLocaleDateString()}). Renew to avoid interruption.`,
              ts: new Date(now).toISOString(),
              read: false,
            },
            ...(previous.notifications || []),
          ],
        }),
        "Subscription expiry reminder",
        `Owner notified with ${daysRemaining} days remaining`,
      );
    };

    checkForExpiryReminder();
    const interval = window.setInterval(
      checkForExpiryReminder,
      6 * 60 * 60 * 1000,
    );
    return () => window.clearInterval(interval);
  }, [loaded, mutate, organization, session]);

  const handleLogin = async (
    email,
    password,
    selectedProductId = workspaceProductId,
  ) => {
    try {
      setAuthError("");
      const user = await signIn(email, password);
      handleWorkspaceProductChange(selectedProductId);
      const profile = await getOfflineAccessProfile();
      offlineOnlyRef.current = false;
      offlineKeyRef.current = null;
      if (
        profile?.userId === user.id &&
        profile.organization?.productId === selectedProductId &&
        profile.pending
      ) {
        setAuthUser(user);
        setOfflineRecoveryRequired(true);
        return;
      }
      await activateUser(user, null, null, null, selectedProductId);
      showToast(`Signed in as ${user.email}`);
    } catch (error) {
      setAuthError(error.message);
    }
  };

  const handleSignUp = async (
    email,
    password,
    selectedProductId = workspaceProductId,
  ) => {
    try {
      setAuthError("");
      const result = await signUp(email, password);
      handleWorkspaceProductChange(selectedProductId);
      if (result.user && result.session) {
        offlineOnlyRef.current = false;
        offlineKeyRef.current = null;
        await activateUser(result.user, null, null, null, selectedProductId);
      }
      return Boolean(result.session);
    } catch (error) {
      setAuthError(error.message);
      return false;
    }
  };

  const handleCreateOrganization = async (
    name,
    selectedProductId = workspaceProductId,
  ) => {
    if (!authUser) {
      setAuthError("Sign in before creating a company workspace.");
      return;
    }
    try {
      setAuthError("");
      const memberOrganization =
        (await getOrganization(authUser.id, selectedProductId)) ||
        (await createOrganization(name, authUser.id, selectedProductId));
      handleWorkspaceProductChange(selectedProductId);
      await activateUser(
        authUser,
        memberOrganization,
        null,
        null,
        selectedProductId,
      );
      showToast(`${memberOrganization.name} workspace is ready for subscription.`);
    } catch (error) {
      setAuthError(error.message);
    }
  };

  const handleJoinOrganization = async (code, fullName) => {
    try {
      setAuthError("");
      await acceptOrganizationInvite(code, fullName);
      offlineOnlyRef.current = false;

      let joinedOrg = await getOrganization(authUser.id, workspaceProductId);
      let targetProductId = workspaceProductId;
      if (!joinedOrg) {
        for (const product of Object.values(PRODUCTS)) {
          if (product.id === workspaceProductId) continue;
          const candidate = await getOrganization(authUser.id, product.id);
          if (candidate) {
            joinedOrg = candidate;
            targetProductId = product.id;
            handleWorkspaceProductChange(product.id);
            break;
          }
        }
      }
      await activateUser(authUser, joinedOrg, null, null, targetProductId);
    } catch (error) {
      setAuthError(error.message);
    }
  };

  const handleSubscriptionRedeemed = useCallback(async () => {
    if (!authUser) return;
    try {
      setAuthError("");
      let targetProductId = organization?.productId || workspaceProductId;
      let updatedOrg = await getOrganization(authUser.id, targetProductId);

      if (!updatedOrg) {
        for (const product of Object.values(PRODUCTS)) {
          if (product.id === targetProductId) continue;
          const candidate = await getOrganization(authUser.id, product.id);
          if (candidate) {
            updatedOrg = candidate;
            targetProductId = product.id;
            break;
          }
        }
      }

      if (!updatedOrg) {
        window.location.reload();
        return;
      }

      handleWorkspaceProductChange(targetProductId);
      await activateUser(authUser, updatedOrg, null, null, targetProductId);
      showToast("Subscription activated.");
    } catch (error) {
      setAuthError(error.message || "Could not refresh subscription status.");
    }
  }, [
    activateUser,
    authUser,
    handleWorkspaceProductChange,
    organization?.productId,
    showToast,
    workspaceProductId,
  ]);

  const handleEnableOfflineAccess = async (pin) => {
    try {
      const key = await enableOfflineAccess(
        authUser.id,
        organization,
        dataRef.current,
        revisionRef.current,
        pin,
        cloudBaseDataRef.current,
      );
      offlineKeyRef.current = key;
      let profile = null;
      try {
        profile = await getOfflineAccessProfile();
      } catch (error) {
        console.error("Saved offline access could not be read:", error);
        setAuthError(
          "Saved offline access is damaged. You can still sign in online.",
        );
      }
      setOfflineProfile(profile);
      showToast("Encrypted offline access enabled for this device.");
    } catch (error) {
      showToast(`Offline access could not be enabled: ${error.message}`, "warn");
      throw error;
    }
  };

  const handleOfflineUnlock = async (pin) => {
    try {
      setAuthError("");
      const snapshot = await unlockOfflineAccess(pin);
      offlineKeyRef.current = snapshot.key;
      const user =
        authUser?.id === snapshot.userId
          ? authUser
          : { id: snapshot.userId, email: "" };
      let loadedOffline = {
        data: snapshot.data,
        revision: snapshot.revision,
        syncStatus: snapshot.pending ? "pending" : "offline",
        cloudData: snapshot.cloudData,
      };
      let targetOrganization = snapshot.organization;

      if (navigator.onLine && authUser?.id === snapshot.userId && snapshot.pending) {
        const syncResult = await syncToSupabase(
          snapshot.data,
          snapshot.organization,
          snapshot.revision,
          snapshot.cloudData,
        );
        if (syncResult.success) {
          const syncedData = syncResult.updatedMeta
            ? applySyncedMetadata(snapshot.data, syncResult.updatedMeta)
            : snapshot.data;
          await updateOfflineSnapshot(
            snapshot.userId,
            snapshot.organization,
            syncedData,
            syncResult.revision,
            snapshot.key,
            false,
            syncedData,
          );
          loadedOffline = {
            data: syncedData,
            revision: syncResult.revision,
            syncStatus: "synced",
            cloudData: syncedData,
          };
          offlineOnlyRef.current = false;
          setOfflineRecoveryRequired(false);
          try {
            const refreshedOrg = await getOrganization(
              user.id,
              snapshot.organization.productId,
            );
            if (refreshedOrg) targetOrganization = refreshedOrg;
          } catch {
            // Fall back to snapshot organization if refresh fails
          }
        } else {
          offlineOnlyRef.current = true;
          loadedOffline.syncStatus = syncResult.conflict ? "conflict" : "pending";
          setAuthError(
            syncResult.conflict
              ? "Offline data was not uploaded because the cloud copy changed. Your encrypted local entries are preserved."
              : "Offline data is restored locally but could not be synced. It remains on this device.",
          );
        }
      } else {
        offlineOnlyRef.current = true;
      }

      handleWorkspaceProductChange(targetOrganization.productId);
      await activateUser(
        user,
        targetOrganization,
        loadedOffline,
        snapshot.key,
        targetOrganization.productId,
      );
      await clearTenantCache(targetOrganization.id);
      setOfflineProfile(await getOfflineAccessProfile());
      setAppSyncStatus(loadedOffline.syncStatus);
      if (loadedOffline.syncStatus === "conflict") {
        showToast(
          "Offline changes are preserved in the encrypted vault but conflict with newer cloud data.",
          "warn",
        );
      }
    } catch (error) {
      setAuthError(error.message);
      throw error;
    }
  };

  const handleRemoveOfflineAccess = async () => {
    if (!authUser || !organization) return;
    await clearOfflineAccess(authUser.id);
    await clearTenantCache(organization.id);
    offlineKeyRef.current = null;
    setOfflineProfile(null);
    const loadedTenant = await loadData(organization);
    revisionRef.current = loadedTenant.revision;
    cloudBaseDataRef.current = loadedTenant.cloudData || null;
    setAppData(loadedTenant.data);
    setAppSyncStatus(loadedTenant.syncStatus);
    showToast("Encrypted offline access removed from this device.");
  };

  const handleLogout = async (offlinePin) => {
    const providedPin = typeof offlinePin === "string" ? offlinePin : null;
    let syncWarning = "";
    if (organization) {
      await saveQueueRef.current;
      let result;
      if (
        offlineProfile?.userId === organization.userId &&
        offlineProfile.organization?.id === organization.id
      ) {
        try {
          const key = providedPin
            ? (await unlockOfflineAccess(providedPin)).key
            : offlineKeyRef.current;
          if (!key) {
            throw new Error(
              "Enter the device PIN to secure offline data before signing out.",
            );
          }
          result = await saveData(dataRef.current, organization, revisionRef.current, {
            offlineKey: key,
            localOnly: offlineOnlyRef.current,
            cloudData: cloudBaseDataRef.current,
          });
          if (result.localSuccess) {
            await clearTenantCache(organization.id);
          }
        } catch (error) {
          showToast(`Offline data could not be secured: ${error.message}`, "warn");
          return false;
        }
      } else {
        result = await saveData(dataRef.current, organization, revisionRef.current, {
          offlineKey: offlineKeyRef.current,
          localOnly: offlineOnlyRef.current,
          cloudData: cloudBaseDataRef.current,
        });
      }
      if (!result.localSuccess) {
        setAppSyncStatus("error");
        showToast(
          `Could not save before sign-out: ${result.localError?.message || "storage write failed"}`,
          "warn",
        );
        return false;
      } else if (!result.syncResult.success) {
        setAppSyncStatus(result.syncResult.conflict ? "conflict" : "pending");
        syncWarning =
          "Signed out; some changes are not confirmed in the cloud.";
      }
    }
    if (!offlineOnlyRef.current) {
      try {
        await signOut();
      } catch (error) {
        showToast(`Sign-out failed: ${error.message}`, "warn");
        return false;
      }
    }
    sessionStorage.removeItem(ACTIVE_PAGE_KEY);

    setOfflineRecoveryRequired(false);
    setAuthError("");
    setAuthUser(null);
    setOrganization(null);
    setPlatformSubscriptionAdmin(false);
    setSession(null);
    setAppData(normalizeData(emptyData));
    setAppSyncStatus("idle");
    setLoaded(false);
    revisionRef.current = 0;
    cloudBaseDataRef.current = null;
    inFlightSavesRef.current = 0;
    offlineOnlyRef.current = false;
    offlineKeyRef.current = null;
    setPage("dashboard");
    showToast(
      syncWarning || "Signed out successfully",
      syncWarning ? "warn" : "ok",
    );
    return true;
  };

  const handleSaveBusinessDetails = async (details) => {
    const currentStatus = syncStatusRef.current;
    if (
      currentStatus === "migration_required" ||
      currentStatus === "legacy_conflict"
    ) {
      showToast(
        "Company records are locked until the owner imports the verified legacy document.",
        "warn",
      );
      return;
    }
    if (organization) {
      try {
        await updateOrganizationName(organization.id, details.name);
        setOrganization({ ...organization, name: details.name });
      } catch (error) {
        showToast(`Company name could not be updated: ${error.message}`, "warn");
        return;
      }
    }
    mutate(
      (prev) => ({
        ...prev,
        businessDetails: {
          ...details,
          isRegistered: true,
        },
        settings: {
          ...prev.settings,
          companyName: details.name || prev.settings.companyName,
        },
      }),
      "Updated Business Details",
      details.name,
    );

    setShowBusinessModal(false);
    showToast("Business Details Saved Successfully!");
  };

  const handleLegacyBackfillComplete = async () => {
    if (!organization) return;
    if (
      (await hasPendingTenantCache(organization.id)) &&
      !(await hasDownloadedPendingTenantCache(organization.id))
    ) {
      throw new Error(
        "This device has unsynced legacy entries without a cloud baseline. Download the device backup in Company Settings before importing, then reconcile it separately.",
      );
    }
    const copied = await backfillOrganizationDocument(
      organization.id,
      organization.productId,
    );
    const refreshed = await refreshData(organization);
    if (!refreshed.success) {
      throw new Error(
        `The legacy import completed (${copied} records), but the new records could not be reloaded: ${refreshed.error?.message || "refresh failed"}`,
      );
    }
    revisionRef.current = refreshed.revision;
    cloudBaseDataRef.current = refreshed.cloudData;
    setAppData({
      ...refreshed.data,
      businessDetails: {
        ...refreshed.data.businessDetails,
        name: organization.name,
      },
      settings: {
        ...refreshed.data.settings,
        companyName: organization.name,
      },
    });
    setAppSyncStatus("synced");
  };

  const handleDownloadPendingTenantCache = async () => {
    if (!organization) return;
    try {
      if (!(await downloadPendingTenantCache(organization.id))) {
        showToast("There is no pending local backup on this device.", "warn");
        return;
      }
      showToast(
        "Pending local data backup downloaded. Keep it for reconciliation.",
      );
    } catch (error) {
      showToast(`Local backup could not be downloaded: ${error.message}`, "warn");
    }
  };

  const handleUseCloudAfterLegacyConflict = async () => {
    if (!organization) return;
    if (!(await hasDownloadedPendingTenantCache(organization.id))) {
      showToast("Download the pending device backup before continuing.", "warn");
      return;
    }
    try {
      const remote = await refreshData(organization);
      if (!remote.success) {
        showToast(
          `Cloud data could not be loaded: ${remote.error?.message || "refresh failed"}`,
          "warn",
        );
        return;
      }
      revisionRef.current = remote.revision;
      cloudBaseDataRef.current = remote.cloudData;
      setAppData(remote.data);
      setAppSyncStatus("synced");
      setConfirmLegacyReplace(false);
      showToast("This device now has the current cloud data.");
    } catch (error) {
      showToast(`Cloud data could not be loaded: ${error.message}`, "warn");
    }
  };

  let screen = null;

  if (authLoading) {
    screen = (
      <div className="min-h-screen flex items-center justify-center bg-[#0B3B45]">
        <div className="flex items-center gap-3 text-[#EAF3F1]">
          <Droplets className="animate-pulse" size={28} />
          <span className="font-mono text-sm tracking-widest uppercase">
            Loading Water Operations…
          </span>
        </div>
      </div>
    );
  } else if (passwordRecovery) {
    screen = (
      <LoginScreen
        passwordRecovery
        error={authError}
        showToast={showToast}
        onLogout={() => handleLogout()}
        onUpdatePassword={async (password) => {
          try {
            await updatePassword(password);
            setPasswordRecovery(false);
            await signOut();
          } catch (error) {
            setAuthError(error.message);
          }
        }}
      />
    );
  } else if (platformSubscriptionAdmin && authUser) {
    screen = (
      <div className="min-h-screen bg-[#F2F4EF] text-[#16211F] font-body">
        <header className="flex items-center justify-between bg-[#0B3B45] px-4 py-4 text-white sm:px-6">
          <div>
            <h1 className="font-bold">Platform Subscription Administration</h1>
            <p className="text-xs text-[#B9CFCE]">{authUser.email}</p>
          </div>
          <button
            type="button"
            onClick={() => handleLogout()}
            className="rounded-lg border border-[#6D8888] px-3 py-2 text-sm font-semibold"
          >
            Sign out
          </button>
        </header>
        <main className="p-4 sm:p-6">
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#DDE3DA] bg-white p-6 text-sm text-[#5B6B68]">
                Loading subscription administration…
              </div>
            }
          >
            <SubscriptionAdminPortal
              supabase={supabase}
              showToast={showToast}
            />
          </Suspense>
        </main>
      </div>
    );
  } else if (!session) {
    screen = (
      <LoginScreen
        error={authError}
        workspaceRequired={Boolean(authUser) && !offlineRecoveryRequired}
        companyName={organization?.name || ""}
        organizationId={organization?.id || null}
        organizationRole={organization?.role || null}
        subscriptionStatus={organization?.subscriptionStatus || null}
        graceUntil={organization?.graceUntil || null}
        offlineAccessAvailable={Boolean(offlineProfile) && !online}
        offlineRecoveryRequired={offlineRecoveryRequired}
        offlineCompanyName={offlineProfile?.organization.name || ""}
        onLogin={handleLogin}
        onSignUp={handleSignUp}
        onResetPassword={requestPasswordReset}
        onCreateOrganization={handleCreateOrganization}
        onJoinOrganization={handleJoinOrganization}
        onSubscriptionRedeemed={handleSubscriptionRedeemed}
        onUnlockOffline={handleOfflineUnlock}
        onLogout={() => handleLogout()}
        workspaceProductId={workspaceProductId}
        onWorkspaceProductChange={handleWorkspaceProductChange}
        showToast={showToast}
      />
    );
  } else if (!loaded) {
    screen = (
      <div className="min-h-screen flex items-center justify-center bg-[#0B3B45] text-white">
        Loading company data…
      </div>
    );
  } else {
    const isCurrentProductPage =
      isProductPage(page) && page === organization.productId;
    const isSupermarketSubPage =
      organization.productId === PRODUCTS.supermarket.id &&
      (page.startsWith("supermarket:") ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));
    const isElectricalSubPage =
      organization.productId === PRODUCTS.electricalShop.id &&
      (page === PRODUCTS.electricalShop.id ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));

    const activePage =
      organization.productId === PRODUCTS.supermarket.id
        ? isSupermarketSubPage
          ? page
          : "supermarket:pos"
        : organization.productId === PRODUCTS.electricalShop.id
          ? isElectricalSubPage
            ? page
            : PRODUCTS.electricalShop.id
          : isCurrentProductPage
            ? page
            : hasPermission(session.role, page)
              ? page
              : getRoleMeta(session.role).defaultLandingPage;

    screen = (
      <div className="min-h-screen bg-[#F2F4EF] dark:bg-[#0B1417] text-[#16211F] dark:text-gray-100 font-body transition-colors">
        <div className="flex">
          <Sidebar
            page={activePage}
            setPage={(p) => {
              handlePageChange(p);
              setMobileNavOpen(false);
            }}
            role={session.role}
            productId={organization.productId}
            companyName={organization.name}
            onLogout={handleLogout}
            offlineAccessEnabled={
              offlineProfile?.userId === organization.userId &&
              offlineProfile.organization?.id === organization.id
            }
            open={mobileNavOpen}
            onClose={() => setMobileNavOpen(false)}
          />
          <div className="flex-1 min-w-0">
            <TopBar
              session={session}
              online={online}
              supabaseConfigured={supabaseConfigured}
              syncStatus={syncStatus}
              onMenuClick={() => setMobileNavOpen(true)}
              onLogout={handleLogout}
              data={data}
              mutate={mutate}
              offlineAccessEnabled={
                offlineProfile?.userId === organization.userId &&
                offlineProfile.organization?.id === organization.id
              }
              offlineOnly={offlineOnlyRef.current}
              onEnableOfflineAccess={handleEnableOfflineAccess}
              onRemoveOfflineAccess={handleRemoveOfflineAccess}
            />
            <main className="p-4 sm:p-6 max-w-6xl mx-auto">
              {(syncStatus === "migration_required" ||
                syncStatus === "legacy_conflict") && (
                <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  {syncStatus === "migration_required"
                    ? "Legacy company data must be reviewed and imported by the owner before this workspace can be edited. Open Company Settings and use “Import verified legacy records” only after confirming the old document belongs to this company."
                    : "This device has pending data from the previous whole-document sync model. It cannot be safely merged automatically. Download a backup, then choose whether to keep the local copy for manual reconciliation or replace it with current cloud data."}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPendingTenantCache}
                      className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
                    >
                      Download pending device data
                    </button>
                    {syncStatus === "legacy_conflict" &&
                      (confirmLegacyReplace ? (
                        <>
                          <button
                            type="button"
                            onClick={handleUseCloudAfterLegacyConflict}
                            className="rounded-lg bg-amber-800 px-3 py-2 font-semibold text-white"
                          >
                            Confirm replace with cloud data
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmLegacyReplace(false)}
                            className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmLegacyReplace(true)}
                          className="rounded-lg border border-amber-700 px-3 py-2 font-semibold"
                        >
                          Replace with cloud data
                        </button>
                      ))}
                  </div>
                </div>
              )}
              <WorkspacePageBoundary key={activePage}>
                <Suspense
                  fallback={
                    <div className="rounded-xl border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] p-6 text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
                      Loading workspace...
                    </div>
                  }
                >
                  {activePage === "dashboard" &&
                    hasPermission(session.role, "dashboard") && (
                      <Dashboard
                        data={data}
                        mutate={mutate}
                        session={session}
                        showToast={showToast}
                        darkMode={darkMode}
                        toggleDarkMode={toggleDarkMode}
                      />
                    )}
                  {activePage === "warehouse" &&
                    hasPermission(session.role, "warehouse") && (
                      <WarehouseModule
                        data={data}
                        mutate={mutate}
                        session={session}
                        showToast={showToast}
                      />
                    )}
                  {activePage === "production" &&
                    hasPermission(session.role, "production") && (
                      <ProductionModule
                        data={data}
                        mutate={mutate}
                        session={session}
                        showToast={showToast}
                      />
                    )}
                  {activePage === "sales" &&
                    hasPermission(session.role, "sales") && (
                      <SalesModule
                        data={data}
                        mutate={mutate}
                        session={session}
                        showToast={showToast}
                      />
                    )}
                  {activePage === "reports" &&
                    hasPermission(session.role, "reports") && (
                      <ReportsModule
                        data={data}
                        mutate={mutate}
                        session={session}
                        showToast={showToast}
                      />
                    )}
                  {activePage === "admin" &&
                    hasPermission(session.role, "admin") && (
                      <AdminManagementModule
                        data={data}
                        mutate={mutate}
                        showToast={showToast}
                        organization={organization}
                        syncStatus={syncStatus}
                        onSaveBusinessDetails={handleSaveBusinessDetails}
                        onLegacyBackfillComplete={handleLegacyBackfillComplete}
                        onDownloadPendingTenantCache={
                          handleDownloadPendingTenantCache
                        }
                      />
                    )}
                  {activePage === "audit" &&
                    hasPermission(session.role, "audit") && (
                      <AuditLog data={data} mutate={mutate} showToast={showToast} />
                    )}
                  {activePage === "overall-report" &&
                    session.role === "owner" && (
                      <OverallGeneralReportView
                        data={data}
                        organization={organization}
                        session={session}
                      />
                    )}
                  {activePage === "terms" && (
                    <TermsAndPolicy companyName={organization.name} />
                  )}
                  {organization.productId === PRODUCTS.electricalShop.id &&
                  (activePage === PRODUCTS.electricalShop.id ||
                    activePage.startsWith("electrical:")) && (
                    <ElectricalShopDashboard
                      data={data}
                      mutate={mutate}
                      session={session}
                      organization={organization}
                      syncStatus={syncStatus}
                      activeSection={
                        activePage.startsWith("electrical:")
                          ? activePage.replace("electrical:", "")
                          : undefined
                      }
                      onSectionChange={(sec) => handlePageChange(`electrical:${sec}`)}
                      onSaveBusinessDetails={handleSaveBusinessDetails}
                      showToast={showToast}
                    />
                  )}
                  {organization.productId === PRODUCTS.supermarket.id &&
                  activePage.startsWith("supermarket:") && (
                    <SupermarketDashboard
                      data={data}
                      mutate={mutate}
                      session={session}
                      organization={organization}
                      syncStatus={syncStatus}
                      activeSection={activePage.replace("supermarket:", "")}
                      onSectionChange={(sec) => handlePageChange(`supermarket:${sec}`)}
                      onSaveBusinessDetails={handleSaveBusinessDetails}
                      showToast={showToast}
                    />
                  )}
                  {organization.productId === PRODUCTS.pharmacy.id &&
                  activePage.startsWith("pharmacy:") && (
                    <PharmacyDashboard
                      data={data}
                      mutate={mutate}
                      session={session}
                      organization={organization}
                      syncStatus={syncStatus}
                      activeSection={activePage.replace("pharmacy:", "")}
                      onSaveBusinessDetails={handleSaveBusinessDetails}
                      showToast={showToast}
                    />
                  )}
                </Suspense>
              </WorkspacePageBoundary>
            </main>
          </div>
        </div>

        {showBusinessModal && (
          <BusinessDetailsModal
            initialDetails={data.businessDetails}
            onSave={handleSaveBusinessDetails}
            onSkip={() => setShowBusinessModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS_TOOLKIT }} />
      {screen}
      {toast && <Toast msg={toast.msg} tone={toast.tone} />}
    </>
  );
}
