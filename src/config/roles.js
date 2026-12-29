
export const ROLES = {
  OWNER: "owner",
  MANAGER: "manager",
  CASHIER: "cashier",
  DRIVER: "driver",
  TEACHER: "teacher",
  STUDENT: "student",
};

export const CHURCH_ROLES = Object.freeze({
  GENERAL_OVERSEER: "general_overseer",
  BRANCH_PASTOR: "branch_pastor",
  MINISTRY_LEADER: "ministry_leader",
  CHURCH_SECRETARY: "church_secretary",
  FINANCIAL_OFFICER: "financial_officer",
  MEMBER: "member",
});

// Normalize role names and support aliases.
const normalizeRole = (role) => {
  const normalized = String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const aliases = {
    presiding: CHURCH_ROLES.BRANCH_PASTOR,
    presiding_pastor: CHURCH_ROLES.BRANCH_PASTOR,
    branch_pastor: CHURCH_ROLES.BRANCH_PASTOR,
  };

  return aliases[normalized] || normalized;
};

// Existing business and school role configuration.
export const rolesConfig = {
  [ROLES.OWNER]: {
    id: ROLES.OWNER,
    label: "Business Owner",
    badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
    accentColor: "#0B3B45",
    allowedPages: [
      "dashboard", "warehouse", "production", "sales", "reports",
      "admin", "audit", "overall-report", "terms",
      "supermarket:pos", "supermarket:inventory",
      "supermarket:cashbook", "supermarket:reports",
      "supermarket:settings",
      "pharmacy:pos", "pharmacy:inventory", "pharmacy:clinical",
      "pharmacy:cashbook", "pharmacy:settings",
      "electrical:pos", "electrical:inventory", "electrical:stock", "electrical:quotes",
      "electrical:sales", "electrical:cashbook", "electrical:settings",
    ],
    defaultLandingPage: "dashboard",
  },

  [ROLES.MANAGER]: {
    id: ROLES.MANAGER,
    label: "Plant Manager",
    badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
    accentColor: "#1C8C9E",
    allowedPages: [
      "dashboard", "warehouse", "production", "sales", "reports", "terms",
      "supermarket:pos", "supermarket:inventory",
      "supermarket:cashbook", "supermarket:reports",
      "pharmacy:pos", "pharmacy:inventory", "pharmacy:clinical",
      "pharmacy:cashbook",
      "electrical:pos", "electrical:inventory", "electrical:stock", "electrical:quotes",
      "electrical:sales", "electrical:cashbook", "electrical:settings",
    ],
    defaultLandingPage: "dashboard",
  },

  [ROLES.CASHIER]: {
    id: ROLES.CASHIER,
    label: "Sales Cashier",
    badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
    accentColor: "#2A6E4A",
    allowedPages: [
      "sales", "terms",
      "supermarket:pos", "supermarket:cashbook",
      "pharmacy:pos", "pharmacy:cashbook",
      "electrical:pos", "electrical:quotes", "electrical:sales",
      "electrical:cashbook",
    ],
    defaultLandingPage: "sales",
  },

  [ROLES.DRIVER]: {
    id: ROLES.DRIVER,
    label: "Delivery Driver",
    badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
    accentColor: "#E8A23D",
    allowedPages: ["sales"],
    defaultLandingPage: "sales",
  },

  [ROLES.TEACHER]: {
    id: ROLES.TEACHER,
    label: "Teacher",
    badgeColor: "bg-green-100 text-green-800 border-green-200",
    accentColor: "#15803D",
    allowedPages: [],
    defaultLandingPage: "school:overview",
  },

  [ROLES.STUDENT]: {
    id: ROLES.STUDENT,
    label: "Student",
    badgeColor: "bg-indigo-100 text-indigo-800 border-indigo-200",
    accentColor: "#4F46E5",
    allowedPages: [],
    defaultLandingPage: "school:portal",
  },

  // Church role metadata.
  [CHURCH_ROLES.GENERAL_OVERSEER]: {
    id: CHURCH_ROLES.GENERAL_OVERSEER,
    label: "General Overseer",
    badgeColor: "bg-purple-100 text-purple-800 border-purple-200",
    accentColor: "#6B21A8",
    allowedPages: [],
    defaultLandingPage: "church:overview",
  },

  [CHURCH_ROLES.BRANCH_PASTOR]: {
    id: CHURCH_ROLES.BRANCH_PASTOR,
    label: "Branch Pastor / Presiding",
    badgeColor: "bg-blue-100 text-blue-800 border-blue-200",
    accentColor: "#1D4ED8",
    allowedPages: [],
    defaultLandingPage: "church:overview",
  },

  [CHURCH_ROLES.MINISTRY_LEADER]: {
    id: CHURCH_ROLES.MINISTRY_LEADER,
    label: "Ministry Leader",
    badgeColor: "bg-green-100 text-green-800 border-green-200",
    accentColor: "#15803D",
    allowedPages: [],
    defaultLandingPage: "church:overview",
  },

  [CHURCH_ROLES.CHURCH_SECRETARY]: {
    id: CHURCH_ROLES.CHURCH_SECRETARY,
    label: "Church Secretary",
    badgeColor: "bg-cyan-100 text-cyan-800 border-cyan-200",
    accentColor: "#0891B2",
    allowedPages: [],
    defaultLandingPage: "church:overview",
  },

  [CHURCH_ROLES.FINANCIAL_OFFICER]: {
    id: CHURCH_ROLES.FINANCIAL_OFFICER,
    label: "Financial Officer",
    badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
    accentColor: "#B45309",
    allowedPages: [],
    defaultLandingPage: "church:finance-dashboard",
  },

  [CHURCH_ROLES.MEMBER]: {
    id: CHURCH_ROLES.MEMBER,
    label: "Church Member",
    badgeColor: "bg-gray-100 text-gray-700 border-gray-200",
    accentColor: "#5B6B68",
    allowedPages: [],
    defaultLandingPage: "church:member-portal",
  },
};

