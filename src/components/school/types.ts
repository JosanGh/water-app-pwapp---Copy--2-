export type SchoolCategoryId =
  | "creche_kg_only"
  | "creche_to_primary_only"
  | "primary_only"
  | "primary_to_jhs_only"
  | "primary_to_shs"
  | "jhs_to_shs"
  | "jhs_only"
  | "shs_only"
  | "creche_to_jhs_only"
  | "creche_to_shs";

export type SchoolStage = "creche_kg" | "primary" | "jhs" | "shs";

export type SchoolRole = "owner" | "manager" | "teacher" | "cashier" | "student";
export type SchoolStaffCategory = "teacher" | "manager" | "cashier" | "support_staff";

export type CurrencyCode = "GHS" | "USD" | "EUR" | "GBP" | string;

export interface SchoolCurrencyRate {
  code: CurrencyCode;
  label: string;
  symbol: string;
  /** How many GHS equal 1 unit of this currency (for GHS = 1). */
  rateToGhs: number;
  enabled: boolean;
}

/** Compatibility alias used by the campus and logistics views. */
export type CurrencyConfig = SchoolCurrencyRate;

export interface GradeBand {
  id: string;
  code: string; // e.g., "A", "B", "1", "2"
  label: string; // e.g., "Distinction", "Credit", "Grade 1"
  minPercent: number;
  maxPercent: number;
  remark: string;
  isPass: boolean;
}

export interface GradingScheme {
  id: string;
  name: string;
  /** Curriculum stage this scheme applies to; unset keeps legacy workspace-wide behavior. */
  stage?: SchoolStage;
  mode?: "numeric" | "proficiency";
  sbaWeightPercent: number; // e.g., 30 or 50
  examWeightPercent: number; // e.g., 70 or 50
  bands: GradeBand[];
}

export interface AcademicTerm {
  id: string;
  academicYear: string; // e.g., "2026/2027"
  termName: string; // e.g., "Term 1", "Term 2", "Term 3"
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  isCurrent: boolean;
  isClosed: boolean;
}

export interface SchoolClass {
  id: string;
  name: string; // e.g., "Basic 4", "JHS 2A", "SHS 1 Science"
  stage: SchoolStage;
  levelOrder: number; // Used for promotion sequencing
  stream?: string; // e.g., "A", "B", "General Arts", "Science"
  classTeacherId?: string;
  capacity?: number;
  active: boolean;
  campusId?: string;
  branchId?: string;
}

export interface SchoolSubject {
  id: string;
  code: string;
  name: string;
  stages: SchoolStage[];
  sbaWeightPercent?: number; // Optional per-subject override
  examWeightPercent?: number;
  teacherIds: string[];
}

export interface TimetableSlot {
  id: string;
  classId: string;
  dayOfWeek: "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday";
  periodLabel: string; // e.g., "08:00 - 08:40"
  subjectId: string;
  teacherId?: string;
  roomLabel?: string;
}

export interface GuardianContact {
  id: string;
  fullName: string;
  relationship: "Mother" | "Father" | "Guardian" | "Sponsor" | string;
  phone: string;
  email?: string;
  address?: string;
  occupation?: string;
}

export type StudentStatus = "active" | "graduated" | "transferred" | "withdrawn";
export type BoardingStatus = "day" | "boarding";

