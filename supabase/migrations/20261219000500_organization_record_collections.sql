ALTER TABLE public.organization_records
  DROP CONSTRAINT IF EXISTS organization_records_collection_check;

ALTER TABLE public.organization_records
  ADD CONSTRAINT organization_records_collection_check
  CHECK (
    collection IN (
      'productionRuns',
      'sales',
      'debtPayments',
      'expenses',
      'adminExpenses',
      'bankDeposits',
      'adminbankDeposits',
      'intake',
      'issuance',
      'bagIntake',
      'bagIssuance',
      'bagUsage',
      'auditLog',
      'notifications',
      'machines',
      'productCatalog',
      'productInventory',
      'schoolTerms',
      'schoolClasses',
      'schoolSubjects',
      'schoolTimetable',
      'schoolGuardians',
      'schoolStudents',
      'schoolAttendanceSessions',
      'schoolScores',
      'schoolReportRemarks',
      'schoolFeeStructures',
      'schoolFeePayments',
      'schoolExpenses',
      'schoolStaff',
      'schoolPayrollEntries',
      'schoolSettings',
      'organizationSettings'
    )
  );
