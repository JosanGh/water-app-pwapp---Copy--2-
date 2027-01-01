import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

export function useWorkspacePaymentsAccess(organizationId, productId) {
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(Boolean(organizationId && productId));
  useEffect(() => {
    let mounted = true;
    if (!organizationId || !productId || !supabase) {
      setActive(false); setLoading(false);
      return () => { mounted = false; };
    }
    setLoading(true);
    supabase.rpc("get_workspace_payments_addon_access", {
      p_organization_id: organizationId, p_product_id: productId,
    }).then(({ data, error }) => {
      if (!mounted) return;
      const row = Array.isArray(data) ? data[0] : data;
      setActive(!error && Boolean(row?.has_access));
      setLoading(false);
    }).catch(() => {
      if (mounted) { setActive(false); setLoading(false); }
    });
    return () => { mounted = false; };
  }, [organizationId, productId]);
  return { active, loading };
}
