CREATE OR REPLACE FUNCTION public.cashier_inventory_data_is_valid(
  p_product_id text,
  p_record_id text,
  p_data jsonb
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $function$
DECLARE
  v_batch jsonb;
  v_batch_ids text[] := ARRAY[]::text[];
  v_batch_id text;
BEGIN
  IF pg_catalog.jsonb_typeof(p_data) IS DISTINCT FROM 'object'
     OR p_data->>'id' IS DISTINCT FROM p_record_id THEN
    RETURN false;
  END IF;

  IF p_product_id IN ('electrical-shop', 'supermarket') THEN
    IF (p_data - 'id' - 'stockQty') <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(p_data->'stockQty') IS DISTINCT FROM 'number' THEN
      RETURN false;
    END IF;

    RETURN (p_data->>'stockQty')::numeric >= 0;
  END IF;

  IF p_product_id = 'pharmacy' THEN
    IF (p_data - 'id' - 'batches') <> '{}'::jsonb
       OR pg_catalog.jsonb_typeof(p_data->'batches') IS DISTINCT FROM 'array' THEN
      RETURN false;
    END IF;

    FOR v_batch IN
      SELECT value FROM pg_catalog.jsonb_array_elements(p_data->'batches')
    LOOP
      v_batch_id := v_batch->>'id';

      IF pg_catalog.jsonb_typeof(v_batch) IS DISTINCT FROM 'object'
         OR (v_batch - 'id' - 'qtyAvailable') <> '{}'::jsonb
         OR v_batch_id IS NULL
         OR pg_catalog.char_length(v_batch_id) = 0
         OR pg_catalog.jsonb_typeof(v_batch->'qtyAvailable') IS DISTINCT FROM 'number'
         OR v_batch_id = ANY(v_batch_ids)
         OR (v_batch->>'qtyAvailable')::numeric < 0 THEN
        RETURN false;
      END IF;

      v_batch_ids := pg_catalog.array_append(v_batch_ids, v_batch_id);
    END LOOP;

    RETURN true;
  END IF;

  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.cashier_inventory_data_is_valid(text, text, jsonb)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cashier_inventory_data_is_valid(text, text, jsonb)
  TO authenticated;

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
        'productInventory',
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

CREATE OR REPLACE FUNCTION public.enforce_organization_record_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  caller_is_owner boolean;
  caller_role text;
  caller_is_cashier_inventory boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT public.can_write_organization_collection(
      OLD.organization_id,
      OLD.product_id,
      OLD.collection
    ) THEN
      RAISE EXCEPTION 'Your role or subscription does not allow this record change';
    END IF;

    caller_is_owner := public.is_organization_owner(OLD.organization_id);
    SELECT om.role
    INTO caller_role
    FROM public.organization_memberships om
    WHERE om.organization_id = OLD.organization_id
      AND om.user_id = auth.uid()
    LIMIT 1;

    IF NOT caller_is_owner
       AND OLD.collection = 'productInventory'
       AND caller_role = 'cashier' THEN
      RAISE EXCEPTION 'Cashiers cannot delete inventory records';
    END IF;

    IF NOT caller_is_owner
       AND (
         OLD.created_by <> auth.uid()
         OR OLD.ownership_source <> 'created'
         OR OLD.collection IN ('auditLog', 'organizationSettings')
       ) THEN
      RAISE EXCEPTION 'Members may only delete their own records';
    END IF;

    RETURN OLD;
  END IF;

  IF NOT public.can_write_organization_collection(
    NEW.organization_id,
    NEW.product_id,
    NEW.collection
  ) THEN
    RAISE EXCEPTION 'Your role or subscription does not allow this record change';
  END IF;

  caller_is_owner := public.is_organization_owner(NEW.organization_id);
  SELECT om.role
  INTO caller_role
  FROM public.organization_memberships om
  WHERE om.organization_id = NEW.organization_id
    AND om.user_id = auth.uid()
  LIMIT 1;
  caller_is_cashier_inventory :=
    NOT caller_is_owner
    AND caller_role = 'cashier'
    AND NEW.product_id IN ('electrical-shop', 'supermarket', 'pharmacy')
    AND NEW.collection = 'productInventory';

  IF TG_OP = 'INSERT' THEN
    IF NEW.created_by <> auth.uid()
       OR NEW.updated_by <> auth.uid()
       OR (NEW.ownership_source <> 'created' AND NOT caller_is_owner) THEN
      RAISE EXCEPTION 'New records must be attributed to the authenticated user';
    END IF;

    IF NEW.collection = 'organizationSettings' AND NOT caller_is_owner THEN
      RAISE EXCEPTION 'Only the company owner may change company settings';
    END IF;

    IF caller_is_cashier_inventory
       AND NOT public.cashier_inventory_data_is_valid(
         NEW.product_id,
         NEW.record_id,
         NEW.data
       ) THEN
      RAISE EXCEPTION 'Cashiers may only write inventory quantities';
    END IF;
    IF caller_is_cashier_inventory
       AND NOT EXISTS (
         SELECT 1
         FROM public.organization_records catalog
         WHERE catalog.organization_id = NEW.organization_id
           AND catalog.product_id = NEW.product_id
           AND catalog.collection = 'productCatalog'
           AND catalog.record_id = NEW.record_id
       ) THEN
      RAISE EXCEPTION 'A manager must create the product before stock can be recorded';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id <> OLD.organization_id
     OR NEW.product_id <> OLD.product_id
     OR NEW.collection <> OLD.collection
     OR NEW.record_id <> OLD.record_id
     OR NEW.created_by <> OLD.created_by
     OR NEW.ownership_source <> OLD.ownership_source
     OR NEW.updated_by <> auth.uid() THEN
    RAISE EXCEPTION 'Record identity and original ownership cannot be changed';
  END IF;

  IF caller_is_cashier_inventory
     AND NOT EXISTS (
       SELECT 1
       FROM public.organization_records catalog
       WHERE catalog.organization_id = NEW.organization_id
         AND catalog.product_id = NEW.product_id
         AND catalog.collection = 'productCatalog'
         AND catalog.record_id = NEW.record_id
     ) THEN
    RAISE EXCEPTION 'A manager must create the product before stock can be recorded';
  END IF;

  IF caller_is_cashier_inventory
     AND NOT public.cashier_inventory_data_is_valid(
       NEW.product_id,
       NEW.record_id,
       NEW.data
     ) THEN
    RAISE EXCEPTION 'Cashiers may only write inventory quantities';
  END IF;

  IF NOT caller_is_owner
     AND NOT caller_is_cashier_inventory
     AND (
       NEW.created_by <> auth.uid()
       OR NEW.ownership_source <> 'created'
       OR NEW.collection IN ('auditLog', 'organizationSettings')
     ) THEN
    RAISE EXCEPTION 'Members may only change their own records';
  END IF;

  RETURN NEW;
END;
$function$;

DO $migration$
BEGIN
  EXECUTE
    'ALTER TABLE public.organization_records DISABLE TRIGGER organization_records_enforce_access';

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
  SELECT
    r.organization_id,
    r.product_id,
    'productCatalog',
    r.record_id,
    CASE
      WHEN r.product_id = 'pharmacy' THEN
        (r.data - 'batches' - 'createdByUserId' - 'recordUpdatedAt')
        || pg_catalog.jsonb_build_object(
          'id',
          r.record_id,
          'batches',
          COALESCE(
            (
              SELECT pg_catalog.jsonb_agg(
                batch.value - 'qtyAvailable'
                ORDER BY batch.ordinality
              )
              FROM pg_catalog.jsonb_array_elements(r.data->'batches')
                WITH ORDINALITY AS batch(value, ordinality)
            ),
            '[]'::jsonb
          )
        )
      ELSE
        (r.data - 'stockQty' - 'createdByUserId' - 'recordUpdatedAt')
        || pg_catalog.jsonb_build_object('id', r.record_id)
    END,
    r.created_by,
    r.updated_by,
    r.ownership_source,
    r.created_at,
    r.updated_at
  FROM public.organization_records r
  WHERE r.collection = 'productInventory'
    AND (
      (
        r.product_id IN ('electrical-shop', 'supermarket')
        AND r.data ? 'stockQty'
      )
      OR (
        r.product_id = 'pharmacy'
        AND pg_catalog.jsonb_typeof(r.data->'batches') = 'array'
      )
    )
  ON CONFLICT DO NOTHING;

  UPDATE public.organization_records r
  SET data = CASE
    WHEN r.product_id = 'pharmacy' THEN
      pg_catalog.jsonb_build_object(
        'id',
        r.record_id,
        'batches',
        COALESCE(
          (
            SELECT pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'id',
                batch.value->'id',
                'qtyAvailable',
                batch.value->'qtyAvailable'
              )
              ORDER BY batch.ordinality
            )
            FROM pg_catalog.jsonb_array_elements(r.data->'batches')
              WITH ORDINALITY AS batch(value, ordinality)
          ),
          '[]'::jsonb
        )
      )
    ELSE
      pg_catalog.jsonb_build_object(
        'id',
        r.record_id,
        'stockQty',
        r.data->'stockQty'
      )
  END
  WHERE r.collection = 'productInventory'
    AND (
      (
        r.product_id IN ('electrical-shop', 'supermarket')
        AND r.data ? 'stockQty'
        AND (r.data - 'id' - 'stockQty') <> '{}'::jsonb
      )
      OR (
        r.product_id = 'pharmacy'
        AND pg_catalog.jsonb_typeof(r.data->'batches') = 'array'
        AND (
          (r.data - 'id' - 'batches') <> '{}'::jsonb
          OR EXISTS (
            SELECT 1
            FROM pg_catalog.jsonb_array_elements(r.data->'batches') batch(value)
            WHERE (batch.value - 'id' - 'qtyAvailable') <> '{}'::jsonb
          )
        )
      )
    );

  EXECUTE
    'ALTER TABLE public.organization_records ENABLE TRIGGER organization_records_enforce_access';
EXCEPTION WHEN OTHERS THEN
  EXECUTE
    'ALTER TABLE public.organization_records ENABLE TRIGGER organization_records_enforce_access';
  RAISE;
END;
$migration$;
