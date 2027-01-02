import type {
  AcademicTerm,
  AttendanceSession,
  CurrencyCode,
  FeePaymentRecord,
  FeeStructureItem,
  GradeBand,
  GradingScheme,
  SchoolCategoryId,
  SchoolClass,
  SchoolCurrencyRate,
  SchoolRole,
  SchoolStage,
  SchoolState,
  SchoolSubject,
  StudentPortalPayload,
  StudentRecord,
  StudentScoreRecord,
  TermReportCardSummary,
} from "./types.ts";

export const ALL_SCHOOL_CATEGORIES: readonly SchoolCategoryId[] = [
  "creche_kg_only",
  "creche_to_primary_only",
  "primary_only",
  "primary_to_jhs_only",
  "primary_to_shs",
  "jhs_to_shs",
  "jhs_only",
  "shs_only",
  "creche_to_jhs_only",
  "creche_to_shs",
] as const;

export const CATEGORY_STAGE_MAP: Record<SchoolCategoryId, readonly SchoolStage[]> = {
  creche_kg_only: ["creche_kg"],
  creche_to_primary_only: ["creche_kg", "primary"],
  primary_only: ["primary"],
  primary_to_jhs_only: ["primary", "jhs"],
  primary_to_shs: ["primary", "jhs", "shs"],
  jhs_to_shs: ["jhs", "shs"],
  jhs_only: ["jhs"],
  shs_only: ["shs"],
  creche_to_jhs_only: ["creche_kg", "primary", "jhs"],
  creche_to_shs: ["creche_kg", "primary", "jhs", "shs"],
};

export const SCHOOL_CATEGORY_LABELS: Record<SchoolCategoryId, string> = {
  creche_kg_only: "Creche / KG Only",
  creche_to_primary_only: "Creche to Primary Only",
  primary_only: "Primary Only",
  primary_to_jhs_only: "Primary to JHS Only",
  primary_to_shs: "Primary to SHS",
  jhs_to_shs: "JHS to SHS",
  jhs_only: "JHS Only",
  shs_only: "SHS Only",
  creche_to_jhs_only: "Creche to JHS Only",
  creche_to_shs: "Creche to SHS (Full Basic & Secondary)",
};

export const DEFAULT_CURRENCIES: readonly SchoolCurrencyRate[] = [
  {
    code: "GHS",
    label: "Ghana Cedi",
    symbol: "GH₵",
    rateToGhs: 1,
    enabled: true,
  },
  {
    code: "USD",
    label: "US Dollar",
    symbol: "$",
    rateToGhs: 15.5,
    enabled: true,
  },
  {
    code: "EUR",
    label: "Euro",
    symbol: "€",
    rateToGhs: 16.8,
    enabled: true,
  },
  {
    code: "GBP",
    label: "British Pound",
    symbol: "£",
    rateToGhs: 19.7,
    enabled: true,
  },
] as const;


export function createDefaultSchoolState(): SchoolState {
  return {
    settings: {
      schoolName: "",
      motto: "",
      category: "creche_to_shs",
      allowedCategoriesByPlan: [],
      defaultCurrency: "GHS",
      currencies: DEFAULT_CURRENCIES.map((currency) => ({ ...currency })),
      activeGradingSchemeId: DEFAULT_GRADING_SCHEME.id,
      gradingSchemes: GHANA_STAGE_GRADING_SCHEMES.map((scheme) => ({
        ...scheme,
        bands: scheme.bands.map((band) => ({ ...band })),
      })),
      headteacherName: "",
      contactPhone: "",
      timeZone: "Africa/Accra",
      address: "",
    },
    terms: [],
    classes: [],
    subjects: [],
    timetable: [],
    guardians: [],
    students: [],
    attendanceSessions: [],
    scores: [],
    reportRemarks: [],
    feeStructures: [],
    feePayments: [],
    expenses: [],
    staff: [],
    payrollEntries: [],
  };
}

export const DEFAULT_GRADING_SCHEME: GradingScheme = {
  id: "ghana-basic-standard",
  name: "NaCCA B1-B6 proficiency (HP / P / AP / D)",
  stage: "primary",
  sbaWeightPercent: 30,
  examWeightPercent: 70,
  bands: [
    { id: "primary-hp", code: "HP", label: "Highly Proficient", minPercent: 80, maxPercent: 100, remark: "Transfers learning flexibly", isPass: true },
    { id: "primary-p", code: "P", label: "Proficient", minPercent: 66, maxPercent: 79.99, remark: "Transfers learning independently", isPass: true },
    { id: "primary-ap", code: "AP", label: "Approaching Proficiency", minPercent: 50, maxPercent: 65.99, remark: "Approaching proficiency with little guidance", isPass: true },
    { id: "primary-d", code: "D", label: "Developing", minPercent: 0, maxPercent: 49.99, remark: "Developing minimum proficiency; needs support", isPass: false },
  ],
};

