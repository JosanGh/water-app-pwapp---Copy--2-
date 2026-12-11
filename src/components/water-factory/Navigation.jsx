import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Droplets,
  Warehouse,
  Factory,
  Wallet,
  FileBarChart,
  ShieldCheck,
  LogOut,
  Wifi,
  WifiOff,
  Menu,
  Bell,
  X,
  KeyRound,
  FileText,
  ClipboardList,
  ShoppingCart,
  Pill,
  Package,
  Receipt,
  BarChart3,
  Settings2,
  Zap,
} from "lucide-react";
import { getRoleMeta, hasPermission } from "../../config/roles";
import { getProduct, PRODUCTS } from "../../config/products";
import { isValidOfflinePin } from "../../lib/storage";

const WATER_NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: Factory },
  { id: "warehouse", label: "Warehouse & Packing", icon: Warehouse },
  { id: "production", label: "Production Logs", icon: Droplets },
  { id: "sales", label: "Sales & Cash", icon: Wallet },
  { id: "reports", label: "Reports & Drivers", icon: FileBarChart },
  { id: "admin", label: "Admin & Users", icon: KeyRound },
  { id: "audit", label: "Audit Trail", icon: ShieldCheck },
  {
    id: "overall-report",
    label: "Overall General Report",
    icon: ClipboardList,
  },
  { id: "terms", label: "Terms & Policy", icon: FileText },
];

const SUPERMARKET_NAV_ITEMS = [
  {
    id: "supermarket:pos",
    label: "POS Checkout",
    icon: ShoppingCart,
    roles: ["owner", "manager", "cashier"],
  },
  {
    id: "supermarket:inventory",
    label: "Inventory & Expiry",
    icon: Package,
    roles: ["owner", "manager"],
  },
  {
    id: "supermarket:cashbook",
    label: "Sales & Cashbook",
    icon: Receipt,
    roles: ["owner", "manager", "cashier"],
  },
  {
    id: "supermarket:reports",
    label: "Overview & Reports",
    icon: BarChart3,
    roles: ["owner", "manager"],
  },
  {
    id: "supermarket:settings",
    label: "Store & Team",
    icon: Settings2,
    roles: ["owner"],
  },
  {
    id: "audit",
    label: "Audit Trail",
    icon: ShieldCheck,
    roles: ["owner"],
  },
  {
    id: "terms",
    label: "Terms & Policy",
    icon: FileText,
    roles: ["owner", "manager", "cashier", "driver"],
  },
];

const PHARMACY_NAV_ITEMS = [
  ...(PRODUCTS.pharmacy.navItems || []),
  {
    id: "audit",
    label: "Audit Trail",
    icon: ShieldCheck,
    roles: ["owner"],
  },
  {
    id: "terms",
    label: "Terms & Policy",
    icon: FileText,
    roles: ["owner", "manager", "cashier", "driver"],
  },
];

const ELECTRICAL_NAV_ITEMS = [
  {
    id: "electrical-shop",
    label: "Electrical Shop",
    icon: Zap,
    roles: ["owner", "manager", "cashier", "driver"],
  },
  {
    id: "audit",
    label: "Audit Trail",
    icon: ShieldCheck,
    roles: ["owner"],
  },
  {
    id: "terms",
    label: "Terms & Policy",
    icon: FileText,
    roles: ["owner", "manager", "cashier", "driver"],
  },
];

