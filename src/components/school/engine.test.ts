import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_SCHOOL_CATEGORIES,
  buildStudentPortalPayload,
  calculateStudentFeeSummary,
  canSelectSchoolCategory,
  computeAttendanceCounts,
  computeClassRankings,
  computeWeightedSubjectPercent,
  convertFromGhs,
  convertToGhs,
  DEFAULT_CURRENCIES,
  DEFAULT_GRADING_SCHEME,
  formatCurrencyAmount,
  getAllowedStagesForCategory,
  getSchoolStateForCategory,
  getSchoolStateForRole,
  isRouteAllowedForRole,
  isTerminalSchoolClass,
  isStageAllowedInCategory,
  mergeSchoolRoleUpdate,
  resolveGradeBand,
} from "./engine.ts";
import type {
  AttendanceSession,
  FeePaymentRecord,
  FeeStructureItem,
  SchoolCategoryId,
  SchoolClass,
  SchoolState,
  SchoolSubject,
  StudentRecord,
  StudentScoreRecord,
} from "./types.ts";

function makeSampleState(): SchoolState {
  const classes: SchoolClass[] = [
    {
      id: "cls-b4",
      name: "Basic 4",
      stage: "primary",
      levelOrder: 4,
      stream: "A",
      active: true,
    },
    {
      id: "cls-jhs2",
      name: "JHS 2",
      stage: "jhs",
      levelOrder: 8,
      stream: "B",
      active: true,
    },
  ];

  const subjects: SchoolSubject[] = [
    {
      id: "sub-math",
      code: "MATH",
      name: "Mathematics",
      stages: ["primary", "jhs"],
      teacherIds: ["t-1"],
    },
    {
      id: "sub-eng",
      code: "ENG",
      name: "English Language",
      stages: ["primary", "jhs"],
      teacherIds: ["t-2"],
    },
  ];

  const students: StudentRecord[] = [
    {
      id: "stu-1",
      admissionNumber: "SCH-2026-001",
      fullName: "Ama Mensah",
      dateOfBirth: "2016-04-12",
      gender: "Female",
      classId: "cls-b4",
      boardingStatus: "day",
      status: "active",
      admissionDate: "2024-09-03",
      guardianIds: ["g-1"],
      portalUsername: "ama.mensah",
      portalEnabled: true,
      scholarshipPercent: 10,
    },
    {
      id: "stu-2",
      admissionNumber: "SCH-2026-002",
      fullName: "Kwame Boateng",
      dateOfBirth: "2016-07-21",
      gender: "Male",
      classId: "cls-b4",
      boardingStatus: "day",
      status: "active",
      admissionDate: "2024-09-03",
      guardianIds: ["g-2"],
      portalEnabled: true,
      scholarshipPercent: 0,
    },
    {
      id: "stu-3",
      admissionNumber: "SCH-2026-003",
      fullName: "Efua Owusu",
      dateOfBirth: "2016-01-19",
      gender: "Female",
      classId: "cls-b4",
      boardingStatus: "day",
      status: "active",
      admissionDate: "2024-09-03",
      guardianIds: ["g-3"],
      portalEnabled: true,
      scholarshipPercent: 0,
    },
  ];

  const scores: StudentScoreRecord[] = [
    // Ama Mensah: 24/30 SBA (80%) + 56/70 Exam (80%) = 80%
    {
      id: "sc-1",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-math",
      studentId: "stu-1",
      sbaScore: 24,
      sbaMaxScore: 30,
      examScore: 56,
      examMaxScore: 70,
      teacherRemark: "Strong problem solver",
    },
    {
      id: "sc-2",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-eng",
      studentId: "stu-1",
      sbaScore: 27,
      sbaMaxScore: 30,
      examScore: 63,
      examMaxScore: 70,
      teacherRemark: "Fluent writer",
    },
    // Kwame Boateng: 18/30 SBA (60%) + 42/70 Exam (60%) = 60%
    {
      id: "sc-3",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-math",
      studentId: "stu-2",
      sbaScore: 18,
      sbaMaxScore: 30,
      examScore: 42,
      examMaxScore: 70,
    },
    {
      id: "sc-4",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-eng",
      studentId: "stu-2",
      sbaScore: 18,
      sbaMaxScore: 30,
      examScore: 42,
      examMaxScore: 70,
    },
    // Efua Owusu: tied with Kwame at 60% average
    {
      id: "sc-5",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-math",
      studentId: "stu-3",
      sbaScore: 18,
      sbaMaxScore: 30,
      examScore: 42,
      examMaxScore: 70,
    },
    {
      id: "sc-6",
      termId: "term-1",
      classId: "cls-b4",
      subjectId: "sub-eng",
      studentId: "stu-3",
      sbaScore: 18,
      sbaMaxScore: 30,
      examScore: 42,
      examMaxScore: 70,
    },
  ];

  const feeStructures: FeeStructureItem[] = [
    {
      id: "fee-tuition",
      name: "Tuition Fee",
      amountGhs: 1000,
      stages: ["primary"],
      boardingStatus: "all",
      mandatory: true,
    },
    {
      id: "fee-ict",
      name: "ICT & Lab Levy",
      amountGhs: 200,
      stages: ["primary"],
      boardingStatus: "all",
      mandatory: true,
    },
  ];

  const feePayments: FeePaymentRecord[] = [
    {
      id: "pay-1",
      receiptNumber: "RCP-001",
      studentId: "stu-1",
      termId: "term-1",
      date: "2026-09-10",
      amountPaid: 500,
      currency: "GHS",
      rateToGhs: 1,
      amountGhs: 500,
      paymentMethod: "Mobile Money",
      receivedBy: "bursar-1",
    },
    {
      id: "pay-2-void",
      receiptNumber: "RCP-002",
      studentId: "stu-1",
      termId: "term-1",
      date: "2026-09-12",
      amountPaid: 300,
      currency: "GHS",
      rateToGhs: 1,
      amountGhs: 300,
      paymentMethod: "Cash",
      receivedBy: "bursar-1",
      voided: true,
      voidReason: "Duplicate entry",
    },
  ];

  const attendanceSessions: AttendanceSession[] = [
    {
      id: "att-1",
      termId: "term-1",
      classId: "cls-b4",
      date: "2026-09-08",
      recordedBy: "t-1",
      entries: [
        { studentId: "stu-1", status: "present" },
        { studentId: "stu-2", status: "late" },
        { studentId: "stu-3", status: "absent" },
      ],
    },
    {
      id: "att-2",
      termId: "term-1",
      classId: "cls-b4",
      date: "2026-09-09",
      recordedBy: "t-1",
      entries: [
        { studentId: "stu-1", status: "present" },
        { studentId: "stu-2", status: "present" },
        { studentId: "stu-3", status: "present" },
      ],
    },
  ];

  return {
    settings: {
      schoolName: "Accra Heritage Academy",
      category: "creche_to_shs",
      defaultCurrency: "GHS",
      currencies: [...DEFAULT_CURRENCIES],
      activeGradingSchemeId: DEFAULT_GRADING_SCHEME.id,
      gradingSchemes: [DEFAULT_GRADING_SCHEME],
    },
    terms: [
      {
        id: "term-1",
        academicYear: "2026/2027",
        termName: "Term 1",
        startDate: "2026-09-01",
        endDate: "2026-12-15",
        isCurrent: true,
        isClosed: false,
      },
    ],
    classes,
    subjects,
    timetable: [
      {
        id: "tt-1",
        classId: "cls-b4",
        dayOfWeek: "Monday",
        periodLabel: "08:00 - 08:45",
        subjectId: "sub-math",
        teacherId: "t-1",
      },
    ],
    guardians: [
      {
        id: "g-1",
        fullName: "Kofi Mensah",
        relationship: "Father",
        phone: "+233240000001",
      },
    ],
    students,
    attendanceSessions,
    scores,
    reportRemarks: [
      {
        studentId: "stu-1",
        termId: "term-1",
        classId: "cls-b4",
        averagePercent: 85,
        totalWeightedScore: 170,
        classPosition: 1,
        classSize: 3,
        attendancePresent: 2,
        attendanceAbsent: 0,
        attendanceLate: 0,
        headteacherRemark: "Keep up the outstanding work.",
      },
    ],
    feeStructures,
    feePayments,
    expenses: [],
    staff: [],
    payrollEntries: [],
  };
}