export const GHANA_STAGE_GRADING_SCHEMES: GradingScheme[] = [
  {
    id: "ghana-kg-proficiency",
    name: "NaCCA KG Proficiency (Gold / Silver / Bronze)",
    stage: "creche_kg",
    mode: "proficiency",
    sbaWeightPercent: 100,
    examWeightPercent: 0,
    bands: [
      { id: "kg-gold", code: "G", label: "Gold - high proficiency", minPercent: 80, maxPercent: 100, remark: "Transfers learning flexibly", isPass: true },
      { id: "kg-silver", code: "S", label: "Silver - sufficient proficiency", minPercent: 50, maxPercent: 79.99, remark: "Transfers learning independently", isPass: true },
      { id: "kg-bronze", code: "B", label: "Bronze - approaching proficiency", minPercent: 0, maxPercent: 49.99, remark: "Needs guided learning support", isPass: false },
    ],
  },
  DEFAULT_GRADING_SCHEME,
  {
    id: "ghana-jhs-proficiency",
    name: "NaCCA B7-B9 proficiency (HP / P / AP / D / E)",
    stage: "jhs",
    sbaWeightPercent: 30,
    examWeightPercent: 70,
    bands: [
      { id: "jhs-hp", code: "HP", label: "Highly Proficient", minPercent: 80, maxPercent: 100, remark: "Transfers learning flexibly", isPass: true },
      { id: "jhs-p", code: "P", label: "Proficient", minPercent: 68, maxPercent: 79.99, remark: "Transfers learning independently", isPass: true },
      { id: "jhs-ap", code: "AP", label: "Approaching Proficiency", minPercent: 54, maxPercent: 67.99, remark: "Approaching proficiency with little guidance", isPass: true },
      { id: "jhs-d", code: "D", label: "Developing", minPercent: 40, maxPercent: 53.99, remark: "Developing minimum proficiency; needs support", isPass: false },
      { id: "jhs-e", code: "E", label: "Emerging", minPercent: 0, maxPercent: 39.99, remark: "Needs sustained learning support", isPass: false },
    ],
  },
  {
    id: "ghana-shs-proficiency",
    name: "NaCCA B10-B12 proficiency (HP / P / AP / D / E)",
    stage: "shs",
    sbaWeightPercent: 30,
    examWeightPercent: 70,
    bands: [
      { id: "shs-hp", code: "HP", label: "Highly Proficient", minPercent: 80, maxPercent: 100, remark: "Transfers learning flexibly", isPass: true },
      { id: "shs-p", code: "P", label: "Proficient", minPercent: 68, maxPercent: 79.99, remark: "Transfers learning independently", isPass: true },
      { id: "shs-ap", code: "AP", label: "Approaching Proficiency", minPercent: 54, maxPercent: 67.99, remark: "Approaching proficiency with little guidance", isPass: true },
      { id: "shs-d", code: "D", label: "Developing", minPercent: 40, maxPercent: 53.99, remark: "Developing minimum proficiency; needs support", isPass: false },
      { id: "shs-e", code: "E", label: "Emerging", minPercent: 0, maxPercent: 39.99, remark: "Needs sustained learning support", isPass: false },
    ],
  },
];
export function getGradingSchemeForStage(
  schemes: readonly GradingScheme[],
  activeSchemeId: string,
  stage: SchoolStage,
): GradingScheme {
  return schemes.find((scheme) => scheme.stage === stage)
    ?? schemes.find((scheme) => scheme.id === activeSchemeId)
    ?? DEFAULT_GRADING_SCHEME;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getAllowedStagesForCategory(
  category: SchoolCategoryId,
): SchoolStage[] {
  return [...(CATEGORY_STAGE_MAP[category] ?? CATEGORY_STAGE_MAP.creche_to_shs)];
}

export function isStageAllowedInCategory(
  category: SchoolCategoryId,
  stage: SchoolStage,
): boolean {
  return getAllowedStagesForCategory(category).includes(stage);
}

export function isTerminalSchoolClass(
  category: SchoolCategoryId,
  classes: readonly SchoolClass[],
  classId: string,
): boolean {
  const allowedStages = getAllowedStagesForCategory(category);
  const finalStage = allowedStages[allowedStages.length - 1];
  const schoolClass = classes.find((item) => item.id === classId && item.active);
  if (!schoolClass || schoolClass.stage !== finalStage) return false;

  const finalStageClasses = classes.filter(
    (item) => item.active && item.stage === finalStage,
  );
  const highestLevel = Math.max(...finalStageClasses.map((item) => item.levelOrder));
  return schoolClass.levelOrder === highestLevel;
}

export function getSchoolStateForCategory(
  state: SchoolState,
  category: SchoolCategoryId,
): SchoolState {
  const allowedStages = new Set(getAllowedStagesForCategory(category));
  const classes = state.classes.filter((schoolClass) =>
    allowedStages.has(schoolClass.stage),
  );
  const classIds = new Set(classes.map((schoolClass) => schoolClass.id));
  const students = state.students.filter((student) =>
    classIds.has(student.classId),
  );
  const studentIds = new Set(students.map((student) => student.id));
  const guardianIds = new Set(students.flatMap((student) => student.guardianIds));
  const subjects = state.subjects.filter((subject) =>
    subject.stages.some((stage) => allowedStages.has(stage)),
  );
  const subjectIds = new Set(subjects.map((subject) => subject.id));

  return {
    ...state,
    classes,
    students,
    subjects,
    timetable: state.timetable.filter(
      (slot) => classIds.has(slot.classId) && subjectIds.has(slot.subjectId),
    ),
    guardians: state.guardians.filter((guardian) =>
      guardianIds.has(guardian.id),
    ),
    attendanceSessions: state.attendanceSessions
      .filter((session) => classIds.has(session.classId))
      .map((session) => ({
        ...session,
        entries: session.entries.filter((entry) =>
          studentIds.has(entry.studentId),
        ),
      })),
    scores: state.scores.filter(
      (score) =>
        classIds.has(score.classId) &&
        studentIds.has(score.studentId) &&
        subjectIds.has(score.subjectId),
    ),
    reportRemarks: state.reportRemarks.filter(
      (remark) =>
        classIds.has(remark.classId) && studentIds.has(remark.studentId),
    ),
    feeStructures: state.feeStructures.filter(
      (item) =>
        item.stages.length === 0 ||
        item.stages.some((stage) => allowedStages.has(stage)),
    ),
    feePayments: state.feePayments.filter((payment) =>
      studentIds.has(payment.studentId),
    ),
    studentLifecycleRecords: (state.studentLifecycleRecords ?? []).filter((record) =>
      studentIds.has(record.studentId),
    ),
  };
}

/** Projects school records to the minimum set needed by each workspace role. */
export function getSchoolStateForRole(
  state: SchoolState,
  role: SchoolRole,
  studentId?: string,
): SchoolState {
  if (role === "owner" || role === "manager") return state;

  if (role === "teacher") {
    return {
      ...state,
      feeStructures: [],
      feePayments: [],
      expenses: [],
      staff: [],
      payrollEntries: [],
      logisticsCharges: [],
      studentLifecycleRecords: [],
    };
  }

  if (role === "cashier") {
    return {
      ...state,
      subjects: [],
      timetable: [],
      attendanceSessions: [],
      scores: [],
      reportRemarks: [],
      expenses: [],
      staff: [],
      payrollEntries: [],
      transfers: [],
      studentLifecycleRecords: [],
    };
  }

  const student = studentId
    ? state.students.find((item) => item.id === studentId)
    : undefined;
  if (!student) {
    return {
      ...state,
      terms: [], classes: [], subjects: [], timetable: [], guardians: [],
      students: [], attendanceSessions: [], scores: [], reportRemarks: [],
      feeStructures: [], feePayments: [], expenses: [], staff: [],
      payrollEntries: [], campuses: [], logisticsCatalog: [],
      logisticsCharges: [], transfers: [], studentLifecycleRecords: [],
    };
  }

  const classInfo = state.classes.find((item) => item.id === student.classId);
  const classIds = new Set(classInfo ? [classInfo.id] : []);
  const studentIds = new Set([student.id]);
  const subjectIds = new Set(
    state.timetable.filter((slot) => slot.classId === student.classId).map((slot) => slot.subjectId),
  );
  return {
    ...state,
    terms: state.terms,
    classes: classInfo ? [classInfo] : [],
    subjects: state.subjects.filter((item) => subjectIds.has(item.id)),
    timetable: state.timetable.filter((item) => item.classId === student.classId),
    guardians: state.guardians.filter((item) => student.guardianIds.includes(item.id)),
    students: [student],
    attendanceSessions: state.attendanceSessions
      .filter((item) => item.classId === student.classId)
      .map((item) => ({ ...item, entries: item.entries.filter((entry) => studentIds.has(entry.studentId)) })),
    scores: state.scores.filter((item) => studentIds.has(item.studentId) && classIds.has(item.classId)),
    reportRemarks: state.reportRemarks.filter((item) => studentIds.has(item.studentId)),
    feeStructures: state.feeStructures,
    feePayments: state.feePayments.filter((item) => studentIds.has(item.studentId)),
    expenses: [], staff: [], payrollEntries: [], campuses: [],
    logisticsCatalog: [], logisticsCharges: [], transfers: [], studentLifecycleRecords: [],
  };
}

export function getSchoolStateForBranch(
  state: SchoolState,
  branchId: string,
): SchoolState {
  const belongs = (recordBranchId?: string) =>
    branchId === "main"
      ? !recordBranchId || recordBranchId === "main"
      : recordBranchId === branchId;
  const classes = state.classes.filter((item) => belongs(item.branchId));
  const classIds = new Set(classes.map((item) => item.id));
  const students = state.students.filter(
    (item) => belongs(item.branchId) || classIds.has(item.classId),
  );
  const studentIds = new Set(students.map((item) => item.id));
  const staff = state.staff.filter((item) => belongs(item.branchId));
  const guardians = state.guardians.filter((guardian) =>
    students.some((student) => student.guardianIds.includes(guardian.id)),
  );
  const timetable = state.timetable.filter((item) => classIds.has(item.classId));
  const subjectIds = new Set(timetable.map((item) => item.subjectId));
  return {
    ...state,
    classes,
    students,
    staff,
    guardians,
    subjects: state.subjects.filter((item) => subjectIds.has(item.id)),
    timetable,
    attendanceSessions: state.attendanceSessions
      .filter((item) => classIds.has(item.classId))
      .map((item) => ({ ...item, entries: item.entries.filter((entry) => studentIds.has(entry.studentId)) })),
    scores: state.scores.filter((item) => classIds.has(item.classId) && studentIds.has(item.studentId)),
    reportRemarks: state.reportRemarks.filter((item) => classIds.has(item.classId) && studentIds.has(item.studentId)),
    feePayments: state.feePayments.filter((item) => studentIds.has(item.studentId)),
    expenses: state.expenses.filter((item) => belongs(item.branchId)),
    payrollEntries: state.payrollEntries.filter((item) => staff.some((member) => member.id === item.staffId)),
    logisticsCharges: (state.logisticsCharges ?? []).filter((item) => studentIds.has(item.studentId)),
    transfers: (state.transfers ?? []).filter((item) => item.fromBranchId === branchId || item.toBranchId === branchId),
    studentLifecycleRecords: (state.studentLifecycleRecords ?? []).filter((item) => studentIds.has(item.studentId)),
  };
}

/** Applies edits from a role projection without deleting records hidden from that role. */
export function mergeSchoolRoleUpdate(
  fullState: SchoolState,
  previousScoped: SchoolState,
  updatedScoped: SchoolState,
): SchoolState {
  const merged = { ...fullState, ...updatedScoped } as SchoolState;
  const arrayKeys = Object.keys(previousScoped).filter((key) =>
    Array.isArray((previousScoped as unknown as Record<string, unknown>)[key]),
  ) as Array<keyof SchoolState>;

  for (const key of arrayKeys) {
    const fullRows = (fullState[key] || []) as Array<{ id?: string }>;
    const beforeRows = (previousScoped[key] || []) as Array<{ id?: string }>;
    const afterRows = (updatedScoped[key] || []) as Array<{ id?: string }>;
    const visibleIds = new Set(beforeRows.map((row) => row.id).filter(Boolean));
    const hiddenRows = fullRows.filter((row) => !row.id || !visibleIds.has(row.id));
    (merged as unknown as Record<string, unknown>)[key] = [...hiddenRows, ...afterRows];
  }
  return merged;
}

export function canSelectSchoolCategory(
  category: SchoolCategoryId,
  allowedCategoriesByPlan?: SchoolCategoryId[],
): { allowed: boolean; reason?: string } {
  if (!allowedCategoriesByPlan || allowedCategoriesByPlan.length === 0) {
    return { allowed: true };
  }
  if (allowedCategoriesByPlan.includes(category)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `${SCHOOL_CATEGORY_LABELS[category]} is not included in the active subscription tier.`,
  };
}

export function getCurrencyMeta(
  currencies: readonly SchoolCurrencyRate[] | undefined,
  code: CurrencyCode,
): SchoolCurrencyRate {
  const list = currencies && currencies.length > 0 ? currencies : DEFAULT_CURRENCIES;
  const found = list.find((c) => c.code.toUpperCase() === code.toUpperCase());
  if (found) return found;
  if (code.toUpperCase() === "GHS") {
    return {
      code: "GHS",
      label: "Ghana Cedi",
      symbol: "GH₵",
      rateToGhs: 1,
      enabled: true,
    };
  }
  return {
    code,
    label: code,
    symbol: `${code} `,
    rateToGhs: 1,
    enabled: true,
  };
}

export function convertToGhs(
  amount: number,
  currency: CurrencyCode,
  currencies?: readonly SchoolCurrencyRate[],
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency.toUpperCase() === "GHS") return roundMoney(amount);
  const meta = getCurrencyMeta(currencies, currency);
  const rate = meta.rateToGhs > 0 ? meta.rateToGhs : 1;
  return roundMoney(amount * rate);
}