// Existing school permissions.
export const SCHOOL_ROLES = Object.freeze([
  "owner",
  "manager",
  "teacher",
  "cashier",
  "student",
]);

export const SCHOOL_ROLE_PERMISSIONS = Object.freeze({
  owner: {
    landingPage: "school:overview",
    allowedRoutes: [
      "school:overview",
      "school:classes",
      "school:subjects",
      "school:timetable",
      "school:promotions",
      "school:admissions",
      "school:students",
      "school:guardians",
      "school:attendance-daily",
      "school:attendance-report",
      "school:scores",
      "school:broadsheet",
      "school:report-cards",
      "school:fee-pos",
      "school:fee-structures",
      "school:debtors",
      "school:expenses",
      "school:staff",
      "school:payroll",
      "school:portal",
      "school:settings",
    ],
  },

  manager: {
    landingPage: "school:overview",
    allowedRoutes: [
      "school:overview",
      "school:classes",
      "school:subjects",
      "school:timetable",
      "school:promotions",
      "school:admissions",
      "school:students",
      "school:guardians",
      "school:attendance-daily",
      "school:attendance-report",
      "school:scores",
      "school:broadsheet",
      "school:report-cards",
      "school:fee-pos",
      "school:fee-structures",
      "school:debtors",
      "school:expenses",
      "school:staff",
      "school:payroll",
      "school:portal",
    ],
  },

  teacher: {
    landingPage: "school:overview",
    allowedRoutes: [
      "school:overview",
      "school:classes",
      "school:subjects",
      "school:timetable",
      "school:attendance-daily",
      "school:attendance-report",
      "school:scores",
      "school:broadsheet",
      "school:report-cards",
    ],
  },

  cashier: {
    landingPage: "school:overview",
    allowedRoutes: [
      "school:overview",
      "school:admissions",
      "school:students",
      "school:guardians",
      "school:fee-pos",
      "school:fee-structures",
      "school:debtors",
      "school:expenses",
    ],
  },

  student: {
    landingPage: "school:portal",
    allowedRoutes: ["school:portal"],
  },
});

// Church permissions.

