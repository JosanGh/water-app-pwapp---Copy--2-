import { useCallback, useMemo, useState } from "react";
import { MapPin, Pencil, Power, Plus, X } from "lucide-react";
import { useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { WorkspaceSubscriptionLink } from "./subscriptions/WorkspaceSubscriptionProvider";

type WorkspaceBranch = {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  status: "active" | "inactive";
  createdAt: string;
};

type Props = {
  data?: Record<string, any>;
  mutate?: (
    updater: (prev: Record<string, any>) => Record<string, any>,
    action: string,
    detail?: string,
  ) => void;
  organization?: { id?: string; name?: string; productId?: string } | null;
  showToast?: (message: string, tone?: string) => void;
};

type ElectricalBranchMember = { user_id: string; full_name: string; workspace_role: string };
type ElectricalBranchRole = { user_id: string; branch_id: string; branch_role: string; assigned_at: string };
type SupermarketBranchMember = { user_id: string; full_name: string; workspace_role: string };
type SupermarketBranchRole = { user_id: string; branch_id: string; branch_role: string; assigned_at: string };
type PharmacyBranchMember = { user_id: string; full_name: string; workspace_role: string };
type PharmacyBranchRole = { user_id: string; branch_id: string; branch_role: string; assigned_at: string };

const EMPTY_FORM = { name: "", code: "", address: "", phone: "" };
const FREE_ACTIVE_BRANCHES = 1;

export function WorkspaceBranches({ data = {}, mutate, organization, showToast }: Props) {
  const branches: WorkspaceBranch[] = useMemo(
    () => Array.isArray(data.settings?.workspaceBranches) ? data.settings.workspaceBranches : [],
    [data.settings?.workspaceBranches],
  );
  const activeCount = useMemo(
    () => branches.filter((branch) => branch.status === "active").length,
    [branches],
  );
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [paidBranchSlots, setPaidBranchSlots] = useState(0);
  const [entitlementLoading, setEntitlementLoading] = useState(true);
  const [entitlementError, setEntitlementError] = useState("");
  const [branchMembers, setBranchMembers] = useState<ElectricalBranchMember[]>([]);
  const [branchRoles, setBranchRoles] = useState<ElectricalBranchRole[]>([]);
  const [branchRolesLoading, setBranchRolesLoading] = useState(false);
  const [branchRoleSaving, setBranchRoleSaving] = useState(false);
  const [branchRoleError, setBranchRoleError] = useState("");
  const [branchRoleUserId, setBranchRoleUserId] = useState("");
  const [branchRoleBranchId, setBranchRoleBranchId] = useState("main");
  const [branchRoleName, setBranchRoleName] = useState("cashier");
  const [supermarketMembers, setSupermarketMembers] = useState<SupermarketBranchMember[]>([]);
  const [supermarketRoles, setSupermarketRoles] = useState<SupermarketBranchRole[]>([]);
  const [supermarketRolesLoading, setSupermarketRolesLoading] = useState(false);
  const [supermarketRoleSaving, setSupermarketRoleSaving] = useState(false);
  const [supermarketRoleError, setSupermarketRoleError] = useState("");
  const [supermarketRoleUserId, setSupermarketRoleUserId] = useState("");
  const [supermarketRoleBranchId, setSupermarketRoleBranchId] = useState("main");
  const [supermarketRoleName, setSupermarketRoleName] = useState("cashier");
  const [pharmacyMembers, setPharmacyMembers] = useState<PharmacyBranchMember[]>([]);
  const [pharmacyRoles, setPharmacyRoles] = useState<PharmacyBranchRole[]>([]);
  const [pharmacyRolesLoading, setPharmacyRolesLoading] = useState(false);
  const [pharmacyRoleSaving, setPharmacyRoleSaving] = useState(false);
  const [pharmacyRoleError, setPharmacyRoleError] = useState("");
  const [pharmacyRoleUserId, setPharmacyRoleUserId] = useState("");
  const [pharmacyRoleBranchId, setPharmacyRoleBranchId] = useState("main");
  const [pharmacyRoleName, setPharmacyRoleName] = useState("cashier");
  const branchLimit = FREE_ACTIVE_BRANCHES + paidBranchSlots;

  useEffect(() => {
    let active = true;
    const loadEntitlement = async () => {
      if (!organization?.id || !organization.productId || !supabase) {
        setEntitlementLoading(false);
        return;
      }
      setEntitlementLoading(true);
      setEntitlementError("");
      try {
        const { data: result, error: rpcError } = await supabase.rpc(
          "get_workspace_branch_entitlement",
          { p_organization_id: organization.id, p_product_id: organization.productId },
        );
        if (!active) return;
        if (rpcError) {
          setEntitlementError(rpcError.message);
          setPaidBranchSlots(0);
        } else {
          const row = Array.isArray(result) ? result[0] : result;
          setPaidBranchSlots(Math.max(0, Number(row?.paid_branch_count) || 0));
        }
      } catch (error) {
        if (!active) return;
        setEntitlementError(error instanceof Error ? error.message : "Branch entitlement lookup failed.");
        setPaidBranchSlots(0);
      } finally {
        if (active) setEntitlementLoading(false);
      }
    };
    void loadEntitlement();
    return () => { active = false; };
  }, [organization?.id, organization?.productId]);

  const loadElectricalBranchRoles = useCallback(async () => {
    if (organization?.productId !== "electrical-shop" || !organization.id || !supabase) return;
    setBranchRolesLoading(true);
    setBranchRoleError("");
    try {
      const [membersResult, rolesResult] = await Promise.all([
        supabase.rpc("admin_list_electrical_branch_members", { p_organization_id: organization.id }),
        supabase.rpc("admin_list_electrical_branch_roles", { p_organization_id: organization.id }),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (rolesResult.error) throw rolesResult.error;
      const members: ElectricalBranchMember[] = Array.isArray(membersResult.data) ? membersResult.data : [];
      setBranchMembers(members);
      setBranchRoles(Array.isArray(rolesResult.data) ? rolesResult.data : []);
      if (!branchRoleUserId && members[0]?.user_id) {
        setBranchRoleUserId(members[0].user_id);
        setBranchRoleName(members[0].workspace_role === "driver" ? "driver" : members[0].workspace_role === "manager" ? "manager" : "cashier");
      }
    } catch (roleError) {
      setBranchRoleError(roleError instanceof Error ? roleError.message : "Could not load branch roles.");
    } finally {
      setBranchRolesLoading(false);
    }
  }, [branchRoleUserId, organization?.id, organization?.productId]);

  useEffect(() => {
    void loadElectricalBranchRoles();
  }, [loadElectricalBranchRoles]);

  const loadSupermarketBranchRoles = useCallback(async () => {
    if (organization?.productId !== "supermarket" || !organization.id || !supabase) return;
    setSupermarketRolesLoading(true);
    setSupermarketRoleError("");
    try {
      const [membersResult, rolesResult] = await Promise.all([
        supabase.rpc("admin_list_supermarket_branch_members", { p_organization_id: organization.id }),
        supabase.rpc("admin_list_supermarket_branch_roles", { p_organization_id: organization.id }),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (rolesResult.error) throw rolesResult.error;
      const members: SupermarketBranchMember[] = Array.isArray(membersResult.data) ? membersResult.data : [];
      setSupermarketMembers(members);
      setSupermarketRoles(Array.isArray(rolesResult.data) ? rolesResult.data : []);
      if (!supermarketRoleUserId && members[0]?.user_id) {
        setSupermarketRoleUserId(members[0].user_id);
        setSupermarketRoleName(members[0].workspace_role === "manager" ? "manager" : "cashier");
      }
    } catch (error) {
      setSupermarketRoleError(error instanceof Error ? error.message : "Could not load Supermarket branch roles.");
    } finally {
      setSupermarketRolesLoading(false);
    }
  }, [organization?.id, organization?.productId, supermarketRoleUserId]);

  useEffect(() => {
    void loadSupermarketBranchRoles();
  }, [loadSupermarketBranchRoles]);

  const loadPharmacyBranchRoles = useCallback(async () => {
    if (organization?.productId !== "pharmacy" || !organization.id || !supabase) return;
    setPharmacyRolesLoading(true);
    setPharmacyRoleError("");
    try {
      const [membersResult, rolesResult] = await Promise.all([
        supabase.rpc("admin_list_pharmacy_branch_members", { p_organization_id: organization.id }),
        supabase.rpc("admin_list_pharmacy_branch_roles", { p_organization_id: organization.id }),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (rolesResult.error) throw rolesResult.error;
      const members = Array.isArray(membersResult.data) ? membersResult.data : [];
      setPharmacyMembers(members);
      setPharmacyRoles(Array.isArray(rolesResult.data) ? rolesResult.data : []);
      if (!pharmacyRoleUserId && members[0]?.user_id) {
        setPharmacyRoleUserId(members[0].user_id);
        setPharmacyRoleName(members[0].workspace_role === "manager" ? "manager" : "cashier");
      }
    } catch (error) {
      setPharmacyRoleError(error instanceof Error ? error.message : "Could not load pharmacy branch roles.");
    } finally {
      setPharmacyRolesLoading(false);
    }
  }, [organization?.id, organization?.productId, pharmacyRoleUserId]);
  useEffect(() => { void loadPharmacyBranchRoles(); }, [loadPharmacyBranchRoles]);

  const savePharmacyBranchRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization?.id || !pharmacyRoleUserId || pharmacyRoleSaving || !supabase) return;
    setPharmacyRoleSaving(true);
    setPharmacyRoleError("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_pharmacy_branch_role", {
        p_organization_id: organization.id, p_user_id: pharmacyRoleUserId,
        p_branch_id: pharmacyRoleBranchId, p_branch_role: pharmacyRoleName,
      });
      if (rpcError) throw rpcError;
      showToast?.("Pharmacy branch role saved.");
      await loadPharmacyBranchRoles();
    } catch (error) {
      setPharmacyRoleError(error instanceof Error ? error.message : "Could not save the pharmacy branch role.");
    } finally { setPharmacyRoleSaving(false); }
  };
  const removePharmacyBranchRole = async (assignment: PharmacyBranchRole) => {
    if (!organization?.id || pharmacyRoleSaving || !supabase) return;
    setPharmacyRoleSaving(true);
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_pharmacy_branch_role", {
        p_organization_id: organization.id, p_user_id: assignment.user_id,
        p_branch_id: assignment.branch_id, p_branch_role: null,
      });
      if (rpcError) throw rpcError;
      showToast?.("Pharmacy branch role removed.");
      await loadPharmacyBranchRoles();
    } catch (error) {
      setPharmacyRoleError(error instanceof Error ? error.message : "Could not remove the pharmacy branch role.");
    } finally { setPharmacyRoleSaving(false); }
  };

  const saveSupermarketBranchRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization?.id || !supermarketRoleUserId || supermarketRoleSaving || !supabase) return;
    setSupermarketRoleSaving(true);
    setSupermarketRoleError("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_supermarket_branch_role", {
        p_organization_id: organization.id,
        p_user_id: supermarketRoleUserId,
        p_branch_id: supermarketRoleBranchId,
        p_branch_role: supermarketRoleName,
      });
      if (rpcError) throw rpcError;
      showToast?.("Supermarket branch role saved.");
      await loadSupermarketBranchRoles();
    } catch (error) {
      setSupermarketRoleError(error instanceof Error ? error.message : "Could not save the Supermarket branch role.");
    } finally {
      setSupermarketRoleSaving(false);
    }
  };

  const removeSupermarketBranchRole = async (assignment: SupermarketBranchRole) => {
    if (!organization?.id || supermarketRoleSaving || !supabase) return;
    setSupermarketRoleSaving(true);
    setSupermarketRoleError("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_supermarket_branch_role", {
        p_organization_id: organization.id,
        p_user_id: assignment.user_id,
        p_branch_id: assignment.branch_id,
        p_branch_role: null,
      });
      if (rpcError) throw rpcError;
      showToast?.("Supermarket branch role removed.");
      await loadSupermarketBranchRoles();
    } catch (error) {
      setSupermarketRoleError(error instanceof Error ? error.message : "Could not remove the Supermarket branch role.");
    } finally {
      setSupermarketRoleSaving(false);
    }
  };

  const saveElectricalBranchRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization?.id || !branchRoleUserId || branchRoleSaving || !supabase) return;
    setBranchRoleSaving(true);
    setBranchRoleError("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_electrical_branch_role", {
        p_organization_id: organization.id,
        p_user_id: branchRoleUserId,
        p_branch_id: branchRoleBranchId,
        p_branch_role: branchRoleName,
      });
      if (rpcError) throw rpcError;
      showToast?.("Electrical Shop branch role saved.");
      await loadElectricalBranchRoles();
    } catch (roleError) {
      setBranchRoleError(roleError instanceof Error ? roleError.message : "Could not save the branch role.");
    } finally {
      setBranchRoleSaving(false);
    }
  };

  const removeElectricalBranchRole = async (role: ElectricalBranchRole) => {
    if (!organization?.id || branchRoleSaving || !supabase) return;
    setBranchRoleSaving(true);
    setBranchRoleError("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_electrical_branch_role", {
        p_organization_id: organization.id,
        p_user_id: role.user_id,
        p_branch_id: role.branch_id,
        p_branch_role: null,
      });
      if (rpcError) throw rpcError;
      showToast?.("Electrical Shop branch role removed.");
      await loadElectricalBranchRoles();
    } catch (roleError) {
      setBranchRoleError(roleError instanceof Error ? roleError.message : "Could not remove the branch role.");
    } finally {
      setBranchRoleSaving(false);
    }
  };

  const electricalBranchOptions = [
    { id: "main", name: `${organization?.name || "Main shop"} · Main location` },
    ...branches.filter((branch) => branch.status === "active").slice(0, branchLimit).map((branch) => ({ id: branch.id, name: branch.name })),
  ];
  const branchMemberNames = new Map(branchMembers.map((member) => [member.user_id, member.full_name || member.user_id]));
  const selectedBranchMember = branchMembers.find((member) => member.user_id === branchRoleUserId);
  const allowedBranchRoleOptions = selectedBranchMember?.workspace_role === "manager"
    ? ["manager", "cashier", "driver"]
    : selectedBranchMember?.workspace_role === "cashier"
      ? ["cashier", "driver"]
      : ["driver"];
  const selectedSupermarketMember = supermarketMembers.find((member) => member.user_id === supermarketRoleUserId);
  const supermarketRoleOptions = selectedSupermarketMember?.workspace_role === "manager"
    ? ["manager", "cashier", "driver"]
    : selectedSupermarketMember?.workspace_role === "driver"
      ? ["driver"]
      : ["cashier"];
  const supermarketBranchOptions = [
    { id: "main", name: `${organization?.name || "Main store"} · Main location` },
    ...branches.filter((branch) => branch.status === "active").slice(0, branchLimit).map((branch) => ({ id: branch.id, name: branch.name })),
  ];
  const pharmacyRoleOptions = pharmacyMembers.find((member) => member.user_id === pharmacyRoleUserId)?.workspace_role === "manager"
    ? ["manager", "cashier"] : ["cashier"];
  const pharmacyBranchOptions = [
    { id: "main", name: `${organization?.name || "Main pharmacy"} · Main location` },
    ...branches.filter((branch) => branch.status === "active").slice(0, branchLimit).map((branch) => ({ id: branch.id, name: branch.name })),
  ];

  const persist = (nextBranches: WorkspaceBranch[], action: string, detail: string) => {
    mutate?.(
      (prev) => ({
        ...prev,
        settings: { ...(prev.settings || {}), workspaceBranches: nextBranches },
      }),
      action,
      detail,
    );
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError("");
  };

  const saveBranch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = form.name.trim();
    const code = form.code.trim();
    if (!name) {
      setError("Branch name is required.");
      return;
    }
    if (branches.some((branch) => branch.id !== editingId && branch.name.trim().toLowerCase() === name.toLowerCase())) {
      setError("A branch with this name is already registered.");
      return;
    }
    const current = branches.find((branch) => branch.id === editingId);
    if (!current && activeCount >= branchLimit) {
      setError(`This workspace has reached its ${branchLimit}-branch allowance. Purchase and have another branch add-on applied to continue.`);
      return;
    }
    const nextBranch: WorkspaceBranch = {
      id: current?.id || (globalThis.crypto?.randomUUID?.() ?? `branch-${Date.now()}`),
      name,
      code,
      address: form.address.trim(),
      phone: form.phone.trim(),
      status: current?.status || "active",
      createdAt: current?.createdAt || new Date().toISOString(),
    };
    const nextBranches = current
      ? branches.map((branch) => branch.id === current.id ? nextBranch : branch)
      : [...branches, nextBranch];
    persist(nextBranches, current ? "Updated workspace branch" : "Registered workspace branch", name);
    showToast?.(current ? "Branch updated." : "Branch registered.");
    resetForm();
  };

  const editBranch = (branch: WorkspaceBranch) => {
    setEditingId(branch.id);
    setForm({ name: branch.name, code: branch.code, address: branch.address, phone: branch.phone });
    setError("");
  };

  const toggleStatus = (branch: WorkspaceBranch) => {
    if (branch.status !== "active" && activeCount >= branchLimit) {
      setError("One active sub-branch is included. Purchase and have a branch add-on applied before activating another branch.");
      return;
    }
    const status = branch.status === "active" ? "inactive" : "active";
    persist(
      branches.map((item) => item.id === branch.id ? { ...item, status } : item),
      status === "active" ? "Activated workspace branch" : "Deactivated workspace branch",
      branch.name,
    );
    setError("");
    showToast?.(`Branch ${status === "active" ? "activated" : "deactivated"}.`);
  };

  const productName = organization?.productId || "workspace";

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-teal-50 p-3 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><MapPin className="h-5 w-5" /></span>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Sub-branches</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Register locations under {organization?.name || productName}. One active sub-branch is included; additional active branches require a paid add-on.</p>
          </div>
        </div>
        <div className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">{activeCount} active sub-branch{activeCount === 1 ? "" : "es"} · allowance: {entitlementLoading ? "checking…" : branchLimit}</div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-teal-700 transition-all" style={{ width: `${Math.min(100, (activeCount / Math.max(1, branchLimit)) * 100)}%` }} /></div>
        {entitlementError && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Paid add-on access could not be checked. Registration is limited to the one free sub-branch until the workspace entitlement service is available.</p>}
        {activeCount >= branchLimit && <div className="mt-3 space-y-2"><p className="text-xs font-medium text-amber-700 dark:text-amber-300">Additional branches require a paid add-on. Each slot is charged at the selected workspace plan price.</p><WorkspaceSubscriptionLink label="Buy branch add-ons" className="!px-3 !py-1.5 !text-xs" /></div>}
      </header>

      {organization?.productId === "pharmacy" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Pharmacy branch roles</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Owners can access every pharmacy branch. Staff without an assignment use Main; once assigned, they only see assigned active branches. A branch role cannot exceed the member’s workspace role.</p>
          </div>
          {pharmacyMembers.length === 0 && !pharmacyRolesLoading ? <p className="text-sm text-slate-500">No manager or cashier memberships are available to assign.</p> : (
            <form onSubmit={savePharmacyBranchRole} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold">Staff member
                <select required value={pharmacyRoleUserId} onChange={(event) => {
                  const userId = event.target.value;
                  setPharmacyRoleUserId(userId);
                  setPharmacyRoleName(pharmacyMembers.find((member) => member.user_id === userId)?.workspace_role === "manager" ? "manager" : "cashier");
                }} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={pharmacyRolesLoading || pharmacyRoleSaving}>
                  {pharmacyMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.user_id} ({member.workspace_role})</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch
                <select value={pharmacyRoleBranchId} onChange={(event) => setPharmacyRoleBranchId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={pharmacyRolesLoading || pharmacyRoleSaving}>
                  {pharmacyBranchOptions.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch role
                <select value={pharmacyRoleName} onChange={(event) => setPharmacyRoleName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={pharmacyRolesLoading || pharmacyRoleSaving}>
                  {pharmacyRoleOptions.map((role) => <option key={role} value={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}
                </select>
              </label>
              <button type="submit" disabled={!pharmacyRoleUserId || pharmacyRolesLoading || pharmacyRoleSaving} className="self-end rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{pharmacyRoleSaving ? "Saving…" : "Assign branch role"}</button>
            </form>
          )}
          {pharmacyRoleError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{pharmacyRoleError}</p>}
          {pharmacyRoles.length > 0 && <div className="space-y-2">{pharmacyRoles.map((assignment) => <div key={`${assignment.user_id}:${assignment.branch_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
            <span><strong>{pharmacyMembers.find((member) => member.user_id === assignment.user_id)?.full_name || assignment.user_id}</strong> · {pharmacyBranchOptions.find((branch) => branch.id === assignment.branch_id)?.name || assignment.branch_id} · {assignment.branch_role}</span>
            <button type="button" onClick={() => void removePharmacyBranchRole(assignment)} disabled={pharmacyRoleSaving} className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-50 dark:border-slate-600">Remove</button>
          </div>)}</div>}
        </section>
      )}

      {organization?.productId === "supermarket" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Supermarket branch roles</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Owners can access every branch. Staff without assignments use Main only. Once assigned, staff can access only their assigned active branches. A branch role cannot exceed the member’s workspace role.</p>
          </div>
          {supermarketMembers.length === 0 && !supermarketRolesLoading ? (
            <p className="text-sm text-slate-500">No manager, cashier, or driver memberships are available to assign.</p>
          ) : (
            <form onSubmit={saveSupermarketBranchRole} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold">Staff member
                <select required value={supermarketRoleUserId} onChange={(event) => {
                  const userId = event.target.value;
                  setSupermarketRoleUserId(userId);
                  const member = supermarketMembers.find((item) => item.user_id === userId);
                  setSupermarketRoleName(member?.workspace_role === "manager" ? "manager" : member?.workspace_role === "driver" ? "driver" : "cashier");
                }} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={supermarketRolesLoading || supermarketRoleSaving}>
                  {supermarketMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.user_id} ({member.workspace_role})</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch
                <select value={supermarketRoleBranchId} onChange={(event) => setSupermarketRoleBranchId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={supermarketRolesLoading || supermarketRoleSaving}>
                  {supermarketBranchOptions.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch role
                <select value={supermarketRoleName} onChange={(event) => setSupermarketRoleName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={supermarketRolesLoading || supermarketRoleSaving}>
                  {supermarketRoleOptions.map((branchRole) => <option key={branchRole} value={branchRole}>{branchRole[0].toUpperCase() + branchRole.slice(1)}</option>)}
                </select>
              </label>
              <button type="submit" disabled={!supermarketRoleUserId || supermarketRolesLoading || supermarketRoleSaving} className="self-end rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{supermarketRoleSaving ? "Saving…" : "Assign branch role"}</button>
            </form>
          )}
          {supermarketRoleError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{supermarketRoleError}</p>}
          {supermarketRoles.length > 0 && <div className="space-y-2">
            {supermarketRoles.map((assignment) => <div key={`${assignment.user_id}:${assignment.branch_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
              <span><strong>{supermarketMembers.find((member) => member.user_id === assignment.user_id)?.full_name || assignment.user_id}</strong> · {supermarketBranchOptions.find((branch) => branch.id === assignment.branch_id)?.name || assignment.branch_id} · {assignment.branch_role}</span>
              <button type="button" onClick={() => void removeSupermarketBranchRole(assignment)} disabled={supermarketRoleSaving} className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-50 dark:border-slate-600">Remove</button>
            </div>)}
          </div>}
        </section>
      )}

      {organization?.productId === "electrical-shop" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Electrical Shop branch roles</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Owners can access every branch. Staff without explicit branch assignments get Main only. Assign a role once per user and branch; once a user has any explicit assignments, only those assigned branches are available.</p>
          </div>
          {branchMembers.length === 0 && !branchRolesLoading ? (
            <p className="text-sm text-slate-500">No manager, cashier, or driver memberships are available to assign.</p>
          ) : (
            <form onSubmit={saveElectricalBranchRole} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold">Staff member
                <select required value={branchRoleUserId} onChange={(event) => {
                  const userId = event.target.value;
                  setBranchRoleUserId(userId);
                  const member = branchMembers.find((item) => item.user_id === userId);
                  setBranchRoleName(member?.workspace_role === "driver" ? "driver" : member?.workspace_role === "manager" ? "manager" : "cashier");
                }} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={branchRolesLoading || branchRoleSaving}>
                  {branchMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.user_id} ({member.workspace_role})</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch
                <select value={branchRoleBranchId} onChange={(event) => setBranchRoleBranchId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={branchRolesLoading || branchRoleSaving}>
                  {electricalBranchOptions.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Branch role
                <select value={branchRoleName} onChange={(event) => setBranchRoleName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" disabled={branchRolesLoading || branchRoleSaving}>
                  {allowedBranchRoleOptions.map((role) => <option key={role} value={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}
                </select>
              </label>
              <button type="submit" disabled={!branchRoleUserId || branchRolesLoading || branchRoleSaving} className="self-end rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{branchRoleSaving ? "Saving…" : "Assign branch role"}</button>
            </form>
          )}
          {branchRoleError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{branchRoleError}</p>}
          {branchRoles.length > 0 && <div className="space-y-2">
            {branchRoles.map((role) => <div key={`${role.user_id}:${role.branch_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
              <span><strong>{branchMemberNames.get(role.user_id) || role.user_id}</strong> · {electricalBranchOptions.find((branch) => branch.id === role.branch_id)?.name || role.branch_id} · {role.branch_role}</span>
              <button type="button" onClick={() => void removeElectricalBranchRole(role)} disabled={branchRoleSaving} className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-50 dark:border-slate-600">Remove</button>
            </div>)}
          </div>}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <form onSubmit={saveBranch} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900 dark:text-white">{editingId ? "Edit branch" : "Register a branch"}</h2>
            {editingId && <button type="button" onClick={resetForm} aria-label="Cancel editing" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>}
          </div>
          <label className="block text-sm font-medium">Branch name<input required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. East Legon" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" /></label>
          <label className="block text-sm font-medium">Branch code<input maxLength={40} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="Optional" className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" /></label>
          <label className="block text-sm font-medium">Address<input maxLength={240} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" /></label>
          <label className="block text-sm font-medium">Phone<input maxLength={40} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-600" /></label>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <button type="submit" disabled={!mutate || entitlementLoading || (!editingId && activeCount >= branchLimit)} className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />{editingId ? "Save changes" : "Register branch"}</button>
          {!mutate && <p className="text-xs text-amber-700">Branch changes cannot be saved in the current workspace state.</p>}
        </form>

        <div className="space-y-3">
          <h2 className="font-bold text-slate-900 dark:text-white">Registered branches</h2>
          {branches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">No sub-branches registered yet.</div>
          ) : branches.map((branch) => (
            <article key={branch.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900 dark:text-white">{branch.name}</h3><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${branch.status === "active" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>{branch.status}</span></div>
                  {branch.code && <p className="mt-1 text-xs text-slate-500">Code: {branch.code}</p>}
                  {branch.address && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{branch.address}</p>}
                  {branch.phone && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{branch.phone}</p>}
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => editBranch(branch)} aria-label={`Edit ${branch.name}`} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => toggleStatus(branch)} aria-label={`${branch.status === "active" ? "Deactivate" : "Activate"} ${branch.name}`} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><Power className="h-4 w-4" /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
