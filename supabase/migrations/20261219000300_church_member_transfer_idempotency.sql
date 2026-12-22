CREATE TABLE public.church_member_transfer_operation_receipts (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  request_id uuid NOT NULL,
  request_payload jsonb NOT NULL,
  result_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, request_id)
);

REVOKE ALL ON TABLE public.church_member_transfer_operation_receipts
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.transfer_church_member(
  p_organization_id uuid,
  p_member_id uuid,
  p_to_branch_id uuid,
  p_transferred_on date,
  p_reason text,
  p_request_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_request_payload jsonb;
  v_saved_payload jsonb;
  v_result_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'A transfer request ID is required.';
  END IF;

  v_request_payload := pg_catalog.jsonb_build_object(
    'member_id', p_member_id,
    'to_branch_id', p_to_branch_id,
    'transferred_on', p_transferred_on,
    'reason', p_reason
  );

  INSERT INTO public.church_member_transfer_operation_receipts (
    organization_id,
    user_id,
    request_id,
    request_payload
  )
  VALUES (
    p_organization_id,
    v_user_id,
    p_request_id,
    v_request_payload
  )
  ON CONFLICT (organization_id, user_id, request_id) DO NOTHING;

  SELECT r.request_payload, r.result_id
  INTO v_saved_payload, v_result_id
  FROM public.church_member_transfer_operation_receipts r
  WHERE r.organization_id = p_organization_id
    AND r.user_id = v_user_id
    AND r.request_id = p_request_id
  FOR UPDATE;

  IF v_saved_payload IS DISTINCT FROM v_request_payload THEN
    RAISE EXCEPTION 'This transfer request ID was already used for different details.';
  END IF;

  IF v_result_id IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'id', v_result_id,
      'pending', false
    );
  END IF;

  v_result_id := public.transfer_church_member(
    p_organization_id,
    p_member_id,
    p_to_branch_id,
    p_transferred_on,
    p_reason
  );

  IF v_result_id IS NULL THEN
    RAISE EXCEPTION 'The member transfer did not return a result.';
  END IF;

  UPDATE public.church_member_transfer_operation_receipts
  SET result_id = v_result_id
  WHERE organization_id = p_organization_id
    AND user_id = v_user_id
    AND request_id = p_request_id
    AND result_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The member transfer receipt could not be completed.';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_result_id,
    'pending', false
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.transfer_church_member(
  uuid, uuid, uuid, date, text, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_church_member(
  uuid, uuid, uuid, date, text, uuid
) TO authenticated;

NOTIFY pgrst, 'reload schema';
