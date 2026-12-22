CREATE TABLE public.church_finance_operation_receipts (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  request_id uuid NOT NULL,
  operation text NOT NULL,
  request_payload jsonb NOT NULL,
  result_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, request_id)
);

REVOKE ALL ON TABLE public.church_finance_operation_receipts
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.begin_church_finance_operation(
  p_organization_id uuid,
  p_request_id uuid,
  p_operation text,
  p_request_payload jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_operation text;
  v_request_payload jsonb;
  v_result_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'An operation request ID is required.';
  END IF;

  INSERT INTO public.church_finance_operation_receipts (
    organization_id,
    user_id,
    request_id,
    operation,
    request_payload
  )
  VALUES (
    p_organization_id,
    v_user_id,
    p_request_id,
    p_operation,
    p_request_payload
  )
  ON CONFLICT (organization_id, user_id, request_id) DO NOTHING;

  SELECT r.operation, r.request_payload, r.result_id
  INTO v_operation, v_request_payload, v_result_id
  FROM public.church_finance_operation_receipts r
  WHERE r.organization_id = p_organization_id
    AND r.user_id = v_user_id
    AND r.request_id = p_request_id
  FOR UPDATE;

  IF v_operation IS DISTINCT FROM p_operation
     OR v_request_payload IS DISTINCT FROM p_request_payload THEN
    RAISE EXCEPTION 'This request ID was already used for a different operation.';
  END IF;

  RETURN v_result_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.finish_church_finance_operation(
  p_organization_id uuid,
  p_request_id uuid,
  p_result_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF p_result_id IS NULL THEN
    RAISE EXCEPTION 'A finance operation result is required.';
  END IF;

  UPDATE public.church_finance_operation_receipts
  SET result_id = p_result_id
  WHERE organization_id = p_organization_id
    AND user_id = auth.uid()
    AND request_id = p_request_id
    AND result_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The finance operation receipt could not be completed.';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.begin_church_finance_operation(
  uuid, uuid, text, jsonb
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_church_finance_operation(
  uuid, uuid, uuid
) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.church_finance_create_draft(
  p_organization_id uuid,
  p_branch_id uuid,
  p_transaction_type text,
  p_account_id uuid,
  p_category_id uuid,
  p_fund_id uuid,
  p_transaction_date date,
  p_amount numeric,
  p_currency_code text,
  p_exchange_rate numeric,
  p_exchange_rate_source text,
  p_reference_number text,
  p_description text,
  p_notes text,
  p_request_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_result_id uuid;
BEGIN
  v_result_id := public.begin_church_finance_operation(
    p_organization_id,
    p_request_id,
    'create_draft',
    pg_catalog.jsonb_build_object(
      'branch_id', p_branch_id,
      'transaction_type', p_transaction_type,
      'account_id', p_account_id,
      'category_id', p_category_id,
      'fund_id', p_fund_id,
      'transaction_date', p_transaction_date,
      'amount', p_amount,
      'currency_code', p_currency_code,
      'exchange_rate', p_exchange_rate,
      'exchange_rate_source', p_exchange_rate_source,
      'reference_number', p_reference_number,
      'description', p_description,
      'notes', p_notes
    )
  );
  IF v_result_id IS NOT NULL THEN
    RETURN v_result_id;
  END IF;

  v_result_id := public.church_finance_create_draft(
    p_organization_id,
    p_branch_id,
    p_transaction_type,
    p_account_id,
    p_category_id,
    p_fund_id,
    p_transaction_date,
    p_amount,
    p_currency_code,
    p_exchange_rate,
    p_exchange_rate_source,
    p_reference_number,
    p_description,
    p_notes
  );

  PERFORM public.finish_church_finance_operation(
    p_organization_id,
    p_request_id,
    v_result_id
  );
  RETURN v_result_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.church_finance_create_transfer_draft(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_from_amount numeric,
  p_to_amount numeric,
  p_exchange_rate numeric,
  p_from_base_rate numeric,
  p_to_base_rate numeric,
  p_transaction_date date,
  p_reference_number text,
  p_description text,
  p_request_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_result_id uuid;
BEGIN
  v_result_id := public.begin_church_finance_operation(
    p_organization_id,
    p_request_id,
    'create_transfer_draft',
    pg_catalog.jsonb_build_object(
      'branch_id', p_branch_id,
      'from_account_id', p_from_account_id,
      'to_account_id', p_to_account_id,
      'from_amount', p_from_amount,
      'to_amount', p_to_amount,
      'exchange_rate', p_exchange_rate,
      'from_base_rate', p_from_base_rate,
      'to_base_rate', p_to_base_rate,
      'transaction_date', p_transaction_date,
      'reference_number', p_reference_number,
      'description', p_description
    )
  );
  IF v_result_id IS NOT NULL THEN
    RETURN v_result_id;
  END IF;

  v_result_id := public.church_finance_create_transfer_draft(
    p_organization_id,
    p_branch_id,
    p_from_account_id,
    p_to_account_id,
    p_from_amount,
    p_to_amount,
    p_exchange_rate,
    p_from_base_rate,
    p_to_base_rate,
    p_transaction_date,
    p_reference_number,
    p_description
  );

  PERFORM public.finish_church_finance_operation(
    p_organization_id,
    p_request_id,
    v_result_id
  );
  RETURN v_result_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.church_finance_create_draft(
  uuid, uuid, text, uuid, uuid, uuid, date, numeric, text, numeric, text,
  text, text, text, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.church_finance_create_draft(
  uuid, uuid, text, uuid, uuid, uuid, date, numeric, text, numeric, text,
  text, text, text, uuid
) TO authenticated;

REVOKE ALL ON FUNCTION public.church_finance_create_transfer_draft(
  uuid, uuid, uuid, uuid, numeric, numeric, numeric, numeric, numeric, date,
  text, text, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.church_finance_create_transfer_draft(
  uuid, uuid, uuid, uuid, numeric, numeric, numeric, numeric, numeric, date,
  text, text, uuid
) TO authenticated;

NOTIFY pgrst, 'reload schema';