export function convertFromGhs(
  amountGhs: number,
  targetCurrency: CurrencyCode,
  currencies?: readonly SchoolCurrencyRate[],
): number {
  if (!Number.isFinite(amountGhs)) return 0;
  if (targetCurrency.toUpperCase() === "GHS") return roundMoney(amountGhs);
  const meta = getCurrencyMeta(currencies, targetCurrency);
  const rate = meta.rateToGhs > 0 ? meta.rateToGhs : 1;
  return roundMoney(amountGhs / rate);
}

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode,
  currencies?: readonly SchoolCurrencyRate[],
): string {
  const meta = getCurrencyMeta(currencies, currency);
  const rounded = roundMoney(amount).toFixed(2);
  return `${meta.symbol}${rounded}`;
}

export function computeWeightedSubjectPercent(
  score: Pick<
    StudentScoreRecord,
    "sbaScore" | "sbaMaxScore" | "examScore" | "examMaxScore"
  >,
  scheme: GradingScheme = DEFAULT_GRADING_SCHEME,
  subject?: Pick<SchoolSubject, "sbaWeightPercent" | "examWeightPercent">,
): number {
  const sbaWeight = scheme.mode === "proficiency"
    ? scheme.sbaWeightPercent
    : subject?.sbaWeightPercent ?? scheme.sbaWeightPercent ?? 30;
  const examWeight = scheme.mode === "proficiency"
    ? scheme.examWeightPercent
    : subject?.examWeightPercent ?? scheme.examWeightPercent ?? 70;
  const weightSum = sbaWeight + examWeight;

  const sbaRatio =
    score.sbaMaxScore > 0
      ? Math.max(0, Math.min(1, score.sbaScore / score.sbaMaxScore))
      : 0;
  const examRatio =
    score.examMaxScore > 0
      ? Math.max(0, Math.min(1, score.examScore / score.examMaxScore))
      : 0;

  if (weightSum <= 0) {
    return roundScore(((sbaRatio + examRatio) / 2) * 100);
  }

  const weighted =
    (sbaRatio * sbaWeight + examRatio * examWeight) / weightSum;
  return roundScore(weighted * 100);
}

