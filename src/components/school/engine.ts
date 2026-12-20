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
      gradingSchemes: [
        {
          ...DEFAULT_GRADING_SCHEME,
          bands: DEFAULT_GRADING_SCHEME.bands.map((band) => ({ ...band })),
        },
      ],
      headteacherName: "",
      contactPhone: "",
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
  name: "Standard SBA (30%) & Exam (70%)",
  sbaWeightPercent: 30,
  examWeightPercent: 70,
  bands: [
    {
      id: "band-a",
      code: "A",
      label: "Distinction",
      minPercent: 80,
      maxPercent: 100,
      remark: "Excellent performance",
      isPass: true,
    },
    {
      id: "band-b",
      code: "B",
      label: "Very Good",
      minPercent: 70,
      maxPercent: 79.99,
      remark: "Very good work",
      isPass: true,
    },
    {
      id: "band-c",
      code: "C",
      label: "Credit",
      minPercent: 60,
      maxPercent: 69.99,
      remark: "Good effort",
      isPass: true,
    },
    {
      id: "band-d",
      code: "D",
      label: "Pass",
      minPercent: 50,
      maxPercent: 59.99,
      remark: "Satisfactory pass",
      isPass: true,
    },
    {
      id: "band-e",
      code: "E",
      label: "Weak Pass",
      minPercent: 40,
      maxPercent: 49.99,
      remark: "Needs improvement",
      isPass: true,
    },
    {
      id: "band-f",
      code: "F",
      label: "Fail",
      minPercent: 0,
      maxPercent: 39.99,
      remark: "Remedial support required",
      isPass: false,
    },
  ],
};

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
  };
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
  const sbaWeight =
    subject?.sbaWeightPercent ?? scheme.sbaWeightPercent ?? 30;
  const examWeight =
    subject?.examWeightPercent ?? scheme.examWeightPercent ?? 70;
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
    const boardingMatch =
      !item.boardingStatus ||
      item.boardingStatus === "all" ||
      item.boardingStatus === student.boardingStatus;
    return stageMatch && boardingMatch;
  });

  const billedGhs = roundMoney(
    applicableFees.reduce((sum, item) => sum + item.amountGhs, 0),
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

  const scheme =
    state.settings.gradingSchemes.find(
      (gs) => gs.id === state.settings.activeGradingSchemeId,
    ) ?? DEFAULT_GRADING_SCHEME;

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
