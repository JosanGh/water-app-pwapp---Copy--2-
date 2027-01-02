export const SCHOOL_CATEGORIES = Object.freeze([
  {
    id: "creche_kg_only",
    label: "Creche / KG Only",
    shortLabel: "Creche / KG",
    stages: ["creche_kg"],
    minTier: "starter",
  },
  {
    id: "creche_to_primary_only",
    label: "Creche to Primary Only",
    shortLabel: "Creche–Primary",
    stages: ["creche_kg", "primary"],
    minTier: "starter",
  },
  {
    id: "primary_only",
    label: "Primary Only",
    shortLabel: "Primary",
    stages: ["primary"],
    minTier: "starter",
  },
  {
    id: "primary_to_jhs_only",
    label: "Primary to JHS Only",
    shortLabel: "Primary–JHS",
    stages: ["primary", "jhs"],
    minTier: "growth",
  },
  {
    id: "primary_to_shs",
    label: "Primary to SHS",
    shortLabel: "Primary–SHS",
    stages: ["primary", "jhs", "shs"],
    minTier: "enterprise",
  },
  {
    id: "jhs_to_shs",
    label: "JHS to SHS",
    shortLabel: "JHS–SHS",
    stages: ["jhs", "shs"],
    minTier: "growth",
  },
  {
    id: "jhs_only",
    label: "JHS Only",
    shortLabel: "JHS",
    stages: ["jhs"],
    minTier: "starter",
  },
  {
    id: "shs_only",
    label: "SHS Only",
    shortLabel: "SHS",
    stages: ["shs"],
    minTier: "growth",
  },
  {
    id: "creche_to_jhs_only",
    label: "Creche to JHS Only",
    shortLabel: "Creche–JHS",
    stages: ["creche_kg", "primary", "jhs"],
    minTier: "growth",
  },
  {
    id: "creche_to_shs",
    label: "Creche to SHS",
    shortLabel: "Creche–SHS",
    stages: ["creche_kg", "primary", "jhs", "shs"],
    minTier: "enterprise",
  },
]);

export const SCHOOL_LEVEL_CATEGORIES = SCHOOL_CATEGORIES;

export const SCHOOL_NAV_ITEMS = Object.freeze([
  { id: "school:overview", label: "Overview", icon: "LayoutDashboard" },
  { id: "school:transfers", label: "Student & Teacher Transfers", icon: "ArrowLeftRight", roles: ["owner", "manager"] },
  { id: "school:analytics", label: "Analytics & Reports", icon: "BarChart3", roles: ["owner", "manager", "teacher", "cashier"] },
  {
    id: "school:academics-group",
    label: "Academics",
    icon: "GraduationCap",
    children: [
      { id: "school:classes", label: "Classes & Streams" },
      { id: "school:subjects", label: "Subjects & Weights" },
      { id: "school:timetable", label: "Timetable" },
      { id: "school:academic-terms", label: "Academic Terms" },
      { id: "school:promotions", label: "Promotions & Rollover" },
    ],
  },
  {
    id: "school:students-group",
    label: "Students & Guardians",
    icon: "Users",
    children: [
      { id: "school:admissions", label: "Admissions" },
      { id: "school:students", label: "Students Directory" },
      { id: "school:guardians", label: "Parents & Guardians" },
    ],
  },
  {
    id: "school:attendance-group",
    label: "Attendance",
    icon: "ClipboardCheck",
    children: [
      { id: "school:attendance-daily", label: "Daily Roll Call" },
      { id: "school:attendance-report", label: "Attendance Reports" },
    ],
  },
  {
    id: "school:exams-group",
    label: "Exams & Reports",
    icon: "Award",
    children: [
      { id: "school:scores", label: "Score Entry (SBA / Exam)" },
      { id: "school:broadsheet", label: "Class Broadsheet" },
      { id: "school:report-cards", label: "Report Cards" },
    ],
  },
  {
    id: "school:bursary-group",
    label: "Bursary & Fees",
    icon: "Wallet",
    children: [
      { id: "school:fee-pos", label: "Fee POS & Receipts" },
      { id: "school:fee-structures", label: "Fee Structures" },
      { id: "school:logistics", label: "Student Logistics & Supplies", roles: ["owner", "manager", "cashier"] },
      { id: "school:debtors", label: "Debtors & Arrears" },
      { id: "school:expenses", label: "School Expenses" },
    ],
  },
  {
    id: "school:hr-group",
    label: "Staff & Payroll",
    icon: "Briefcase",
    children: [
      { id: "school:staff", label: "Staff Directory" },
      { id: "school:staff-invitations", label: "Invite Staff", roles: ["owner"] },
      { id: "school:payroll", label: "Payroll Runs" },
    ],
  },
  { id: "school:portal", label: "Student Portal", icon: "UserCheck" },
  { id: "workspace:branches", label: "Sub-branches", icon: "Network", roles: ["owner"] },
  { id: "school:campuses", label: "Campuses", icon: "Building2", roles: ["owner", "manager"] },
  { id: "school:communications", label: "SMS, WhatsApp & Bundles", icon: "MessageSquare", roles: ["owner", "manager"] },
  { id: "school:payments", label: "Payments & Withdrawals", icon: "Landmark", roles: ["owner", "manager"] },
  { id: "school:settings", label: "School Settings", icon: "Settings" },
  { id: "audit", label: "Audit Log", icon: "ClipboardList", roles: ["owner"] },
]);