export function resolveGradeBand(
  percent: number,
  scheme: GradingScheme = DEFAULT_GRADING_SCHEME,
): GradeBand | null {
  const clamped = Math.max(0, Math.min(100, percent));
  for (const band of scheme.bands) {
    if (clamped >= band.minPercent && clamped <= band.maxPercent) {
      return band;
    }
  }
  return scheme.bands[scheme.bands.length - 1] ?? null;
}

export interface RankedStudentSummary {
  studentId: string;
  averagePercent: number;
  totalWeightedScore: number;
  subjectCount: number;
  position: number;
}

export function computeClassRankings(
  studentIds: readonly string[],
  scores: readonly StudentScoreRecord[],
  termId: string,
  classId: string,
  scheme: GradingScheme = DEFAULT_GRADING_SCHEME,
  subjects: readonly SchoolSubject[] = [],
): RankedStudentSummary[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const termClassScores = scores.filter(
    (sc) => sc.termId === termId && sc.classId === classId,
  );

  const rawSummaries = studentIds.map((studentId) => {
    const mine = termClassScores.filter((sc) => sc.studentId === studentId);
    if (mine.length === 0) {
      return {
        studentId,
        averagePercent: 0,
        totalWeightedScore: 0,
        subjectCount: 0,
      };
    }

    let sumPercent = 0;
    let sumWeighted = 0;
    for (const item of mine) {
      const pct = computeWeightedSubjectPercent(
        item,
        scheme,
        subjectMap.get(item.subjectId),
      );
      sumPercent += pct;
      sumWeighted += pct;
    }

    return {
      studentId,
      averagePercent: roundScore(sumPercent / mine.length),
      totalWeightedScore: roundScore(sumWeighted),
      subjectCount: mine.length,
    };
  });

  rawSummaries.sort((a, b) => {
    if (b.averagePercent !== a.averagePercent) {
      return b.averagePercent - a.averagePercent;
    }
    return b.totalWeightedScore - a.totalWeightedScore;
  });

  let currentRank = 0;
  let lastScoreKey: string | null = null;

  return rawSummaries.map((entry, idx) => {
    const scoreKey = `${entry.averagePercent.toFixed(2)}:${entry.totalWeightedScore.toFixed(2)}`;
    if (scoreKey !== lastScoreKey) {
      currentRank = idx + 1;
      lastScoreKey = scoreKey;
    }
    return {
      ...entry,
      position: currentRank,
    };
  });
}