export interface StudentRecord {
  id: string;
  admissionNumber: string;
  fullName: string;
  phone?: string;
  dateOfBirth: string; // ISO YYYY-MM-DD
  gender: "Male" | "Female" | string;
  classId: string;
  boardingStatus: BoardingStatus;
  status: StudentStatus;
  admissionDate: string; // ISO YYYY-MM-DD
  guardianIds: string[];
  /** Optional portal login identifier / code scoped strictly to this student */
  portalUsername?: string;
  portalPinOrCode?: string;
  portalEnabled: boolean;
  /** Compressed image data URL, kept in the offline-first school record. */
  photoDataUrl?: string;
  scholarshipPercent?: number; // 0 - 100
  notes?: string;
  campusId?: string;
  branchId?: string;
}

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface AttendanceEntry {
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface AttendanceSession {
  id: string;
  termId: string;
  classId: string;
  date: string; // ISO YYYY-MM-DD
  recordedBy: string;
  entries: AttendanceEntry[];
}

export interface StudentScoreRecord {
  id: string;
  termId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  sbaScore: number; // Raw or scaled class score
  sbaMaxScore: number;
  examScore: number; // Raw or scaled exam score
  examMaxScore: number;
  teacherRemark?: string;
}

export interface TermReportCardSummary {
  studentId: string;
  termId: string;
  classId: string;
  averagePercent: number;
  totalWeightedScore: number;
  classPosition: number;
  classSize: number;
  attendancePresent: number;
  attendanceAbsent: number;
  attendanceLate: number;
  headteacherRemark?: string;
  promotedToClassId?: string;
}

export interface FeeStructureItem {
  id: string;
  name: string; // e.g., "Tuition", "PTA Levy", "Feeding", "ICT", "Uniform"
  amountGhs: number;
  stages: SchoolStage[];
  /** Explicit terms for this fee. Missing/empty keeps legacy all-term behavior. */
  termIds?: string[];
  /** Optional per-class amounts. When present, only listed classes are billed. */
  classAmountsGhs?: Record<string, number>;
  boardingStatus?: BoardingStatus | "all";
  mandatory: boolean;
}

export type PaymentMethod = "Cash" | "Mobile Money" | "Bank Transfer" | "Cheque";

export interface FeePaymentRecord {
  id: string;
  receiptNumber: string;
  studentId: string;
  termId: string;
  date: string; // ISO YYYY-MM-DD
  /** Amount paid in the transaction currency */
  amountPaid: number;
  currency: CurrencyCode;
  /** Exchange rate to GHS at time of payment (GHS = 1) */
  rateToGhs: number;
  /** Normalized GHS equivalent for unified accounting */
  amountGhs: number;
  paymentMethod: PaymentMethod;
  reference?: string;
  receivedBy: string;
  voided?: boolean;
  voidReason?: string;
}

export interface SchoolExpenseRecord {
  id: string;
  voucherNumber: string;
  date: string; // ISO YYYY-MM-DD
  category:
    | "Salaries & Allowances"
    | "Utilities & Internet"
    | "Teaching & Lab Supplies"
    | "Repairs & Maintenance"
    | "Feeding & Kitchen"
    | "Transport & Fuel"
    | "Other"
    | string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  rateToGhs: number;
  amountGhs: number;
  paymentMethod: PaymentMethod;
  recordedBy: string;
  branchId?: string;
}

export interface StaffMember {
  id: string;
  staffCode: string;
  fullName: string;
  /** Staff responsibility category used by school workflows, not login permissions. */
  staffCategory: SchoolStaffCategory;
  /** @deprecated Read only for old saved records; normalize into staffCategory. */
  role?: SchoolStaffCategory;
  jobTitle: string;
  stage?: SchoolStage;
  department?: string;
  phone: string;
  email?: string;
  baseSalaryGhs: number;
  allowancesGhs: number;
  deductionsGhs: number;
  active: boolean;
  accessCode?: string;
  campusId?: string;
  branchId?: string;
}

export interface PayrollRunEntry {
  id: string;
  staffId: string;
  periodLabel: string; // e.g., "2026-12"
  grossGhs: number;
  deductionsGhs: number;
  netPayGhs: number;
  paidDate?: string;
  status: "draft" | "paid";
}

export interface SchoolSettings {
  schoolName: string;
  logoDataUrl?: string;
  idCardAccentColor?: string;
  motto?: string;
  category: SchoolCategoryId;
  allowedCategoriesByPlan?: SchoolCategoryId[];
  defaultCurrency: CurrencyCode;
  currencies: SchoolCurrencyRate[];
  activeGradingSchemeId: string;
  gradingSchemes: GradingScheme[];
  headteacherName?: string;
  contactPhone?: string;
  address?: string;
  timeZone?: string;
}

export interface SchoolState {
  settings: SchoolSettings;
  terms: AcademicTerm[];
  classes: SchoolClass[];
  subjects: SchoolSubject[];
  timetable: TimetableSlot[];
  guardians: GuardianContact[];
  students: StudentRecord[];
  attendanceSessions: AttendanceSession[];
  scores: StudentScoreRecord[];
  reportRemarks: TermReportCardSummary[];
  feeStructures: FeeStructureItem[];
  feePayments: FeePaymentRecord[];
  expenses: SchoolExpenseRecord[];
  staff: StaffMember[];
  payrollEntries: PayrollRunEntry[];
  campuses?: SchoolCampus[];
  activeCampusId?: string | "all";
  logisticsCatalog?: LogisticsCatalogItem[];
  logisticsCharges?: StudentLogisticsCharge[];
  transfers?: SchoolTransferRecord[];
  studentLifecycleRecords?: StudentLifecycleRecord[];
}

export interface StudentLifecycleRecord {
  id: string;
  studentId: string;
  studentName: string;
  action: "completed" | "withdrawn" | "transferred_out";
  effectiveDate: string;
  reason: string;
  destinationSchool?: string;
  recordedAt: string;
  recordedBy: string;
  classId?: string;
}

export interface SchoolTransferRecord {
  id: string;
  personType: "student" | "staff";
  personId: string;
  personName: string;
  reason: string;
  transferredAt: string;
  transferredBy: string;
  fromClassId?: string;
  toClassId?: string;
  fromCampusId?: string;
  toCampusId?: string;
  fromBranchId?: string;
  toBranchId?: string;
}

export interface StudentPortalPayload {
  student: StudentRecord;
  classInfo: SchoolClass | null;
  guardians: GuardianContact[];
  timetable: TimetableSlot[];
  attendanceSummary: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendanceRatePercent: number;
  };
  scores: Array<
    StudentScoreRecord & {
      subjectName: string;
      percentScore: number;
      grade: GradeBand | null;
    }
  >;
  reportSummary: TermReportCardSummary | null;
  fees: {
    billedGhs: number;
    discountGhs: number;
    paidGhs: number;
    balanceGhs: number;
    payments: FeePaymentRecord[];
  };
}

