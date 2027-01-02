import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildStudentPortalPayload,
  calculateStudentFeeSummary,
  convertToGhs,
  DEFAULT_CURRENCIES,
  DEFAULT_GRADING_SCHEME,
  isRouteAllowedForRole,
  roundMoney,
} from "./engine.ts";
import type {
  FeePaymentRecord,
  FeeStructureItem,
  GuardianContact,
  SchoolClass,
  SchoolRole,
  SchoolState,
  SchoolSubject,
  StudentRecord,
  StudentScoreRecord,
} from "./types.ts";

function createIntegrationState(): SchoolState {
  const classes: SchoolClass[] = [
    {
      id: "cls-p6",
      name: "Basic 6",
      stage: "primary",
      levelOrder: 6,
      stream: "A",
      active: true,
    },
    {
      id: "cls-jhs1",
      name: "JHS 1",
      stage: "jhs",
      levelOrder: 7,
      active: true,
    },
  ];

  const subjects: SchoolSubject[] = [
    {
      id: "sub-sci",
      code: "SCI",
      name: "Integrated Science",
      stages: ["primary", "jhs"],
      teacherIds: ["staff-t1"],
    },
  ];

  const guardians: GuardianContact[] = [
    {
      id: "grd-1",
      fullName: "Yaw Darko",
      relationship: "Father",
      phone: "+233244000111",
    },
    {
      id: "grd-2",
      fullName: "Akua Tetteh",
      relationship: "Mother",
      phone: "+233244000222",
    },
  ];

  const students: StudentRecord[] = [
    {
      id: "stu-a",
      admissionNumber: "SCH-2026-101",
      fullName: "Kofi Darko",
      dateOfBirth: "2014-03-10",
      gender: "Male",
      classId: "cls-p6",
      boardingStatus: "day",
      status: "active",
      admissionDate: "2025-09-01",
      guardianIds: ["grd-1"],
      portalUsername: "kofi.darko",
      portalEnabled: true,
      scholarshipPercent: 0,
    },
    {
      id: "stu-b",
      admissionNumber: "SCH-2026-102",
      fullName: "Adwoa Tetteh",
      dateOfBirth: "2014-08-22",
      gender: "Female",
      classId: "cls-p6",
      boardingStatus: "boarding",
      status: "active",
      admissionDate: "2025-09-01",
      guardianIds: ["grd-2"],
      portalUsername: "adwoa.tetteh",
      portalEnabled: true,
      scholarshipPercent: 50,
    },
  ];

  const feeStructures: FeeStructureItem[] = [
    {
      id: "fee-day-tuition",
      name: "Day Tuition",
      amountGhs: 1500,
      stages: ["primary"],
      boardingStatus: "day",
      mandatory: true,
    },
    {
      id: "fee-board-tuition",
      name: "Boarding Tuition & Hostel",
      amountGhs: 3000,
      stages: ["primary"],
      boardingStatus: "boarding",
      mandatory: true,
    },
  ];

  const scores: StudentScoreRecord[] = [
    {
      id: "sc-a",
      termId: "term-2026-1",
      classId: "cls-p6",
      subjectId: "sub-sci",
      studentId: "stu-a",
      sbaScore: 25,
      sbaMaxScore: 30,
      examScore: 58,
      examMaxScore: 70,
      teacherRemark: "Consistent lab work",
    },
    {
      id: "sc-b",
      termId: "term-2026-1",
      classId: "cls-p6",
      subjectId: "sub-sci",
      studentId: "stu-b",
      sbaScore: 29,
      sbaMaxScore: 30,
      examScore: 67,
      examMaxScore: 70,
      teacherRemark: "Top marks in class",
    },
  ];

  return {
    settings: {
      schoolName: "Gold Coast International School",
      category: "creche_to_shs",
      defaultCurrency: "GHS",
      currencies: [...DEFAULT_CURRENCIES],
      activeGradingSchemeId: DEFAULT_GRADING_SCHEME.id,
      gradingSchemes: [DEFAULT_GRADING_SCHEME],
    },
    terms: [
      {
        id: "term-2026-1",
        academicYear: "2026/2027",
        termName: "Term 1",
        startDate: "2026-09-01",
        endDate: "2026-12-18",
        isCurrent: true,
        isClosed: false,
      },
    ],
    classes,
    subjects,
    timetable: [
      {
        id: "tt-p6-1",
        classId: "cls-p6",
        dayOfWeek: "Tuesday",
        periodLabel: "09:00 - 09:45",
        subjectId: "sub-sci",
        teacherId: "staff-t1",
      },
    ],
    guardians,
    students,
    attendanceSessions: [
      {
        id: "att-p6-1",
        termId: "term-2026-1",
        classId: "cls-p6",
        date: "2026-10-05",
        recordedBy: "staff-t1",
        entries: [
          { studentId: "stu-a", status: "present" },
          { studentId: "stu-b", status: "absent", note: "Clinic visit" },
        ],
      },
    ],
    scores,
    reportRemarks: [],
    feeStructures,
    feePayments: [],
    expenses: [],
    staff: [],
    payrollEntries: [],
  };
}

function resolveGuardedRouteForTest(requestedPage: string, role: SchoolRole): string {
  if (role === "student") return "school:portal";
  if (isRouteAllowedForRole(requestedPage, role)) return requestedPage;
  return "school:overview";
}

