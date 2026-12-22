CREATE OR REPLACE FUNCTION public.enforce_school_record_category()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_category text;
  v_registered_category text;
BEGIN
  IF NEW.product_id IS DISTINCT FROM 'school'
     OR NEW.collection IS DISTINCT FROM 'schoolSettings' THEN
    RETURN NEW;
  END IF;

  v_category := NEW.data->>'category';
  IF v_category IS NULL OR v_category NOT IN (
    'creche_kg_only',
    'creche_to_primary_only',
    'primary_only',
    'primary_to_jhs_only',
    'primary_to_shs',
    'jhs_to_shs',
    'jhs_only',
    'shs_only',
    'creche_to_jhs_only',
    'creche_to_shs'
  ) THEN
    RAISE EXCEPTION 'School settings require a valid registered category.';
  END IF;

  SELECT organization.school_level_category
  INTO v_registered_category
  FROM public.organizations AS organization
  WHERE organization.id = NEW.organization_id
  FOR UPDATE;

  IF v_registered_category IS NULL THEN
    RAISE EXCEPTION
      'Register one school category before saving school settings.';
  END IF;

  IF v_registered_category <> v_category THEN
    RAISE EXCEPTION
      'School settings category does not match the workspace registered category.';
  END IF;

  RETURN NEW;
END;
$function$;