export const Sidebar = memo(function Sidebar({
  page,
  setPage,
  role,
  productId,
  companyName,
  onLogout,
  open,
  onClose,
  offlineAccessEnabled = false,
}) {
  const normalizedRole = String(role || "").toLowerCase();
  const currentProduct = getProduct(productId);

  const visibleItems = useMemo(() => {
    if (productId === PRODUCTS.supermarket.id) {
      return SUPERMARKET_NAV_ITEMS.filter((item) =>
        item.roles.includes(normalizedRole),
      );
    }
    if (productId === PRODUCTS.pharmacy.id) {
      return PHARMACY_NAV_ITEMS.filter((item) =>
        item.roles.includes(normalizedRole),
      );
    }
    if (productId === PRODUCTS.electricalShop.id) {
      return ELECTRICAL_NAV_ITEMS.filter((item) =>
        item.roles.includes(normalizedRole),
      );
    }
    return WATER_NAV_ITEMS.filter((item) =>
      hasPermission(normalizedRole, item.id),
    );
  }, [normalizedRole, productId]);

  const BrandIcon =
    productId === PRODUCTS.supermarket.id
      ? ShoppingCart
      : productId === PRODUCTS.pharmacy.id
          ? Pill
          : productId === PRODUCTS.electricalShop.id
            ? Zap
            : Droplets;

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 sm:hidden bg-black/50"
          onClick={onClose}
        />
      )}
      <aside
        className={`pw-sidebar fixed sm:static inset-y-0 left-0 z-40 flex flex-col w-64 sm:w-60 shrink-0 min-h-screen px-3 py-4 transition-transform ${open ? "translate-x-0" : "-translate-x-full sm:translate-x-0"}`}
      >
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1C8C9E] flex items-center justify-center shrink-0">
              <BrandIcon size={16} className="text-[#0B3B45]" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-[15px] text-[#F2F4EF] truncate">
                {companyName || "Company"}
              </p>
              {currentProduct && (
                <p className="text-[10px] uppercase tracking-wider text-[#B9CFCE] truncate">
                  {currentProduct.name}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="sm:hidden p-1 text-[#B9CFCE]"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1">
          {visibleItems.map((i) => {
            const Icon = i.icon;
            const active = page === i.id;
            return (
              <button
                type="button"
                key={i.id}
                onClick={() => {
                  setPage(i.id);
                  if (onClose) onClose();
                }}
                className={`pw-nav-item w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition ${active ? "pw-nav-item-active" : ""}`}
              >
                <Icon size={16} />
                <span className="flex-1 text-left">{i.label}</span>
              </button>
            );
          })}
        </nav>

        {!offlineAccessEnabled && (
          <button
            type="button"
            onClick={onLogout}
            className="pw-nav-item flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#B9CFCE] hover:text-white"
          >
            <LogOut size={16} /> Sign out
          </button>
        )}
      </aside>
    </>
  );
});

const NOTIF_FORMATTER = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
});

function formatNotificationTime(ts) {
  if (!ts) return "—";
  if (/^\d{4}-\d{2}-\d{2}T/.test(String(ts))) {
    const ms = Date.parse(ts);
    if (Number.isFinite(ms)) return NOTIF_FORMATTER.format(ms);
  }
  return String(ts);
}