describe("school engine — 10 school categories and subscription rules", () => {
  it("defines all 10 required school level categories and maps allowed stages accurately", () => {
    assert.equal(ALL_SCHOOL_CATEGORIES.length, 10);

    const expectedStageCounts: Record<string, string[]> = {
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

    for (const category of ALL_SCHOOL_CATEGORIES) {
      assert.deepEqual(
        getAllowedStagesForCategory(category),
        expectedStageCounts[category],
      );
    }

    assert.equal(isStageAllowedInCategory("jhs_only", "jhs"), true);
    assert.equal(isStageAllowedInCategory("jhs_only", "primary"), false);
    assert.equal(isStageAllowedInCategory("creche_to_shs", "shs"), true);
  });

  it("enforces subscription-allowed categories when a plan restriction list is present", () => {
    const allowedPlan = ["creche_kg_only", "primary_only"] as const;
    assert.deepEqual(
      canSelectSchoolCategory("primary_only", [...allowedPlan]),
      { allowed: true },
    );

    const blocked = canSelectSchoolCategory("creche_to_shs", [...allowedPlan]);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.reason && blocked.reason.length > 0);
  });

  it("limits a registered school workspace to its single subscribed category", () => {
    const subscribedCategory: SchoolCategoryId[] = ["primary_only"];

    assert.deepEqual(
      canSelectSchoolCategory("primary_only", subscribedCategory),
      { allowed: true },
    );
    assert.equal(
      canSelectSchoolCategory("creche_kg_only", subscribedCategory).allowed,
      false,
    );
    assert.equal(
      canSelectSchoolCategory("creche_to_shs", subscribedCategory).allowed,
      false,
    );
  });

  it("only allows successful completion from the highest class in the category's final stage", () => {
    const classes: SchoolClass[] = [
      { id: "basic-6", name: "Basic 6", stage: "primary", levelOrder: 6, active: true },
      { id: "jhs-1", name: "JHS 1", stage: "jhs", levelOrder: 7, active: true },
      { id: "jhs-3", name: "JHS 3", stage: "jhs", levelOrder: 9, active: true },
    ];

    assert.equal(isTerminalSchoolClass("creche_to_primary_only", classes, "basic-6"), true);
    assert.equal(isTerminalSchoolClass("primary_to_jhs_only", classes, "basic-6"), false);
    assert.equal(isTerminalSchoolClass("primary_to_jhs_only", classes, "jhs-1"), false);
    assert.equal(isTerminalSchoolClass("primary_to_jhs_only", classes, "jhs-3"), true);
  });

  it("keeps lifecycle history private to school owners and managers", () => {
    const state = makeSampleState();
    state.studentLifecycleRecords = [{
      id: "lifecycle-1",
      studentId: "stu-1",
      studentName: "Ama Mensah",
      action: "transferred_out",
      effectiveDate: "2026-12-01",
      reason: "Family relocation",
      destinationSchool: "New School",
      recordedAt: "2026-12-01T10:00:00.000Z",
      recordedBy: "Owner",
      classId: "cls-b4",
    }];

    const teacherView = getSchoolStateForRole(state, "teacher");
    assert.deepEqual(teacherView.studentLifecycleRecords, []);
    const updatedTeacherView = {
      ...teacherView,
      students: teacherView.students.map((student) =>
        student.id === "stu-1" ? { ...student, phone: "+233200000000" } : student,
      ),
    };
    const merged = mergeSchoolRoleUpdate(state, teacherView, updatedTeacherView);
    assert.deepEqual(merged.studentLifecycleRecords, state.studentLifecycleRecords);
  });
});

