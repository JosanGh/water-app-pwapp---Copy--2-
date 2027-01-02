import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Droplets,
  Warehouse,
  Factory,
  Wallet,
  ChevronDown,
  ChevronRight,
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
  Network,
  HeartHandshake,
  CalendarDays,
  ChartNoAxesCombined,
  UserCheck,
  MessageSquare,
} from "lucide-react";
import {
  getRoleMeta,
  hasPermission,
  isSchoolRouteAllowed,
  isChurchRouteAllowed,
} from "../../config/roles";

import {
  getProduct,
  PRODUCTS,
  SCHOOL_NAV_ITEMS,
  CHURCH_NAV_ITEMS,
} from "../../config/products";
import { isValidOfflinePin } from "../../lib/storage";

const WATER_NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: Factory },
  { id: "warehouse", label: "Warehouse & Packing", icon: Warehouse },
  { id: "production", label: "Production Logs", icon: Droplets },
  { id: "sales", label: "Sales & Cash", icon: Wallet },
  { id: "reports", label: "Reports & Drivers", icon: FileBarChart },
  { id: "workspace:payments", label: "Payments & Collections", icon: Wallet, roles: ["owner", "manager"] },
  { id: "admin", label: "Admin & Users", icon: KeyRound },
  { id: "audit", label: "Audit Trail", icon: ShieldCheck },
  { id: "workspace:branches", label: "Depots", icon: Network, roles: ["owner", "manager"] },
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
  { id: "workspace:payments", label: "Payments & Collections", icon: Wallet, roles: ["owner", "manager"] },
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
  { id: "workspace:branches", label: "Sub-branches", icon: Network, roles: ["owner"] },
];

const PHARMACY_NAV_ITEMS = [
  ...(PRODUCTS.pharmacy.navItems || []).map((item) => ({
    ...item,
    icon:
      item.id === "pharmacy:pos"
        ? ShoppingCart
        : item.id === "pharmacy:inventory"
          ? Package
          : item.id === "pharmacy:clinical"
            ? ClipboardList
            : item.id === "pharmacy:cashbook"
              ? Receipt
              : item.id === "pharmacy:settings"
                ? Settings2
                : Pill,
  })).flatMap((item) => item.id === "pharmacy:settings"
    ? [{ id: "workspace:payments", label: "Payments & Collections", icon: Wallet, roles: ["owner", "manager"] }, item]
    : [item]),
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
    roles: ["owner", "manager", "cashier"],
  },
  { id: "workspace:branches", label: "Sub-branches", icon: Network, roles: ["owner"] },
];

const ELECTRICAL_NAV_ITEMS = [
  {
    id: "electrical:pos",
    label: "Electrical Shop",
    icon: Zap,
    roles: ["owner", "manager", "cashier", "driver"],
  },
  {
    id: "electrical:stock",
    label: "Stock & Intake",
    icon: Package,
    roles: ["owner", "manager"],
  },
  { id: "electrical:reports", label: "Branch Report", icon: FileText, roles: ["owner", "manager"] },
  { id: "electrical:transfers", label: "Main Transfer Desk", icon: Package, roles: ["owner"] },
  { id: "workspace:payments", label: "Payments & Collections", icon: Wallet, roles: ["owner", "manager"] },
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
  { id: "workspace:branches", label: "Sub-branches", icon: Network, roles: ["owner"] },
];


function canAccessNavigationItem(item, userRole, productId) {
  if (Array.isArray(item.children) && item.children.length > 0) {
    return item.children.some((child) =>
      canAccessNavigationItem(child, userRole, productId),
    );
  }

  if (Array.isArray(item.roles)) {
    return item.roles.includes(String(userRole || "").toLowerCase());
  }

  if (productId === PRODUCTS.school.id) {
    return isSchoolRouteAllowed(item.id, userRole);
  }

  if (productId === PRODUCTS.church.id) {
    return isChurchRouteAllowed(userRole, item.id);
  }

  return hasPermission(userRole, item.id);
}

function filterNavigationItems(items, userRole, productId) {
  return items
    .map((item) => {
      if (Array.isArray(item.children) && item.children.length > 0) {
        const children = item.children.filter((child) =>
          canAccessNavigationItem(child, userRole, productId),
        );

        return children.length > 0
          ? { ...item, children }
          : null;
      }

      return canAccessNavigationItem(item, userRole, productId)
        ? item
        : null;
    })
    .filter(Boolean);
}