export const CHURCH_NAV_ITEMS = Object.freeze([
  { id: "church:overview", label: "Dashboard", icon: "LayoutDashboard" },

  {
    id: "church:membership-group",
    label: "Membership",
    icon: "Users",
    children: [
      { id: "church:members", label: "Members Directory" },
      { id: "church:registrations", label: "New Registrations" },
      { id: "church:transfers", label: "Transfers & Membership Changes" },
    ],
  },

  {
    id: "church:structure-group",
    label: "Church Structure",
    icon: "Network",
    children: [
      { id: "church:branches", label: "Branches" },
      { id: "church:ministries", label: "Ministries & Departments" },
      { id: "church:leaders", label: "Leaders & Assignments" },
    ],
  },

  {
    id: "church:evangelism-group",
    label: "Evangelism",
    icon: "HeartHandshake",
    children: [
      { id: "church:souls-won", label: "Souls Won" },
      { id: "church:follow-ups", label: "Follow-ups" },
      { id: "church:backsliders", label: "Backsliders" },
      { id: "church:won-back", label: "Won Back" },
    ],
  },

  {
    id: "church:attendance-group",
    label: "Attendance",
    icon: "ClipboardCheck",
    children: [
      { id: "church:attendance-entry", label: "Record Attendance" },
      { id: "church:attendance-reports", label: "Attendance Reports" },
    ],
  },

  {
    id: "church:activities-group",
    label: "Church Activities",
    icon: "CalendarDays",
    children: [
      { id: "church:activities", label: "Activities Register" },
      { id: "church:special-events", label: "Special Events" },
      { id: "church:testimonies", label: "Testimonies" },
    ],
  },

  {
    id: "church:reports-group",
    label: "Reports",
    icon: "ChartNoAxesCombined",
    children: [
      { id: "church:statistical-reports", label: "Statistical Reports" },
      { id: "church:comprehensive-reports", label: "Comprehensive Reports" },
      { id: "church:custom-reports", label: "Custom Written Reports" },
      { id: "church:report-archives", label: "Report Archives" },
    ],
  },

  {
    id: "church:finance-group",
    label: "Finance",
    icon: "Wallet",
    children: [
      { id: "church:finance-dashboard", label: "Finance Overview" },
      { id: "church:income", label: "Income" },
      { id: "church:expenses", label: "Expenses" },
      { id: "church:financial-reports", label: "Financial Reports" },
      { id: "church:finance-accounts", label: "Finance Accounts" },
      { id: "church:finance-transfers", label: "Account Transfers" },
      { id: "church:finance-categories", label: "Categories and Funds" },
      { id: "church:finance-settings", label: "Finance Settings" },
    ],
  },

  { id: "workspace:payments", label: "Payments & Collections", icon: "Wallet" },
  { id: "church:settings", label: "Church Settings", icon: "Settings" },
  {
    id: "church:member-portal",
    label: "Member Portal",
    icon: "UserCheck",
  },
]);

export const PRODUCTS = {
  water: {
    id: "water",
    name: "Water Factory",
    defaultRoute: "dashboard",
  },
  electricalShop: {
    id: "electrical-shop",
    name: "Electrical Shop",
    defaultRoute: "electrical-shop",
  },
  supermarket: {
    id: "supermarket",
    name: "Supermarket",
    defaultRoute: "supermarket:pos",
  },
  pharmacy: {
    id: "pharmacy",
    name: "Pharmacy & Dispensary",
    label: "Pharmacy & Dispensary",
    defaultRoute: "pharmacy:pos",
    navItems: [
      { id: "pharmacy:pos", label: "Dispensary & POS", roles: ["owner", "manager", "cashier"] },
      { id: "pharmacy:inventory", label: "Drugs & Batches", roles: ["owner", "manager"] },
      { id: "pharmacy:clinical", label: "Expiry & Rx Register", roles: ["owner", "manager"] },
      { id: "pharmacy:cashbook", label: "Sales & Cashbook", roles: ["owner", "manager", "cashier"] },
      { id: "pharmacy:reports", label: "Branch Report", roles: ["owner", "manager"] },
      { id: "pharmacy:transfers", label: "Main Transfer Desk", roles: ["owner"] },
      { id: "pharmacy:settings", label: "Pharmacy Settings", roles: ["owner"] },
    ],
  },
  school: {
    id: "school",
    name: "School Management",
    shortName: "School",
    description:
      "Multi-tenant school admissions, attendance, SBA/exam grading, report cards, fee POS, payroll, and student portals.",
    defaultCurrency: "GHS",
    defaultRoute: "school:overview",
    defaultPage: "school:overview",
    studentRoute: "school:portal",
    categories: SCHOOL_CATEGORIES,
    levelCategories: SCHOOL_CATEGORIES,
    navItems: SCHOOL_NAV_ITEMS,
  },
  church: {
    id: "church",
    name: "Church Management",
    shortName: "Church",
    description:
      "Church membership, branches, ministries, attendance, evangelism, activities, statistical reporting, comprehensive reports and independent financial management.",
    defaultCurrency: "GHS",
    defaultRoute: "church:overview",
    defaultPage: "church:overview",
    navItems: CHURCH_NAV_ITEMS,
  },
};

export const PRODUCT_OPTIONS = Object.values(PRODUCTS);

export const getProduct = (productId) =>
  PRODUCT_OPTIONS.find((product) => product.id === productId) || null;

export const isProductPage = (pageId) =>
  PRODUCT_OPTIONS.some(
    (product) => product.id !== PRODUCTS.water.id && product.id === pageId,
  );

export function getSchoolCategoryMeta(categoryId) {
  return (
    SCHOOL_CATEGORIES.find((item) => item.id === categoryId) ??
    SCHOOL_CATEGORIES.find((item) => item.id === "creche_to_shs")
  );
}
