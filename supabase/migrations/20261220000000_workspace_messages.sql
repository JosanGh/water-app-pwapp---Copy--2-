CREATE TABLE IF NOT EXISTS public.workspace_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  sender_role text NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('all', 'role', 'user')),
  target_role text,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  read_by uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_messages_target_check CHECK (
    (target_type = 'all' AND target_role IS NULL AND target_user_id IS NULL)
    OR (target_type = 'role' AND target_role IS NOT NULL AND target_user_id IS NULL)
    OR (target_type = 'user' AND target_role IS NULL AND target_user_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS workspace_messages_org_product_created_idx
  ON public.workspace_messages (organization_id, product_id, created_at);

ALTER TABLE public.workspace_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.set_workspace_message_sender()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before sending a workspace message.';
  END IF;

  SELECT COALESCE(
           NULLIF(pg_catalog.btrim(membership.full_name), ''),
           'Workspace member'
         ),
         membership.role::text
  INTO NEW.sender_name, NEW.sender_role
  FROM public.organization_memberships AS membership
  WHERE membership.organization_id = NEW.organization_id
    AND membership.user_id = auth.uid()
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace membership is required to send a message.';
  END IF;

  NEW.sender_id := auth.uid();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS workspace_messages_set_sender
  ON public.workspace_messages;
CREATE TRIGGER workspace_messages_set_sender
  BEFORE INSERT ON public.workspace_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_workspace_message_sender();

CREATE OR REPLACE FUNCTION public.get_workspace_chat_roles(
  p_organization_id uuid
)
RETURNS TABLE (role text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_organization_member(p_organization_id) THEN
    RAISE EXCEPTION 'Workspace membership is required.';
  END IF;

  RETURN QUERY
  SELECT DISTINCT roles.workspace_role
  FROM (
    SELECT membership.role::text AS workspace_role
    FROM public.organization_memberships AS membership
    WHERE membership.organization_id = p_organization_id
    UNION
    SELECT assignment.role::text AS workspace_role
    FROM public.church_role_assignments AS assignment
    WHERE assignment.organization_id = p_organization_id
  ) AS roles
  WHERE roles.workspace_role IS NOT NULL
  ORDER BY roles.workspace_role;
END;
$function$;

CREATE OR REPLACE FUNCTION public.can_read_workspace_message(
  p_organization_id uuid,
  p_product_id text,
  p_sender_id uuid,
  p_target_type text,
  p_target_role text,
  p_target_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_organization_member(p_organization_id)
     OR NOT public.organization_has_subscription_access(
       p_organization_id,
       p_product_id
     ) THEN
    RETURN false;
  END IF;

  IF p_sender_id = auth.uid() OR p_target_type = 'all' THEN
    RETURN true;
  END IF;

  IF p_target_type = 'user' THEN
    RETURN p_target_user_id = auth.uid();
  END IF;

  IF p_target_type = 'role' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.organization_memberships AS membership
      WHERE membership.organization_id = p_organization_id
        AND membership.user_id = auth.uid()
        AND pg_catalog.lower(membership.role) = pg_catalog.lower(p_target_role)
    ) OR EXISTS (
      SELECT 1
      FROM public.church_role_assignments AS assignment
      WHERE assignment.organization_id = p_organization_id
        AND assignment.user_id = auth.uid()
        AND pg_catalog.lower(assignment.role::text) =
          pg_catalog.lower(p_target_role)
    );
  END IF;

  RETURN false;
END;
$function$;

CREATE OR REPLACE FUNCTION public.can_send_workspace_message(
  p_organization_id uuid,
  p_product_id text,
  p_target_type text,
  p_target_role text,
  p_target_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_supported_product(p_product_id)
     OR NOT public.is_organization_member(p_organization_id)
     OR NOT public.organization_has_subscription_access(
       p_organization_id,
       p_product_id
     )
     OR NOT EXISTS (
       SELECT 1
       FROM public.organization_products AS product
       WHERE product.organization_id = p_organization_id
         AND product.product_id = p_product_id
     ) THEN
    RETURN false;
  END IF;

  IF p_target_type = 'all' THEN
    RETURN p_target_role IS NULL AND p_target_user_id IS NULL;
  END IF;

  IF p_target_type = 'user' THEN
    RETURN p_target_role IS NULL
      AND p_target_user_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = p_organization_id
          AND membership.user_id = p_target_user_id
      );
  END IF;

  IF p_target_type = 'role' AND p_target_role IS NOT NULL THEN
    RETURN p_target_user_id IS NULL AND (
      EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = p_organization_id
          AND pg_catalog.lower(membership.role) =
            pg_catalog.lower(p_target_role)
      ) OR EXISTS (
        SELECT 1
        FROM public.church_role_assignments AS assignment
        WHERE assignment.organization_id = p_organization_id
          AND pg_catalog.lower(assignment.role::text) =
            pg_catalog.lower(p_target_role)
      )
    );
  END IF;

  RETURN false;
END;
$function$;

DROP POLICY IF EXISTS workspace_messages_select_member
  ON public.workspace_messages;
CREATE POLICY workspace_messages_select_member
  ON public.workspace_messages
  FOR SELECT
  TO authenticated
  USING (
    public.can_read_workspace_message(
      organization_id,
      product_id,
      sender_id,
      target_type,
      target_role,
      target_user_id
    )
  );

DROP POLICY IF EXISTS workspace_messages_insert_member
  ON public.workspace_messages;
CREATE POLICY workspace_messages_insert_member
  ON public.workspace_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.can_send_workspace_message(
      organization_id,
      product_id,
      target_type,
      target_role,
      target_user_id
    )
  );

CREATE OR REPLACE FUNCTION public.mark_workspace_messages_read(
  p_organization_id uuid,
  p_product_id text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_updated integer;
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.is_organization_member(p_organization_id)
     OR NOT public.organization_has_subscription_access(
       p_organization_id,
       p_product_id
     ) THEN
    RAISE EXCEPTION 'Workspace access is required.';
  END IF;

  UPDATE public.workspace_messages AS message
  SET read_by = CASE
    WHEN auth.uid() = ANY(message.read_by) THEN message.read_by
    ELSE pg_catalog.array_append(message.read_by, auth.uid())
  END
  WHERE message.organization_id = p_organization_id
    AND message.product_id = p_product_id
    AND message.sender_id <> auth.uid()
    AND NOT (auth.uid() = ANY(message.read_by))
    AND public.can_read_workspace_message(
      message.organization_id,
      message.product_id,
      message.sender_id,
      message.target_type,
      message.target_role,
      message.target_user_id
    );

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.can_read_workspace_message(
  uuid, text, uuid, text, text, uuid
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_workspace_chat_roles(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_send_workspace_message(
  uuid, text, text, text, uuid
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_workspace_messages_read(uuid, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_workspace_message(
  uuid, text, uuid, text, text, uuid
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_workspace_chat_roles(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_send_workspace_message(
  uuid, text, text, text, uuid
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_workspace_messages_read(uuid, text)
  TO authenticated;
GRANT SELECT, INSERT ON public.workspace_messages TO authenticated;

DO $publication$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication
    WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'workspace_messages'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_messages';
  END IF;
END;
$publication$;