describe("school engine — currency conversions and GHS default", () => {
  it("converts between GHS and alternative currencies and formats amounts", () => {
    assert.equal(convertToGhs(100, "GHS", DEFAULT_CURRENCIES), 100);
    assert.equal(convertToGhs(10, "USD", DEFAULT_CURRENCIES), 155);
    assert.equal(convertFromGhs(155, "USD", DEFAULT_CURRENCIES), 10);
    assert.equal(
      formatCurrencyAmount(250.5, "GHS", DEFAULT_CURRENCIES),
      "GH₵250.50",
    );
    assert.equal(
      formatCurrencyAmount(25, "USD", DEFAULT_CURRENCIES),
      "$25.00",
    );
  });
});

describe("school engine — grading, ranking, fees, and roles", () => {
  it("computes weighted SBA + Exam percentage, resolves grade band, and ranks class with ties", () => {
    const state = makeSampleState();
    const pct = computeWeightedSubjectPercent(
      { sbaScore: 27, sbaMaxScore: 30, examScore: 63, examMaxScore: 70 },
      DEFAULT_GRADING_SCHEME,
    );
    assert.equal(pct, 90);
    assert.equal(resolveGradeBand(pct, DEFAULT_GRADING_SCHEME)?.code, "HP");

    const rankings = computeClassRankings(
      ["stu-1", "stu-2", "stu-3"],
      state.scores,
      "term-1",
      "cls-b4",
      DEFAULT_GRADING_SCHEME,
      state.subjects,
    );

    assert.equal(rankings[0].studentId, "stu-1");
    assert.equal(rankings[0].position, 1);
    assert.equal(rankings[0].averagePercent, 85);

    // stu-2 and stu-3 tie at 60% average, both receive position 2, next would be 4
    assert.equal(rankings[1].position, 2);
    assert.equal(rankings[2].position, 2);
  });

  it("calculates student fee summary with scholarship discount and excludes voided payments", () => {
    const state = makeSampleState();
    const stu1 = state.students[0];
    const cls = state.classes[0];

    // Mandatory primary fees: 1000 + 200 = 1200 GHS
    // 10% scholarship = 120 GHS discount -> 1080 GHS net billed
    // Valid payment = 500 GHS (300 GHS voided is ignored) -> 580 GHS balance
    const summary = calculateStudentFeeSummary(
      stu1,
      cls,
      state.feeStructures,
      state.feePayments,
      "term-1",
    );

    assert.deepEqual(summary, {
      billedGhs: 1200,
      discountGhs: 120,
      netBilledGhs: 1080,
      paidGhs: 500,
      balanceGhs: 580,
    });
  });

  it("restricts student role strictly to school:portal while permitting staff roles appropriately", () => {
    assert.equal(isRouteAllowedForRole("school:portal", "student"), true);
    assert.equal(isRouteAllowedForRole("school:fee-pos", "student"), false);
    assert.equal(isRouteAllowedForRole("school:settings", "student"), false);

    assert.equal(isRouteAllowedForRole("school:settings", "owner"), true);
    assert.equal(isRouteAllowedForRole("school:settings", "manager"), false);
    assert.equal(isRouteAllowedForRole("school:communications", "owner"), true);
    assert.equal(isRouteAllowedForRole("school:communications", "manager"), true);
    assert.equal(isRouteAllowedForRole("school:communications", "cashier"), false);
    assert.equal(isRouteAllowedForRole("school:communications", "teacher"), false);
    assert.equal(isRouteAllowedForRole("school:communications", "student"), false);
    assert.equal(isRouteAllowedForRole("school:fee-pos", "cashier"), true);
    assert.equal(isRouteAllowedForRole("school:scores", "teacher"), true);
    assert.equal(isRouteAllowedForRole("school:payroll", "teacher"), false);
  });
});