export const CHURCH_ROLE_PERMISSIONS = Object.freeze({
  general_overseer: {
    landingPage: "church:overview",
    allowedRoutes: [
      "church:overview",
      "church:member-portal",
      "church:members",
      "church:registrations",
      "church:transfers",
      "church:branches",
      "church:ministries",
      "church:leaders",
      "church:souls-won",
      "church:follow-ups",
      "church:backsliders",
      "church:won-back",
      "church:attendance-entry",
      "church:attendance-reports",
      "church:activities",
      "church:special-events",
      "church:testimonies",
      "church:statistical-reports",
      "church:comprehensive-reports",
      "church:custom-reports",
      "church:report-archives",
      "church:finance-dashboard",
      "church:income",
      "church:expenses",
      "church:financial-reports",
      "church:finance-accounts",
      "church:finance-settings",
      "church:settings",
    ],
  },

  branch_pastor: {
    landingPage: "church:overview",
    allowedRoutes: [
      "church:overview",
      "church:member-portal",
      "church:members",
      "church:registrations",
      "church:transfers",
      "church:ministries",
      "church:souls-won",
      "church:follow-ups",
      "church:backsliders",
      "church:won-back",
      "church:attendance-entry",
      "church:attendance-reports",
      "church:activities",
      "church:special-events",
      "church:testimonies",
      "church:statistical-reports",
      "church:comprehensive-reports",
      "church:custom-reports",
      "church:report-archives",
    ],
  },

  ministry_leader: {
    landingPage: "church:overview",
    allowedRoutes: [
      "church:overview",
      "church:member-portal",
      "church:souls-won",
      "church:follow-ups",
      "church:backsliders",
      "church:won-back",
      "church:attendance-entry",
      "church:attendance-reports",
      "church:activities",
      "church:special-events",
      "church:testimonies",
      "church:statistical-reports",
      "church:comprehensive-reports",
    ],
  },

  church_secretary: {
    landingPage: "church:overview",
    allowedRoutes: [
      "church:overview",
      "church:member-portal",
      "church:members",
      "church:registrations",
      "church:transfers",
      "church:branches",
      "church:ministries",
      "church:souls-won",
      "church:follow-ups",
      "church:backsliders",
      "church:won-back",
      "church:leaders",
      "church:attendance-entry",
      "church:attendance-reports",
      "church:activities",
      "church:special-events",
      "church:testimonies",
      "church:statistical-reports",
      "church:comprehensive-reports",
      "church:custom-reports",
      "church:report-archives",
    ],
  },

  financial_officer: {
    landingPage: "church:finance-dashboard",
    allowedRoutes: [
      "church:overview",
      "church:member-portal",
      "church:finance-dashboard",
      "church:income",
      "church:expenses",
      "church:financial-reports",
      "church:finance-accounts",
      "church:finance-settings",
    ],
  },

  member: {
    landingPage: "church:member-portal",
    allowedRoutes: [
      "church:member-portal",
    ],
  },
});


// School permission helpers.
export function getSchoolLandingPage(role) {
  const normalizedRole = normalizeRole(role);
  return SCHOOL_ROLE_PERMISSIONS[normalizedRole]?.landingPage ?? null;
}

export function isSchoolRouteAllowed(routeId, role) {
  if (typeof routeId !== "string" || !routeId.startsWith("school:")) {
    return false;
  }

  const normalizedRole = normalizeRole(role);
  const permissions = SCHOOL_ROLE_PERMISSIONS[normalizedRole];

  if (!permissions) return false;

  return permissions.allowedRoutes.includes(routeId);
}

export function resolveGuardedSchoolRoute(requestedRoute, role) {
  const normalizedRole = normalizeRole(role);
  const permissions = SCHOOL_ROLE_PERMISSIONS[normalizedRole];

  if (!permissions) return null;

  if (normalizedRole === "student") {
    return "school:portal";
  }

  if (isSchoolRouteAllowed(requestedRoute, normalizedRole)) {
    return requestedRoute;
  }

  return permissions.landingPage;
}

