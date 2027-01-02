import React, {
  Suspense,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { Droplets } from "lucide-react";
import {
  applySyncedMetadata,
  CHURCH_WRITE_QUEUE_EVENT,
  createOrganization,
  acceptOrganizationInvite,
  backfillOrganizationDocument,
  getAuthenticatedUser,
  getChurchWriteQueueStatus,
  getPersistedSessionUser,
  getOrganization,
  getWorkspaceTerminationStatus,
  getSupabaseStatus,
  flushChurchWriteOutbox,
  isPlatformSubscriptionAdmin,
  organizationHasSubscriptionAccess,
  getOrganizationSubscriptionAccessEnd,
  runTenantSyncSmokeTest,
  requestPasswordReset,
  recordOrganizationTermsAcceptance,
  registerSchoolWorkspaceCategory,
  signIn,
  signOut,
  signUp,
  supabase,
  syncToSupabase,
  updatePassword,
  updateWorkspaceOwnerName,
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
import { idbGet, idbSet } from "./lib/indexedDb";
import { uid } from "./lib/helpers";
import { CSS_TOOLKIT } from "./styles/styles";
import { getRoleMeta, hasPermission, resolveGuardedChurchRoute } from "./config/roles";
import { isProductPage, PRODUCTS } from "./config/products";
import { Toast } from "./components/water-factory/Toast";
import {
  WorkspaceRenderer,
} from "./components/WorkspaceRenderer";
import { resolveGuardedSchoolRoute } from "./components/WorkspaceRouteUtils";
import { LoginScreen } from "./components/LoginScreen";
import { SubscriptionAdminPortal } from "./components/admin/SubscriptionAdminPortal";
import {
  WorkspaceSubscriptionProvider,
  WorkspaceSubscriptionReminder,
} from "./components/subscriptions/WorkspaceSubscriptionProvider";
import {
  WorkspaceChatWidget,
  loadWorkspaceChatContext,
} from "./components/chat";
import { BusinessDetailsModal } from "./components/water-factory/BusinessDetailsModal";
import { Sidebar, TopBar } from "./components/water-factory/Navigation";
import { getMyChurchRoleAssignments } from "./components/church/services/churchRoles";

const ACTIVE_PAGE_KEY = "active_page";
const WORKSPACE_PRODUCT_KEY = "workspace_product";

export default function App() {
  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [churchRoleAssignments, setChurchRoleAssignments] = useState([]);
  const [churchRolesLoading, setChurchRolesLoading] = useState(false);
  const [workspaceChatContext, setWorkspaceChatContext] = useState(null);
  const [platformSubscriptionAdmin, setPlatformSubscriptionAdmin] = useState(false);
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
  const [churchWriteQueue, setChurchWriteQueue] = useState({
    pending: 0,
    blocked: 0,
  });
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
  const churchRoleScopeRef = useRef(null);
  const schoolRegistrationSaveRef = useRef(new Set());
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
    const workspaceName = organization?.name?.trim();
    if (!workspaceName) return undefined;

    const appleTitle = document.querySelector(
      'meta[name="apple-mobile-web-app-title"]',
    );
    if (appleTitle) appleTitle.content = workspaceName;

    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (!manifestLink) return undefined;

    let active = true;
    const updateWorkspaceManifest = async () => {
      if (!navigator.serviceWorker?.controller) return;

      const manifestUrl = new URL("/manifest.webmanifest", window.location.origin);
      manifestUrl.searchParams.set("workspace", workspaceName);
      try {
        const response = await fetch(manifestUrl, { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`Manifest update failed with status ${response.status}.`);
        }
        if (active) manifestLink.href = manifestUrl.href;
      } catch (error) {
        console.warn("Could not update the installed workspace name:", error);
      }
    };

    updateWorkspaceManifest();
    navigator.serviceWorker?.addEventListener(
      "controllerchange",
      updateWorkspaceManifest,
    );

    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener(
        "controllerchange",
        updateWorkspaceManifest,
      );
    };
  }, [organization?.name]);

  useEffect(() => {
    let active = true;
    const refreshChurchWriteQueue = () => {
      getChurchWriteQueueStatus(authUser?.id || null)
        .then((status) => {
          if (active) setChurchWriteQueue(status);
        })
        .catch((error) => {
          console.error("Could not read the pending church write queue:", error);
        });
    };

    refreshChurchWriteQueue();
    window.addEventListener(CHURCH_WRITE_QUEUE_EVENT, refreshChurchWriteQueue);
    return () => {
      active = false;
      window.removeEventListener(
        CHURCH_WRITE_QUEUE_EVENT,
        refreshChurchWriteQueue,
      );
    };
  }, [authUser?.id]);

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
    const product = Object.values(PRODUCTS).find(
      (candidate) => candidate.id === productId,
    );
    if (!product) {
      return;
    }
    sessionStorage.setItem(WORKSPACE_PRODUCT_KEY, productId);
    setWorkspaceProductId(productId);
    sessionStorage.setItem(ACTIVE_PAGE_KEY, product.defaultRoute || "dashboard");
    setPage(product.defaultRoute || "dashboard");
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
      setChurchRoleAssignments([]);
      setChurchRolesLoading(false);

      const isPlatformAdmin =
        navigator.onLine && (await isPlatformSubscriptionAdmin());
      setPlatformSubscriptionAdmin(isPlatformAdmin);

      if (isPlatformAdmin) {
        setChurchRoleAssignments([]);
        setChurchRolesLoading(false);
        setAuthUser(user);
        setOrganization(null);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        return;
      }

      let memberOrganization =
        offlineOrganization ||
        (await getOrganization(user.id, selectedProductId));

      if (memberOrganization) {
        handleWorkspaceProductChange(memberOrganization.productId);
      }

      setChurchRoleAssignments([]);

      setChurchRolesLoading(
        memberOrganization?.productId === PRODUCTS.church?.id,
      );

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
        if (navigator.onLine && memberOrganization.terminationStatus?.isTerminated) {
          await Promise.allSettled([
            clearTenantCache(memberOrganization.id),
            clearOfflineAccess(user.id),
          ]);
        }
        setAuthUser(user);
        setOrganization(memberOrganization);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        setAppSyncStatus("idle");
        return;
      }

      const schoolCategoryIds = PRODUCTS.school.categories.map(
        (category) => category.id,
      );
      if (
        memberOrganization.productId === PRODUCTS.school.id &&
        !schoolCategoryIds.includes(memberOrganization.schoolLevelCategory)
      ) {
        setAuthUser(user);
        setOrganization(memberOrganization);
        setSession(null);
        setAppData(normalizeData(emptyData));
        setLoaded(true);
        setAppSyncStatus("idle");
        return;
      }

      const loadedTenant =
        offlineSnapshot ||
        (await loadData(memberOrganization, offlineKey));
      if (
        !offlineSnapshot &&
        loadedTenant.syncStatus === "offline" &&
        !loadedTenant.cloudData
      ) {
        throw new Error(
          "No saved company data is available on this device. Connect to the internet to load it before working offline.",
        );
      }
      const activeSchoolCategory =
        memberOrganization.productId === PRODUCTS.school.id
          ? memberOrganization.schoolLevelCategory
          : null;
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
        studentId: memberOrganization.studentId || null,
      });
      setAppSyncStatus(loadedTenant.syncStatus);
      setAppData({
        ...loadedTenant.data,
        ...(activeSchoolCategory
          ? {
              school: {
                ...loadedTenant.data.school,
                settings: {
                  ...loadedTenant.data.school.settings,
                  category: activeSchoolCategory,
                  allowedCategoriesByPlan: [activeSchoolCategory],
                },
              },
            }
          : {}),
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
    [
      handleWorkspaceProductChange,
      setAppData,
      setAppSyncStatus,
      workspaceProductId,
    ],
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

    const subscriptionStatus = String(
      organization.productSubscription?.subscriptionStatus ||
        organization.subscriptionStatus ||
        "",
    ).toLowerCase();
    const accessEndMs =
      subscriptionStatus === "trialing"
        ? new Date(
            organization.productSubscription?.trialEndsAt ||
              organization.trialEndsAt ||
              "",
          ).getTime()
        : ["active", "grace_period", "expired"].includes(subscriptionStatus)
          ? getOrganizationSubscriptionAccessEnd(organization)
          : null;
    if (!Number.isFinite(accessEndMs)) return undefined;

    const MAX_TIMEOUT_MS = 2_147_483_647; // ~24.85 days (32-bit setTimeout limit)
    let timeoutId = null;

    const scheduleExpirationCheck = () => {
      const remainingMs = accessEndMs - Date.now();
      if (remainingMs <= 0) {
        setSession(null);
        setAppData(normalizeData(emptyData));
        setAppSyncStatus("idle");
        setOrganization((current) => {
          if (!current || current.subscriptionStatus === "expired") {
            return current;
          }
          return {
            ...current,
            subscriptionStatus: "expired",
            productSubscription: current.productSubscription
              ? {
                  ...current.productSubscription,
                  subscriptionStatus: "expired",
                }
              : current.productSubscription,
            hasSubscriptionAccess: false,
          };
        });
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

  useEffect(() => {
    if (!session?.id || !authUser?.id || !organization?.id || !online) {
      return undefined;
    }

    let active = true;
    let inFlight = false;
    const checkWorkspaceAccess = async () => {
      if (!active || inFlight || !navigator.onLine) return;
      inFlight = true;
      try {
        const terminationStatus = await getWorkspaceTerminationStatus(
          organization.id,
          organization.productId,
        );
        if (active && terminationStatus?.isTerminated) {
          await Promise.allSettled([
            clearTenantCache(organization.id),
            clearOfflineAccess(authUser.id),
          ]);
          setOrganization((current) => current ? {
            ...current,
            terminationStatus,
            subscriptionStatus: "expired",
            productSubscription: {
              ...(current.productSubscription || {}),
              subscriptionStatus: "expired",
            },
            hasSubscriptionAccess: false,
          } : current);
          setSession(null);
          setAppData(normalizeData(emptyData));
          setAppSyncStatus("idle");
          return;
        }
        const latest = await getOrganization(authUser.id, organization.productId, organization.id);
        if (!active || !latest) return;
        setOrganization(latest);
        if (!organizationHasSubscriptionAccess(latest)) {
          setSession(null);
          setAppData(normalizeData(emptyData));
          setAppSyncStatus("idle");
        }
      } catch (error) {
        console.warn("Could not refresh workspace access status:", error);
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(checkWorkspaceAccess, 30_000);
    window.addEventListener("focus", checkWorkspaceAccess);
    checkWorkspaceAccess();
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkWorkspaceAccess);
    };
  }, [
    authUser?.id,
    online,
    organization?.id,
    organization?.productId,
    session?.id,
    setAppData,
    setAppSyncStatus,
  ]);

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
    if (
      !loaded ||
      !session?.id ||
      !organization?.id ||
      !online ||
      !supabase
    ) {
      setWorkspaceChatContext(null);
      return undefined;
    }

    setWorkspaceChatContext(null);
    loadWorkspaceChatContext(supabase, organization.id)
      .then((context) => {
        if (!context) {
          throw new Error("The workspace member list could not be loaded.");
        }
        if (!context.members.some((member) => member.user_id === session.id)) {
          throw new Error("Your account is not a member of this workspace.");
        }
        if (active) setWorkspaceChatContext(context);
      })
      .catch((error) => {
        console.error("Could not load workspace chat:", error);
        if (active) {
          setWorkspaceChatContext(null);
          showToast(
            error instanceof Error
              ? `Workspace chat unavailable: ${error.message}`
              : "Workspace chat could not be loaded.",
            "warn",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [
    loaded,
    session?.id,
    organization?.id,
    online,
    showToast,
  ]);

  useEffect(() => {
    let active = true;

    const loadChurchRoles = async () => {
      if (
        !session?.id ||
        organization?.productId !== PRODUCTS.church?.id
      ) {
        churchRoleScopeRef.current = null;
        setChurchRoleAssignments([]);
        setChurchRolesLoading(false);
        return;
      }

      const cacheKey =
        `church-role-assignments:${session.id}:${organization.id}`;
      if (churchRoleScopeRef.current !== cacheKey) {
        churchRoleScopeRef.current = cacheKey;
        setChurchRoleAssignments([]);
      }
      setChurchRolesLoading(true);

      try {
        if (!navigator.onLine) {
          const assignments = await getMyChurchRoleAssignments(
            organization.id,
          );
          if (!active) return;
          const currentAssignments = assignments || [];
          setChurchRoleAssignments(currentAssignments);
          try {
            await idbSet(cacheKey, currentAssignments);
          } catch (cacheError) {
            console.error("Could not cache Church role assignments:", cacheError);
          }
          return;
        }

        const assignments = await getMyChurchRoleAssignments(
          organization.id,
        );
        if (!active) return;

        const currentAssignments = assignments || [];
        setChurchRoleAssignments(currentAssignments);
        try {
          await idbSet(cacheKey, currentAssignments);
        } catch (cacheError) {
          console.error("Could not cache Church role assignments:", cacheError);
        }
      } catch (error) {
        if (!active) return;

        console.error("Could not load Church role assignments:", error);
        try {
          const cachedAssignments = await idbGet(cacheKey);
          if (!active) return;
          if (Array.isArray(cachedAssignments)) {
            setChurchRoleAssignments(cachedAssignments);
            showToast(
              "Using saved Church roles. Reconnect to verify the latest access.",
              "warn",
            );
          } else {
            setChurchRoleAssignments([]);
            showToast(
              "Church roles are not available offline yet. Reconnect to verify your access.",
              "warn",
            );
          }
        } catch (cacheError) {
          console.error("Could not read cached Church role assignments:", cacheError);
          setChurchRoleAssignments([]);
          showToast(
            "Church roles could not be loaded. Reconnect and refresh to verify your access.",
            "warn",
          );
        }
      } finally {
        if (active) setChurchRolesLoading(false);
      }
    };

    loadChurchRoles();

    return () => {
      active = false;
    };
  }, [session?.id, organization?.id, organization?.productId, online, showToast]);

  const churchRoleContext = useMemo(() => ({
    globalRole: session?.role,
    churchRoles: churchRoleAssignments,
  }), [session?.role, churchRoleAssignments]);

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
          if ( active && user && profile?.userId === user.id &&
            (profile.pending || profile.reconciliationPending)
          ) {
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
    if (page === "workspace:branches") {
      const canOpenWaterWarehouses =
        organization.productId === PRODUCTS.water.id &&
        ["owner", "manager"].includes(String(session.role || "").toLowerCase());
      if ((session.role !== "owner" && !canOpenWaterWarehouses) || organization.productId === PRODUCTS.church.id) {
        const branchFallback =
          organization.productId === PRODUCTS.school.id
            ? "school:overview"
            : organization.productId === PRODUCTS.supermarket.id
              ? "supermarket:pos"
              : organization.productId === PRODUCTS.pharmacy.id
                ? "pharmacy:pos"
                : organization.productId === PRODUCTS.electricalShop.id
                  ? "electrical:pos"
                  : getRoleMeta(session.role).defaultLandingPage;
        handlePageChange(
          organization.productId === PRODUCTS.church.id
            ? "church:branches"
            : branchFallback,
        );
      }
      return;
    }
    if (organization.productId === PRODUCTS.supermarket.id) {
      const role = String(session.role || "").toLowerCase();
      const allowedSupermarketPages = [
        ...(role === "owner" || role === "manager" ? ["workspace:payments"] : []),
        "supermarket:pos",
        ...(role === "owner" || role === "manager"
          ? ["supermarket:inventory", "supermarket:reports"]
          : []),
        ...(role === "owner" || role === "manager" || role === "cashier"
          ? ["supermarket:cashbook"]
          : []),
        ...(role === "owner" ? ["supermarket:warehouses", "supermarket:settings", "audit"] : []),
        ...(role === "owner" || role === "manager" || role === "cashier" || role === "driver"
          ? ["terms"]
          : []),
      ];
      if (!allowedSupermarketPages.includes(page)) {
        handlePageChange("supermarket:pos");
      }
      return;
    }
    if (organization.productId === PRODUCTS.pharmacy.id) {
      const role = String(session.role || "").toLowerCase();
      const allowedPharmacyPages = [
        ...(role === "owner" || role === "manager" ? ["workspace:payments"] : []),
        ...(role === "owner" || role === "manager" || role === "cashier"
          ? ["pharmacy:pos", "pharmacy:cashbook"]
          : []),
        ...(role === "owner" || role === "manager"
          ? ["pharmacy:inventory", "pharmacy:clinical", "pharmacy:reports"]
          : []),
        ...(role === "owner" ? ["pharmacy:settings", "pharmacy:transfers", "audit"] : []),
        ...(role === "owner" || role === "manager" || role === "cashier"
          ? ["terms"]
          : []),
      ];
      if (!allowedPharmacyPages.includes(page)) {
        handlePageChange("pharmacy:pos");
      }
      return;
    }
    if (organization.productId === PRODUCTS.school?.id) {
      const allowedSchoolExtra = [
        ...(session.role === "owner" ? ["audit"] : []),
        ...(session.role === "owner" ? ["workspace:branches"] : []),
        "terms",
      ];
      if (allowedSchoolExtra.includes(page)) return;
      const guarded = resolveGuardedSchoolRoute(page, session.role);
      if (guarded !== page) {
        handlePageChange(guarded);
      }
      return;
    }
    if (organization.productId === PRODUCTS.church?.id) {
      if (page === "terms") return;
      if (churchRolesLoading) return;

      if (page === "workspace:payments" && resolveGuardedChurchRoute(page, churchRoleContext) === page) return;

      const guarded = resolveGuardedChurchRoute(page, churchRoleContext);

      if (guarded && guarded !== page) {
        handlePageChange(guarded);
      }

      return;
    }
    if (organization.productId === PRODUCTS.electricalShop.id) {
      const role = String(session.role || "").toLowerCase();
      const allowedElectricalPages = [
        ...(role === "owner" || role === "manager" ? ["workspace:payments"] : []),
        "electrical:pos",
        ...(role === "owner" || role === "manager"
          ? [
              "electrical:inventory",
              "electrical:stock",
              "electrical:quotes",
              "electrical:sales",
              "electrical:cashbook",
              "electrical:settings",
              "electrical:reports",
            ]
          : []),
        ...(role === "owner" ? ["electrical:transfers"] : []),
        ...(role === "cashier"
          ? ["electrical:quotes", "electrical:sales", "electrical:cashbook"]
          : []),
        ...(role === "owner" ? ["audit"] : []),
        ...(role === "owner" || role === "manager" || role === "cashier" || role === "driver"
          ? ["terms"]
          : []),
      ];
      if (!allowedElectricalPages.includes(page)) {
        handlePageChange("electrical:pos");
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
  }, [
  handlePageChange,
  organization,
  page,
  session,
  churchRoleContext,
  churchRolesLoading,
  churchRoleAssignments,
]);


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
        const fullyReconciled =
          result.localSuccess &&
          result.syncResult.success === true &&
          result.syncResult.reconciled === true &&
          Boolean(result.syncedData);

        if (fullyReconciled) {
          revisionRef.current = result.revision;

          // Only use the authoritative server state returned after reconciliation.
          const reconciledData = result.syncedData;

          if (reconciledData) {
            cloudBaseDataRef.current = reconciledData;

            // Apply authoritative metadata to the current UI data without
            // replacing newer edits made while this save was in progress.
            if (result.syncResult.updatedMeta) {
              setAppData(
                applySyncedMetadata(
                  dataRef.current,
                  result.syncResult.updatedMeta,
                ),
              );
            }
          }
        }

        // If reconciliation failed, do not advance the cloud baseline,
        // revision, or current application data.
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
        if (!result.localSuccess || !result.syncResult.success || result.syncResult.reconciled !== true) {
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
        if (
          inFlightSavesRef.current === 0 &&
          result.syncResult.reconciled === true
        ) {
          setAppSyncStatus("synced");
        }
        return;
      }

      const remote = await refreshData(organization, {
        offlineKey: offlineKeyRef.current,
      });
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

  const reconnectAndSync = useCallback(async () => {
    if (!navigator.onLine) {
      showToast("You are offline. Connect to the internet to sync.", "warn");
      return;
    }
    if (
      ["conflict", "legacy_conflict", "migration_required"].includes(
        syncStatusRef.current,
      )
    ) {
      showToast(
        "Reconcile pending conflicts before re-enabling cloud sync.",
        "warn",
      );
      return;
    }
    offlineOnlyRef.current = false;
    await syncOrRefresh();
  }, [showToast, syncOrRefresh]);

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

  useEffect(() => {
    if (!loaded || !organization || !online) return undefined;
    if (syncStatus !== "pending" && !offlineOnlyRef.current) return undefined;

    const timer = window.setInterval(() => {
      if (navigator.onLine && syncStatusRef.current === "pending") {
        void syncOrRefresh();
      }
    }, 30_000);

    return () => window.clearInterval(timer);
  }, [loaded, online, organization, syncOrRefresh, syncStatus]);

  const mutate = useCallback(
    (updater, auditAction, auditDetail, options = {}) => {
      const currentStatus = syncStatusRef.current;
      if (
        currentStatus === "migration_required" ||
        currentStatus === "legacy_conflict" ||
        currentStatus === "conflict"
      ) {
        showToast(
          "Company records are locked until the pending data is reconciled.",
          "warn",
        );
        return false;
      }

      const prev = dataRef.current;
      const draft = updater(prev);
      const shouldNotifyWorkspace =
        organization?.productId &&
        organization.productId !== PRODUCTS.water.id &&
        ![
          "Read Notifications",
          "Cleared Notifications",
          "Subscription expiry reminder",
        ].includes(auditAction);
      const notification = shouldNotifyWorkspace
        ? {
            id: uid(),
            ts: new Date().toISOString(),
            title: auditAction || "Workspace updated",
            msg: auditDetail || "A workspace record was updated.",
            read: false,
            productId: organization.productId,
            ...(options.branchId ? { branchId: options.branchId } : {}),
          }
        : null;
      const draftWithNotifications = notification
        ? {
            ...draft,
            notifications: [notification, ...(draft.notifications || [])].slice(
              0,
              100,
            ),
          }
        : draft;
        const canWriteClientAudit = session?.role === "owner" ||
          (organization?.productId === PRODUCTS.school.id && session?.role === "manager");
        const withAudit =
          session && canWriteClientAudit
            ? {
                ...draftWithNotifications,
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
            : draftWithNotifications;
  
        setAppData(withAudit);
      inFlightSavesRef.current += 1;
      setAppSyncStatus("saving");

      return persistTenantData(withAudit)
        .then((result) => {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          if (!result.localSuccess) {
            setAppSyncStatus("error");
            showToast(
              `Could not save on this device: ${result.localError?.message || "storage write failed"}`,
              "warn",
            );
            return false;
          }
          if (!result.syncResult.success || result.syncResult.reconciled !== true) {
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
            return true;
          }
          if (inFlightSavesRef.current === 0) {
            setAppSyncStatus("synced");
          }
          return true;
        })
        .catch((error) => {
          inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
          setAppSyncStatus("pending");
          showToast(`Save failed: ${error.message}`, "warn");
          return false;
        });
    },
    [
      organization?.productId,
      persistTenantData,
      session,
      setAppData,
      setAppSyncStatus,
      showToast,
    ],
  );

  useEffect(() => {
    if (!loaded || !session) {
      schoolRegistrationSaveRef.current.clear();
      return;
    }

    if (
      organization?.productId !== PRODUCTS.school.id ||
      !organization.id ||
      session.role !== "owner" ||
      ["migration_required", "legacy_conflict", "conflict"].includes(syncStatus)
    ) {
      return;
    }

    const registeredCategory = organization.schoolLevelCategory;

    const categoryIsValid = PRODUCTS.school.categories.some(
      (category) => category.id === registeredCategory,
    );
    if (!categoryIsValid) {
      console.error("The active school category is invalid.");
      return;
    }

    const allowedCategories =
      dataRef.current.school.settings.allowedCategoriesByPlan;
    const cloudSettings = cloudBaseDataRef.current?.school?.settings;
    const categoryIsBound =
      syncStatus === "synced" &&
      cloudSettings?.category === registeredCategory &&
      allowedCategories?.length === 1 &&
      allowedCategories[0] === registeredCategory &&
      cloudSettings.allowedCategoriesByPlan?.length === 1 &&
      cloudSettings.allowedCategoriesByPlan[0] === registeredCategory;
    if (categoryIsBound) {
      return;
    }
    if (schoolRegistrationSaveRef.current.has(organization.id)) {
      return;
    }

    schoolRegistrationSaveRef.current.add(organization.id);
    void Promise.resolve(mutate(
      (previous) => ({
        ...previous,
        school: {
          ...previous.school,
          settings: {
            ...previous.school.settings,
            category: registeredCategory,
            allowedCategoriesByPlan: [registeredCategory],
          },
        },
      }),
      `Applied registered school level: ${registeredCategory}`,
    )).then((savedLocally) => {
      if (!savedLocally) console.error("Could not save the registered school category.");
      schoolRegistrationSaveRef.current.delete(organization.id);
    }).catch((error) => {
      schoolRegistrationSaveRef.current.delete(organization.id);
      console.error("Could not save the registered school category:", error);
    });
  }, [
    data.school.settings.category,
    data.school.settings.allowedCategoriesByPlan,
    loaded,
    mutate,
    organization?.id,
    organization?.productId,
    organization?.schoolLevelCategory,
    session,
    syncStatus,
  ]);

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
              productId: organization.productId,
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
      setChurchRoleAssignments([]);
      setChurchRolesLoading(false);
      setAuthError("");
      const user = await signIn(email, password);
      handleWorkspaceProductChange(selectedProductId);
      const profile = await getOfflineAccessProfile();
      offlineOnlyRef.current = false;
      offlineKeyRef.current = null;
      if (
        profile?.userId === user.id &&
        profile.organization?.productId === selectedProductId &&
        (profile.pending || profile.reconciliationPending)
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
    setAuthError("");
    const result = await signUp(email, password);
    if (!result.user) {
      throw new Error("The account could not be created. Please try again.");
    }
    if (
      result.session &&
      !result.user.email_confirmed_at &&
      !result.user.confirmed_at
    ) {
      await signOut();
      throw new Error(
        "Supabase returned a session before email verification. Enable email confirmation in Supabase Auth before allowing registration.",
      );
    }
    handleWorkspaceProductChange(selectedProductId);
    if (result.session) {
      offlineOnlyRef.current = false;
      offlineKeyRef.current = null;
      await activateUser(result.user, null, null, null, selectedProductId);
    }
    return Boolean(result.session);
  };

  const handleCreateOrganization = async (
    name,
    firstName,
    lastName,
    selectedProductId = workspaceProductId,
    selectedSchoolCategory = null,
    termsVersion,
  ) => {
    if (!authUser) {
      setAuthError("Sign in before creating a company workspace.");
      return;
    }
    if (
      selectedProductId === PRODUCTS.school.id &&
      !PRODUCTS.school.categories.some(
        (category) => category.id === selectedSchoolCategory,
      )
    ) {
      setAuthError("Select one preferred school category before continuing.");
      return;
    }
    if (!termsVersion) {
      setAuthError("Accept the Terms of Service & Privacy Notice to continue.");
      return;
    }
    try {
      setAuthError("");
      const existingOrganization = await getOrganization(
        authUser.id,
        selectedProductId,
      );
      if (!existingOrganization) {
        await updateWorkspaceOwnerName(firstName, lastName);
      }
      let memberOrganization =
        existingOrganization ||
        (await createOrganization(name, authUser.id, selectedProductId));
      await recordOrganizationTermsAcceptance(
        memberOrganization.id,
        termsVersion,
      );
      if (selectedProductId === PRODUCTS.school.id) {
        const category =
          memberOrganization.schoolLevelCategory || selectedSchoolCategory;
        memberOrganization = {
          ...memberOrganization,
          schoolLevelCategory: await registerSchoolWorkspaceCategory(
            memberOrganization.id,
            category,
          ),
        };
      }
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

  const handleRegisterSchoolCategory = useCallback(
    async (category) => {
      if (!authUser || !organization?.id) {
        throw new Error("Sign in as the school workspace owner to continue.");
      }
      if (!navigator.onLine) {
        throw new Error("Connect to the internet to register the school category.");
      }

      const registeredCategory = await registerSchoolWorkspaceCategory(
        organization.id,
        category,
      );
      const registeredOrganization = {
        ...organization,
        schoolLevelCategory: registeredCategory,
      };
      await activateUser(
        authUser,
        registeredOrganization,
        null,
        null,
        PRODUCTS.school.id,
      );
    },
    [activateUser, authUser, organization],
  );

  const handleJoinOrganization = async (code, fullName, termsVersion) => {
    try {
      setAuthError("");
      if (!termsVersion) {
        throw new Error(
          "Accept the Terms of Service & Privacy Notice to continue.",
        );
      }
      await acceptOrganizationInvite(code, fullName, termsVersion);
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
      if (!joinedOrg) {
        throw new Error("The joined workspace could not be found.");
      }
      await activateUser(authUser, joinedOrg, null, null, targetProductId);
    } catch (error) {
      setAuthError(error.message);
    }
  };

  const handleSubscriptionRedeemed = useCallback(async (
    paidProductId = null,
    paidOrganizationId = null,
  ) => {
    if (!authUser) return false;
    try {
      setAuthError("");
      let targetProductId =
        paidProductId || organization?.productId || workspaceProductId;
      let updatedOrg = await getOrganization(
        authUser.id,
        targetProductId,
        paidOrganizationId,
      );

      if (!updatedOrg && !paidOrganizationId) {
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

      if (
        !updatedOrg ||
        (paidOrganizationId && updatedOrg.id !== paidOrganizationId)
      ) {
        throw new Error("The activated workspace could not be found.");
      }

      handleWorkspaceProductChange(targetProductId);
      await activateUser(authUser, updatedOrg, null, null, targetProductId);
      showToast("Subscription activated.");
      return true;
    } catch (error) {
      setAuthError(error.message || "Could not refresh subscription status.");
      return false;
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
      if (
        !navigator.onLine ||
        !organization ||
        syncStatusRef.current !== "synced" ||
        inFlightSavesRef.current > 0
      ) {
        throw new Error(
          "Sync all company changes before enabling encrypted offline access.",
        );
      }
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

      if (
        navigator.onLine &&
        authUser?.id === snapshot.userId &&
        (snapshot.pending || snapshot.reconciliationPending)
      ) {
        if (snapshot.reconciliationPending) {
          // This write was already accepted. Verify it; never resubmit it.
          const recovered = await loadData(
            snapshot.organization,
            snapshot.key,
            snapshot,
          );

          loadedOffline = {
            data: recovered.data,
            revision: recovered.revision,
            syncStatus: recovered.syncStatus,
            cloudData: recovered.cloudData,
          };

          if (recovered.syncStatus === "synced") {
            offlineOnlyRef.current = false;
            setOfflineRecoveryRequired(false);
          } else {
            offlineOnlyRef.current = true;
            setAuthError(
              "The previously accepted cloud write could not yet be verified. Your encrypted local data is preserved and has not been resubmitted.",
            );
          }
        } else {
          // Ordinary pending data that has not previously been accepted.
          const syncResult = await syncToSupabase(
            snapshot.data,
            snapshot.organization,
            snapshot.revision,
            snapshot.cloudData,
          );

          if (
            syncResult.success &&
            syncResult.reconciled === true &&
            syncResult.syncedData
          ) {
            const syncedData = normalizeData(syncResult.syncedData);

            await updateOfflineSnapshot(
              snapshot.userId,
              snapshot.organization,
              syncedData,
              syncResult.revision,
              snapshot.key,
              false,
              syncedData,
              false,
              null,
            );

            loadedOffline = {
              data: syncedData,
              revision: syncResult.revision,
              syncStatus: "synced",
              cloudData: syncedData,
            };

            offlineOnlyRef.current = false;
            setOfflineRecoveryRequired(false);
          } else {
            const acceptedButUnreconciled = Boolean(
              syncResult.writeAccepted &&
              syncResult.reconciled !== true,
            );

            if (acceptedButUnreconciled) {
              await updateOfflineSnapshot(
                snapshot.userId,
                snapshot.organization,
                snapshot.data,
                snapshot.revision,
                snapshot.key,
                true,
                snapshot.cloudData,
                true,
                snapshot.data,
              );
            }

            offlineOnlyRef.current = true;

            loadedOffline.syncStatus = syncResult.conflict
              ? "conflict"
              : "pending";

            setAuthError(
              syncResult.conflict
                ? "Offline data was not uploaded because the cloud copy changed. Your encrypted local entries are preserved."
                : "Offline data is restored locally but could not be fully synchronized. It remains preserved on this device.",
            );
          }
        }

        if (loadedOffline.syncStatus === "synced") {
          try {
            const refreshedOrg = await getOrganization(
              user.id,
              snapshot.organization.productId,
            );

            if (refreshedOrg) {
              targetOrganization = refreshedOrg;
            }
          } catch {
            // Fall back to snapshot organization if refresh fails.
          }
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
    if (
      !navigator.onLine ||
      offlineOnlyRef.current ||
      syncStatusRef.current !== "synced" ||
      inFlightSavesRef.current > 0
    ) {
      showToast(
        "Reconnect and sync all pending changes before removing offline access. Your encrypted offline copy has been kept.",
        "warn",
      );
      return;
    }

    if (!authUser || !organization) return;
    let pendingChurchWrites;
    try {
      await saveQueueRef.current;
      await flushChurchWriteOutbox();
      pendingChurchWrites = await getChurchWriteQueueStatus(authUser.id);
    } catch (error) {
      console.error(
        "Could not verify pending changes before removing offline access:",
        error,
      );
      showToast(
        "Offline access was kept because pending changes could not be verified as synced.",
        "warn",
      );
      return;
    }

    if (pendingChurchWrites.pending > 0) {
      showToast(
        "Sync pending Church changes before removing offline access. Your encrypted offline copy has been kept.",
        "warn",
      );
      return;
    }

    let loadedTenant;
    try {
      loadedTenant = await loadData(organization);
    } catch (error) {
      console.error("Could not verify cloud data before removing offline access:", error);
      showToast(
        "Offline access was kept because the latest cloud data could not be verified.",
        "warn",
      );
      return;
    }

    if (loadedTenant.syncStatus !== "synced" || !loadedTenant.cloudData) {
      showToast(
        "Offline access was kept because the latest cloud data could not be verified.",
        "warn",
      );
      return;
    }

    await clearOfflineAccess(authUser.id);
    offlineKeyRef.current = null;
    setOfflineProfile(null);
    revisionRef.current = loadedTenant.revision;
    cloudBaseDataRef.current = loadedTenant.cloudData || null;
    setAppData(loadedTenant.data);
    setAppSyncStatus(loadedTenant.syncStatus);
    showToast("Encrypted offline access removed from this device.");
  };

  const handleLogout = async (offlinePin) => {
    const providedPin = typeof offlinePin === "string" ? offlinePin : null;
    const syncWarnings = [];
    if (authUser?.id) {
      if (navigator.onLine) {
        try {
          await flushChurchWriteOutbox();
        } catch (error) {
          console.error("Could not sync church changes before sign-out:", error);
        }
      }
      const pendingChurchWrites = await getChurchWriteQueueStatus(authUser.id);
      if (pendingChurchWrites.pending > 0) {
        syncWarnings.push(
          `${pendingChurchWrites.pending} Church change${pendingChurchWrites.pending === 1 ? " is" : "s are"} still saved on this device and will retry after you sign in again with an internet connection.`,
        );
      }
    }
    if (organization) {
      await saveQueueRef.current;
      let result;
      const hasEncryptedOfflineAccess =
        offlineProfile?.userId === organization.userId &&
        offlineProfile.organization?.id === organization.id;
      if (hasEncryptedOfflineAccess) {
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
        try {
          result = await saveData(
            dataRef.current,
            organization,
            revisionRef.current,
            {
              offlineKey: offlineKeyRef.current,
              localOnly: offlineOnlyRef.current,
              cloudData: cloudBaseDataRef.current,
            },
          );
        } catch (error) {
          setAppSyncStatus("pending");
          let pendingSaved;
          try {
            pendingSaved = await hasPendingTenantCache(
              organization.id,
              dataRef.current,
            );
          } catch (storageError) {
            showToast(
              `Could not verify local pending data: ${storageError.message}. Stay signed in until the device storage is available.`,
              "warn",
            );
            return false;
          }
          if (!pendingSaved) {
            showToast(
              `Could not save tenant changes before sign-out: ${error.message}`,
              "warn",
            );
            return false;
          }
          result = {
            localSuccess: true,
            syncResult: {
              success: false,
              reconciled: false,
              conflict: false,
              error,
            },
          };
        }
      }
      if (!result.localSuccess) {
        setAppSyncStatus("error");
        showToast(
          `Could not save before sign-out: ${result.localError?.message || "storage write failed"}`,
          "warn",
        );
        return false;
      } else if (
        !result.syncResult.success ||
        result.syncResult.reconciled !== true
      ) {
        setAppSyncStatus(result.syncResult.conflict ? "conflict" : "pending");
        if (!hasEncryptedOfflineAccess) {
          syncWarnings.push(
            "Tenant changes are saved on this device but not confirmed in the cloud. They will retry when you sign in again with an internet connection.",
          );
        } else {
          syncWarnings.push(
            "Some tenant changes are not confirmed in the cloud; the encrypted offline copy is retained for recovery.",
          );
        }
      }
      if (!hasEncryptedOfflineAccess) {
        try {
          const fullySynced =
            result.syncResult.success === true &&
            result.syncResult.reconciled === true;
          if (fullySynced) {
            await clearTenantCache(organization.id);
          } else if (
            !(await hasPendingTenantCache(organization.id, dataRef.current))
          ) {
            showToast(
              "Tenant changes could not be verified in local storage. Stay signed in so the only copy is not lost.",
              "warn",
            );
            return false;
          }
        } catch (error) {
          showToast(
            `Local workspace data could not be cleared: ${error.message}`,
            "warn",
          );
          return false;
        }
      }
    }
    if (!offlineOnlyRef.current) {
      try {
        await signOut({ allowPendingChurchWrites: true });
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
      syncWarnings.length > 0
        ? `Signed out. ${syncWarnings.join(" ")}`
        : "Signed out successfully",
      syncWarnings.length > 0 ? "warn" : "ok",
    );
    return true;
  };

  const handleSaveBusinessDetails = async (details) => {
    if (session?.role !== "owner") {
      showToast("Only the organization owner can update company details.", "warn");
      return false;
    }

    const currentStatus = syncStatusRef.current;
    if (
      currentStatus === "migration_required" ||
      currentStatus === "legacy_conflict" ||
      currentStatus === "conflict"
    ) {
      showToast(
        "Company records are locked until the pending data is reconciled.",
        "warn",
      );
      return false;
    }

    if (organization) {
      try {
        await updateOrganizationName(organization.id, details.name);
        setOrganization((prev) =>
          prev ? { ...prev, name: details.name } : prev,
        );
      } catch (error) {
        showToast(`Company name could not be updated: ${error.message}`, "warn");
        return false;
      }
    }

    const saved = await mutate(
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

    if (!saved) return false;

    setShowBusinessModal(false);
    showToast(
      syncStatusRef.current === "synced"
        ? "Business Details Saved & Synced!"
        : "Business Details saved locally; sync pending.",
      syncStatusRef.current === "synced" ? "ok" : "warn",
    );
    return true;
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
      const remote = await refreshData(organization, {
        allowReplacePendingLocal: true,
        offlineKey: offlineKeyRef.current,
      });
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

  const currentSubscriptionStatus = String(
    organization?.productSubscription?.subscriptionStatus ||
      organization?.subscriptionStatus ||
      "",
  ).toLowerCase();
  const subscriptionAccessEnd =
    currentSubscriptionStatus === "trialing"
      ? null
      : getOrganizationSubscriptionAccessEnd(organization);
  const subscriptionGraceUntil =
    subscriptionAccessEnd === null
      ? organization?.graceUntil || null
      : new Date(subscriptionAccessEnd).toISOString();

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
        schoolCategoryLabel={
          organization?.productId === PRODUCTS.school.id
            ? PRODUCTS.school.categories.find(
                (category) =>
                  category.id === organization.schoolLevelCategory,
              )?.label || ""
            : ""
        }
        organizationId={organization?.id || null}
        organizationRole={organization?.role || null}
        requiresSchoolCategoryRegistration={
          organization?.productId === PRODUCTS.school.id &&
          !organization?.schoolLevelCategory
        }
        subscriptionStatus={organization?.subscriptionStatus || null}
        terminationStatus={organization?.terminationStatus || null}
        graceUntil={subscriptionGraceUntil}
        offlineAccessAvailable={Boolean(offlineProfile) && !online}
        offlineRecoveryRequired={offlineRecoveryRequired}
        offlineCompanyName={offlineProfile?.organization.name || ""}
        onLogin={handleLogin}
        onSignUp={handleSignUp}
        onResetPassword={requestPasswordReset}
        onCreateOrganization={handleCreateOrganization}
        onRegisterSchoolCategory={handleRegisterSchoolCategory}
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

    } else if (
        organization?.productId === PRODUCTS.church?.id &&
        session.role !== "owner" &&
        churchRolesLoading
      ) {
        screen = (
          <div className="min-h-screen flex items-center justify-center bg-[#0B3B45] p-6 text-white">
            <p className="text-sm text-[#D0E1DF]">
              Loading Church access…
            </p>
          </div>
        );
    } else if (
      organization?.productId === PRODUCTS.church?.id &&
      session.role !== "owner" &&
      churchRoleAssignments.length === 0
    ) {
      screen = (
        <div className="min-h-screen flex items-center justify-center bg-[#0B3B45] p-6 text-white">
          <div className="max-w-md text-center">
            <h2 className="text-xl font-semibold mb-3">
              Church Access Not Linked
            </h2>

            <p className="text-sm text-[#D0E1DF]">
              Your account does not have a linked Church membership
              or an assigned Church administrative role.
              Please contact your Church administrator.
            </p>
          </div>
        </div>
      );

  } else {
    const isCurrentProductPage =
      isProductPage(page) && page === organization.productId;
    const isSupermarketSubPage =
      organization.productId === PRODUCTS.supermarket.id &&
      (page === "workspace:payments" || page.startsWith("supermarket:") ||
        (page === "workspace:branches" && session.role === "owner") ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));
    const isElectricalSubPage =
      organization.productId === PRODUCTS.electricalShop.id &&
      (page === "workspace:payments" || page.startsWith("electrical:") ||
        (page === "workspace:branches" && session.role === "owner") ||
        page === PRODUCTS.electricalShop.id ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));
    const isPharmacySubPage =
      organization.productId === PRODUCTS.pharmacy.id &&
      (page === "workspace:payments" || page.startsWith("pharmacy:") ||
        (page === "workspace:branches" && session.role === "owner") ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));
    const isSchoolSubPage =
      organization.productId === PRODUCTS.school?.id &&
      (page.startsWith("school:") ||
        (page === "workspace:branches" && session.role === "owner") ||
        page === "terms" ||
        (page === "audit" && session.role === "owner"));
    const isChurchSubPage =
      organization.productId === PRODUCTS.church?.id &&
      (page.startsWith("church:") || page === "terms" || page === "workspace:payments");

    const activePage =
      organization.productId === PRODUCTS.supermarket.id
        ? isSupermarketSubPage
          ? page
          : "supermarket:pos"
        : organization.productId === PRODUCTS.electricalShop.id
          ? isElectricalSubPage
            ? page
            : PRODUCTS.electricalShop.id
        : organization.productId === PRODUCTS.pharmacy.id
          ? isPharmacySubPage
            ? page
            : PRODUCTS.pharmacy.defaultRoute
        : organization.productId === PRODUCTS.school?.id
          ? isSchoolSubPage
            ? page
            : resolveGuardedSchoolRoute(page, session.role)
        : organization.productId === PRODUCTS.church?.id
          ? isChurchSubPage
            ? resolveGuardedChurchRoute(page, churchRoleContext)
            : resolveGuardedChurchRoute(page, churchRoleContext)
          : isCurrentProductPage
            ? page
          : page === "workspace:branches" &&
              (session.role === "owner" ||
                (organization.productId === PRODUCTS.water.id && session.role === "manager"))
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
            churchRoleContext={churchRoleContext}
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
              productId={organization.productId}
              online={online}
              supabaseConfigured={supabaseConfigured}
              syncStatus={syncStatus}
              onRetrySync={reconnectAndSync}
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
              <WorkspaceSubscriptionReminder />
              {churchWriteQueue.pending > 0 && (
                <div
                  className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
                  role="status"
                  aria-live="polite"
                >
                  {churchWriteQueue.pending} church change
                  {churchWriteQueue.pending === 1 ? "" : "s"} waiting to sync.
                  {churchWriteQueue.blocked > 0
                    ? " Some could not be applied; they remain saved on this device. Check access and reconnect."
                    : online
                      ? " Sync will retry automatically."
                      : " They will sync when the connection returns."}
                  <button
                    type="button"
                    className="ml-2 underline underline-offset-2 disabled:opacity-50"
                    disabled={!online}
                    onClick={() => {
                      flushChurchWriteOutbox().catch((error) => {
                        console.error("Could not retry queued church writes:", error);
                        showToast("Church changes remain saved locally; sync could not be retried.", "warn");
                      });
                    }}
                  >
                    Retry
                  </button>
                </div>
              )}
              <WorkspaceRenderer
                activePage={activePage}
                session={session}
                organization={organization}
                churchRoleContext={churchRoleContext}
                data={data}
                mutate={mutate}
                showToast={showToast}
                darkMode={darkMode}
                toggleDarkMode={toggleDarkMode}
                syncStatus={syncStatus}
                confirmLegacyReplace={confirmLegacyReplace}
                setConfirmLegacyReplace={setConfirmLegacyReplace}
                handlePageChange={handlePageChange}
                handleSaveBusinessDetails={handleSaveBusinessDetails}
                handleLegacyBackfillComplete={handleLegacyBackfillComplete}
                handleDownloadPendingTenantCache={handleDownloadPendingTenantCache}
                handleUseCloudAfterLegacyConflict={handleUseCloudAfterLegacyConflict}
              />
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
        {loaded &&
          session?.id &&
          organization?.id &&
          workspaceChatContext && (
            <WorkspaceChatWidget
              key={`${organization.id}:${session.id}`}
              supabase={supabase}
              organizationId={organization.id}
              organizationName={organization.name}
              productId={organization.productId}
              currentUser={{
                user_id: session.id,
                full_name: session.name || session.email || "Workspace member",
                role: session.role || "member",
              }}
              members={workspaceChatContext.members}
              extraRoles={workspaceChatContext.extraRoles}
            />
          )}
      </div>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS_TOOLKIT }} />
      <WorkspaceSubscriptionProvider
        organization={organization}
        session={session}
        onSubscriptionSuccess={handleSubscriptionRedeemed}
        showToast={showToast}
        ready={!authLoading}
      >
        {screen}
      </WorkspaceSubscriptionProvider>
      {toast && <Toast msg={toast.msg} tone={toast.tone} />}
    </>
  );
}