describe("school engine — student portal payload", () => {
  it("assembles a student-scoped portal payload with grades, attendance, timetable, and fees", () => {
    const state = makeSampleState();
    const payload = buildStudentPortalPayload(state, "stu-1", "term-1");

    assert.ok(payload !== null);
    assert.equal(payload.student.id, "stu-1");
    assert.equal(payload.classInfo?.name, "Basic 4");
    assert.equal(payload.guardians.length, 1);
    assert.equal(payload.timetable.length, 1);
    assert.equal(payload.scores.length, 2);
    assert.equal(payload.scores[0].subjectName, "Mathematics");
    assert.equal(payload.scores[1].grade?.code, "HP");
    assert.equal(payload.fees.billedGhs, 1200);
    assert.equal(payload.fees.discountGhs, 120);
    assert.equal(payload.fees.paidGhs, 500);
    assert.equal(payload.fees.balanceGhs, 580);
    assert.equal(payload.fees.payments.length, 1);
    assert.equal(payload.attendanceSummary.present, 2);

    const attAll = computeAttendanceCounts(
      state.attendanceSessions,
      "stu-2",
      "term-1",
    );
    assert.equal(attAll.present, 1);
    assert.equal(attAll.late, 1);
    assert.equal(attAll.attendanceRatePercent, 75);
  });
});