export function TopBar({
  session = {},
  online,
  supabaseConfigured,
  syncStatus = "idle",
  onMenuClick,
  onLogout,
  data = {},
  mutate,
  offlineAccessEnabled = false,
  offlineOnly = false,
  onEnableOfflineAccess,
  onRemoveOfflineAccess,
}) {
  const roleMeta = getRoleMeta(session?.role);
  const [notifOpen, setNotifOpen] = useState(false);
  const [offlineDialog, setOfflineDialog] = useState("");
  const [offlinePin, setOfflinePin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [offlineError, setOfflineError] = useState("");
  const [offlineBusy, setOfflineBusy] = useState(false);
  const notifRef = useRef(null);

  const { notifications, unreadCount } = useMemo(() => {
    const list = Array.isArray(data?.notifications) ? data.notifications : [];
    let unread = 0;
    const mapped = list
      .map((n, index) => {
        if (!n.read) unread += 1;
        const parsedMs = Date.parse(n?.recordUpdatedAt || n?.ts || "");
        return {
          ...n,
          _key: n.id || index,
          _sortMs: Number.isFinite(parsedMs) ? parsedMs : 0,
          _timeLabel: formatNotificationTime(n.ts),
        };
      })
      .sort((a, b) => b._sortMs - a._sortMs);
    return { notifications: mapped, unreadCount: unread };
  }, [data?.notifications]);

  const syncConfirmed =
    !offlineOnly && supabaseConfigured && online && syncStatus === "synced";

  useEffect(() => {
    if (!notifOpen && !offlineDialog) return undefined;
    const handlePointerDown = (event) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (notifOpen) setNotifOpen(false);
        if (offlineDialog && !offlineBusy) setOfflineDialog("");
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifOpen, offlineBusy, offlineDialog]);

  const handleOpenNotifications = () => {
    const nextOpen = !notifOpen;
    if (nextOpen && unreadCount > 0) {
      mutate(
        (prev) => ({
          ...prev,
          notifications: (prev.notifications || []).map((n) => ({
            ...n,
            read: true,
          })),
        }),
        "Read Notifications",
        "Marked all system notifications as read",
      );
    }
    setNotifOpen(nextOpen);
  };

  const openOfflineDialog = (mode) => {
    setOfflineDialog(mode);
    setOfflinePin("");
    setConfirmPin("");
    setOfflineError("");
  };

  const handleOfflineSubmit = async (event) => {
    event.preventDefault();
    if (offlineBusy) return;
    if (offlineDialog !== "logout" && !isValidOfflinePin(offlinePin)) {
      setOfflineError(
        "Choose a 6-character PIN using letters and/or numbers. Avoid repeated or sequential characters.",
      );
      return;
    }
    if (
      offlineDialog === "logout" &&
      !/^(?:[a-z\d]{6}|\d{8,12})$/i.test(offlinePin)
    ) {
      setOfflineError("Enter your 6-character PIN.");
      return;
    }
    if (offlineDialog !== "logout" && offlinePin !== confirmPin) {
      setOfflineError("The PINs do not match.");
      return;
    }
    setOfflineBusy(true);
    setOfflineError("");
    try {
      if (offlineDialog !== "logout") {
        await onEnableOfflineAccess(offlinePin);
      } else {
        const signedOut = await onLogout(offlinePin);
        if (signedOut === false) return;
      }
      setOfflineDialog("");
    } catch (error) {
      setOfflineError(error.message || "The request could not be completed.");
    } finally {
      setOfflineBusy(false);
    }
  };

  return (
    <>
      <div className="sticky top-0 z-20 bg-[#F2F4EF] dark:bg-[#0E191D] border-b border-[#DDE3DA] dark:border-[#24363D] px-4 sm:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            className="sm:hidden w-8 h-8 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] flex items-center justify-center text-[#0B3B45] dark:text-gray-100"
          >
            <Menu size={16} />
          </button>
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold ${syncConfirmed ? "bg-[#DCEEE4] text-[#2A6E4A]" : "bg-[#F5E3D9] text-[#A85A2A]"}`}
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            <span>
              {offlineOnly
                ? "OFFLINE ACCESS · LOCAL ONLY"
                : !supabaseConfigured
                  ? "LOCAL ONLY"
                  : !online
                    ? "OFFLINE · SYNC PENDING"
                    : syncStatus === "synced"
                      ? "SYNCED"
                      : syncStatus === "saving"
                        ? "SYNCING"
                        : syncStatus === "conflict"
                          ? "SYNC CONFLICT"
                          : syncStatus === "migration_required"
                            ? "MIGRATION REQUIRED"
                            : syncStatus === "legacy_conflict"
                              ? "LEGACY DATA NEEDS REVIEW"
                              : syncStatus === "error"
                                ? "LOCAL SAVE FAILED"
                                : "NOT SYNCED"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-semibold">{session.name || "User"}</p>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-block mt-0.5 ${roleMeta.badgeColor || "bg-gray-100 text-gray-700 border-gray-200"}`}
            >
              {roleMeta.label}
            </span>
          </div>
          <div className="w-8 h-8 rounded-full bg-[#0B3B45] flex items-center justify-center text-white ml-1">
            <ShieldCheck size={14} />
          </div>
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="Toggle system notifications"
              className="relative w-8 h-8 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] flex items-center justify-center text-[#0B3B45] dark:text-gray-100"
            >
              <Bell size={15} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-[#C4472F] text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#132025] rounded-xl border border-[#DDE3DA] dark:border-[#24363D] shadow-xl z-50 p-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#EDEFEA] dark:border-[#24363D]">
                  <p className="font-bold text-xs text-[#0B3B45] dark:text-gray-100">
                    System Notifications
                  </p>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        mutate(
                          (prev) => ({ ...prev, notifications: [] }),
                          "Cleared Notifications",
                          "",
                        )
                      }
                      className="text-[10px] text-[#C4472F] hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2 mt-2">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-4">
                      No notifications
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n._key}
                        className="p-2 bg-[#F7F8F5] dark:bg-[#0B1417] rounded text-xs border border-[#EDEFEA] dark:border-[#24363D] relative"
                      >
                        <div className="flex justify-between items-center gap-2">
                          <p className="font-semibold text-[#0B3B45] dark:text-gray-100">
                            {n.title}
                          </p>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${n.read ? "text-green-700 bg-green-100" : "text-amber-800 bg-amber-100"}`}
                          >
                            {n.read ? "Read" : "New"}
                          </span>
                        </div>
                        <p className="text-gray-600 dark:text-gray-300 mt-1">
                          {n.msg}
                        </p>
                        <span className="text-[9px] text-gray-400 font-mono mt-1 block">
                          {n._timeLabel}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openOfflineDialog(offlineAccessEnabled ? "manage" : "enable")
            }
            aria-label="Manage encrypted offline access"
            title="Manage encrypted offline access"
            className="w-8 h-8 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] flex items-center justify-center text-[#0B3B45] dark:text-gray-100"
          >
            <KeyRound size={15} />
          </button>
          {offlineAccessEnabled ? (
            <button
              type="button"
              onClick={() => openOfflineDialog("logout")}
              aria-label="Sign out and protect offline data"
              title="Sign out and keep encrypted offline access"
              className="w-8 h-8 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] flex items-center justify-center text-[#C4472F]"
            >
              <LogOut size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
              className="w-8 h-8 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] flex items-center justify-center text-[#C4472F]"
            >
              <LogOut size={15} />
            </button>
          )}
        </div>
      </div>
      {offlineDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleOfflineSubmit}
            className="auth-screen w-full max-w-md space-y-4 rounded-2xl bg-[#F2F4EF] dark:bg-[#132025] p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-[#0B3B45] dark:text-gray-100">
              {offlineDialog !== "logout"
                ? "Set up encrypted offline access"
                : "Secure offline access and sign out"}
            </h2>
            <p className="text-sm text-[#5B6B68] dark:text-[#9BB0AE]">
              {offlineDialog !== "logout"
                ? "Choose a 6-character PIN using letters and/or numbers. Avoid obvious repeated or sequential characters. It encrypts this company’s offline snapshot; it is not your account password."
                : "Enter your device PIN to encrypt your latest company data before signing out. You can unlock it later while offline."}
            </p>
            <label className="block text-xs font-semibold uppercase text-[#5B6B68] dark:text-[#9BB0AE]">
              Device PIN
              <input
                type="password"
                inputMode="text"
                autoComplete={
                  offlineDialog === "logout"
                    ? "current-password"
                    : "new-password"
                }
                minLength={6}
                maxLength={offlineDialog === "logout" ? 12 : 6}
                pattern={
                  offlineDialog === "logout"
                    ? "(?:[A-Za-z0-9]{6}|[0-9]{8,12})"
                    : "[A-Za-z0-9]{6}"
                }
                value={offlinePin}
                onChange={(event) =>
                  setOfflinePin(
                    event.target.value
                      .replace(/[^A-Za-z0-9]/g, "")
                      .slice(0, 12),
                  )
                }
                className="inp mt-1"
                required
              />
            </label>
            {offlineDialog !== "logout" && (
              <label className="block text-xs font-semibold uppercase text-[#5B6B68] dark:text-[#9BB0AE]">
                Confirm device PIN
                <input
                  type="password"
                  inputMode="text"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={6}
                  pattern="[A-Za-z0-9]{6}"
                  value={confirmPin}
                  onChange={(event) =>
                    setConfirmPin(
                      event.target.value
                        .replace(/[^A-Za-z0-9]/g, "")
                        .slice(0, 6),
                    )
                  }
                  className="inp mt-1"
                  required
                />
              </label>
            )}
            {offlineError && (
              <p role="alert" className="text-sm font-semibold text-[#C4472F]">
                {offlineError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOfflineDialog("")}
                className="flex-1 rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#0B1417] px-4 py-2 text-sm font-semibold text-[#0B3B45] dark:text-gray-200 hover:bg-[#F7F8F5]"
                disabled={offlineBusy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary flex-1 py-2"
                disabled={offlineBusy}
              >
                {offlineBusy
                  ? "Please wait…"
                  : offlineDialog !== "logout"
                    ? "Enable offline access"
                    : "Encrypt and sign out"}
              </button>
            </div>
            {offlineDialog !== "logout" && offlineAccessEnabled && (
              <button
                type="button"
                onClick={async () => {
                  setOfflineBusy(true);
                  try {
                    await onRemoveOfflineAccess();
                    setOfflineDialog("");
                  } catch (error) {
                    setOfflineError(
                      error.message || "Could not remove offline access.",
                    );
                  } finally {
                    setOfflineBusy(false);
                  }
                }}
                className="w-full text-xs font-semibold text-[#C4472F] hover:underline"
                disabled={offlineBusy}
              >
                Remove encrypted offline access from this device
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}

