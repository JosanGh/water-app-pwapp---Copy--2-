import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Check, Copy, MailPlus, RefreshCw, UserRoundX } from "lucide-react";
import { createOrganizationInvite, listOrganizationInvites, revokeOrganizationInvite } from "../../../lib/supabaseClient.js";
import type { SchoolRole } from "../types";

type Invite = {
  id: string;
  code: string;
  email: string;
  role: string;
  status: string;
  created_at?: string;
  expires_at?: string;
};

export default function StaffInvitationsView({ organizationId, userRole, onAudit }: {
  organizationId?: string;
  userRole: SchoolRole;
  onAudit: (action: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "teacher" | "cashier">("teacher");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [latestCode, setLatestCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const canInvite = userRole === "owner";

  const refresh = useCallback(async () => {
    if (!organizationId || !navigator.onLine) return;
    setLoading(true);
    try {
      setInvites(await listOrganizationInvites(organizationId) as Invite[]);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load invitations.");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const createInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (!canInvite || !organizationId || busy) return;
    if (!navigator.onLine) { setMessage("Connect to the internet to invite staff."); return; }
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) { setMessage("Enter a valid email address."); return; }
    setBusy(true); setLatestCode(""); setMessage("");
    try {
      const code = String(await createOrganizationInvite(organizationId, cleanEmail, role) || "");
      setLatestCode(code);
      setEmail("");
      setMessage(`Invitation created for ${cleanEmail}. Share the code below with that person.`);
      onAudit(`Created ${role} organization invitation for ${cleanEmail}`);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Invitation could not be created.");
    } finally { setBusy(false); }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true); window.setTimeout(() => setCopied(false), 1800);
    } catch { setMessage("Could not copy the code. Select and copy it manually."); }
  };

  const revoke = async (invite: Invite) => {
    if (!canInvite || invite.status !== "pending") return;
    setBusy(true);
    try {
      await revokeOrganizationInvite(invite.code);
      setInvites((current) => current.map((item) => item.code === invite.code ? { ...item, status: "revoked" } : item));
      setMessage(`Invitation for ${invite.email} was revoked.`);
      onAudit(`Revoked organization invitation for ${invite.email}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Invitation could not be revoked.");
    } finally { setBusy(false); }
  };

  if (!canInvite) return <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Only the organization owner can create or revoke staff invitations.</p>;

  return <section className="space-y-5">
    <header><h2 className="text-xl font-semibold">Invite staff to this school</h2><p className="mt-1 text-sm opacity-70">Select the intended workspace access role here. Position and branch assignment are recorded separately in the staff directory. Use the staff member’s own verified email address.</p></header>
    {message && <p role="status" className="rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-950 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-100">{message}</p>}
    <form onSubmit={createInvite} className="space-y-4 rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]"><label className="block text-xs font-semibold">Staff email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teacher@example.com" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950" /></label><label className="block text-xs font-semibold">Workspace access role<select value={role} onChange={(event) => setRole(event.target.value as typeof role)} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="teacher">Teacher</option><option value="cashier">Bursar / Cashier</option><option value="manager">School Manager</option></select></label></div>
      <button type="submit" disabled={busy || !organizationId} className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><MailPlus size={16} />{busy ? "Working…" : "Create staff invitation"}</button>
      <p className="text-xs opacity-65">The invited person joins from the sign-in screen using this code and the same email address.</p>
      {latestCode && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30"><div className="min-w-0 flex-1"><div className="text-xs font-semibold uppercase tracking-wide">Share this invite code privately</div><div className="mt-1 break-all font-mono text-lg font-bold tracking-widest">{latestCode}</div></div><button type="button" onClick={() => void copyCode(latestCode)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold dark:border-slate-700">{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy code"}</button></div>}
    </form>
    <section className="overflow-hidden rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 dark:border-slate-800"><div><h3 className="font-semibold">Organization invitations</h3><p className="mt-1 text-xs opacity-65">Review pending, accepted, expired, and revoked access codes.</p></div><button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold dark:border-slate-700"><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b text-xs uppercase opacity-60 dark:border-slate-800"><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Created</th><th className="p-3 text-right">Action</th></tr></thead><tbody>{invites.map((invite) => <tr key={invite.code} className="border-b last:border-0 dark:border-slate-800"><td className="p-3 font-medium">{invite.email}</td><td className="p-3 capitalize">{invite.role}</td><td className="p-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize dark:bg-slate-800">{invite.status}</span></td><td className="p-3 text-xs">{invite.created_at ? new Date(invite.created_at).toLocaleString() : "—"}</td><td className="p-3 text-right">{invite.status === "pending" && <button type="button" disabled={busy} onClick={() => void revoke(invite)} className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:border-slate-700 dark:text-rose-300"><UserRoundX size={13} />Revoke</button>}</td></tr>)}{!invites.length && <tr><td colSpan={5} className="p-8 text-center text-sm opacity-60">No invitations found for this organization.</td></tr>}</tbody></table></div>
    </section>
  </section>;
}