export function calculateStudentFeeSummary(
  student: StudentRecord,
  classInfo: SchoolClass | undefined,
  feeStructures: readonly FeeStructureItem[],
  payments: readonly FeePaymentRecord[],
  termId?: string,
): {
  billedGhs: number;
  discountGhs: number;
  netBilledGhs: number;
  paidGhs: number;
  balanceGhs: number;
} {
  const stage = classInfo?.stage;
  const applicableFees = feeStructures.filter((item) => {
    if (!item.mandatory) return false;
    const stageMatch = !stage || item.stages.includes(stage);
    const termMatch =
      !termId || !item.termIds?.length || item.termIds.includes(termId);
    const classAmounts = item.classAmountsGhs;
    const classMatch =
      !classAmounts ||
      Boolean(classInfo && Object.prototype.hasOwnProperty.call(classAmounts, classInfo.id));
    const boardingMatch =
      !item.boardingStatus ||
      item.boardingStatus === "all" ||
      item.boardingStatus === student.boardingStatus;
    return stageMatch && termMatch && classMatch && boardingMatch;
  });

  const billedGhs = roundMoney(
    applicableFees.reduce(
      (sum, item) =>
        sum + (classInfo && item.classAmountsGhs
          ? item.classAmountsGhs[classInfo.id] ?? 0
          : item.amountGhs),
      0,
    ),
  );
  const scholarshipPct = Math.max(
    0,
    Math.min(100, student.scholarshipPercent ?? 0),
  );
  const discountGhs = roundMoney((billedGhs * scholarshipPct) / 100);
  const netBilledGhs = roundMoney(Math.max(0, billedGhs - discountGhs));

  const validPayments = payments.filter((p) => {
    if (p.voided) return false;
    if (p.studentId !== student.id) return false;
    if (termId && p.termId !== termId) return false;
    return true;
  });

  const paidGhs = roundMoney(
    validPayments.reduce(
      (sum, p) => sum + (Number.isFinite(p.amountGhs) ? p.amountGhs : p.amountPaid),
      0,
    ),
  );

  const balanceGhs = roundMoney(Math.max(0, netBilledGhs - paidGhs));

  return {
    billedGhs,
    discountGhs,
    netBilledGhs,
    paidGhs,
    balanceGhs,
  };
}

