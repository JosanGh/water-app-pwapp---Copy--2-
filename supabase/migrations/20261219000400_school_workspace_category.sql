ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS school_level_category text;

WITH school_categories AS (
  SELECT DISTINCT ON (r.organization_id)
    r.organization_id,
    r.data->>'category' AS category
  FROM public.organization_records r
  JOIN public.organization_products op
    ON op.organization_id = r.organization_id
   AND op.product_id = 'school'
  WHERE r.product_id = 'school'
    AND r.collection = 'schoolSettings'
    AND r.data->>'category' IN (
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
    )
  ORDER BY r.organization_id, r.updated_at DESC
)
UPDATE public.organizations o
SET school_level_category = sc.category
FROM school_categories sc
WHERE o.id = sc.organization_id
  AND o.school_level_category IS NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'organizations_school_level_category_check'
      AND conrelid = 'public.organizations'::regclass
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_school_level_category_check
      CHECK (
        school_level_category IS NULL
        OR school_level_category IN (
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
        )
      );
  END IF;
END;
$migration$;

CREATE OR REPLACE FUNCTION public.register_school_workspace_category(
  p_organization_id uuid,
  p_school_level_category text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_existing_category text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_school_level_category IS NULL OR p_school_level_category NOT IN (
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
    RAISE EXCEPTION 'Unsupported school level category.';
  END IF;

  SELECT o.school_level_category
  INTO v_existing_category
  FROM public.organizations o
  JOIN public.organization_memberships m
    ON m.organization_id = o.id
   AND m.user_id = auth.uid()
   AND m.role = 'owner'
  JOIN public.organization_products op
    ON op.organization_id = o.id
   AND op.product_id = 'school'
  WHERE o.id = p_organization_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Only the owner of a school workspace can register its category.';
  END IF;

  IF v_existing_category IS NOT NULL
     AND v_existing_category <> p_school_level_category THEN
    RAISE EXCEPTION
      'This workspace is registered for category %. Create another school workspace for a different category.',
      v_existing_category;
  END IF;

  IF v_existing_category IS NULL THEN
    UPDATE public.organizations
    SET school_level_category = p_school_level_category
    WHERE id = p_organization_id;
  END IF;

  RETURN p_school_level_category;
END;
$function$;

REVOKE ALL ON FUNCTION public.register_school_workspace_category(uuid, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_school_workspace_category(uuid, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_school_workspace_category_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF OLD.school_level_category IS NOT NULL
     AND NEW.school_level_category IS DISTINCT FROM OLD.school_level_category THEN
    RAISE EXCEPTION
      'A school workspace category cannot be changed after registration.';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS organizations_prevent_school_category_change
  ON public.organizations;
CREATE TRIGGER organizations_prevent_school_category_change
  BEFORE UPDATE OF school_level_category ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_school_workspace_category_change();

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

  SELECT o.school_level_category
  INTO v_registered_category
  FROM public.organizations o
  WHERE o.id = NEW.organization_id
  FOR UPDATE;

  IF v_registered_category IS NULL THEN
    UPDATE public.organizations
    SET school_level_category = v_category
    WHERE id = NEW.organization_id;
  ELSIF v_registered_category <> v_category THEN
    RAISE EXCEPTION
      'School settings category does not match the workspace subscription category.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS organization_records_enforce_school_category
  ON public.organization_records;
CREATE TRIGGER organization_records_enforce_school_category
  BEFORE INSERT OR UPDATE ON public.organization_records
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_school_record_category();
