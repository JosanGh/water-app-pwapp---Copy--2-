CREATE TABLE IF NOT EXISTS public.workspace_subscription_pricing (
  product_id text PRIMARY KEY,
  monthly_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (monthly_price >= 0),
  yearly_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (yearly_price >= 0),
  one_time_price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (one_time_price >= 0),
  currency text NOT NULL DEFAULT 'GHS' CHECK (currency = 'GHS'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_subscription_pricing_product_check CHECK (
    public.is_supported_product(product_id)
  )
);

INSERT INTO public.workspace_subscription_pricing (product_id)
VALUES
  ('water'),
  ('electrical-shop'),
  ('supermarket'),
  ('pharmacy'),
  ('school'),
  ('church')
ON CONFLICT (product_id) DO NOTHING;

ALTER TABLE public.workspace_subscription_pricing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_subscription_pricing FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.workspace_subscription_payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_type text NOT NULL CHECK (plan_type IN ('monthly', 'yearly', 'one-time')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency = 'GHS'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed')),
  gateway_transaction_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  paid_at timestamptz,
  CONSTRAINT workspace_subscription_payment_reference_check
    CHECK (reference ~ '^[A-Za-z0-9_-]{16,100}$'),
  CONSTRAINT workspace_subscription_payment_product_check
    CHECK (public.is_supported_product(product_id))
);

CREATE INDEX IF NOT EXISTS workspace_subscription_payment_owner_idx
  ON public.workspace_subscription_payment_attempts (user_id, created_at DESC);

ALTER TABLE public.workspace_subscription_payment_attempts
  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_subscription_payment_attempts
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_workspace_subscription_pricing(
  p_product_id text
)
RETURNS TABLE (
  product_id text,
  monthly_price numeric,
  yearly_price numeric,
  one_time_price numeric,
  currency text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT pricing.product_id,
         pricing.monthly_price,
         pricing.yearly_price,
         pricing.one_time_price,
         pricing.currency
  FROM public.workspace_subscription_pricing AS pricing
  WHERE pricing.product_id = p_product_id
    AND public.is_supported_product(p_product_id);
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_workspace_subscription_pricing()
RETURNS TABLE (
  product_id text,
  monthly_price numeric,
  yearly_price numeric,
  one_time_price numeric,
  currency text,
  updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_platform_subscription_admin() THEN
    RAISE EXCEPTION 'Platform subscription administrator access is required.';
  END IF;

  RETURN QUERY
  SELECT pricing.product_id,
         pricing.monthly_price,
         pricing.yearly_price,
         pricing.one_time_price,
         pricing.currency,
         pricing.updated_at
  FROM public.workspace_subscription_pricing AS pricing
  ORDER BY pricing.product_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_save_workspace_subscription_pricing(
  p_product_id text,
  p_monthly_price numeric,
  p_yearly_price numeric,
  p_one_time_price numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_platform_subscription_admin() THEN
    RAISE EXCEPTION 'Platform subscription administrator access is required.';
  END IF;

  IF NOT public.is_supported_product(p_product_id)
     OR p_monthly_price IS NULL OR p_monthly_price < 0
     OR p_yearly_price IS NULL OR p_yearly_price < 0
     OR p_one_time_price IS NULL OR p_one_time_price < 0 THEN
    RAISE EXCEPTION 'Workspace pricing values are invalid.';
  END IF;

  INSERT INTO public.workspace_subscription_pricing (
    product_id,
    monthly_price,
    yearly_price,
    one_time_price,
    currency,
    updated_at
  )
  VALUES (
    p_product_id,
    p_monthly_price,
    p_yearly_price,
    p_one_time_price,
    'GHS',
    now()
  )
  ON CONFLICT (product_id) DO UPDATE
  SET monthly_price = EXCLUDED.monthly_price,
      yearly_price = EXCLUDED.yearly_price,
      one_time_price = EXCLUDED.one_time_price,
      updated_at = now();
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_workspace_subscription_payment_attempt(
  p_organization_id uuid,
  p_product_id text,
  p_plan_type text,
  p_reference text
)
RETURNS TABLE (
  reference text,
  amount_minor bigint,
  currency text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_role text;
  v_price numeric;
  v_currency text;
  v_amount_minor bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before starting a subscription payment.';
  END IF;

  IF p_plan_type NOT IN ('monthly', 'yearly', 'one-time')
     OR p_reference IS NULL
     OR p_reference !~ '^[A-Za-z0-9_-]{16,100}$'
     OR NOT public.is_supported_product(p_product_id) THEN
    RAISE EXCEPTION 'Subscription payment details are invalid.';
  END IF;

  SELECT membership.role
  INTO v_role
  FROM public.organization_memberships AS membership
  JOIN public.organization_products AS product
    ON product.organization_id = membership.organization_id
   AND product.product_id = p_product_id
  WHERE membership.organization_id = p_organization_id
    AND membership.user_id = auth.uid()
  LIMIT 1;

  IF v_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only the workspace owner can purchase a subscription.';
  END IF;

  SELECT
    CASE p_plan_type
      WHEN 'monthly' THEN pricing.monthly_price
      WHEN 'yearly' THEN pricing.yearly_price
      ELSE pricing.one_time_price
    END,
    pricing.currency
  INTO v_price, v_currency
  FROM public.workspace_subscription_pricing AS pricing
  WHERE pricing.product_id = p_product_id;

  IF v_price IS NULL OR v_price <= 0 THEN
    RAISE EXCEPTION 'This subscription option is not currently available.';
  END IF;

  v_amount_minor := round(v_price * 100)::bigint;
  IF v_amount_minor <= 0 THEN
    RAISE EXCEPTION 'The configured subscription price is invalid.';
  END IF;

  INSERT INTO public.workspace_subscription_payment_attempts (
    reference,
    organization_id,
    product_id,
    user_id,
    plan_type,
    amount_minor,
    currency
  )
  VALUES (
    p_reference,
    p_organization_id,
    p_product_id,
    auth.uid(),
    p_plan_type,
    v_amount_minor,
    v_currency
  );

  RETURN QUERY SELECT p_reference, v_amount_minor, v_currency;
END;
$function$;

CREATE OR REPLACE FUNCTION public.finalize_workspace_subscription_payment(
  p_reference text,
  p_gateway_transaction_id text,
  p_amount_minor bigint,
  p_currency text
)
RETURNS TABLE (
  organization_id uuid,
  product_id text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_payment public.workspace_subscription_payment_attempts%ROWTYPE;
  v_period_start timestamptz;
  v_period_end timestamptz;
BEGIN
  IF COALESCE(
    current_setting('request.jwt.claim.role', true),
    ''
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Verified payment service access is required.';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.workspace_subscription_payment_attempts AS payment
  WHERE payment.reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription payment reference was not found.';
  END IF;

  IF v_payment.status = 'paid' THEN
    IF v_payment.gateway_transaction_id IS DISTINCT FROM p_gateway_transaction_id
       OR v_payment.amount_minor <> p_amount_minor
       OR v_payment.currency <> p_currency THEN
      RAISE EXCEPTION 'The verified transaction does not match this payment.';
    END IF;
    RETURN QUERY SELECT v_payment.organization_id, v_payment.product_id;
    RETURN;
  END IF;

  IF v_payment.status <> 'pending'
     OR v_payment.expires_at <= now()
     OR v_payment.amount_minor <> p_amount_minor
     OR v_payment.currency <> p_currency
     OR p_gateway_transaction_id IS NULL
     OR p_gateway_transaction_id = '' THEN
    RAISE EXCEPTION 'The subscription payment is not valid for activation.';
  END IF;

  SELECT CASE
    WHEN v_payment.plan_type = 'one-time' THEN now()
    WHEN subscription.current_period_end > now()
      THEN subscription.current_period_end
    ELSE now()
  END
  INTO v_period_start
  FROM public.product_subscriptions AS subscription
  WHERE subscription.organization_id = v_payment.organization_id
    AND subscription.product_id = v_payment.product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The workspace subscription record could not be found.';
  END IF;

  v_period_end := CASE v_payment.plan_type
    WHEN 'monthly' THEN v_period_start + interval '1 month'
    WHEN 'yearly' THEN v_period_start + interval '1 year'
    ELSE NULL
  END;

  UPDATE public.product_subscriptions AS subscription
  SET subscription_status = 'active',
      subscription_plan = v_payment.plan_type,
      payment_status = 'paid',
      billing_starts_at = COALESCE(subscription.billing_starts_at, now()),
      current_period_start = v_period_start,
      current_period_end = v_period_end,
      expires_at = v_period_end,
      grace_until = NULL,
      activated_at = COALESCE(subscription.activated_at, now())
  WHERE subscription.organization_id = v_payment.organization_id
    AND subscription.product_id = v_payment.product_id;

  UPDATE public.workspace_subscription_payment_attempts AS payment
  SET status = 'paid',
      gateway_transaction_id = p_gateway_transaction_id,
      paid_at = now()
  WHERE payment.id = v_payment.id;

  RETURN QUERY SELECT v_payment.organization_id, v_payment.product_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_workspace_subscription_pricing(text)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_workspace_subscription_pricing()
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_save_workspace_subscription_pricing(
  text, numeric, numeric, numeric
) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_workspace_subscription_payment_attempt(
  uuid, text, text, text
) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finalize_workspace_subscription_payment(
  text, text, bigint, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_workspace_subscription_pricing(text)
  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_workspace_subscription_pricing()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_workspace_subscription_pricing(
  text, numeric, numeric, numeric
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_subscription_payment_attempt(
  uuid, text, text, text
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_workspace_subscription_payment(
  text, text, bigint, text
) TO service_role;