describe("integration — role-based route guards", () => {
  it("enforces route boundaries across owner, manager, teacher, cashier, and student roles", () => {
    assert.equal(resolveGuardedRouteForTest("school:settings", "owner"), "school:settings");
    assert.equal(resolveGuardedRouteForTest("school:settings", "manager"), "school:overview");
    assert.equal(resolveGuardedRouteForTest("school:payroll", "manager"), "school:payroll");
    assert.equal(resolveGuardedRouteForTest("school:communications", "owner"), "school:communications");
    assert.equal(resolveGuardedRouteForTest("school:communications", "manager"), "school:communications");
    assert.equal(resolveGuardedRouteForTest("school:communications", "cashier"), "school:overview");

    assert.equal(resolveGuardedRouteForTest("school:scores", "teacher"), "school:scores");
    assert.equal(resolveGuardedRouteForTest("school:fee-pos", "teacher"), "school:overview");

    assert.equal(resolveGuardedRouteForTest("school:fee-pos", "cashier"), "school:fee-pos");
    assert.equal(resolveGuardedRouteForTest("school:debtors", "cashier"), "school:debtors");
    assert.equal(resolveGuardedRouteForTest("school:scores", "cashier"), "school:overview");

    assert.equal(resolveGuardedRouteForTest("school:overview", "student"), "school:portal");
    assert.equal(resolveGuardedRouteForTest("school:fee-pos", "student"), "school:portal");
    assert.equal(resolveGuardedRouteForTest("school:settings", "student"), "school:portal");
  });
});

describe("integration — multi-currency fee payments and voided receipts", () => {
  it("normalizes foreign-currency payments to GHS and excludes voided receipts from paid balance", () => {
    const state = createIntegrationState();
    const stuB = state.students.find((s) => s.id === "stu-b")!;
    const clsB = state.classes.find((c) => c.id === stuB.classId)!;

    // stu-b is boarding: 3000 GHS billed, 50% scholarship => 1500 GHS net due
    const usdAmount = 50;
    const usdRate = state.settings.currencies.find((c) => c.code === "USD")!.rateToGhs;
    const usdGhs = convertToGhs(usdAmount, "USD", state.settings.currencies);

    const payment1: FeePaymentRecord = {
      id: "pay-usd-1",
      receiptNumber: "RCP-9001",
      studentId: stuB.id,
      termId: "term-2026-1",
      date: "2026-10-10",
      amountPaid: usdAmount,
      currency: "USD",
      rateToGhs: usdRate,
      amountGhs: usdGhs,
      paymentMethod: "Bank Transfer",
      receivedBy: "cashier-1",
    };

    const payment2ToVoid: FeePaymentRecord = {
      id: "pay-ghs-2",
      receiptNumber: "RCP-9002",
      studentId: stuB.id,
      termId: "term-2026-1",
      date: "2026-10-11",
      amountPaid: 400,
      currency: "GHS",
      rateToGhs: 1,
      amountGhs: 400,
      paymentMethod: "Cash",
      receivedBy: "cashier-1",
      voided: true,
      voidReason: "Cancelled by guardian",
    };

    const updatedPayments: FeePaymentRecord[] = [payment1, payment2ToVoid];
    const summary = calculateStudentFeeSummary(
      stuB,
      clsB,
      state.feeStructures,
      updatedPayments,
      "term-2026-1",
    );

    const expectedPaid = roundMoney(usdGhs);
    const expectedBalance = roundMoney(1500 - expectedPaid);

    assert.equal(summary.billedGhs, 3000);
    assert.equal(summary.discountGhs, 1500);
    assert.equal(summary.netBilledGhs, 1500);
    assert.equal(summary.paidGhs, expectedPaid);
    assert.equal(summary.balanceGhs, expectedBalance);
  });
});

describe("integration — student portal data isolation", () => {
  it("isolates portal payload strictly to the requested student and returns null for unknown IDs", () => {
    const state = createIntegrationState();
    const paymentA: FeePaymentRecord = {
      id: "pay-a-1",
      receiptNumber: "RCP-A1",
      studentId: "stu-a",
      termId: "term-2026-1",
      date: "2026-10-12",
      amountPaid: 500,
      currency: "GHS",
      rateToGhs: 1,
      amountGhs: 500,
      paymentMethod: "Mobile Money",
      receivedBy: "cashier-1",
    };
    state.feePayments = [paymentA];

    const portalA = buildStudentPortalPayload(state, "stu-a", "term-2026-1");
    assert.ok(portalA !== null);
    assert.equal(portalA.student.id, "stu-a");
    assert.equal(portalA.guardians[0]?.fullName, "Yaw Darko");
    assert.equal(portalA.scores.length, 1);
    assert.equal(portalA.scores[0].sbaScore, 25);
    assert.equal(portalA.fees.paidGhs, 500);
    assert.equal(portalA.fees.balanceGhs, 1000);
    assert.equal(portalA.fees.payments.every((p) => p.studentId === "stu-a"), true);

    const portalB = buildStudentPortalPayload(state, "stu-b", "term-2026-1");
    assert.ok(portalB !== null);
    assert.equal(portalB.student.id, "stu-b");
    assert.equal(portalB.fees.paidGhs, 0);
    assert.equal(portalB.fees.payments.length, 0);

    const missingPortal = buildStudentPortalPayload(state, "non-existent-id", "term-2026-1");
    assert.equal(missingPortal, null);
  });
});