export type LogisticsCategory =
  | "uniform"
  | "books"
  | "stationery"
  | "transport"
  | "boarding"
  | "lab_kit"
  | "id_card"
  | "other";

export interface LogisticsCatalogItem {
  id: string;
  name: string;               // e.g., "PE Uniform (Size M)", "Core Maths Textbook"
  category: LogisticsCategory;
  unitPriceGhs: number;
  stockQuantity: number;      // Optional inventory tracking
  reorderLevel?: number;
  applicableClassIds?: string[]; // Leave empty for school-wide
  active: boolean;
}

export type LogisticsFulfillmentStatus =
  | "pending_payment"
  | "billed"
  | "issued"
  | "returned";

export interface StudentLogisticsCharge {
  id: string;
  termId: string;
  studentId: string;
  classId: string;
  itemId: string;
  itemNameSnapshot: string;
  quantity: number;
  unitPriceGhs: number;
  totalGhs: number;           // quantity * unitPriceGhs
  amountPaidGhs: number;
  status: LogisticsFulfillmentStatus;
  issuedAt?: string;          // ISO date when handed to student
  issuedBy?: string;
  createdAt: string;
  note?: string;
}

export type CampusStatus = "active" | "inactive" | "planned";

export interface SchoolCampus {
  id: string;
  name: string;               // e.g., "East Legon Main Campus"
  code: string;               // e.g., "EL-MAIN"
  isMainCampus: boolean;
  status: CampusStatus;
  location: string;           // City / neighborhood / street address
  region?: string;            // e.g., "Greater Accra"
  phone?: string;
  email?: string;
  principalName?: string;     // Head of campus
  studentCapacity?: number;
  notes?: string;
  createdAt: string;
}