export function canAccessChurchGlobalSettings(userContext) {
  if (!userContext) return false;

  // Organization Owner has global Settings access.
  if (
    typeof userContext === "object" &&
    !Array.isArray(userContext) &&
    normalizeRole(userContext.globalRole) === "owner"
  ) {
    return true;
  }

  const assignments = Array.isArray(userContext)
    ? userContext
    : Array.isArray(userContext.churchRoles)
      ? userContext.churchRoles
      : [];

  // Only an organization-wide General Overseer qualifies.
  return assignments.some((assignment) => {
    if (!assignment || typeof assignment !== "object") {
      return false;
    }

    return (
      normalizeRole(assignment.role) ===
        CHURCH_ROLES.GENERAL_OVERSEER &&
      assignment.scope_type === "organization" &&
      assignment.scope_id == null
    );
  });
}

// Church permission helpers.
function getChurchRolesFromContext(userContext) {
  if (!userContext) return [];

  // A single role string.
  if (typeof userContext === "string") {
    return [normalizeRole(userContext)];
  }

  // An array of role strings or assignment objects.
  if (Array.isArray(userContext)) {
    return userContext
      .map((item) =>
        normalizeRole(
          typeof item === "string" ? item : item?.role
        )
      )
      .filter(Boolean);
  }

  // A session or Church context object.
  if (typeof userContext === "object") {
    const globalRole = normalizeRole(userContext.globalRole);
    const assignments = Array.isArray(userContext.churchRoles)
      ? userContext.churchRoles
      : [];

    const churchRoles = assignments
      .map((assignment) =>
        normalizeRole(
          typeof assignment === "string"
            ? assignment
            : assignment?.role
        )
      )
      .filter(Boolean);

    // Global owner remains distinct from Church roles.
    return [
      ...(globalRole === "owner" ? ["owner"] : []),
      ...churchRoles,
    ];
  }

  return [];
}

export function getChurchLandingPage(userContext) {
  const roles = getChurchRolesFromContext(userContext);

  // A global owner gets Church access without becoming a
  // general_overseer.
  if (roles.includes("owner")) {
    return "church:overview";
  }

  const landingPriority = [
    "general_overseer",
    "branch_pastor",
    "church_secretary",
    "ministry_leader",
    "financial_officer",
    "member",
  ];

  for (const role of landingPriority) {
    if (roles.includes(role)) {
      return rolesConfig[role]?.defaultLandingPage || "church:overview";
    }
  }

  return null;
}


export function isChurchRouteAllowed(userContext, page) {
  if (page === "terms") return true;

  if (typeof page !== "string" || !page.startsWith("church:")) {
    return false;
  }

  if (page === "church:settings") {
    return canAccessChurchGlobalSettings(userContext);
  }

  const roles = getChurchRolesFromContext(userContext);

  if (roles.includes("owner")) {
    return true;
  }

  return roles.some((role) => {
    const allowedRoutes =
      CHURCH_ROLE_PERMISSIONS[role]?.allowedRoutes || [];

    return allowedRoutes.includes(page);
  });
}

export function resolveGuardedChurchRoute(requestedPage, userContext) {
  if (requestedPage === "terms") {
    return requestedPage;
  }

  if (isChurchRouteAllowed(userContext, requestedPage)) {
    return requestedPage;
  }

  return getChurchLandingPage(userContext);
}

/**
 * Safely resolves role metadata.
 */
export const getRoleMeta = (role) => {
  const normalizedRole = normalizeRole(role);

  return (
    rolesConfig[normalizedRole] || {
      id: "unknown",
      label: "Guest User",
      badgeColor: "bg-gray-100 text-gray-700 border-gray-200",
      accentColor: "#5B6B68",
      allowedPages: [],
      defaultLandingPage: "login",
    }
  );
};

/**
 * Checks whether a user has permission to access a page.
 */
export const hasPermission = (userRole, pageId) => {
  const role = normalizeRole(userRole);

  if (typeof pageId !== "string") return false;

  if (pageId.startsWith("school:")) {
    return isSchoolRouteAllowed(pageId, role);
  }

  if (pageId.startsWith("church:")) {
    return isChurchRouteAllowed(role, pageId);
  }

  const roleMeta = rolesConfig[role];

  if (!roleMeta) return false;

  return roleMeta.allowedPages.includes(pageId);
};