export function computeAttendanceCounts(
  sessions: readonly AttendanceSession[],
  studentId: string,
  termId?: string,
): {
  present: number;
  absent: number;
  late: number;
  excused: number;
  totalSessions: number;
  attendanceRatePercent: number;
} {
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const session of sessions) {
    if (termId && session.termId !== termId) continue;
    const entry = session.entries.find((e) => e.studentId === studentId);
    if (!entry) continue;
    if (entry.status === "present") present += 1;
    else if (entry.status === "absent") absent += 1;
    else if (entry.status === "late") late += 1;
    else if (entry.status === "excused") excused += 1;
  }

  const totalSessions = present + absent + late + excused;
  const effectivePresent = present + late * 0.5;
  const attendanceRatePercent =
    totalSessions > 0
      ? roundScore((effectivePresent / totalSessions) * 100)
      : 100;

  return {
    present,
    absent,
    late,
    excused,
    totalSessions,
    attendanceRatePercent,
  };
}

export function isRouteAllowedForRole(
  routeId: string,
  role: SchoolRole,
): boolean {
  if (routeId === "school:staff-invitations" || routeId === "audit") {
    return role === "owner";
  }
  if (role === "student") {
    return routeId === "school:portal";
  }
  if (role === "owner") {
    return true;
  }
  if (role === "manager") {
    return routeId !== "school:settings";
  }
  if (role === "cashier") {
    return [
      "school:overview",
      "school:analytics",
      "school:admissions",
      "school:students",
      "school:guardians",
      "school:fee-pos",
      "school:fee-structures",
      "school:debtors",
      "school:expenses",
    ].includes(routeId);
  }
  if (role === "teacher") {
    return [
      "school:overview",
      "school:analytics",
      "school:classes",
      "school:subjects",
      "school:timetable",
      "school:students",
      "school:attendance-daily",
      "school:attendance-report",
      "school:scores",
      "school:broadsheet",
      "school:report-cards",
    ].includes(routeId);
  }
  return false;
}