describe("school engine — registered school level", () => {
  it("limits the workspace to classes and records belonging to its registered stages", () => {
    const state = makeSampleState();
    state.students.push({
      ...state.students[0],
      id: "stu-jhs",
      classId: "cls-jhs2",
      guardianIds: ["g-jhs"],
    });
    state.guardians.push({
      id: "g-jhs",
      fullName: "JHS Guardian",
      relationship: "Guardian",
      phone: "000",
    });
    state.attendanceSessions.push({
      ...state.attendanceSessions[0],
      id: "attendance-jhs",
      classId: "cls-jhs2",
      entries: [{ studentId: "stu-jhs", status: "present" }],
    });
    state.scores.push({
      ...state.scores[0],
      id: "score-jhs",
      classId: "cls-jhs2",
      studentId: "stu-jhs",
    });
    state.reportRemarks.push({
      ...state.reportRemarks[0],
      studentId: "stu-jhs",
      classId: "cls-jhs2",
    });
    state.timetable.push({
      ...state.timetable[0],
      id: "timetable-jhs",
      classId: "cls-jhs2",
    });
    state.feeStructures.push({
      ...state.feeStructures[0],
      id: "fee-jhs",
      stages: ["jhs"],
    });
    state.feePayments.push({
      ...state.feePayments[0],
      id: "payment-jhs",
      studentId: "stu-jhs",
      receiptNumber: "R-JHS",
    });

    const primaryWorkspace = getSchoolStateForCategory(state, "primary_only");
    const crecheWorkspace = getSchoolStateForCategory(state, "creche_kg_only");

    assert.deepEqual(primaryWorkspace.classes.map((item) => item.id), ["cls-b4"]);
    assert.deepEqual(primaryWorkspace.students.map((item) => item.id), [
      "stu-1",
      "stu-2",
      "stu-3",
    ]);
    assert.deepEqual(primaryWorkspace.guardians.map((item) => item.id), ["g-1"]);
    assert.equal(
      primaryWorkspace.feePayments.some(
        (payment) => payment.studentId === "stu-jhs",
      ),
      false,
    );
    assert.equal(
      primaryWorkspace.attendanceSessions.some(
        (session) => session.id === "attendance-jhs",
      ),
      false,
    );
    assert.equal(
      primaryWorkspace.scores.some((score) => score.id === "score-jhs"),
      false,
    );
    assert.equal(
      primaryWorkspace.reportRemarks.some(
        (remark) => remark.studentId === "stu-jhs",
      ),
      false,
    );
    assert.equal(
      primaryWorkspace.timetable.some(
        (slot) => slot.id === "timetable-jhs",
      ),
      false,
    );
    assert.equal(
      primaryWorkspace.feeStructures.some((item) => item.id === "fee-jhs"),
      false,
    );
    assert.deepEqual(crecheWorkspace.classes, []);
    assert.deepEqual(crecheWorkspace.students, []);
  });
});
