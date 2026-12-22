CREATE OR REPLACE FUNCTION public.can_write_organization_collection(
  p_organization_id uuid,
  p_product_id text,
  p_collection text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_supported_product(p_product_id)
     OR NOT public.is_organization_member(p_organization_id)
     OR NOT public.organization_has_subscription_access(
       p_organization_id,
       p_product_id
     ) THEN
    RETURN false;
  END IF;

  SELECT om.role
  INTO v_role
  FROM public.organization_memberships om
  WHERE om.organization_id = p_organization_id
    AND om.user_id = auth.uid()
  LIMIT 1;

  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  IF v_role = 'owner' THEN
    RETURN true;
  END IF;

  IF p_collection IN ('organizationSettings', 'schoolSettings') THEN
    RETURN false;
  END IF;

  IF p_product_id = 'school' THEN
    IF v_role = 'manager' THEN
      RETURN p_collection IN (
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
        'schoolPayrollEntries'
      );
    END IF;

    IF v_role = 'teacher' THEN
      RETURN p_collection IN (
        'schoolAttendanceSessions',
        'schoolScores',
        'schoolReportRemarks'
      );
    END IF;

    IF v_role = 'cashier' THEN
      RETURN p_collection IN (
        'schoolGuardians',
        'schoolStudents',
        'schoolFeeStructures',
        'schoolFeePayments',
        'schoolExpenses'
      );
    END IF;

    RETURN false;
  END IF;

  IF p_product_id IN ('electrical-shop', 'supermarket', 'pharmacy') THEN
    IF v_role = 'manager' THEN
      RETURN p_collection IN (
        'productCatalog',
        'productInventory',
        'sales',
        'debtPayments',
        'expenses',
        'adminExpenses',
        'bankDeposits',
        'adminbankDeposits',
        'intake',
        'issuance',
        'notifications',
        'auditLog'
      );
    END IF;

    IF v_role = 'cashier' THEN
      RETURN p_collection IN (
        'sales',
        'debtPayments',
        'expenses',
        'bankDeposits',
        'notifications',
        'auditLog'
      );
    END IF;

    IF v_role = 'driver' THEN
      RETURN p_collection = 'notifications';
    END IF;

    RETURN false;
  END IF;

  IF p_collection = 'auditLog'
     AND v_role IN ('manager', 'cashier', 'driver') THEN
    RETURN true;
  END IF;

  IF v_role = 'manager' THEN
    RETURN p_collection IN (
      'productionRuns',
      'sales',
      'debtPayments',
      'expenses',
      'bankDeposits',
      'issuance',
      'bagIssuance',
      'bagUsage',
      'notifications'
    );
  END IF;

  IF v_role = 'cashier' THEN
    RETURN p_collection IN (
      'sales',
      'debtPayments',
      'expenses',
      'adminExpenses',
      'bankDeposits',
      'adminbankDeposits',
      'notifications'
    );
  END IF;

  IF v_role = 'driver' THEN
    RETURN p_collection = 'notifications';
  END IF;

  RETURN false;
END;
$function$;

CREATE OR REPLACE FUNCTION public.apply_workspace_record_changes_batched(
  p_organization_id uuid,
  p_product_id text,
  p_changes jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_change jsonb;
  v_op text;
  v_collection text;
  v_record_id text;
  v_data jsonb;
  v_expected_raw text;
  v_expected_ts timestamptz;
  v_existing public.organization_records%ROWTYPE;
  v_processed integer := 0;
  v_now timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_supported_product(p_product_id)
     OR p_product_id = 'water' THEN
    RAISE EXCEPTION 'Unsupported workspace sync product: %', p_product_id;
  END IF;

  SELECT m.role
  INTO v_role
  FROM public.organization_memberships m
  JOIN public.organization_products op
    ON op.organization_id = m.organization_id
   AND op.product_id = p_product_id
  WHERE m.organization_id = p_organization_id
    AND m.user_id = v_uid;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'You do not have access to this company workspace.';
  END IF;

  IF NOT public.organization_has_subscription_access(
    p_organization_id,
    p_product_id
  ) THEN
    RAISE EXCEPTION 'An active subscription is required to modify records.';
  END IF;

  IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' THEN
    RAISE EXCEPTION 'Changes payload must be a JSON array.';
  END IF;

  IF jsonb_array_length(p_changes) > 10000 THEN
    RAISE EXCEPTION 'Too many changes in a single batch (max 10000).';
  END IF;

  FOR v_change IN SELECT value FROM jsonb_array_elements(p_changes)
  LOOP
    v_op := v_change->>'operation';
    v_collection := v_change->>'collection';
    v_record_id := v_change->>'id';
    v_expected_raw := NULLIF(
      pg_catalog.btrim(COALESCE(v_change->>'expectedUpdatedAt', '')),
      ''
    );
    v_now := clock_timestamp();

    IF v_op IS NULL OR v_op NOT IN ('upsert', 'delete') THEN
      RAISE EXCEPTION 'Unsupported sync operation: %', COALESCE(v_op, 'null');
    END IF;

    IF v_collection IS NULL OR v_collection NOT IN (
      'sales',
      'debtPayments',
      'expenses',
      'adminExpenses',
      'bankDeposits',
      'adminbankDeposits',
      'intake',
      'issuance',
      'notifications',
      'auditLog',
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
    ) THEN
      RAISE EXCEPTION 'Unsupported workspace collection: %',
        COALESCE(v_collection, 'null');
    END IF;

    IF v_record_id IS NULL
       OR pg_catalog.char_length(v_record_id) = 0
       OR pg_catalog.char_length(v_record_id) > 200 THEN
      RAISE EXCEPTION 'Every synced record must include a valid ID (1..200 chars).';
    END IF;

    IF NOT public.can_write_organization_collection(
      p_organization_id,
      p_product_id,
      v_collection
    ) THEN
      RAISE EXCEPTION 'Your role or subscription does not allow changes to %.',
        v_collection;
    END IF;

    IF v_collection IN ('organizationSettings', 'schoolSettings')
       AND v_role <> 'owner' THEN
      RAISE EXCEPTION 'Only the company owner can change workspace settings.';
    END IF;

    IF v_collection = 'auditLog'
       AND v_op = 'delete'
       AND v_role <> 'owner' THEN
      RAISE EXCEPTION 'Only the company owner can delete audit log records.';
    END IF;

    IF v_expected_raw IS NOT NULL THEN
      BEGIN
        v_expected_ts := v_expected_raw::timestamptz;
      EXCEPTION WHEN OTHERS THEN
        RAISE EXCEPTION 'Invalid expectedUpdatedAt timestamp for %:%',
          v_collection, v_record_id;
      END;
    ELSE
      v_expected_ts := NULL;
    END IF;

    SELECT *
    INTO v_existing
    FROM public.organization_records
    WHERE organization_id = p_organization_id
      AND product_id = p_product_id
      AND collection = v_collection
      AND record_id = v_record_id
    FOR UPDATE;

    IF v_op = 'upsert' THEN
      v_data := COALESCE(v_change->'data', '{}'::jsonb);

      IF jsonb_typeof(v_data) <> 'object' THEN
        RAISE EXCEPTION 'Record data must be a JSON object for %:%',
          v_collection, v_record_id;
      END IF;

      IF NOT FOUND THEN
        IF v_expected_ts IS NOT NULL THEN
          RAISE EXCEPTION 'SYNC_CONFLICT: %:% was deleted on the server.',
            v_collection, v_record_id;
        END IF;

        INSERT INTO public.organization_records (
          organization_id,
          product_id,
          collection,
          record_id,
          data,
          created_by,
          updated_by,
          ownership_source,
          created_at,
          updated_at
        )
        VALUES (
          p_organization_id,
          p_product_id,
          v_collection,
          v_record_id,
          v_data,
          v_uid,
          v_uid,
          'created',
          v_now,
          v_now
        );
      ELSE
        IF v_expected_ts IS NULL
           OR pg_catalog.date_trunc('milliseconds', v_existing.updated_at)
              IS DISTINCT FROM
              pg_catalog.date_trunc('milliseconds', v_expected_ts) THEN
          RAISE EXCEPTION 'SYNC_CONFLICT: %:% was updated by another session.',
            v_collection, v_record_id;
        END IF;

        UPDATE public.organization_records
        SET data = v_data,
            created_by = COALESCE(v_existing.created_by, v_uid),
            updated_by = v_uid,
            updated_at = v_now
        WHERE organization_id = p_organization_id
          AND product_id = p_product_id
          AND collection = v_collection
          AND record_id = v_record_id;
      END IF;
    ELSE
      IF FOUND THEN
        IF v_expected_ts IS NULL
           OR pg_catalog.date_trunc('milliseconds', v_existing.updated_at)
              IS DISTINCT FROM
              pg_catalog.date_trunc('milliseconds', v_expected_ts) THEN
          RAISE EXCEPTION 'SYNC_CONFLICT: %:% changed before delete.',
            v_collection, v_record_id;
        END IF;

        DELETE FROM public.organization_records
        WHERE organization_id = p_organization_id
          AND product_id = p_product_id
          AND collection = v_collection
          AND record_id = v_record_id;
      END IF;
    END IF;

    v_processed := v_processed + 1;
  END LOOP;

  RETURN v_processed;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_workspace_record_changes_batched(uuid, text, jsonb)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_workspace_record_changes_batched(uuid, text, jsonb)
  TO authenticated;