export function buildStudentPortalPayload(
  state: SchoolState,
  studentId: string,
  termId?: string,
): StudentPortalPayload | null {
  const student = state.students.find((s) => s.id === studentId);
  if (!student) return null;

  const activeTerm: AcademicTerm | undefined = termId
    ? state.terms.find((t) => t.id === termId)
    : state.terms.find((t) => t.isCurrent) ?? state.terms[0];

  const classInfo =
    state.classes.find((c) => c.id === student.classId) ?? null;

  const guardians = state.guardians.filter((g) =>
    student.guardianIds.includes(g.id),
  );

  const timetable = state.timetable.filter(
    (slot) => slot.classId === student.classId,
  );

  const attendance = computeAttendanceCounts(
    state.attendanceSessions,
    student.id,
    activeTerm?.id,
  );

  const scheme = getGradingSchemeForStage(
    state.settings.gradingSchemes,
    state.settings.activeGradingSchemeId,
    classInfo?.stage ?? "primary",
  );

  const subjectMap = new Map(state.subjects.map((sub) => [sub.id, sub]));

  const studentScores = state.scores
    .filter(
      (sc) =>
        sc.studentId === student.id &&
        (!activeTerm || sc.termId === activeTerm.id),
    )
    .map((sc) => {
      const sub = subjectMap.get(sc.subjectId);
      const percentScore = computeWeightedSubjectPercent(sc, scheme, sub);
      const grade = resolveGradeBand(percentScore, scheme);
      return {
        ...sc,
        subjectName: sub?.name ?? sc.subjectId,
        percentScore,
        grade,
      };
    });

  const reportSummary: TermReportCardSummary | null =
    state.reportRemarks.find(
      (r) =>
        r.studentId === student.id &&
        (!activeTerm || r.termId === activeTerm.id),
    ) ?? null;

  const feeCalc = calculateStudentFeeSummary(
    student,
    classInfo ?? undefined,
    state.feeStructures,
    state.feePayments,
    activeTerm?.id,
  );

  const payments = state.feePayments.filter(
    (p) =>
      p.studentId === student.id &&
      !p.voided &&
      (!activeTerm || p.termId === activeTerm.id),
  );

  return {
    student,
    classInfo,
    guardians,
    timetable,
    attendanceSummary: {
      present: attendance.present,
      absent: attendance.absent,
      late: attendance.late,
      excused: attendance.excused,
      attendanceRatePercent: attendance.attendanceRatePercent,
    },
    scores: studentScores,
    reportSummary,
    fees: {
      billedGhs: feeCalc.billedGhs,
      discountGhs: feeCalc.discountGhs,
      paidGhs: feeCalc.paidGhs,
      balanceGhs: feeCalc.balanceGhs,
      payments,
    },
  };
}