export function SchoolDropdownNav({ activePage, userRole, onSelectPage }) {
  const [openGroups, setOpenGroups] = useState({});

  useEffect(() => {
    const parentGroup = SCHOOL_NAV_ITEMS.find((item) =>
      item.children?.some((child) => child.id === activePage),
    );
    if (parentGroup) {
      setOpenGroups({ [parentGroup.id]: true });
    }
  }, [activePage]);

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) =>
      prev[groupId] ? {} : { [groupId]: true },
    );
  };

  return (
    <nav className="space-y-1">
      {filterNavigationItems(
        SCHOOL_NAV_ITEMS,
        userRole,
        PRODUCTS.school.id,
      ).map((item) => {
        if (!item.children) {
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPage(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded text-left text-sm ${
                active ? "font-semibold bg-slate-800 text-white" : "text-slate-300 hover:bg-slate-800/60"
              }`}
            >
              <span>{item.label}</span>
            </button>
          );
        }

        const visibleChildren = item.children.filter((child) => isSchoolRouteAllowed(child.id, userRole),);
        if (visibleChildren.length === 0) return null;
        const isOpen = Boolean(openGroups[item.id]);

        return (
          <div key={item.id} className="space-y-0.5">
            <button
              type="button"
              onClick={() => toggleGroup(item.id)}
              className="w-full flex items-center justify-between px-3 py-2 rounded text-left text-sm font-medium text-slate-200 hover:bg-slate-800/60"
            >
              <span>{item.label}</span>
              {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            {isOpen && (
              <div className="pl-5 space-y-0.5">
                {visibleChildren.map((child) => {
                  const active = activePage === child.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectPage(child.id)}
                      className={`w-full flex items-center px-3 py-1.5 rounded text-left text-xs ${
                        active ? "font-semibold bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/50"
                      }`}
                    >
                      {child.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function BrandIcon({ name = "School", className = "h-4 w-4" }) {
  switch (name) {
    case "LayoutDashboard":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case "GraduationCap":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <path d="M22 10L12 5 2 10l10 5 10-5z" />
          <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
        </svg>
      );
    case "Users":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "ClipboardCheck":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="m9 14 2 2 4-4" />
        </svg>
      );
    case "Award":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <circle cx="12" cy="8" r="6" />
          <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
        </svg>
      );
    case "Wallet":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
          <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
        </svg>
      );
    case "Briefcase":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
      );
    case "UserCheck":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <polyline points="16 11 18 13 22 9" />
        </svg>
      );
    case "Settings":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );

    case "Network":
      return <Network className={className} />;

    case "HeartHandshake":
      return <HeartHandshake className={className} />;

    case "CalendarDays":
      return <CalendarDays className={className} />;

    case "ChartNoAxesCombined":
      return <ChartNoAxesCombined className={className} />;

    case "MessageSquare":
      return <MessageSquare className={className} aria-hidden="true" />;
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      );
  }
}


export default function Navigation({
  activePage = "school:overview",
  userRole = "owner",
  productId = PRODUCTS.school.id,
  onSelectPage,
  navItems,
}) {
  const sourceItems = useMemo(
    () => navItems ??
      (productId === PRODUCTS.church.id
        ? CHURCH_NAV_ITEMS
        : productId === PRODUCTS.school.id
          ? SCHOOL_NAV_ITEMS
          : []),
    [navItems, productId],
  );

  const allowedItems = useMemo(
    () => filterNavigationItems(sourceItems, userRole, productId),
    [sourceItems, userRole, productId],
  );

  const [openGroups, setOpenGroups] = useState({});

  useEffect(() => {
    const parentGroup = sourceItems.find((item) =>
      item.children?.some((child) => child.id === activePage),
    );

    if (parentGroup) {
      setOpenGroups({ [parentGroup.id]: true });
    }
  }, [activePage, sourceItems]);

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) =>
      prev[groupId] ? {} : { [groupId]: true },
    );
  };

  return (
    <nav aria-label="Product Navigation" className="space-y-1 text-sm">
      {allowedItems.map((item) => {
        if (Array.isArray(item.children) && item.children.length > 0) {
          const isOpen = Boolean(openGroups[item.id]);

          const hasActiveChild = item.children.some(
            (child) => child.id === activePage,
          );

          return (
            <div key={item.id} className="space-y-0.5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-medium transition ${
                  hasActiveChild
                    ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    : "hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <BrandIcon
                    name={item.icon}
                    className="h-4 w-4 shrink-0"
                  />
                  <span>{item.label}</span>
                </span>

                <span className="text-xs opacity-65">
                  {isOpen ? "▾" : "▸"}
                </span>
              </button>

              {isOpen && (
                <div className="ml-4 space-y-0.5 border-l pl-2.5 dark:border-slate-800">
                  {item.children.map((child) => {
                    const isActive = child.id === activePage;

                    return (
                      <button
                        key={child.id}
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => onSelectPage?.(child.id)}
                        className={`block w-full rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                          isActive
                            ? "bg-blue-600 font-semibold text-white"
                            : "opacity-80 hover:bg-slate-100 hover:opacity-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        {child.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        const isActive = item.id === activePage;

        return (
          <button
            key={item.id}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => onSelectPage?.(item.id)}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left font-medium transition ${
              isActive
                ? "bg-blue-600 font-semibold text-white"
                : "hover:bg-slate-100/70 dark:hover:bg-slate-800/60"
            }`}
          >
            <BrandIcon
              name={item.icon}
              className="h-4 w-4 shrink-0"
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export const Sidebar = memo(function Sidebar({
  page,
  setPage,
  role,
  churchRoleContext,
  productId,
  companyName,
  onLogout,
  open,
  onClose,
  offlineAccessEnabled = false,
}) {
  const normalizedRole = String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const currentProduct = getProduct(productId);

  const isSchoolWorkspace = productId === PRODUCTS.school.id;
  const isChurchWorkspace = productId === PRODUCTS.church.id;

  const isGroupedWorkspace = isSchoolWorkspace || isChurchWorkspace;

  const [openGroups, setOpenGroups] = useState(() => {
    const initial = {};

    const items = [
      ...SCHOOL_NAV_ITEMS,
      ...CHURCH_NAV_ITEMS,
    ];

    for (const item of items) {
      if (Array.isArray(item.children) && item.children.length > 0) {
        initial[item.id] = false;
      }
    }

    return initial;
  });

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) =>
      prev[groupId] ? {} : { [groupId]: true },
    );
  };

  const effectiveRole =
  normalizedRole === "presiding" ||
  normalizedRole === "presiding_pastor"
    ? "branch_pastor"
    : normalizedRole;

  useEffect(() => {
    if (!isGroupedWorkspace) return;

    const items = isChurchWorkspace
      ? CHURCH_NAV_ITEMS
      : SCHOOL_NAV_ITEMS;

    const parentGroup = items.find((item) =>
      item.children?.some((child) => child.id === page),
    );

    if (parentGroup) {
      setOpenGroups({ [parentGroup.id]: true });
    }
  }, [page, isGroupedWorkspace, isChurchWorkspace]);


  const visibleItems = useMemo(() => {
    if (productId === PRODUCTS.supermarket.id) {
      return SUPERMARKET_NAV_ITEMS.filter((item) =>
        canAccessNavigationItem(item, effectiveRole)
      );
    }

    if (productId === PRODUCTS.pharmacy.id) {
      return PHARMACY_NAV_ITEMS.filter((item) =>
        canAccessNavigationItem(item, effectiveRole)
      );
    }

    if (productId === PRODUCTS.electricalShop.id) {
      return ELECTRICAL_NAV_ITEMS.filter((item) =>
        canAccessNavigationItem(item, effectiveRole)
      );
    }

    if (isSchoolWorkspace) {
      return filterNavigationItems(
        SCHOOL_NAV_ITEMS,
        effectiveRole,
        PRODUCTS.school.id
      );
    }

    if (isChurchWorkspace) {
      return filterNavigationItems(
        CHURCH_NAV_ITEMS,
        churchRoleContext || effectiveRole,
        PRODUCTS.church.id
      );
    }

    return WATER_NAV_ITEMS.filter((item) =>
      canAccessNavigationItem(item, effectiveRole)
    );
  }, [
    productId,
    effectiveRole,
    churchRoleContext,
    isSchoolWorkspace,
    isChurchWorkspace,
  ]);

  const VerticalBrandIcon =
  productId === PRODUCTS.supermarket.id
    ? ShoppingCart
    : productId === PRODUCTS.pharmacy.id
      ? Pill
      : productId === PRODUCTS.electricalShop.id
        ? Zap
        : productId === PRODUCTS.church.id
          ? HeartHandshake
          : productId === PRODUCTS.school.id
            ? UserCheck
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
        className={`pw-sidebar ${isSchoolWorkspace ? "pw-sidebar-school" : ""} fixed sm:sticky sm:top-0 inset-y-0 left-0 z-40 flex flex-col w-64 sm:w-60 shrink-0 h-screen sm:h-dvh overflow-hidden px-3 py-4 transition-transform ${open ? "translate-x-0" : "-translate-x-full sm:translate-x-0"}`}
      >
        <div className="flex items-center justify-between px-2 mb-6 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isSchoolWorkspace ? "school-brand-mark" : "bg-[#1C8C9E]"}`}>
              <VerticalBrandIcon size={16} className="text-[#0B3B45]" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-[15px] text-[#F2F4EF] truncate">
                {companyName || "Company"}
              </p>
              {currentProduct && (
                <p className={`text-[10px] uppercase tracking-wider text-[#B9CFCE] truncate ${isSchoolWorkspace ? "school-brand-caption" : ""}`}>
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

        <nav className="min-h-0 flex-1 overflow-y-auto space-y-1 pr-0.5">
          {isGroupedWorkspace
            ? visibleItems.map((item) => {
                if (Array.isArray(item.children) && item.children.length > 0) {
                  const isOpen = Boolean(openGroups[item.id]);
                  const hasActiveChild = item.children.some(
                    (child) => child.id === page,
                  );
                  return (
                    <div key={item.id} className="space-y-0.5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleGroup(item.id)}
                        className={`pw-nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition ${
                          hasActiveChild ? "pw-nav-item-active" : ""
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <BrandIcon name={item.icon} className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {isOpen ? (
                          <ChevronDown size={15} />
                        ) : (
                          <ChevronRight size={15} />
                        )}
                      </button>
                      {isOpen && (
                        <div className="ml-4 space-y-0.5 border-l border-white/15 pl-2.5">
                          {item.children.map((child) => {
                            const active = page === child.id;
                            return (
                              <button
                                type="button"
                                key={child.id}
                                onClick={() => {
                                  setPage(child.id);
                                  if (onClose) onClose();
                                }}
                                className={`pw-nav-item w-full flex items-center px-3 py-1.5 rounded-lg text-xs transition ${
                                  active ? "pw-nav-item-active" : ""
                                }`}
                              >
                                <span className="flex-1 text-left">
                                  {child.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                const active = page === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      setPage(item.id);
                      if (onClose) onClose();
                    }}
                    className={`pw-nav-item w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition ${
                      active ? "pw-nav-item-active" : ""
                    }`}
                  >
                    <BrandIcon name={item.icon} className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                  </button>
                );
              })
            : visibleItems.map((i) => {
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
                    className={`pw-nav-item w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition ${
                      active ? "pw-nav-item-active" : ""
                    }`}
                  >
                    <Icon size={16} />
                    <span className="flex-1 text-left">{i.label}</span>
                  </button>
                );
              })}
        </nav>

        {!offlineAccessEnabled && (
          <div className="shrink-0 pt-3 mt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onLogout}
              className="pw-nav-item w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#B9CFCE] hover:text-white"
            >
              <LogOut size={16} /> Sign out
            </button>
          </div>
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

function getNotifReadStorageKey(productId, userId) {
  return `pw_notif_read:${productId || "water"}:${userId || "anon"}`;
}

function getNotifDismissedStorageKey(productId, userId) {
  return `pw_notif_dismissed:${productId || "water"}:${userId || "anon"}`;
}

function readIdSet(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeIdSet(key, idSet) {
  try {
    localStorage.setItem(key, JSON.stringify([...idSet]));
  } catch {
    // Ignore storage quota/private-mode errors
  }
}

function belongsToWorkspace(notification, productId) {
  if (notification?.productId) {
    return notification.productId === productId;
  }
  return (
    productId === PRODUCTS.water.id ||
    String(notification?.id || "").startsWith("subscription-expiry-")
  );
}

export function TopBar({
  session = {},
  productId = PRODUCTS.water.id,
  online,
  supabaseConfigured,
  syncStatus = "idle",
  onRetrySync,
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

  const userKey = session?.id || session?.userId || session?.email || "anon";
  const readKey = getNotifReadStorageKey(productId, userKey);
  const dismissedKey = getNotifDismissedStorageKey(productId, userKey);

  const [localReadIds, setLocalReadIds] = useState(() => readIdSet(readKey));
  const [dismissedIds, setDismissedIds] = useState(() => readIdSet(dismissedKey));

  useEffect(() => {
    setLocalReadIds(readIdSet(readKey));
    setDismissedIds(readIdSet(dismissedKey));
  }, [readKey, dismissedKey]);

  const { notifications, unreadCount } = useMemo(() => {
    const list = (Array.isArray(data?.notifications) ? data.notifications : [])
      .filter(
        (notification) =>
          belongsToWorkspace(notification, productId) &&
          !dismissedIds.has(String(notification?.id ?? "")),
      );
    let unread = 0;
    const mapped = list
      .map((n, index) => {
        const isRead = Boolean(n.read || localReadIds.has(String(n?.id ?? "")));
        if (!isRead) unread += 1;
        const parsedMs = Date.parse(n?.recordUpdatedAt || n?.ts || "");
        return {
          ...n,
          read: isRead,
          _key: n.id || index,
          _sortMs: Number.isFinite(parsedMs) ? parsedMs : 0,
          _timeLabel: formatNotificationTime(n.ts),
        };
      })
      .sort((a, b) => b._sortMs - a._sortMs);
    return { notifications: mapped, unreadCount: unread };
  }, [data?.notifications, productId, localReadIds, dismissedIds]);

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
      const nextRead = new Set(localReadIds);
      for (const n of notifications) {
        if (n?.id != null) nextRead.add(String(n.id));
      }
      setLocalReadIds(nextRead);
      writeIdSet(readKey, nextRead);
  
      // Optional: only sync shared read state if you are the owner,
      // or skip mutate() completely for non-owners.
      if (session?.role === "owner" && typeof mutate === "function") {
        mutate(
          (prev) => ({
            ...prev,
            notifications: (prev.notifications || []).map((n) => ({
              ...n,
              read: belongsToWorkspace(n, productId) ? true : n.read,
            })),
          }),
          "Read Notifications",
          `Marked ${getProduct(productId)?.name || "workspace"} notifications as read`,
        );
      }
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
      setOfflineError(
        "Enter your device PIN: 6 alphanumeric characters or 8 to 12 digits.",
      );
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
            {(syncStatus === "pending" ||
              syncStatus === "error" ||
              offlineOnly) &&
              typeof onRetrySync === "function" && (
                <button
                  type="button"
                  onClick={onRetrySync}
                  disabled={!online || syncStatus === "saving"}
                  className="rounded-lg border border-[#DDE3DA] dark:border-[#24363D] bg-white dark:bg-[#132025] px-2.5 py-1 text-xs font-semibold text-[#0B3B45] dark:text-gray-100 disabled:opacity-50"
                >
                  {offlineOnly ? "Reconnect & Sync" : "Retry Sync"}
                </button>
              )
            }
        </div>
        <div ref={notifRef} className="relative flex items-center gap-2">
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
          <div>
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
                  <p className="min-w-0 break-words font-bold text-xs text-[#0B3B45] dark:text-gray-100">
                    {getProduct(productId)?.name || "Workspace"} Notifications
                  </p>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextDismissed = new Set(dismissedIds);
                        for (const n of notifications) {
                          if (n?.id != null) nextDismissed.add(String(n.id));
                        }
                        setDismissedIds(nextDismissed);
                        writeIdSet(dismissedKey, nextDismissed);
                      }}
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
                          <p className="min-w-0 break-words font-semibold text-[#0B3B45] dark:text-gray-100">
                            {n.title}
                          </p>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${n.read ? "text-green-700 bg-green-100" : "text-amber-800 bg-amber-100"}`}
                          >
                            {n.read ? "Read" : "New"}
                          </span>
                        </div>
                        <p className="break-words text-gray-600 dark:text-gray-300 mt-1">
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
                ? "This saves an encrypted copy of your current workspace data on this device. Make sure the sync indicator says SYNCED before enabling it. Some live cloud screens, sign-in, invitations, subscriptions, and payments still need internet. Choose a 6-character PIN using letters and/or numbers; it is not your account password."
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

